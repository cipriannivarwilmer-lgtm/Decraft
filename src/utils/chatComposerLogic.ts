export type ChatModelId =
  | 'montage-2.5'
  | 'montage-fast'
  | 'craft-vision'
  | 'agente-pro';

export type ComposerToolId = 'ai-edit' | 'quick-clean' | 'select-focus';

export type AttachmentKind = 'image' | 'pdf' | 'video' | 'file';

export type ModelThinkingPreset = 'LOW' | 'MEDIUM' | 'HIGH';

export interface ChatAttachment {
  id: string;
  name: string;
  kind: AttachmentKind;
  mimeType: string;
  sizeBytes: number;
  previewUrl?: string;
  dataBase64?: string;
}

export interface ChatModelOption {
  id: ChatModelId;
  label: string;
  badge: string;
  description: string;
  apiModel: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
  thinkingPreset: ModelThinkingPreset;
  accentColor: string;
}

export interface ComposerToolOption {
  id: ComposerToolId;
  label: string;
  hint: string;
  modeMapping: 'Automático' | 'Rápido' | 'Creativo' | 'Detallado';
}

export const CHAT_MODELS: ChatModelOption[] = [
  {
    id: 'montage-2.5',
    label: 'Montage 2.5',
    badge: 'Estudio',
    description: 'Equilibrio ideal para editar video, ritmo y subtítulos.',
    apiModel: 'gemini-4-hydrogen',
    thinkingPreset: 'MEDIUM',
    accentColor: '#18181B',
  },
  {
    id: 'montage-fast',
    label: 'Montage Fast',
    badge: 'Rápido',
    description: 'Respuestas instantáneas para ajustes breves.',
    apiModel: 'gemini-3.1-flash-lite',
    thinkingPreset: 'LOW',
    accentColor: '#2563EB',
  },
  {
    id: 'craft-vision',
    label: 'Craft Vision',
    badge: 'Visual',
    description: 'Analiza fotos, referencias y miniaturas con detalle.',
    apiModel: 'gemini-4-hydrogen',
    thinkingPreset: 'HIGH',
    accentColor: '#0EA5E9',
  },
  {
    id: 'agente-pro',
    label: 'Agente Pro',
    badge: 'Pro',
    description: 'Planifica flujos completos de edición paso a paso.',
    apiModel: 'gemini-4-hydrogen',
    thinkingPreset: 'HIGH',
    accentColor: '#111215',
  },
];

export const COMPOSER_TOOLS: ComposerToolOption[] = [
  {
    id: 'ai-edit',
    label: 'Edición IA',
    hint: 'Sugerencias automáticas inteligentes',
    modeMapping: 'Automático',
  },
  {
    id: 'quick-clean',
    label: 'Corte rápido',
    hint: 'Ajustes directos en pocos pasos',
    modeMapping: 'Rápido',
  },
  {
    id: 'select-focus',
    label: 'Selección visual',
    hint: 'Enfoque preciso en escena y elementos',
    modeMapping: 'Detallado',
  },
];

export const DEFAULT_CHAT_MODEL_ID: ChatModelId = 'montage-2.5';

export function getChatModelById(modelId?: string): ChatModelOption {
  return CHAT_MODELS.find((m) => m.id === modelId) ?? CHAT_MODELS[0]!;
}

export function classifyAttachmentKind(
  fileName: string,
  mimeType: string,
): AttachmentKind {
  const mime = mimeType.toLowerCase();
  const name = fileName.toLowerCase();

  if (
    mime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(name)
  ) {
    return 'image';
  }
  if (mime === 'application/pdf' || name.endsWith('.pdf')) {
    return 'pdf';
  }
  if (
    mime.startsWith('video/') ||
    /\.(mp4|mov|webm|mkv|avi)$/i.test(name)
  ) {
    return 'video';
  }
  return 'file';
}

export function formatAttachmentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function buildAttachmentPromptSummary(
  attachments: Pick<ChatAttachment, 'name' | 'kind'>[],
): string {
  if (attachments.length === 0) return '';
  return attachments
    .map((item) => {
      const label =
        item.kind === 'image'
          ? 'Imagen'
          : item.kind === 'pdf'
            ? 'Documento PDF'
            : item.kind === 'video'
              ? 'Video'
              : 'Archivo';
      return `[${label} adjunto: ${item.name}]`;
    })
    .join(' ');
}
