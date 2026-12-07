import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Eye,
  EyeOff,
  Film,
  FolderOpen,
  Italic,
  Lock,
  Maximize2,
  Music,
  Pause,
  Play,
  Plus,
  Scissors,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type as TypeIcon,
  Underline,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ambientAudio } from '../utils/audioSynth';
import {
  createInitialVideoWorkspace,
  DEFAULT_TEXT_STYLE,
  deleteClipById,
  filterMediaAssets,
  formatTimecode,
  getActiveClipsAtTime,
  splitClipAtTime,
  updateTextClipContent,
  updateTextClipStyle,
  type AspectRatioOption,
  type EditorToolTab,
  type MediaAsset,
  type MediaCategory,
  type TextStyle,
  type TimelineClip,
  type TrackToggleState,
} from '../utils/videoEditorLogic';

import type { DecraftEditorAction } from '../utils/decraftEngine';

interface VideoEditorProps {
  videoName: string;
  videoUrl: string;
  initialDuration: number;
  externalAddTextSignal?: number;
  externalAiAction?: { seq: number; actions: DecraftEditorAction[] };
  onReplaceVideoFile: (file: File) => void;
  onEditorSnapshotChange?: (snapshot: {
    hasVideo: boolean;
    videoName: string;
    durationSeconds: number;
    aspectRatio: string;
    activeText: string;
  }) => void;
}

const WAVEFORM_BARS = [
  28, 52, 74, 42, 86, 62, 34, 78, 92, 56, 40, 68, 84, 48, 36, 72, 60, 88, 44,
  54, 76, 38, 66, 82, 50, 32, 70, 58, 80, 42,
];

const VIDEO_FILTERS: { id: string; label: string; css: string }[] = [
  { id: 'normal', label: 'Original', css: 'none' },
  { id: 'warm', label: 'Cálido', css: 'sepia(0.18) saturate(1.18) brightness(1.03)' },
  { id: 'cinema', label: 'Cine', css: 'contrast(1.12) saturate(0.92)' },
  { id: 'mono', label: 'B / N', css: 'grayscale(1) contrast(1.08)' },
];

export function VideoEditor({
  videoName,
  videoUrl,
  initialDuration,
  externalAddTextSignal = 0,
  externalAiAction,
  onReplaceVideoFile,
  onEditorSnapshotChange,
}: VideoEditorProps) {
  const seeded = useMemo(
    () => createInitialVideoWorkspace(videoName, videoUrl, initialDuration),
    [videoName, videoUrl, initialDuration],
  );

  const [duration, setDuration] = useState(seeded.duration);
  const [assets, setAssets] = useState<MediaAsset[]>(seeded.assets);
  const [clips, setClips] = useState<TimelineClip[]>(seeded.clips);
  const [selectedClipId, setSelectedClipId] = useState<string>(seeded.selectedClipId);
  const [mediaCategory, setMediaCategory] = useState<MediaCategory>('all');
  const [activeToolTab, setActiveToolTab] = useState<EditorToolTab>('media');

  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>('16:9');
  const [volume, setVolume] = useState(75);
  const [isMuted, setIsMuted] = useState(false);
  const [activeFilterId, setActiveFilterId] = useState('normal');
  const [shapeOverlay, setShapeOverlay] = useState<'none' | 'badge' | 'frame'>('none');
  const [isStageExpanded, setIsStageExpanded] = useState(false);

  const [trackLocks, setTrackLocks] = useState<TrackToggleState>({
    media: false,
    audio: false,
    text: false,
  });
  const [trackVisibility, setTrackVisibility] = useState<TrackToggleState>({
    media: true,
    audio: true,
    text: true,
  });

  const videoRef = useRef<HTMLVideoElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const timelineLaneRef = useRef<HTMLDivElement>(null);
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const lastAddTextSignalRef = useRef(externalAddTextSignal);
  const lastAiActionSeqRef = useRef(externalAiAction?.seq ?? 0);

  // Reset workspace when user uploads a brand new video
  useEffect(() => {
    setDuration(seeded.duration);
    setAssets(seeded.assets);
    setClips(seeded.clips);
    setSelectedClipId(seeded.selectedClipId);
    setCurrentTime(0);
    setIsPlaying(false);
  }, [seeded]);

  // Stop ambient Web Audio synth on unmount
  useEffect(() => {
    return () => {
      ambientAudio.stop();
    };
  }, []);

  const activeAtPlayhead = useMemo(
    () => getActiveClipsAtTime(clips, currentTime, trackVisibility),
    [clips, currentTime, trackVisibility],
  );

  const selectedTextClip = useMemo(() => {
    const byId = clips.find((c) => c.id === selectedClipId && c.track === 'text');
    if (byId) return byId;
    if (activeAtPlayhead.textClip) return activeAtPlayhead.textClip;
    return clips.find((c) => c.track === 'text') ?? null;
  }, [clips, selectedClipId, activeAtPlayhead.textClip]);

  const activeStyle: TextStyle = selectedTextClip?.textStyle ?? DEFAULT_TEXT_STYLE;

  // Report live snapshot to parent so Gemini AI chat knows current state
  useEffect(() => {
    onEditorSnapshotChange?.({
      hasVideo: true,
      videoName,
      durationSeconds: duration,
      aspectRatio,
      activeText: activeAtPlayhead.textClip?.textContent ?? selectedTextClip?.textContent ?? '',
    });
  }, [
    onEditorSnapshotChange,
    videoName,
    duration,
    aspectRatio,
    activeAtPlayhead.textClip,
    selectedTextClip,
  ]);

  // Sync video element properties
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.playbackRate = playbackSpeed;
    vid.volume = isMuted ? 0 : volume / 100;
    vid.muted = isMuted;
  }, [playbackSpeed, volume, isMuted]);

  // Playback loop advancing timeline + syncing ambient audio
  useEffect(() => {
    if (!isPlaying) {
      ambientAudio.stop();
      videoRef.current?.pause();
      return;
    }

    if (videoRef.current && videoUrl) {
      void videoRef.current.play().catch(() => {
        // Autoplay or synthetic canvas video fallback handled gracefully
      });
    }

    const interval = window.setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + 0.1 * playbackSpeed;
        if (next >= duration) {
          setIsPlaying(false);
          return 0;
        }
        return Number(next.toFixed(2));
      });
    }, 100);

    return () => {
      window.clearInterval(interval);
    };
  }, [isPlaying, playbackSpeed, duration, videoUrl]);

  // Trigger Web Audio music clip whenever playhead enters an AUDIO 1 clip while playing
  useEffect(() => {
    if (!isPlaying || !activeAtPlayhead.audioClip || !trackVisibility.audio) {
      ambientAudio.stop();
      return;
    }
    const preset = activeAtPlayhead.audioClip.synthPreset ?? 'ambient';
    ambientAudio.start(preset, volume, isMuted);
  }, [
    isPlaying,
    activeAtPlayhead.audioClip,
    trackVisibility.audio,
    volume,
    isMuted,
  ]);

  const seekTo = (nextTime: number) => {
    const clamped = Math.max(0, Math.min(duration, nextTime));
    setCurrentTime(clamped);
    if (videoRef.current && Number.isFinite(videoRef.current.duration)) {
      videoRef.current.currentTime = Math.min(clamped, videoRef.current.duration);
    }
  };

  const handleAddTextClip = () => {
    const start = Math.min(Math.max(0, Math.round(currentTime)), Math.max(0, duration - 4));
    const end = Math.min(duration, start + 6);
    const newId = `clip-text-${Date.now()}`;
    const newClip: TimelineClip = {
      id: newId,
      track: 'text',
      label: 'Nuevo texto',
      start,
      end,
      textContent: 'Nuevo texto',
      textStyle: { ...DEFAULT_TEXT_STYLE },
    };
    setClips((prev) => [...prev, newClip]);
    setSelectedClipId(newId);
    setActiveToolTab('text');
  };

  // Support external quick-add text trigger from ChatSidebar "+" menu
  useEffect(() => {
    if (externalAddTextSignal > lastAddTextSignalRef.current) {
      lastAddTextSignalRef.current = externalAddTextSignal;
      handleAddTextClip();
    }
  });

  // Apply approved DECRAFT AI actions to the active timeline/editor
  useEffect(() => {
    if (!externalAiAction || externalAiAction.seq <= lastAiActionSeqRef.current) {
      return;
    }
    lastAiActionSeqRef.current = externalAiAction.seq;

    for (const action of externalAiAction.actions) {
      if (action.type === 'set_aspect_ratio') {
        setAspectRatio(action.aspectRatio);
      } else if (action.type === 'set_speed') {
        setPlaybackSpeed(action.speed);
      } else if (action.type === 'set_text') {
        setClips((prev) => {
          const target = prev.find((c) => c.track === 'text');
          if (!target) return prev;
          return updateTextClipContent(prev, target.id, action.text);
        });
      } else if (action.type === 'add_subtitle_clip') {
        const start = Math.min(Math.max(0, Math.round(currentTime)), Math.max(0, duration - 4));
        const end = Math.min(duration, start + 6);
        const newId = `clip-text-${Date.now()}`;
        const newClip: TimelineClip = {
          id: newId,
          track: 'text',
          label: action.text.slice(0, 18),
          start,
          end,
          textContent: action.text,
          textStyle: { ...DEFAULT_TEXT_STYLE },
        };
        setClips((prev) => [...prev, newClip]);
        setSelectedClipId(newId);
      }
    }
  }, [externalAiAction, currentTime, duration]);

  const handleImportMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    if (file.type.startsWith('video/')) {
      onReplaceVideoFile(file);
      return;
    }

    const url = URL.createObjectURL(file);
    if (file.type.startsWith('audio/')) {
      const newAsset: MediaAsset = {
        id: `asset-audio-${Date.now()}`,
        name: file.name,
        kind: 'sound',
        url,
        duration: 12,
        accentColor: '#0EA5E9',
        synthPreset: 'spark',
      };
      setAssets((prev) => [newAsset, ...prev]);
      const start = Math.min(Math.round(currentTime), Math.max(0, duration - 5));
      const newClip: TimelineClip = {
        id: `clip-audio-${Date.now()}`,
        track: 'audio',
        label: file.name,
        start,
        end: Math.min(duration, start + 10),
        mediaId: newAsset.id,
        audioUrl: url,
        synthPreset: 'spark',
      };
      setClips((prev) => [...prev, newClip]);
      setSelectedClipId(newClip.id);
      return;
    }

    if (file.type.startsWith('image/')) {
      const newAsset: MediaAsset = {
        id: `asset-img-${Date.now()}`,
        name: file.name,
        kind: 'image',
        url,
        duration: 6,
        accentColor: '#F59E0B',
      };
      setAssets((prev) => [newAsset, ...prev]);
    }
  };

  const handleTimelineRulerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(ratio * duration);
  };

  const handleSplitSelected = () => {
    setClips((prev) => splitClipAtTime(prev, selectedClipId, currentTime, trackLocks));
  };

  const handleDeleteSelected = () => {
    setClips((prev) => deleteClipById(prev, selectedClipId, trackLocks));
  };

  const handleAddAssetToTimeline = (asset: MediaAsset) => {
    if (asset.kind === 'sound') {
      const start = Math.min(Math.round(currentTime), Math.max(0, duration - 4));
      const end = Math.min(duration, start + Math.max(4, asset.duration));
      const newClip: TimelineClip = {
        id: `clip-audio-${Date.now()}`,
        track: 'audio',
        label: asset.name,
        start,
        end,
        mediaId: asset.id,
        synthPreset: asset.synthPreset ?? 'ambient',
      };
      setClips((prev) => [...prev, newClip]);
      setSelectedClipId(newClip.id);
    } else if (asset.kind === 'image') {
      setShapeOverlay((prev) => (prev === 'frame' ? 'badge' : 'frame'));
    } else if (asset.kind === 'video') {
      seekTo(0);
      setIsPlaying(true);
    }
  };

  const filteredAssets = filterMediaAssets(assets, mediaCategory);
  const playheadPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const currentFilterCss =
    VIDEO_FILTERS.find((f) => f.id === activeFilterId)?.css ?? 'none';

  const rulerMarkers = useMemo(() => {
    const step = duration <= 20 ? 5 : duration <= 50 ? 10 : 15;
    const marks: number[] = [];
    for (let t = 0; t <= duration; t += step) {
      marks.push(t);
    }
    return marks;
  }, [duration]);

  const aspectFrameClass =
    aspectRatio === '9:16'
      ? 'h-full aspect-[9/16] max-h-[250px]'
      : aspectRatio === '1:1'
        ? 'h-full aspect-square max-h-[250px]'
        : 'w-full aspect-video max-h-[255px]';

  return (
    <motion.div
      data-testid="video-editor-workspace"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
      className="h-full w-full flex flex-col gap-3 p-3 sm:p-4 bg-[#FAFAFB] overflow-y-auto"
    >
      <input
        ref={importInputRef}
        type="file"
        accept="video/*,audio/*,image/*"
        className="sr-only"
        aria-label="Importar archivo multimedia"
        onChange={handleImportMedia}
      />

      {/* TOP 3-PANEL EDITOR WORKSPACE (Light / White Aesthetic) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-[340px]">
        {/* 1. LEFT: Rail + Import Media Panel */}
        <section
          aria-label="Importar medios"
          className="lg:col-span-4 flex rounded-[22px] border border-[#E5E7EB] bg-white overflow-hidden"
        >
          {/* Slim vertical tool rail */}
          <nav
            aria-label="Herramientas del editor"
            className="w-11 shrink-0 border-r border-[#F0F0F2] bg-[#FAFAFB] flex flex-col items-center py-3 gap-2"
          >
            {(
              [
                { id: 'media', label: 'Medios', icon: FolderOpen },
                { id: 'text', label: 'Texto', icon: TypeIcon },
                { id: 'shapes', label: 'Formas', icon: Shapes },
                { id: 'audio', label: 'Música', icon: Music },
                { id: 'transitions', label: 'Transiciones', icon: Sparkles },
                { id: 'filters', label: 'Filtros', icon: SlidersHorizontal },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = activeToolTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={label}
                  aria-label={label}
                  onClick={() => {
                    setActiveToolTab(id);
                    if (id === 'audio') setMediaCategory('sound');
                    if (id === 'media') setMediaCategory('all');
                    if (id === 'shapes') {
                      setShapeOverlay((prev) =>
                        prev === 'none' ? 'badge' : prev === 'badge' ? 'frame' : 'none',
                      );
                    }
                  }}
                  className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#18181B] text-white'
                      : 'text-[#71717A] hover:bg-[#EFEFF1] hover:text-[#18181B]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
          </nav>

          {/* Panel content */}
          <div className="flex-1 flex flex-col p-3.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[13.5px] font-semibold text-[#18181B] truncate">
                Import media
              </h2>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                aria-label="Subir otro archivo"
                className="inline-flex items-center gap-1 rounded-lg bg-[#F4F4F5] hover:bg-[#E4E4E7] px-2 py-1 text-[11.5px] font-medium text-[#18181B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                <span>Subir</span>
              </button>
            </div>

            {/* Category filter tabs */}
            <div className="mt-2.5 flex items-center gap-1 p-1 rounded-xl bg-[#F4F4F5]">
              {(
                [
                  { id: 'all', label: 'All Media' },
                  { id: 'video', label: 'Video' },
                  { id: 'image', label: 'Image' },
                  { id: 'sound', label: 'Sound' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMediaCategory(tab.id)}
                  className={`flex-1 px-1.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    mediaCategory === tab.id
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-[#71717A] hover:text-[#18181B]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Filter strip when Filters tool active */}
            {activeToolTab === 'filters' && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {VIDEO_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setActiveFilterId(f.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                      activeFilterId === f.id
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-white text-[#52525B] border-[#E5E7EB] hover:bg-[#F4F4F5]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {/* 2x2 Media Grid */}
            <div className="mt-3 grid grid-cols-2 gap-2.5 overflow-y-auto pr-0.5">
              {filteredAssets.map((asset) => (
                <motion.button
                  key={asset.id}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handleAddAssetToTimeline(asset)}
                  className="group flex flex-col text-left rounded-2xl border border-[#ECECEE] bg-[#FAFAFB] hover:bg-white hover:border-[#D4D4D8] p-2 transition-colors cursor-pointer"
                >
                  <div className="relative w-full h-16 rounded-xl overflow-hidden flex items-center justify-center bg-gradient-to-br from-[#F4F4F5] to-[#E4E4E7]">
                    {asset.kind === 'video' && asset.url ? (
                      <video
                        src={asset.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : asset.kind === 'sound' ? (
                      <div className="flex items-end gap-1 h-7">
                        {[45, 80, 55, 95, 65, 85, 50].map((h, i) => (
                          <span
                            key={i}
                            className="w-1 rounded-full bg-sky-500/80"
                            style={{ height: `${h}%` }}
                          />
                        ))}
                      </div>
                    ) : asset.kind === 'image' && asset.url ? (
                      <img
                        src={asset.url}
                        alt={asset.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Sparkles className="w-5 h-5 text-amber-500" />
                    )}

                    <span className="absolute right-1.5 bottom-1.5 w-5 h-5 rounded-full bg-white/90 text-[#18181B] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-xs">
                      <Plus className="w-3 h-3" />
                    </span>
                  </div>

                  <span className="mt-1.5 text-[11px] font-medium text-[#3F3F46] truncate w-full">
                    {asset.name}
                  </span>
                </motion.button>
              ))}
            </div>
          </div>
        </section>

        {/* 2. CENTER: Video Preview Stage */}
        <section
          ref={stageContainerRef}
          aria-label="Vista previa del video"
          className="lg:col-span-5 flex flex-col justify-between rounded-[22px] border border-[#E5E7EB] bg-white p-3.5 relative overflow-hidden"
        >
          <div className="flex-1 flex items-center justify-center relative min-h-[230px]">
            {/* Video Canvas Box */}
            <div
              className={`relative rounded-2xl overflow-hidden bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center transition-all duration-300 ${aspectFrameClass}`}
            >
              {trackVisibility.media ? (
                <video
                  ref={videoRef}
                  src={videoUrl}
                  playsInline
                  onLoadedMetadata={(e) => {
                    const vidDur = e.currentTarget.duration;
                    if (Number.isFinite(vidDur) && vidDur >= 2) {
                      const rounded = Math.round(vidDur);
                      setDuration(rounded);
                      setClips((prev) =>
                        prev.map((c) =>
                          c.id === 'clip-media-1' ? { ...c, end: rounded } : c,
                        ),
                      );
                    }
                  }}
                  style={{ filter: currentFilterCss }}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-1 text-neutral-400 text-xs">
                  <EyeOff className="w-5 h-5" />
                  <span>Pista de video oculta</span>
                </div>
              )}

              {/* Optional Shape Overlay */}
              {shapeOverlay === 'badge' && (
                <div className="absolute top-3 right-3 px-2.5 py-1 rounded-xl bg-white/90 text-[11px] font-semibold text-neutral-800 shadow-xs">
                  HD · Studio
                </div>
              )}
              {shapeOverlay === 'frame' && (
                <div className="pointer-events-none absolute inset-2.5 rounded-xl border-2 border-white/75" />
              )}

              {/* Live Text Overlay */}
              <AnimatePresence>
                {activeAtPlayhead.textClip && (
                  <motion.button
                    type="button"
                    key={activeAtPlayhead.textClip.id}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.18 }}
                    onClick={() => setSelectedClipId(activeAtPlayhead.textClip!.id)}
                    style={{
                      fontFamily: activeAtPlayhead.textClip.textStyle?.fontFamily,
                      fontSize: `${Math.min(
                        44,
                        Math.max(14, activeAtPlayhead.textClip.textStyle?.fontSize ?? 24),
                      )}px`,
                      fontWeight: activeAtPlayhead.textClip.textStyle?.fontWeight,
                      letterSpacing: `${activeAtPlayhead.textClip.textStyle?.letterSpacing ?? 0}px`,
                      lineHeight: activeAtPlayhead.textClip.textStyle?.lineHeight ?? 1.2,
                      opacity: (activeAtPlayhead.textClip.textStyle?.opacity ?? 100) / 100,
                      textAlign: activeAtPlayhead.textClip.textStyle?.align ?? 'left',
                      fontStyle: activeAtPlayhead.textClip.textStyle?.italic
                        ? 'italic'
                        : 'normal',
                      textDecoration: activeAtPlayhead.textClip.textStyle?.underline
                        ? 'underline'
                        : 'none',
                      color: activeAtPlayhead.textClip.textStyle?.color ?? '#10B981',
                      backgroundColor:
                        (activeAtPlayhead.textClip.textStyle?.borderOpacity ?? 0) > 0
                          ? `rgba(255,255,255,${
                              (activeAtPlayhead.textClip.textStyle?.borderOpacity ?? 80) /
                              100
                            })`
                          : 'transparent',
                      borderColor:
                        activeAtPlayhead.textClip.textStyle?.borderColor ?? '#E5E7EB',
                    }}
                    className={`absolute left-4 top-4 max-w-[82%] px-3 py-1.5 rounded-xl border backdrop-blur-xs cursor-pointer transition-shadow ${
                      selectedClipId === activeAtPlayhead.textClip.id
                        ? 'ring-2 ring-sky-500 shadow-sm'
                        : ''
                    }`}
                  >
                    {activeAtPlayhead.textClip.textContent}
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            {/* Right-edge Vertical Volume Control (matching reference) */}
            <div className="ml-2.5 flex flex-col items-center gap-2 rounded-2xl border border-[#ECECEE] bg-[#FAFAFB] py-2.5 px-1.5 shrink-0">
              <input
                type="range"
                min={0}
                max={100}
                value={isMuted ? 0 : volume}
                aria-label="Volumen"
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setVolume(val);
                  if (val > 0 && isMuted) setIsMuted(false);
                }}
                className="h-20 w-1.5 accent-[#18181B] cursor-pointer"
                style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
              />
              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
                className="p-1 rounded-lg text-[#52525B] hover:bg-white hover:text-[#18181B] transition-colors cursor-pointer"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Bottom Floating Playback & Aspect Bar */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {/* Aspect Ratio Selector */}
            <div className="flex items-center gap-1 rounded-xl border border-[#ECECEE] bg-[#FAFAFB] p-0.5">
              {(['16:9', '9:16', '1:1'] as const).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspectRatio(ratio)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium tabular-nums transition-colors cursor-pointer ${
                    aspectRatio === ratio
                      ? 'bg-white text-[#18181B] shadow-xs'
                      : 'text-[#71717A] hover:text-[#18181B]'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>

            {/* Playback Controls */}
            <div className="flex-1 min-w-[180px] flex items-center gap-2.5 rounded-xl border border-[#ECECEE] bg-[#FAFAFB] px-3 py-1.5">
              <button
                type="button"
                data-testid="editor-play-btn"
                onClick={() => setIsPlaying((prev) => !prev)}
                aria-label={isPlaying ? 'Pausar video' : 'Reproducir video'}
                className="w-7 h-7 rounded-full bg-[#18181B] text-white flex items-center justify-center hover:bg-[#27272A] transition-colors shrink-0 cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5 ml-0.5" />
                )}
              </button>

              <span className="text-[11.5px] font-medium text-[#52525B] tabular-nums whitespace-nowrap">
                {formatTimecode(currentTime)} / {formatTimecode(duration)}
              </span>

              <input
                type="range"
                min={0}
                max={duration}
                step={0.1}
                value={currentTime}
                aria-label="Posición de reproducción"
                onChange={(e) => seekTo(Number(e.target.value))}
                className="flex-1 h-1 accent-[#18181B] cursor-pointer"
              />
            </div>

            {/* Fullscreen / Expand Preview */}
            <button
              type="button"
              onClick={() => {
                if (document.fullscreenElement) {
                  void document.exitFullscreen();
                  setIsStageExpanded(false);
                } else if (stageContainerRef.current?.requestFullscreen) {
                  void stageContainerRef.current.requestFullscreen().catch(() => {});
                  setIsStageExpanded(true);
                }
              }}
              aria-label={isStageExpanded ? 'Salir de pantalla completa' : 'Expandir vista previa'}
              className="w-8 h-8 rounded-xl border border-[#ECECEE] bg-[#FAFAFB] hover:bg-white flex items-center justify-center text-[#52525B] hover:text-[#18181B] transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* 3. RIGHT: Text Setting Panel */}
        <section
          aria-label="Configuración de texto"
          className="lg:col-span-3 flex flex-col justify-between rounded-[22px] border border-[#E5E7EB] bg-white p-3.5"
        >
          <div>
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F0F0F2]">
              <h2 className="font-display text-[13.5px] font-semibold text-[#18181B]">
                Text Setting :
              </h2>
              <button
                type="button"
                onClick={handleAddTextClip}
                className="inline-flex items-center gap-1 rounded-lg bg-[#F4F4F5] hover:bg-[#E4E4E7] px-2 py-1 text-[11px] font-medium text-[#18181B] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                <span>Texto</span>
              </button>
            </div>

            {selectedTextClip ? (
              <div className="mt-3 space-y-2.5">
                {/* Text Content Input */}
                <div>
                  <label htmlFor="text-overlay-content" className="sr-only">
                    Contenido del texto
                  </label>
                  <input
                    id="text-overlay-content"
                    type="text"
                    value={selectedTextClip.textContent ?? ''}
                    onChange={(e) =>
                      setClips((prev) =>
                        updateTextClipContent(
                          prev,
                          selectedTextClip.id,
                          e.target.value,
                        ),
                      )
                    }
                    placeholder="Escribe el texto..."
                    className="w-full rounded-xl border border-[#E5E7EB] bg-[#FAFAFB] px-2.5 py-1.5 text-[12.5px] text-[#18181B] focus:outline-none focus:ring-2 focus:ring-neutral-900/15"
                  />
                </div>

                {/* Font, Size, Weight */}
                <div className="grid grid-cols-12 gap-1.5">
                  <select
                    aria-label="Tipografía"
                    value={activeStyle.fontFamily}
                    onChange={(e) =>
                      setClips((prev) =>
                        updateTextClipStyle(prev, selectedTextClip.id, {
                          fontFamily: e.target.value as TextStyle['fontFamily'],
                        }),
                      )
                    }
                    className="col-span-5 rounded-xl border border-[#E5E7EB] bg-[#FAFAFB] px-2 py-1.5 text-[11.5px] text-[#18181B] cursor-pointer"
                  >
                    <option value="Plus Jakarta Sans">Jakarta</option>
                    <option value="DM Sans">DM Sans</option>
                    <option value="Georgia">Serif</option>
                    <option value="monospace">Mono</option>
                  </select>

                  <input
                    type="number"
                    min={12}
                    max={64}
                    aria-label="Tamaño de texto"
                    value={activeStyle.fontSize}
                    onChange={(e) =>
                      setClips((prev) =>
                        updateTextClipStyle(prev, selectedTextClip.id, {
                          fontSize: Number(e.target.value) || 24,
                        }),
                      )
                    }
                    className="col-span-3 rounded-xl border border-[#E5E7EB] bg-[#FAFAFB] px-2 py-1.5 text-[11.5px] text-[#18181B] tabular-nums"
                  />

                  <select
                    aria-label="Grosor de texto"
                    value={activeStyle.fontWeight}
                    onChange={(e) =>
                      setClips((prev) =>
                        updateTextClipStyle(prev, selectedTextClip.id, {
                          fontWeight: e.target.value as TextStyle['fontWeight'],
                        }),
                      )
                    }
                    className="col-span-4 rounded-xl border border-[#E5E7EB] bg-[#FAFAFB] px-2 py-1.5 text-[11.5px] text-[#18181B] cursor-pointer"
                  >
                    <option value="400">Regular</option>
                    <option value="600">Medium</option>
                    <option value="700">Bold</option>
                    <option value="800">Black</option>
                  </select>
                </div>

                {/* Alignment & Style Icons */}
                <div className="flex items-center justify-between gap-1 rounded-xl border border-[#ECECEE] bg-[#FAFAFB] p-1">
                  {(
                    [
                      { val: 'left', icon: AlignLeft, label: 'Alinear izquierda' },
                      { val: 'center', icon: AlignCenter, label: 'Centrar' },
                      { val: 'right', icon: AlignRight, label: 'Alinear derecha' },
                    ] as const
                  ).map(({ val, icon: Icon, label }) => (
                    <button
                      key={val}
                      type="button"
                      aria-label={label}
                      onClick={() =>
                        setClips((prev) =>
                          updateTextClipStyle(prev, selectedTextClip.id, {
                            align: val,
                          }),
                        )
                      }
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        activeStyle.align === val
                          ? 'bg-white text-[#18181B] shadow-xs'
                          : 'text-[#71717A] hover:text-[#18181B]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  ))}

                  <span className="w-px h-4 bg-[#E5E7EB]" aria-hidden="true" />

                  <button
                    type="button"
                    aria-label="Cursiva"
                    onClick={() =>
                      setClips((prev) =>
                        updateTextClipStyle(prev, selectedTextClip.id, {
                          italic: !activeStyle.italic,
                        }),
                      )
                    }
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      activeStyle.italic
                        ? 'bg-white text-[#18181B] shadow-xs'
                        : 'text-[#71717A] hover:text-[#18181B]'
                    }`}
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    aria-label="Subrayado"
                    onClick={() =>
                      setClips((prev) =>
                        updateTextClipStyle(prev, selectedTextClip.id, {
                          underline: !activeStyle.underline,
                        }),
                      )
                    }
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      activeStyle.underline
                        ? 'bg-white text-[#18181B] shadow-xs'
                        : 'text-[#71717A] hover:text-[#18181B]'
                    }`}
                  >
                    <Underline className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Color Picker Row */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#ECECEE] bg-[#FAFAFB] px-2.5 py-2">
                  <span className="text-[11.5px] font-medium text-[#71717A]">
                    Color
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Color del texto"
                      value={activeStyle.color}
                      onChange={(e) =>
                        setClips((prev) =>
                          updateTextClipStyle(prev, selectedTextClip.id, {
                            color: e.target.value,
                          }),
                        )
                      }
                      className="w-6 h-6 rounded-md border border-[#E5E7EB] cursor-pointer bg-transparent p-0"
                    />
                    <span className="text-[11.5px] font-mono text-[#3F3F46] uppercase">
                      {activeStyle.color}
                    </span>
                  </div>
                  <span className="text-[11.5px] text-[#71717A] tabular-nums">
                    {activeStyle.opacity}%
                  </span>
                </div>

                {/* Border / Backdrop Row */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#ECECEE] bg-[#FAFAFB] px-2.5 py-2">
                  <span className="text-[11.5px] font-medium text-[#71717A]">
                    Border
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Color del borde"
                      value={activeStyle.borderColor}
                      onChange={(e) =>
                        setClips((prev) =>
                          updateTextClipStyle(prev, selectedTextClip.id, {
                            borderColor: e.target.value,
                          }),
                        )
                      }
                      className="w-6 h-6 rounded-md border border-[#E5E7EB] cursor-pointer bg-transparent p-0"
                    />
                    <span className="text-[11.5px] font-mono text-[#3F3F46] uppercase">
                      {activeStyle.borderColor}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setClips((prev) =>
                        updateTextClipStyle(prev, selectedTextClip.id, {
                          borderOpacity: activeStyle.borderOpacity > 0 ? 0 : 85,
                        }),
                      )
                    }
                    className="text-[11.5px] text-[#52525B] hover:text-[#18181B] tabular-nums cursor-pointer"
                  >
                    {activeStyle.borderOpacity}%
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-6 text-center text-xs text-[#71717A]">
                Selecciona o agrega un clip de texto en la línea de tiempo.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* BOTTOM MULTI-TRACK TIMELINE (Light / White Aesthetic) */}
      <section
        aria-label="Línea de tiempo"
        className="flex-1 min-h-[245px] flex flex-col rounded-[22px] border border-[#E5E7EB] bg-white p-3.5 overflow-hidden"
      >
        {/* Timeline Controls + Time Ruler */}
        <div className="flex items-center gap-3 pb-2.5 border-b border-[#F0F0F2]">
          {/* Speed, Split, Delete */}
          <div className="w-40 sm:w-48 shrink-0 flex items-center justify-between gap-1.5">
            <select
              aria-label="Velocidad de reproducción"
              value={playbackSpeed}
              onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
              className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFB] px-2 py-1 text-[11.5px] font-medium text-[#18181B] tabular-nums cursor-pointer"
            >
              <option value={0.5}>Speed 0.5X</option>
              <option value={1}>Speed 1.0X</option>
              <option value={1.5}>Speed 1.5X</option>
              <option value={2}>Speed 2.0X</option>
            </select>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleSplitSelected}
                title="Dividir clip en el cabezal"
                aria-label="Dividir clip"
                className="p-1.5 rounded-lg text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#18181B] transition-colors cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDeleteSelected}
                title="Eliminar clip seleccionado"
                aria-label="Eliminar clip seleccionado"
                className="p-1.5 rounded-lg text-[#52525B] hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Clickable Time Ruler */}
          <div
            onClick={handleTimelineRulerClick}
            role="slider"
            tabIndex={0}
            aria-label="Regla de tiempo"
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={Math.round(currentTime)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') seekTo(currentTime + 1);
              if (e.key === 'ArrowLeft') seekTo(currentTime - 1);
            }}
            className="relative flex-1 h-6 flex items-center justify-between px-1 text-[10.5px] text-[#8E8E93] tabular-nums cursor-pointer select-none"
          >
            {rulerMarkers.map((mark) => (
              <span key={mark}>{formatTimecode(mark)}</span>
            ))}
          </div>
        </div>

        {/* 3 Tracks + Orange Playhead */}
        <div className="mt-3">
          <div className="relative space-y-2.5">
            {/* Playhead overlay aligned to track lanes */}
            <div className="pointer-events-none absolute inset-y-0 left-[172px] sm:left-[204px] right-0 z-20">
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#F97316] transition-[left] duration-75"
                style={{ left: `${playheadPercent}%` }}
              >
                <span className="absolute -top-2 -left-[5px] w-3 h-4 rounded-md bg-[#F97316] shadow-xs" />
              </div>
            </div>

          {(
            [
              {
                key: 'media' as const,
                title: 'MEDIA 1',
                icon: Film,
              },
              {
                key: 'audio' as const,
                title: 'AUDIO 1',
                icon: Music,
              },
              {
                key: 'text' as const,
                title: 'TEXT 1',
                icon: TypeIcon,
              },
            ] as const
          ).map((track) => {
            const trackClips = clips.filter((c) => c.track === track.key);
            const isVisible = trackVisibility[track.key];
            const isLocked = trackLocks[track.key];

            return (
              <div key={track.key} className="flex items-center gap-3 h-12">
                {/* Track Header */}
                <div className="w-40 sm:w-48 shrink-0 h-full rounded-xl border border-[#ECECEE] bg-[#FAFAFB] px-3 flex items-center justify-between">
                  <span className="text-[11px] font-semibold tracking-wide text-[#52525B]">
                    {track.title}
                  </span>

                  <div className="flex items-center gap-1 text-[#71717A]">
                    <button
                      type="button"
                      onClick={() =>
                        setTrackVisibility((prev) => ({
                          ...prev,
                          [track.key]: !prev[track.key],
                        }))
                      }
                      aria-label={
                        isVisible
                          ? `Ocultar ${track.title}`
                          : `Mostrar ${track.title}`
                      }
                      className="p-1 rounded-md hover:bg-white hover:text-[#18181B] transition-colors cursor-pointer"
                    >
                      {isVisible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-neutral-400" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setTrackLocks((prev) => ({
                          ...prev,
                          [track.key]: !prev[track.key],
                        }))
                      }
                      aria-label={
                        isLocked
                          ? `Desbloquear ${track.title}`
                          : `Bloquear ${track.title}`
                      }
                      className="p-1 rounded-md hover:bg-white hover:text-[#18181B] transition-colors cursor-pointer"
                    >
                      {isLocked ? (
                        <Lock className="w-3.5 h-3.5 text-amber-600" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Track Lane */}
                <div
                  ref={track.key === 'media' ? timelineLaneRef : undefined}
                  onClick={handleTimelineRulerClick}
                  className={`relative flex-1 h-full rounded-xl border border-[#F0F0F2] bg-[#FAFAFB] overflow-hidden cursor-pointer ${
                    !isVisible ? 'opacity-45' : ''
                  }`}
                >
                  {trackClips.map((clip) => {
                    const leftPct = (clip.start / duration) * 100;
                    const widthPct = Math.max(
                      8,
                      ((clip.end - clip.start) / duration) * 100,
                    );
                    const isSelected = selectedClipId === clip.id;

                    if (track.key === 'media') {
                      return (
                        <button
                          key={clip.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedClipId(clip.id);
                          }}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          className={`absolute top-1 bottom-1 rounded-xl bg-violet-500 text-white px-2.5 flex items-center justify-between gap-2 overflow-hidden transition-shadow cursor-pointer ${
                            isSelected ? 'ring-2 ring-neutral-900 shadow-sm' : ''
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="w-6 h-6 rounded-md bg-white/20 flex items-center justify-center shrink-0">
                              <Film className="w-3.5 h-3.5" />
                            </span>
                            <span className="text-[11.5px] font-medium truncate">
                              {clip.label}
                            </span>
                          </span>
                        </button>
                      );
                    }

                    if (track.key === 'audio') {
                      return (
                        <button
                          key={clip.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedClipId(clip.id);
                          }}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          className={`absolute top-1 bottom-1 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 px-2.5 flex items-center justify-between gap-2 overflow-hidden transition-shadow cursor-pointer ${
                            isSelected ? 'ring-2 ring-sky-500 shadow-xs' : ''
                          }`}
                        >
                          <div className="flex items-center gap-0.5 h-5 overflow-hidden flex-1">
                            {WAVEFORM_BARS.map((bar, idx) => (
                              <span
                                key={idx}
                                className="w-1 shrink-0 rounded-full bg-sky-500/80"
                                style={{ height: `${bar}%` }}
                              />
                            ))}
                          </div>
                          <span className="text-[10.5px] font-medium truncate max-w-[96px] shrink-0">
                            {clip.label}
                          </span>
                          <Music className="w-3 h-3 shrink-0 text-sky-600" />
                        </button>
                      );
                    }

                    return (
                      <button
                        key={clip.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedClipId(clip.id);
                          setActiveToolTab('text');
                        }}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        className={`absolute top-1 bottom-1 rounded-xl bg-sky-500 text-white px-2.5 flex items-center justify-between gap-2 overflow-hidden transition-shadow cursor-pointer ${
                          isSelected ? 'ring-2 ring-neutral-900 shadow-sm' : ''
                        }`}
                      >
                        <span className="text-[11.5px] font-medium truncate">
                          {clip.label}
                        </span>
                        <span className="w-5 h-5 rounded-md bg-white/25 flex items-center justify-center text-[10px] font-bold shrink-0">
                          T
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          </div>
        </div>
      </section>
    </motion.div>
  );
}
