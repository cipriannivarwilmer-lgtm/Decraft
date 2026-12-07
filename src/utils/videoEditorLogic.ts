export type MediaCategory = 'all' | 'video' | 'image' | 'sound';

export type TimelineTrackKind = 'media' | 'audio' | 'text';

export type AspectRatioOption = '16:9' | '9:16' | '1:1';

export type EditorToolTab =
  | 'media'
  | 'text'
  | 'shapes'
  | 'audio'
  | 'transitions'
  | 'filters';

export interface TextStyle {
  fontFamily: 'Plus Jakarta Sans' | 'DM Sans' | 'Georgia' | 'monospace';
  fontSize: number;
  fontWeight: '400' | '600' | '700' | '800';
  letterSpacing: number;
  lineHeight: number;
  opacity: number;
  align: 'left' | 'center' | 'right';
  italic: boolean;
  underline: boolean;
  color: string;
  borderColor: string;
  borderOpacity: number;
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: 'video' | 'image' | 'sound';
  url?: string;
  duration: number;
  accentColor: string;
  synthPreset?: 'ambient' | 'lofi' | 'spark';
}

export interface TimelineClip {
  id: string;
  track: TimelineTrackKind;
  label: string;
  start: number;
  end: number;
  mediaId?: string;
  textContent?: string;
  textStyle?: TextStyle;
  synthPreset?: 'ambient' | 'lofi' | 'spark';
  audioUrl?: string;
}

export interface TrackToggleState {
  media: boolean;
  audio: boolean;
  text: boolean;
}

export const DEFAULT_TEXT_STYLE: TextStyle = {
  fontFamily: 'Plus Jakarta Sans',
  fontSize: 28,
  fontWeight: '700',
  letterSpacing: 0,
  lineHeight: 1.25,
  opacity: 100,
  align: 'left',
  italic: false,
  underline: false,
  color: '#10B981',
  borderColor: '#FFFFFF',
  borderOpacity: 85,
};

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function filterMediaAssets(
  assets: MediaAsset[],
  category: MediaCategory,
): MediaAsset[] {
  if (category === 'all') return assets;
  return assets.filter((asset) => asset.kind === category);
}

export function createInitialVideoWorkspace(
  videoName: string,
  videoUrl: string,
  rawDuration: number,
): {
  duration: number;
  assets: MediaAsset[];
  clips: TimelineClip[];
  selectedClipId: string;
} {
  const duration = Math.max(12, Math.min(180, Math.round(rawDuration || 30)));
  const firstSplit = Math.max(6, Math.round(duration * 0.55));

  const mainVideoAsset: MediaAsset = {
    id: 'asset-main-video',
    name: videoName,
    kind: 'video',
    url: videoUrl,
    duration,
    accentColor: '#8B5CF6',
  };

  const sound1: MediaAsset = {
    id: 'asset-sound-ambient',
    name: 'Música-Suave.mp3',
    kind: 'sound',
    duration: firstSplit,
    accentColor: '#0EA5E9',
    synthPreset: 'ambient',
  };

  const sound2: MediaAsset = {
    id: 'asset-sound-intro',
    name: 'Ritmo-Intro.mp3',
    kind: 'sound',
    duration: Math.max(4, duration - firstSplit - 1),
    accentColor: '#0284C7',
    synthPreset: 'lofi',
  };

  const overlayImage: MediaAsset = {
    id: 'asset-image-frame',
    name: 'Destello.png',
    kind: 'image',
    duration: 5,
    accentColor: '#F59E0B',
  };

  const clips: TimelineClip[] = [
    {
      id: 'clip-media-1',
      track: 'media',
      label: videoName,
      start: 0,
      end: duration,
      mediaId: mainVideoAsset.id,
    },
    {
      id: 'clip-audio-1',
      track: 'audio',
      label: sound1.name,
      start: 0,
      end: firstSplit,
      mediaId: sound1.id,
      synthPreset: 'ambient',
    },
    {
      id: 'clip-audio-2',
      track: 'audio',
      label: sound2.name,
      start: Math.min(duration - 2, firstSplit + 1),
      end: duration,
      mediaId: sound2.id,
      synthPreset: 'lofi',
    },
    {
      id: 'clip-text-1',
      track: 'text',
      label: 'Título del Video',
      start: 0,
      end: Math.max(5, Math.round(duration * 0.42)),
      textContent: 'Título del Video',
      textStyle: { ...DEFAULT_TEXT_STYLE },
    },
    {
      id: 'clip-text-2',
      track: 'text',
      label: 'Escena Final',
      start: Math.max(6, Math.round(duration * 0.65)),
      end: duration,
      textContent: 'Escena Final',
      textStyle: {
        ...DEFAULT_TEXT_STYLE,
        color: '#2563EB',
        align: 'center',
      },
    },
  ];

  return {
    duration,
    assets: [mainVideoAsset, sound1, sound2, overlayImage],
    clips,
    selectedClipId: 'clip-text-1',
  };
}

export function splitClipAtTime(
  clips: TimelineClip[],
  clipId: string,
  time: number,
  lockedTracks: TrackToggleState,
): TimelineClip[] {
  const target = clips.find((c) => c.id === clipId);
  if (!target || lockedTracks[target.track]) {
    return clips;
  }

  const minSegment = 0.5;
  if (time <= target.start + minSegment || time >= target.end - minSegment) {
    return clips;
  }

  const splitPoint = Number(time.toFixed(2));
  const leftPart: TimelineClip = {
    ...target,
    end: splitPoint,
  };
  const rightPart: TimelineClip = {
    ...target,
    id: `${target.id}-split-${Date.now()}`,
    label: `${target.label} (2)`,
    start: splitPoint,
  };

  return clips.flatMap((c) => (c.id === clipId ? [leftPart, rightPart] : [c]));
}

export function deleteClipById(
  clips: TimelineClip[],
  clipId: string,
  lockedTracks: TrackToggleState,
): TimelineClip[] {
  const target = clips.find((c) => c.id === clipId);
  if (!target || lockedTracks[target.track]) {
    return clips;
  }
  return clips.filter((c) => c.id !== clipId);
}

export function updateTextClipStyle(
  clips: TimelineClip[],
  clipId: string,
  patch: Partial<TextStyle>,
): TimelineClip[] {
  return clips.map((clip) => {
    if (clip.id !== clipId || clip.track !== 'text') return clip;
    return {
      ...clip,
      textStyle: {
        ...(clip.textStyle ?? DEFAULT_TEXT_STYLE),
        ...patch,
      },
    };
  });
}

export function updateTextClipContent(
  clips: TimelineClip[],
  clipId: string,
  textContent: string,
): TimelineClip[] {
  return clips.map((clip) => {
    if (clip.id !== clipId || clip.track !== 'text') return clip;
    return {
      ...clip,
      textContent,
      label: textContent.trim() || 'Texto vacío',
    };
  });
}

export function getActiveClipsAtTime(
  clips: TimelineClip[],
  time: number,
  visibility: TrackToggleState,
): {
  mediaClip: TimelineClip | null;
  audioClip: TimelineClip | null;
  textClip: TimelineClip | null;
} {
  const inRange = (c: TimelineClip) => time >= c.start && time <= c.end;

  const mediaClip = visibility.media
    ? clips.find((c) => c.track === 'media' && inRange(c)) ?? null
    : null;
  const audioClip = visibility.audio
    ? clips.find((c) => c.track === 'audio' && inRange(c)) ?? null
    : null;
  const textClip = visibility.text
    ? clips.find((c) => c.track === 'text' && inRange(c)) ?? null
    : null;

  return { mediaClip, audioClip, textClip };
}
