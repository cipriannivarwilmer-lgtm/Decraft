import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ImagePlus,
  Mic,
  MicOff,
  Plus,
  Send,
  Upload,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { MascotOrb } from './MascotOrb';
import {
  appendLiveTranscriptTurn,
  computeAudioRms,
  concatFloat32Chunks,
  downsampleFloat32,
  encodePcm16ToWavBase64,
  evaluateVoiceActivityGate,
  float32ToPcm16Base64,
  formatLiveElapsed,
  getLiveStatusPillText,
  pcm16Base64ToFloat32,
  type LiveConnectionState,
  type LiveTranscriptTurn,
} from '../utils/liveStudioLogic';

interface LiveStudioOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectVideoFile: (file: File) => void;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0?: { transcript?: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

function EndWaveBars({ active, energy }: { active: boolean; energy: number }) {
  const heights = [7, 13, 10, 14];
  const multipliers = [0.68, 1.15, 0.85, 1.05];
  const hasVoice = active && energy > 0.03;

  return (
    <span
      data-testid="live-end-waves"
      className="inline-flex items-center justify-center gap-[2.5px] h-4"
      aria-hidden="true"
    >
      {heights.map((h, i) => {
        const dynamicScale = hasVoice
          ? Math.max(0.55, Math.min(1.45, 0.65 + energy * 0.95 * multipliers[i]))
          : active
            ? 0.82
            : 0.65;

        return (
          <motion.span
            key={i}
            animate={{ scaleY: dynamicScale }}
            transition={{ duration: 0.09, ease: 'easeOut' }}
            style={{ height: h }}
            className="w-[2.4px] rounded-full bg-white origin-center"
          />
        );
      })}
    </span>
  );
}

export function LiveStudioOverlay({
  isOpen,
  onClose,
  onSelectVideoFile,
}: LiveStudioOverlayProps) {
  const [connState, setConnState] = useState<LiveConnectionState>('connecting');
  const [isMuted, setIsMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [audioEnergy, setAudioEnergy] = useState(0);
  const [textDraft, setTextDraft] = useState('');
  const [turns, setTurns] = useState<LiveTranscriptTurn[]>([]);
  const [sharedImagePreview, setSharedImagePreview] = useState<{
    name: string;
    url: string;
  } | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [micNeedsPermission, setMicNeedsPermission] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const mutedRef = useRef(isMuted);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const camTimerRef = useRef<number | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const activeOutputSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef(0);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoImportInputRef = useRef<HTMLInputElement>(null);
  const speechChunksRef = useRef<Float32Array[]>([]);
  const speechSampleCountRef = useRef(0);
  const lastVoiceAtRef = useRef(0);
  const isTranscribingRef = useRef(false);
  const noiseFloorRef = useRef(0.004);
  const userTypedRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const micGainRef = useRef<GainNode | null>(null);
  const highpassRef = useRef<BiquadFilterNode | null>(null);
  const startMicFnRef = useRef<((fromUserGesture?: boolean) => Promise<void>) | null>(null);
  const flushSpeechFnRef = useRef<(() => Promise<void>) | null>(null);

  mutedRef.current = isMuted;

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeOutputSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore stopped source
      }
    }
    activeOutputSourcesRef.current.clear();
    if (outputAudioCtxRef.current) {
      nextStartTimeRef.current = outputAudioCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (camTimerRef.current !== null) {
      window.clearInterval(camTimerRef.current);
      camTimerRef.current = null;
    }
    if (camStreamRef.current) {
      for (const track of camStreamRef.current.getTracks()) {
        track.stop();
      }
      camStreamRef.current = null;
    }
    if (videoPreviewRef.current) {
      videoPreviewRef.current.srcObject = null;
    }
    setCameraOn(false);
  }, []);

  const cleanupAllMediaAndSocket = useCallback(() => {
    stopCamera();
    stopPlaybackQueue();

    if (meterRafRef.current !== null) {
      window.cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore speech recognition stop error
      }
      recognitionRef.current = null;
    }
    if (micProcessorRef.current) {
      try {
        micProcessorRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      micProcessorRef.current = null;
    }
    if (micAnalyserRef.current) {
      try {
        micAnalyserRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      micAnalyserRef.current = null;
    }
    if (highpassRef.current) {
      try {
        highpassRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      highpassRef.current = null;
    }
    if (micGainRef.current) {
      try {
        micGainRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      micGainRef.current = null;
    }
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        track.stop();
      }
      micStreamRef.current = null;
    }
    if (inputAudioCtxRef.current) {
      void inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }
    if (outputAudioCtxRef.current) {
      void outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore socket close error
      }
      wsRef.current = null;
    }
    startMicFnRef.current = null;
    flushSpeechFnRef.current = null;
  }, [stopCamera, stopPlaybackQueue]);

  useEffect(() => {
    if (!isOpen) {
      cleanupAllMediaAndSocket();
      return;
    }

    setConnState('connecting');
    setIsMuted(false);
    setElapsedSeconds(0);
    setTurns([]);
    setTextDraft('');
    setStatusNotice(null);
    setMicNeedsPermission(false);
    setSharedImagePreview(null);
    setPlusMenuOpen(false);

    const elapsedTimer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    let cancelled = false;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/live-ws`);
    wsRef.current = ws;

    const ensureOutputCtx = () => {
      if (!outputAudioCtxRef.current && typeof AudioContext !== 'undefined') {
        outputAudioCtxRef.current = new AudioContext({ sampleRate: 24000 });
        nextStartTimeRef.current = outputAudioCtxRef.current.currentTime;
      }
      if (outputAudioCtxRef.current?.state === 'suspended') {
        void outputAudioCtxRef.current.resume().catch(() => {});
      }
      return outputAudioCtxRef.current;
    };

    speechChunksRef.current = [];
    speechSampleCountRef.current = 0;
    lastVoiceAtRef.current = 0;
    isTranscribingRef.current = false;
    noiseFloorRef.current = 0.004;
    userTypedRef.current = false;

    const applyLiveTranscriptToPill = (transcript: string) => {
      const cleaned = transcript.trim();
      if (!cleaned || cancelled) return;
      if (!userTypedRef.current) {
        setTextDraft(cleaned);
      }
    };

    const startSpeechRecognition = () => {
      if (recognitionRef.current || typeof window === 'undefined') return;
      // Avoid Android/iOS hardware mic contention between SpeechRecognition and getUserMedia
      if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) return;

      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };
      const RecognitionCtor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
      if (!RecognitionCtor) return;

      try {
        const rec = new RecognitionCtor();
        rec.lang = 'es-ES';
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (event) => {
          if (cancelled || mutedRef.current) return;
          let combined = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const phrase = event.results[i]?.[0]?.transcript ?? '';
            if (phrase) {
              combined += `${combined ? ' ' : ''}${phrase.trim()}`;
            }
          }
          if (combined) {
            applyLiveTranscriptToPill(combined);
          }
        };
        rec.onerror = () => {
          // Stop browser recognition on conflict so getUserMedia + server transcription stay uninterrupted
          try {
            rec.onend = null;
            rec.stop();
          } catch {
            // Ignore stop error
          }
          recognitionRef.current = null;
        };
        rec.onend = () => {
          if (!cancelled && isOpen && !mutedRef.current && micStreamRef.current) {
            try {
              rec.start();
            } catch {
              // Ignore restart race
            }
          }
        };
        rec.start();
        recognitionRef.current = rec;
      } catch {
        // Ignore environments without Web Speech API
      }
    };

    const flushSpeechToTranscribe = async () => {
      if (
        cancelled ||
        isTranscribingRef.current ||
        speechSampleCountRef.current < 3200
      ) {
        speechChunksRef.current = [];
        speechSampleCountRef.current = 0;
        return;
      }

      const chunks = speechChunksRef.current;
      speechChunksRef.current = [];
      speechSampleCountRef.current = 0;
      isTranscribingRef.current = true;

      try {
        const merged = concatFloat32Chunks(chunks);
        const audioBase64 = encodePcm16ToWavBase64(merged, 16000);
        const res = await fetch('/api/live/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audioBase64, format: 'wav' }),
        });

        const data = (await res.json().catch(() => ({}))) as { text?: string };
        const transcript = typeof data.text === 'string' ? data.text.trim() : '';
        if (!res.ok || !transcript || cancelled) return;

        applyLiveTranscriptToPill(transcript);
        setTurns((prev) => appendLiveTranscriptTurn(prev, 'user', transcript));

        if (ws.readyState !== WebSocket.OPEN) {
          setConnState('thinking');
          const chatRes = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: transcript,
              editorContext: { hasVideo: false, mode: 'Rápido' },
            }),
          });
          const chatData = (await chatRes.json().catch(() => ({}))) as { reply?: string };
          if (chatRes.ok && chatData.reply && !cancelled) {
            setTurns((prev) => appendLiveTranscriptTurn(prev, 'assistant', chatData.reply!));
          }
          if (!cancelled) {
            setConnState(mutedRef.current ? 'paused' : 'listening');
          }
        }
      } catch {
        // Keep Live session uninterrupted if single transcription request fails
      } finally {
        isTranscribingRef.current = false;
      }
    };

    const startMicStream = async (fromUserGesture = false) => {
      const existingTracks = micStreamRef.current?.getAudioTracks() ?? [];
      if (existingTracks.some((t) => t.readyState === 'live')) {
        if (inputAudioCtxRef.current?.state === 'suspended') {
          await inputAudioCtxRef.current.resume().catch(() => {});
        }
        setMicNeedsPermission(false);
        return;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof AudioContext === 'undefined'
      ) {
        return;
      }

      // Create/resume AudioContext synchronously on user gesture BEFORE awaiting getUserMedia
      if (!inputAudioCtxRef.current) {
        try {
          inputAudioCtxRef.current = new AudioContext();
        } catch {
          return;
        }
      }
      if (inputAudioCtxRef.current.state === 'suspended') {
        void inputAudioCtxRef.current.resume().catch(() => {});
      }

      let stream: MediaStream | null = null;
      let micErrorName = '';
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
      } catch (firstErr) {
        micErrorName = firstErr instanceof Error ? firstErr.name : '';
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          micErrorName = '';
        } catch (secondErr) {
          micErrorName = secondErr instanceof Error ? secondErr.name : micErrorName;
          stream = null;
        }
      }

      if (!stream || cancelled) {
        if (stream) {
          for (const t of stream.getTracks()) t.stop();
        }
        if (
          !cancelled &&
          (micErrorName === 'NotAllowedError' ||
            micErrorName === 'PermissionDeniedError' ||
            micErrorName === 'SecurityError' ||
            fromUserGesture)
        ) {
          setMicNeedsPermission(true);
        }
        return;
      }

      setMicNeedsPermission(false);
      setStatusNotice(null);

      try {
        micStreamRef.current = stream;
        const inputCtx = inputAudioCtxRef.current;
        if (inputCtx.state === 'suspended') {
          await inputCtx.resume().catch(() => {});
        }

        const source = inputCtx.createMediaStreamSource(stream);
        const highpass = inputCtx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.value = 100;
        highpass.Q.value = 0.7;
        highpassRef.current = highpass;

        const analyser = inputCtx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.4;
        micAnalyserRef.current = analyser;

        const processor = inputCtx.createScriptProcessor(2048, 1, 1);
        micProcessorRef.current = processor;

        // Tiny near-zero gain (-80dB) prevents speaker echo while keeping Web Audio active in Chrome
        const tinyGain = inputCtx.createGain();
        tinyGain.gain.value = 0.0001;
        micGainRef.current = tinyGain;

        source.connect(highpass);
        highpass.connect(analyser);
        analyser.connect(processor);
        processor.connect(tinyGain);
        tinyGain.connect(inputCtx.destination);

        setConnState((curr) =>
          curr === 'connecting' || curr === 'error'
            ? mutedRef.current
              ? 'paused'
              : 'listening'
            : curr,
        );

        const meterBuffer = new Float32Array(analyser.fftSize);
        const tickMeter = () => {
          if (cancelled || !micAnalyserRef.current) return;
          if (mutedRef.current) {
            setAudioEnergy((prev) => (prev > 0.02 ? prev * 0.65 : 0));
          } else {
            micAnalyserRef.current.getFloatTimeDomainData(meterBuffer);
            const gate = evaluateVoiceActivityGate(meterBuffer, noiseFloorRef.current);
            if (gate.isSpeech) {
              setAudioEnergy((prev) => prev * 0.3 + gate.voiceEnergy * 0.7);
            } else {
              setAudioEnergy((prev) => (prev > 0.02 ? prev * 0.62 : 0));
            }
          }
          meterRafRef.current = window.requestAnimationFrame(tickMeter);
        };
        if (meterRafRef.current !== null) {
          window.cancelAnimationFrame(meterRafRef.current);
        }
        meterRafRef.current = window.requestAnimationFrame(tickMeter);

        startSpeechRecognition();

        processor.onaudioprocess = (ev) => {
          if (mutedRef.current || cancelled) return;
          const rawChannel = ev.inputBuffer.getChannelData(0);
          const gate = evaluateVoiceActivityGate(rawChannel, noiseFloorRef.current);
          noiseFloorRef.current = gate.nextNoiseFloor;

          const resampled = downsampleFloat32(rawChannel, inputCtx.sampleRate, 16000);
          const now = Date.now();
          const inTailWindow =
            speechSampleCountRef.current > 0 && now - lastVoiceAtRef.current <= 550;

          if ((gate.isSpeech || inTailWindow) && ws.readyState === WebSocket.OPEN) {
            const base64 = float32ToPcm16Base64(resampled);
            ws.send(JSON.stringify({ type: 'audio', data: base64 }));
          }

          if (gate.isSpeech) {
            speechChunksRef.current.push(new Float32Array(resampled));
            speechSampleCountRef.current += resampled.length;
            lastVoiceAtRef.current = now;
          } else if (speechSampleCountRef.current > 0) {
            if (now - lastVoiceAtRef.current <= 520) {
              speechChunksRef.current.push(new Float32Array(resampled));
              speechSampleCountRef.current += resampled.length;
            } else {
              void flushSpeechToTranscribe();
            }
          }

          if (speechSampleCountRef.current >= 16000 * 2.4) {
            void flushSpeechToTranscribe();
          }
        };
      } catch {
        setMicNeedsPermission(true);
      }
    };

    startMicFnRef.current = startMicStream;
    flushSpeechFnRef.current = flushSpeechToTranscribe;
    void startMicStream(false);

    const handleUserAudioUnlock = () => {
      if (inputAudioCtxRef.current?.state === 'suspended') {
        void inputAudioCtxRef.current.resume().catch(() => {});
      }
      if (outputAudioCtxRef.current?.state === 'suspended') {
        void outputAudioCtxRef.current.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', handleUserAudioUnlock, { passive: true });

    ws.onopen = () => {
      if (cancelled) return;
      setConnState(mutedRef.current ? 'paused' : 'listening');
    };

    ws.onmessage = (event) => {
      if (cancelled) return;
      try {
        const msg = JSON.parse(event.data as string) as {
          type?: string;
          data?: string;
          text?: string;
          message?: string;
        };

        if (msg.type === 'ready') {
          setConnState((prev) => (prev === 'connecting' ? 'listening' : prev));
        } else if (msg.type === 'inputTranscript' && msg.text) {
          applyLiveTranscriptToPill(msg.text);
          setTurns((prev) => appendLiveTranscriptTurn(prev, 'user', msg.text!));
        } else if (msg.type === 'outputTranscript' && msg.text) {
          setConnState('speaking');
          setTurns((prev) => appendLiveTranscriptTurn(prev, 'assistant', msg.text!));
        } else if (msg.type === 'audio' && msg.data) {
          setConnState('speaking');
          const floatSamples = pcm16Base64ToFloat32(msg.data);
          setAudioEnergy(computeAudioRms(floatSamples));

          const ctx = ensureOutputCtx();
          if (ctx && floatSamples.length > 0) {
            const audioBuffer = ctx.createBuffer(1, floatSamples.length, 24000);
            audioBuffer.copyToChannel(
              floatSamples as unknown as Float32Array<ArrayBuffer>,
              0,
            );
            const src = ctx.createBufferSource();
            src.buffer = audioBuffer;
            src.connect(ctx.destination);

            const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
            src.start(startAt);
            nextStartTimeRef.current = startAt + audioBuffer.duration;
            activeOutputSourcesRef.current.add(src);
            src.onended = () => {
              activeOutputSourcesRef.current.delete(src);
              if (activeOutputSourcesRef.current.size === 0 && !cancelled) {
                setAudioEnergy(0);
              }
            };
          }
        } else if (msg.type === 'interrupted') {
          stopPlaybackQueue();
          setAudioEnergy(0);
          setConnState(mutedRef.current ? 'paused' : 'listening');
        } else if (msg.type === 'turnComplete') {
          setConnState(mutedRef.current ? 'paused' : 'listening');
        } else if (msg.type === 'error') {
          setConnState(mutedRef.current ? 'paused' : 'listening');
        }
      } catch {
        // Ignore malformed server events
      }
    };

    ws.onerror = () => {
      if (!cancelled) {
        setConnState(mutedRef.current ? 'paused' : 'listening');
      }
    };

    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', handleUserAudioUnlock);
      window.clearInterval(elapsedTimer);
      cleanupAllMediaAndSocket();
    };
  }, [cleanupAllMediaAndSocket, isOpen, stopPlaybackQueue]);

  useEffect(() => {
    if (!plusMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setPlusMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [plusMenuOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (plusMenuOpen) {
          setPlusMenuOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, plusMenuOpen]);

  const handleToggleMute = () => {
    const hasLiveTrack =
      micStreamRef.current?.getAudioTracks().some((t) => t.readyState === 'live') ??
      false;

    if (!hasLiveTrack || micNeedsPermission) {
      setIsMuted(false);
      setConnState('listening');
      if (startMicFnRef.current) {
        void startMicFnRef.current(true);
      }
      return;
    }

    setIsMuted((prev) => {
      const next = !prev;
      if (next && flushSpeechFnRef.current) {
        void flushSpeechFnRef.current();
      }
      for (const track of micStreamRef.current?.getAudioTracks() ?? []) {
        track.enabled = !next;
      }
      if (inputAudioCtxRef.current?.state === 'suspended' && !next) {
        void inputAudioCtxRef.current.resume().catch(() => {});
      }
      setConnState((curr) => {
        if (next) return 'paused';
        return curr === 'paused' ? 'listening' : curr;
      });
      return next;
    });
  };

  const handleToggleCamera = async () => {
    if (cameraOn) {
      stopCamera();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setStatusNotice('La cámara no está disponible en este navegador.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      camStreamRef.current = stream;
      setCameraOn(true);
      setStatusNotice(null);

      window.setTimeout(() => {
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
        }
      }, 40);

      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');

      camTimerRef.current = window.setInterval(() => {
        const videoEl = videoPreviewRef.current;
        if (!videoEl || !ctx || videoEl.readyState < 2) return;
        if (wsRef.current?.readyState !== WebSocket.OPEN) return;

        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          wsRef.current.send(
            JSON.stringify({
              type: 'video',
              data: base64,
              mimeType: 'image/jpeg',
            }),
          );
        }
      }, 1000);
    } catch {
      setStatusNotice('No se pudo activar la cámara en este dispositivo.');
      stopCamera();
    }
  };

  const handleSendTextTurn = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    userTypedRef.current = false;
    setTextDraft('');
    setTurns((prev) => appendLiveTranscriptTurn(prev, 'user', trimmed));
    setConnState('thinking');

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
      return;
    }

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          editorContext: { hasVideo: false, mode: 'Rápido' },
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'No se pudo obtener respuesta en Live.');
      }
      setTurns((prev) => appendLiveTranscriptTurn(prev, 'assistant', data.reply!));
      setConnState(mutedRef.current ? 'paused' : 'listening');
    } catch (err) {
      setStatusNotice(
        err instanceof Error ? err.message : 'Error al enviar el mensaje en Live.',
      );
      setConnState('error');
    }
  };

  const handleShareLiveImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const previewUrl = URL.createObjectURL(file);
    setSharedImagePreview({ name: file.name, url: previewUrl });

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const base64 = reader.result.split(',')[1];
      if (base64 && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'video',
            data: base64,
            mimeType: file.type || 'image/jpeg',
          }),
        );
        wsRef.current.send(
          JSON.stringify({
            type: 'text',
            text: `Acabo de compartir la imagen "${file.name}" en el modo Live. Descríbela brevemente y dime cómo podemos usarla.`,
          }),
        );
        setConnState('thinking');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleImportVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    cleanupAllMediaAndSocket();
    onSelectVideoFile(file);
    onClose();
  };

  const latestUserTurn = [...turns].reverse().find((t) => t.role === 'user');
  const latestAssistantTurn = [...turns].reverse().find((t) => t.role === 'assistant');
  const pillStatusLabel = getLiveStatusPillText(connState, isMuted);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.section
          key="live-studio-overlay"
          data-testid="live-studio-overlay"
          aria-label="Modo Live de DECRAFT"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
          className="fixed inset-0 z-50 bg-white text-[#18181B] flex flex-col justify-between overflow-hidden select-none"
        >
          {/* Hidden file pickers for + action */}
          <input
            ref={imageInputRef}
            data-testid="live-image-input"
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Compartir foto en modo Live"
            onChange={handleShareLiveImage}
          />
          <input
            ref={videoImportInputRef}
            data-testid="live-video-input"
            type="file"
            accept="video/*"
            className="sr-only"
            aria-label="Importar video desde modo Live"
            onChange={handleImportVideo}
          />

          {/* Minimal White Top Bar */}
          <header className="relative z-10 h-14 px-5 sm:px-7 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 text-[14px]">
              <span className="font-display font-semibold tracking-[-0.02em] text-[#18181B]">
                DECRAFT Live
              </span>
              <span className="text-[#D4D4D8]" aria-hidden="true">
                ·
              </span>
              <span
                data-testid="live-elapsed-timer"
                className="font-mono text-[12.5px] text-[#71717A] tabular-nums"
              >
                {formatLiveElapsed(elapsedSeconds)}
              </span>
            </div>

            <motion.button
              type="button"
              data-testid="live-top-close-btn"
              onClick={onClose}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              aria-label="Cerrar modo Live"
              className="w-9 h-9 rounded-full bg-[#F4F4F6] hover:bg-[#EAEAEF] border border-[#E4E4E7] text-[#52525B] hover:text-[#18181B] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </motion.button>
          </header>

          {/* Center Focal Anchor: Free Circular Character on Pure White */}
          <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 pb-4">
            <motion.div
              data-testid="live-center-mascot"
              initial={{ opacity: 0, scale: 0.84 }}
              animate={{
                opacity: 1,
                scale:
                  connState === 'speaking' || audioEnergy > 0.05
                    ? 1 + audioEnergy * 0.14
                    : 1,
              }}
              transition={
                connState === 'speaking' || audioEnergy > 0.05
                  ? { duration: 0.12, ease: 'easeOut' }
                  : { type: 'spring', stiffness: 280, damping: 22 }
              }
              className="flex items-center justify-center shrink-0"
            >
              <div className="hidden sm:flex">
                <MascotOrb size={204} withTile={false} label="Personaje DECRAFT Live" />
              </div>
              <div className="flex sm:hidden">
                <MascotOrb size={176} withTile={false} label="Personaje DECRAFT Live" />
              </div>
            </motion.div>

            {/* Optional Camera Preview PIP when Camera is On */}
            <AnimatePresence>
              {cameraOn && (
                <motion.div
                  data-testid="live-camera-preview"
                  initial={{ opacity: 0, scale: 0.9, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: 8 }}
                  transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                  className="mt-4 w-36 h-24 rounded-2xl overflow-hidden border border-[#E4E4E7] bg-[#F4F4F6] shadow-sm"
                >
                  <video
                    ref={videoPreviewRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Shared Reference Image Chip (if attached during Live) */}
            <AnimatePresence>
              {sharedImagePreview && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="mt-4 inline-flex items-center gap-2 h-8 pl-2 pr-2.5 rounded-full bg-[#F8F9FA] border border-[#E4E4E7]"
                >
                  <img
                    src={sharedImagePreview.url}
                    alt={sharedImagePreview.name}
                    className="w-5 h-5 rounded-full object-cover"
                  />
                  <span className="text-[12.5px] font-medium text-[#18181B] max-w-[160px] truncate">
                    {sharedImagePreview.name}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Clean Live Captions Below Character */}
            <div className="mt-6 max-w-[480px] min-h-[52px] text-center space-y-2 flex flex-col items-center">
              {micNeedsPermission && (
                <motion.button
                  type="button"
                  data-testid="live-enable-mic-btn"
                  onClick={() => {
                    if (startMicFnRef.current) {
                      void startMicFnRef.current(true);
                    }
                  }}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  className="inline-flex items-center gap-2 h-9 px-4 rounded-full border border-[#E4E4E7] bg-[#F8F9FA] hover:bg-[#F1F5F9] text-[13px] font-medium text-[#18181B] shadow-xs transition-colors cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5 text-[#3B82F6]" />
                  <span>Permitir micrófono para hablar</span>
                </motion.button>
              )}
              <AnimatePresence mode="wait">
                {latestAssistantTurn ? (
                  <motion.p
                    key={latestAssistantTurn.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2 }}
                    className="text-[15.5px] font-medium text-[#18181B] leading-relaxed"
                  >
                    {latestAssistantTurn.text}
                  </motion.p>
                ) : latestUserTurn ? (
                  <motion.p
                    key={latestUserTurn.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2 }}
                    className="text-[14.5px] text-[#52525B] leading-relaxed"
                  >
                    “{latestUserTurn.text}”
                  </motion.p>
                ) : (
                  <motion.p
                    key="live-idle-hint"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-[14px] text-[#71717A]"
                  >
                    {statusNotice ?? 'Habla o escribe abajo para conversar en tiempo real'}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </main>

          {/* Bottom White Control Dock (Reference Layout: + | Pill | Cam | Mic | Blue End) */}
          <footer className="relative z-20 pb-7 sm:pb-9 pt-2 px-3 sm:px-4 flex justify-center shrink-0">
            <div
              data-testid="live-bottom-controls"
              className="w-full max-w-[560px] flex items-center justify-center gap-1.5 sm:gap-3"
            >
              {/* 1. Circular + Button */}
              <div ref={plusMenuRef} className="relative shrink-0">
                <motion.button
                  type="button"
                  data-testid="live-plus-btn"
                  onClick={() => setPlusMenuOpen((prev) => !prev)}
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.92 }}
                  aria-label="Más opciones en modo Live"
                  aria-expanded={plusMenuOpen}
                  className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                    plusMenuOpen
                      ? 'bg-[#18181B] border-[#18181B] text-white'
                      : 'bg-[#F4F4F6] hover:bg-[#EAEAEF] border-[#E4E4E7] text-[#18181B]'
                  }`}
                >
                  <Plus className="w-5 h-5" />
                </motion.button>

                <AnimatePresence>
                  {plusMenuOpen && (
                    <motion.div
                      data-testid="live-plus-menu"
                      initial={{ opacity: 0, y: 8, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.95 }}
                      transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                      className="absolute left-0 bottom-14 z-30 w-52 rounded-2xl border border-[#E4E4E7] bg-white p-1.5 shadow-[0_20px_48px_-14px_rgba(15,23,42,0.18)]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          imageInputRef.current?.click();
                        }}
                        className="w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-xl text-[13px] font-medium text-[#18181B] hover:bg-[#F4F4F5] transition-colors cursor-pointer"
                      >
                        <ImagePlus className="w-4 h-4 text-[#2563EB] shrink-0" />
                        <span>Compartir foto</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          videoImportInputRef.current?.click();
                        }}
                        className="w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-xl text-[13px] text-[#3F3F46] hover:bg-[#F4F4F5] hover:text-[#18181B] transition-colors cursor-pointer"
                      >
                        <Upload className="w-4 h-4 text-[#52525B] shrink-0" />
                        <span>Importar video al editor</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 2. White Status / Interactive Prompt Pill */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendTextTurn(textDraft);
                }}
                className="flex-1 min-w-[116px] max-w-[280px] h-11 sm:h-12 rounded-full border border-[#E4E4E7] bg-white px-3.5 sm:px-4 flex items-center gap-2 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] focus-within:border-[#A1A1AA] transition-colors"
              >
                {!isMuted && audioEnergy > 0.03 && (
                  <span
                    data-testid="live-pill-waves"
                    className="inline-flex items-center gap-[2px] h-4 shrink-0"
                    aria-hidden="true"
                  >
                    {[0.65, 1.15, 0.85].map((mult, idx) => (
                      <motion.span
                        key={idx}
                        animate={{
                          scaleY: Math.max(0.45, Math.min(1.4, 0.55 + audioEnergy * 0.9 * mult)),
                        }}
                        transition={{ duration: 0.08, ease: 'easeOut' }}
                        style={{ height: 11 }}
                        className="w-[2px] rounded-full bg-[#3B82F6] origin-center"
                      />
                    ))}
                  </span>
                )}
                <input
                  type="text"
                  data-testid="live-status-input"
                  value={textDraft}
                  onChange={(e) => {
                    userTypedRef.current = e.target.value.trim().length > 0;
                    setTextDraft(e.target.value);
                  }}
                  placeholder={pillStatusLabel}
                  aria-label="Transcripción en vivo o mensaje rápido en modo Live"
                  className="w-full bg-transparent text-[13.5px] sm:text-[14.5px] font-normal text-[#18181B] placeholder:text-[#71717A] focus:outline-none truncate"
                />
                {textDraft.trim().length > 0 && (
                  <button
                    type="submit"
                    aria-label="Enviar mensaje en Live"
                    className="w-7 h-7 rounded-full bg-[#18181B] text-white flex items-center justify-center shrink-0 hover:bg-[#27272A] transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              {/* 3. Circular Camera Toggle Button */}
              <motion.button
                type="button"
                data-testid="live-camera-btn"
                onClick={() => void handleToggleCamera()}
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.92 }}
                aria-label={cameraOn ? 'Apagar cámara' : 'Encender cámara'}
                aria-pressed={cameraOn}
                className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  cameraOn
                    ? 'bg-[#18181B] border-[#18181B] text-white'
                    : 'bg-[#F4F4F6] hover:bg-[#EAEAEF] border-[#E4E4E7] text-[#3F3F46]'
                }`}
              >
                {cameraOn ? (
                  <VideoOff className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />
                ) : (
                  <Video className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />
                )}
              </motion.button>

              {/* 4. Circular Microphone Mute Button */}
              <motion.button
                type="button"
                data-testid="live-mic-btn"
                onClick={handleToggleMute}
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.92 }}
                aria-label={isMuted ? 'Activar micrófono' : 'Silenciar micrófono'}
                aria-pressed={isMuted}
                className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  isMuted
                    ? 'bg-[#FEF2F2] hover:bg-[#FEE2E2] border-[#FECACA] text-[#DC2626]'
                    : 'bg-[#F4F4F6] hover:bg-[#EAEAEF] border-[#E4E4E7] text-[#18181B]'
                }`}
              >
                {isMuted ? (
                  <MicOff className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />
                ) : (
                  <Mic className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />
                )}
              </motion.button>

              {/* 5. Blue Waveform + "End" Pill Button */}
              <motion.button
                type="button"
                data-testid="live-end-btn"
                onClick={onClose}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.95 }}
                aria-label="Finalizar sesión Live"
                className="h-11 sm:h-12 px-4 sm:px-5 rounded-full bg-[#3B82F6] hover:bg-[#2563EB] text-white font-semibold text-[14.5px] sm:text-[15px] inline-flex items-center gap-2 shrink-0 shadow-[0_6px_18px_-4px_rgba(59,130,246,0.45)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <EndWaveBars
                  active={connState !== 'paused' && !isMuted}
                  energy={audioEnergy}
                />
                <span>End</span>
              </motion.button>
            </div>
          </footer>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
