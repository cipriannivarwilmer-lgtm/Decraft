export type LiveConnectionState =
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'paused'
  | 'error';

export interface LiveTranscriptTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
}

export function getLiveStatusPillText(
  state: LiveConnectionState,
  isMuted: boolean,
): string {
  if (state === 'connecting') return 'Conectando';
  if (state === 'speaking') return 'Hablando';
  if (state === 'thinking') return 'Pensando';
  if (state === 'error') return 'Sin conexión';
  if (state === 'paused' || isMuted) return 'En pausa';
  return 'Escuchando';
}

export function formatLiveElapsed(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function computeAudioRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  return Math.max(0, Math.min(1, rms * 3.2));
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function float32ToPcm16Base64(samples: Float32Array): string {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(i * 2, int16, true);
  }
  return bytesToBase64(new Uint8Array(buffer));
}

export function pcm16Base64ToFloat32(base64: string): Float32Array {
  if (!base64) return new Float32Array(0);
  const bytes = base64ToBytes(base64);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

export function appendLiveTranscriptTurn(
  turns: LiveTranscriptTurn[],
  role: 'user' | 'assistant',
  chunkText: string,
  now = Date.now(),
): LiveTranscriptTurn[] {
  const cleaned = chunkText.trim();
  if (!cleaned) return turns;

  const last = turns[turns.length - 1];
  if (last && last.role === role && now - last.timestamp < 5000) {
    const spacer =
      last.text.endsWith(' ') || cleaned.startsWith(' ') || /^[,.;!?]/.test(cleaned)
        ? ''
        : ' ';
    return [
      ...turns.slice(0, -1),
      {
        ...last,
        text: `${last.text}${spacer}${cleaned}`.trim(),
        timestamp: now,
      },
    ];
  }

  return [
    ...turns,
    {
      id: `live-${role}-${now}-${Math.random().toString(36).slice(2, 6)}`,
      role,
      text: cleaned,
      timestamp: now,
    },
  ].slice(-20);
}

export function concatFloat32Chunks(chunks: Float32Array[]): Float32Array {
  let totalLength = 0;
  for (const c of chunks) totalLength += c.length;
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }
  return merged;
}

export function encodePcm16ToWavBase64(
  samples: Float32Array,
  sampleRate = 16000,
): string {
  const numChannels = 1;
  const bitsPerSample = 16;
  const dataByteLength = samples.length * (bitsPerSample / 8);
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * (bitsPerSample / 8), true);
  view.setUint16(32, numChannels * (bitsPerSample / 8), true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(44 + i * 2, int16, true);
  }

  return bytesToBase64(new Uint8Array(buffer));
}

export function downsampleFloat32(
  samples: Float32Array,
  inputSampleRate: number,
  targetSampleRate = 16000,
): Float32Array {
  if (
    samples.length === 0 ||
    inputSampleRate <= 0 ||
    Math.abs(inputSampleRate - targetSampleRate) < 1
  ) {
    return samples;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = samples[idx] ?? 0;
    const s1 = samples[Math.min(idx + 1, samples.length - 1)] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }

  return out;
}

export interface VoiceGateResult {
  isSpeech: boolean;
  voiceEnergy: number;
  nextNoiseFloor: number;
}

export function evaluateVoiceActivityGate(
  samples: Float32Array,
  prevNoiseFloor: number,
): VoiceGateResult {
  if (samples.length === 0) {
    return { isSpeech: false, voiceEnergy: 0, nextNoiseFloor: prevNoiseFloor };
  }

  let sumSq = 0;
  let zeroCrossings = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    sumSq += s * s;
    if (i > 0 && ((s >= 0 && samples[i - 1] < 0) || (s < 0 && samples[i - 1] >= 0))) {
      zeroCrossings += 1;
    }
  }

  const rawRms = Math.sqrt(sumSq / samples.length);
  const clampedFloor = Math.max(0.002, Math.min(0.05, prevNoiseFloor));
  const threshold = Math.max(0.0085, clampedFloor * 1.65);

  // Guard against pure high-frequency static hiss (>48% sign flips per sample at low amplitude)
  const zcr = zeroCrossings / samples.length;
  const likelyHissNoise = zcr > 0.48 && rawRms < threshold * 1.35;

  const isSpeech = rawRms > threshold && !likelyHissNoise;

  // Adapt noise floor slowly toward ambient level when not speaking
  const nextNoiseFloor = isSpeech
    ? clampedFloor
    : clampedFloor * 0.92 + Math.min(rawRms, 0.04) * 0.08;

  if (!isSpeech) {
    return { isSpeech: false, voiceEnergy: 0, nextNoiseFloor };
  }

  const cleanAmplitude = Math.max(0, rawRms - clampedFloor * 0.85);
  const voiceEnergy = Math.max(0.14, Math.min(1, cleanAmplitude * 7.5));
  return { isSpeech: true, voiceEnergy, nextNoiseFloor };
}
