import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUp,
  Check,
  CircleDashed,
  FileText,
  Film,
  ImagePlus,
  Type as TypeIcon,
  Upload,
  WandSparkles,
  X,
} from 'lucide-react';
import {
  CHAT_MODELS,
  classifyAttachmentKind,
  COMPOSER_TOOLS,
  getChatModelById,
  type ChatAttachment,
  type ChatModelId,
  type ComposerToolId,
} from '../utils/chatComposerLogic';
import type { ChatMode } from '../utils/workspaceLogic';

interface ChatComposerCardProps {
  draft: string;
  attachments: ChatAttachment[];
  selectedModel: ChatModelId;
  activeTool: ComposerToolId;
  hasVideo: boolean;
  isWorking: boolean;
  isListening: boolean;
  onChangeDraft: (next: string) => void;
  onAddAttachments: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  onSelectModel: (modelId: ChatModelId) => void;
  onSelectTool: (toolId: ComposerToolId, mappedMode: ChatMode) => void;
  onToggleVoice: () => void;
  onSubmit: () => void;
  onQuickUploadVideo: () => void;
  onQuickAddText?: () => void;
  variant?: 'sidebar' | 'home';
  menuPlacement?: 'up' | 'down';
  inputTestId?: string;
  layoutIdNamespace?: string;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

function FilePlusGlyph() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5.5 4.25V7.75M3.75 6H7.25"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        d="M9.75 3.75H13.1C13.5 3.75 13.88 3.91 14.16 4.19L15.81 5.84C16.09 6.12 16.25 6.5 16.25 6.9V14.75C16.25 15.85 15.35 16.75 14.25 16.75H6.25C5.15 16.75 4.25 15.85 4.25 14.75V10.5"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SelectionBoxGlyph() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 3H3.75C3.06 3 2.5 3.56 2.5 4.25V5.5M10.5 3H12.75C13.44 3 14 3.56 14 4.25V6.5M2.5 8.5V10.75M2.5 13.25V13.75C2.5 14.44 3.06 15 3.75 15H6"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <path
        d="M9.6 9.3L15.3 11.75L12.7 12.65L11.75 15.3L9.6 9.3Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
        fill="white"
      />
    </svg>
  );
}

function ModelRosetteGlyph({ spinning }: { spinning: boolean }) {
  return (
    <motion.svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      animate={{ rotate: spinning ? 180 : 0 }}
      transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
      className="shrink-0 text-[#18181B]"
    >
      <circle
        cx="12"
        cy="12"
        r="3.2"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="M12 3.2C14.8 3.2 16.4 5.2 16.4 7.3C16.4 9.2 14.9 10.6 12.6 11.2M20.3 9.4C21.1 12.1 19.6 14.3 17.6 15C15.7 15.6 13.9 14.6 12.7 12.6M16.9 19.3C14.5 20.9 11.9 20.2 10.6 18.5C9.4 16.9 9.8 14.8 11.4 13.1M7.1 19.3C4.8 17.6 4.6 14.9 5.8 13.1C6.9 11.5 9 11.2 11.1 12.1M3.7 9.4C4.6 6.7 7.1 5.6 9.2 6.3C11 6.9 12 8.7 11.8 11"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="round"
      />
    </motion.svg>
  );
}

function WaveformBars({ active }: { active: boolean }) {
  const heights = [6, 11, 14, 9, 6];
  return (
    <span className="inline-flex items-center justify-center gap-[2px] h-4" aria-hidden="true">
      {heights.map((h, i) => (
        <motion.span
          key={i}
          animate={
            active
              ? {
                  scaleY: [0.55, 1.35, 0.7, 1.2, 0.55],
                }
              : { scaleY: 1 }
          }
          transition={
            active
              ? {
                  duration: 0.75,
                  repeat: Infinity,
                  delay: i * 0.09,
                  ease: 'easeInOut',
                }
              : { duration: 0.2 }
          }
          style={{ height: h }}
          className="w-[1.8px] rounded-full bg-current origin-center"
        />
      ))}
    </span>
  );
}

function AttachmentThumb({ item }: { item: ChatAttachment }) {
  if (item.kind === 'image') {
    if (item.previewUrl) {
      return (
        <img
          src={item.previewUrl}
          alt={item.name}
          className="w-5 h-5 rounded-[6px] object-cover shrink-0 bg-[#E0F2FE] ring-1 ring-black/10"
        />
      );
    }
    return <span className="w-5 h-5 rounded-[6px] bg-[#7CC4FA] shrink-0" />;
  }

  if (item.kind === 'pdf') {
    return (
      <span className="w-5 h-5 rounded-[6px] bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] flex items-center justify-center shrink-0">
        <FileText className="w-3 h-3" />
      </span>
    );
  }

  if (item.kind === 'video') {
    return (
      <span className="w-5 h-5 rounded-[6px] bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] flex items-center justify-center shrink-0">
        <Film className="w-3 h-3" />
      </span>
    );
  }

  return (
    <span className="w-5 h-5 rounded-[6px] bg-[#F4F4F5] border border-[#E4E4E7] text-[#52525B] flex items-center justify-center shrink-0">
      <FileText className="w-3 h-3" />
    </span>
  );
}

export function ChatComposerCard({
  draft,
  attachments,
  selectedModel,
  activeTool,
  hasVideo,
  isWorking,
  isListening,
  onChangeDraft,
  onAddAttachments,
  onRemoveAttachment,
  onSelectModel,
  onSelectTool,
  onToggleVoice,
  onSubmit,
  onQuickUploadVideo,
  onQuickAddText,
  variant = 'sidebar',
  menuPlacement = 'up',
  inputTestId,
  layoutIdNamespace = 'sidebar',
}: ChatComposerCardProps) {
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);

  const currentModel = getChatModelById(selectedModel);
  const canSend = (draft.trim().length > 0 || attachments.length > 0) && !isWorking;

  useEffect(() => {
    if (!modelMenuOpen && !plusMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
        setPlusMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModelMenuOpen(false);
        setPlusMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [modelMenuOpen, plusMenuOpen]);

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChangeDraft(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
  };

  const handleAttachInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onAddAttachments(e.target.files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddAttachments(e.dataTransfer.files);
    }
  };

  const handleRightActionClick = () => {
    if (canSend) {
      onSubmit();
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    } else if (!isWorking) {
      onToggleVoice();
    }
  };

  const isHome = variant === 'home';
  const menuVerticalClass = menuPlacement === 'down' ? 'top-11' : 'bottom-11';
  const menuAnimY = menuPlacement === 'down' ? -6 : 6;

  return (
    <div
      ref={rootRef}
      className={isHome ? 'w-full' : 'px-3 pb-3 pt-1 bg-white shrink-0'}
    >
      <input
        ref={attachInputRef}
        data-testid={
          isHome ? 'studio-home-attachment-input' : 'chat-attachment-input'
        }
        type="file"
        multiple
        accept="image/*,application/pdf,.doc,.docx,.txt,video/*"
        className="sr-only"
        aria-label="Subir foto o archivo al chat"
        onChange={handleAttachInputChange}
      />

      {/* Outer Soft Rounded Tray */}
      <motion.div
        layout
        transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`relative rounded-[26px] border p-1.5 transition-colors duration-200 ${
          isDragOver
            ? 'border-[#60A5FA] bg-[#EFF6FF]/75 shadow-[0_12px_30px_-14px_rgba(37,99,235,0.28)]'
            : isHome
              ? 'border-[#E6E6EB] bg-[#F7F7F8] shadow-[0_16px_42px_-18px_rgba(15,23,42,0.1)]'
              : 'border-[#E6E6EB] bg-[#F7F7F8] shadow-[0_8px_24px_-14px_rgba(15,23,42,0.08)]'
        }`}
      >
        {/* Top Attachment Chips Row (Animated when photos or files are attached) */}
        <AnimatePresence initial={false}>
          {attachments.length > 0 && (
            <motion.div
              data-testid="chat-attachments-tray"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
              className="overflow-hidden"
            >
              <div className="flex flex-wrap items-center gap-1.5 px-1.5 pt-1 pb-2">
                <AnimatePresence initial={false}>
                  {attachments.map((item) => (
                    <motion.div
                      key={item.id}
                      layout
                      data-testid={`chat-attachment-chip-${classifyAttachmentKind(item.name, item.mimeType)}`}
                      initial={{ opacity: 0, scale: 0.86, y: -4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.84, y: -4 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      className="inline-flex items-center gap-1.5 h-8 pl-2 pr-1.5 rounded-xl bg-white border border-[#E5E5EA] shadow-[0_1px_3px_rgba(0,0,0,0.04)] max-w-full"
                    >
                      <AttachmentThumb item={item} />
                      <span className="text-[12.5px] font-medium text-[#18181B] max-w-[116px] truncate">
                        {item.name}
                      </span>
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.12 }}
                        whileTap={{ scale: 0.88 }}
                        onClick={() => onRemoveAttachment(item.id)}
                        aria-label={`Quitar ${item.name}`}
                        className="w-4 h-4 rounded-full flex items-center justify-center text-[#71717A] hover:text-[#18181B] hover:bg-[#F4F4F5] transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </motion.button>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Inner Pure White Prompt Box */}
        <div className="relative rounded-[20px] border border-[#EAEAEF] bg-white px-3.5 pt-3 pb-2.5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
          <label
            htmlFor={isHome ? 'studio-home-composer-input' : 'chat-composer-input'}
            className="sr-only"
          >
            {isHome ? 'Pide cualquier edición o sube tu video' : 'Solicita cambios'}
          </label>
          <textarea
            id={isHome ? 'studio-home-composer-input' : 'chat-composer-input'}
            data-testid={inputTestId}
            ref={textareaRef}
            rows={2}
            value={draft}
            onChange={handleTextareaChange}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (canSend) {
                  onSubmit();
                  if (textareaRef.current) {
                    textareaRef.current.style.height = 'auto';
                  }
                }
              }
            }}
            placeholder={
              isHome
                ? 'Pide cualquier edición o sube una foto, archivo o video...'
                : hasVideo
                  ? 'Pide cambios o adjunta archivos...'
                  : 'Solicita cambios o sube una foto...'
            }
            className={`w-full resize-none bg-transparent leading-snug text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none ${
              isHome ? 'text-[15px] min-h-[54px]' : 'text-[14.5px] min-h-[42px]'
            }`}
          />

          {/* Bottom Controls Bar matching Reference */}
          <div className="mt-2 flex items-center justify-between gap-1.5">
            {/* Left Group: Add File/Photo + 3-Tool Segmented Capsule + Model Selector Pill */}
            <div className="flex items-center gap-1.5 min-w-0">
              {/* 1. File-Plus Upload Button */}
              <div className="relative shrink-0">
                <motion.button
                  type="button"
                  data-testid="composer-attach-menu-btn"
                  onClick={() => {
                    setPlusMenuOpen((prev) => !prev);
                    setModelMenuOpen(false);
                  }}
                  whileHover={{ scale: 1.06, y: -0.5 }}
                  whileTap={{ scale: 0.92 }}
                  aria-label="Adjuntar archivo o foto"
                  aria-expanded={plusMenuOpen}
                  title="Adjuntar archivo o foto"
                  className={`w-[34px] h-[34px] rounded-[11px] border flex items-center justify-center transition-colors cursor-pointer ${
                    plusMenuOpen
                      ? 'border-[#18181B] bg-[#18181B] text-white'
                      : 'border-[#E5E7EB] bg-white hover:bg-[#F7F7F9] text-[#27272A] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                  }`}
                >
                  <FilePlusGlyph />
                </motion.button>

                <AnimatePresence>
                  {plusMenuOpen && (
                    <motion.div
                      data-testid="composer-attach-menu"
                      initial={{ opacity: 0, y: menuAnimY, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: menuAnimY, scale: 0.95 }}
                      transition={{ duration: 0.17, ease: EASE_OUT_EXPO }}
                      className={`absolute left-0 ${menuVerticalClass} z-30 w-52 rounded-2xl border border-[#E5E7EB] bg-white p-1.5 shadow-[0_20px_48px_-14px_rgba(15,23,42,0.18)]`}
                    >
                      <motion.button
                        type="button"
                        data-testid="composer-attach-files-btn"
                        whileHover={{ x: 2 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => {
                          setPlusMenuOpen(false);
                          attachInputRef.current?.click();
                        }}
                        className="w-full flex items-center gap-2.5 text-left px-2.5 py-2 rounded-xl text-[13px] font-medium text-[#18181B] hover:bg-[#F4F4F5] transition-colors cursor-pointer"
                      >
                        <ImagePlus className="w-4 h-4 text-[#2563EB] shrink-0" />
                        <span>Subir foto o archivo</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        data-testid="composer-import-video-btn"
                        whileHover={{ x: 2 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => {
                          setPlusMenuOpen(false);
                          onQuickUploadVideo();
                        }}
                        className="w-full flex items-center gap-2.5 text-left px-2.5 py-2 rounded-xl text-[13px] text-[#3F3F46] hover:bg-[#F4F4F5] hover:text-[#18181B] transition-colors cursor-pointer"
                      >
                        <Upload className="w-4 h-4 text-[#52525B] shrink-0" />
                        <span>Importar video al editor</span>
                      </motion.button>

                      {hasVideo && onQuickAddText && (
                        <motion.button
                          type="button"
                          whileHover={{ x: 2 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => {
                            setPlusMenuOpen(false);
                            onQuickAddText();
                          }}
                          className="w-full flex items-center gap-2.5 text-left px-2.5 py-2 rounded-xl text-[13px] text-[#3F3F46] hover:bg-[#F4F4F5] hover:text-[#18181B] transition-colors cursor-pointer"
                        >
                          <TypeIcon className="w-4 h-4 text-[#52525B] shrink-0" />
                          <span>Agregar texto al video</span>
                        </motion.button>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 2. Segmented 3-Icon Tool Capsule */}
              <div
                role="group"
                aria-label="Herramienta de edición"
                className="h-[34px] rounded-[11px] border border-[#EBECEF] bg-[#F4F4F6] p-0.5 inline-flex items-center shrink-0"
              >
                {COMPOSER_TOOLS.map((tool) => {
                  const active = activeTool === tool.id;
                  return (
                    <motion.button
                      key={tool.id}
                      type="button"
                      data-testid={`composer-tool-${tool.id}`}
                      aria-label={tool.label}
                      aria-pressed={active}
                      title={`${tool.label} · ${tool.hint}`}
                      whileTap={{ scale: 0.92 }}
                      onClick={() => onSelectTool(tool.id, tool.modeMapping)}
                      className={`relative w-[28px] h-[28px] rounded-[8.5px] flex items-center justify-center transition-colors cursor-pointer ${
                        active
                          ? 'text-[#18181B]'
                          : 'text-[#71717A] hover:text-[#18181B]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId={`composer-active-tool-pill-${layoutIdNamespace}`}
                          transition={{
                            type: 'spring',
                            stiffness: 460,
                            damping: 32,
                          }}
                          className="absolute inset-0 rounded-[8.5px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.09)]"
                        />
                      )}
                      <span className="relative z-10 flex items-center justify-center">
                        {tool.id === 'ai-edit' ? (
                          <WandSparkles className="w-[14px] h-[14px]" />
                        ) : tool.id === 'quick-clean' ? (
                          <CircleDashed className="w-[14px] h-[14px]" />
                        ) : (
                          <SelectionBoxGlyph />
                        )}
                      </span>
                    </motion.button>
                  );
                })}
              </div>

              {/* 3. Animated Model Selector Pill */}
              <div className="relative min-w-0">
                <motion.button
                  type="button"
                  data-testid="chat-model-selector-btn"
                  onClick={() => {
                    setModelMenuOpen((prev) => !prev);
                    setPlusMenuOpen(false);
                  }}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  aria-label={`Modelo de IA: ${currentModel.label}`}
                  aria-expanded={modelMenuOpen}
                  aria-haspopup="dialog"
                  className={`h-[34px] px-2.5 rounded-[11px] border inline-flex items-center gap-1.5 max-w-full transition-colors cursor-pointer ${
                    modelMenuOpen
                      ? 'border-[#18181B]/30 bg-[#FAFAFC] shadow-[0_2px_8px_-2px_rgba(15,23,42,0.1)]'
                      : 'border-[#E5E7EB] bg-white hover:bg-[#FAFAFC] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                  }`}
                >
                  <ModelRosetteGlyph spinning={modelMenuOpen} />
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={currentModel.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                      className="text-[12px] font-medium text-[#18181B] whitespace-nowrap truncate"
                    >
                      {currentModel.label}
                    </motion.span>
                  </AnimatePresence>
                </motion.button>

                <AnimatePresence>
                  {modelMenuOpen && (
                    <motion.div
                      role="dialog"
                      aria-label="Selector de modelo de IA"
                      data-testid="chat-model-menu"
                      initial={{ opacity: 0, y: menuAnimY, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: menuAnimY, scale: 0.95 }}
                      transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                      className={`absolute ${isHome ? 'right-0 sm:left-0 sm:right-auto' : 'right-0'} ${menuVerticalClass} z-30 w-[248px] max-h-[min(300px,calc(100dvh-120px))] overflow-y-auto chat-scroll rounded-2xl border border-[#E5E7EB] bg-white p-1.5 shadow-[0_22px_50px_-14px_rgba(15,23,42,0.22)]`}
                    >
                      <div className="px-2.5 pt-1 pb-1.5 flex items-center justify-between border-b border-[#F4F4F5] mb-1">
                        <span className="text-[11.5px] font-semibold text-[#71717A]">
                          Selector de modelos
                        </span>
                        <span className="text-[10.5px] font-medium text-[#A1A1AA]">
                          DECRAFT
                        </span>
                      </div>

                      <div className="space-y-0.5">
                        {CHAT_MODELS.map((opt) => {
                          const active = opt.id === currentModel.id;
                          return (
                            <motion.button
                              key={opt.id}
                              type="button"
                              data-testid={`chat-model-option-${opt.id}`}
                              whileHover={{ x: 2 }}
                              whileTap={{ scale: 0.98 }}
                              onClick={() => {
                                onSelectModel(opt.id);
                                setModelMenuOpen(false);
                              }}
                              className={`w-full text-left px-2.5 py-1.5 rounded-xl flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#F4F4F6] text-[#18181B]'
                                  : 'hover:bg-[#FAFAFC] text-[#3F3F46]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: opt.accentColor }}
                                  />
                                  <span className="text-[12.5px] font-semibold leading-tight text-[#18181B]">
                                    {opt.label}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded-full bg-white border border-[#E4E4E7] text-[10px] font-medium text-[#52525B] leading-none">
                                    {opt.badge}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#71717A] mt-0.5 pl-3.5 leading-snug">
                                  {opt.description}
                                </p>
                              </div>
                              {active && (
                                <Check className="w-3.5 h-3.5 text-[#18181B] shrink-0 mt-0.5" />
                              )}
                            </motion.button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Right Dark Charcoal Audio Waveform / Send Squircle */}
            <motion.button
              type="button"
              data-testid="composer-primary-action-btn"
              onClick={handleRightActionClick}
              disabled={isWorking}
              whileHover={!isWorking ? { scale: 1.06 } : undefined}
              whileTap={!isWorking ? { scale: 0.91 } : undefined}
              aria-label={
                canSend
                  ? 'Enviar mensaje'
                  : isListening
                    ? 'Detener modo Live'
                    : 'Abrir modo Live'
              }
              title={
                canSend
                  ? 'Enviar mensaje'
                  : isListening
                    ? 'Detener modo Live'
                    : 'Abrir modo Live'
              }
              className={`w-[34px] h-[34px] rounded-[11px] flex items-center justify-center transition-colors shrink-0 ${
                isWorking
                  ? 'bg-[#D4D4D8] text-white cursor-default'
                  : isListening
                    ? 'bg-rose-600 text-white shadow-[0_4px_14px_-2px_rgba(225,29,72,0.45)] cursor-pointer'
                    : 'bg-[#18181B] hover:bg-[#27272A] text-white shadow-[0_3px_10px_-2px_rgba(24,24,27,0.38)] cursor-pointer'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {canSend ? (
                  <motion.span
                    key="send-arrow"
                    initial={{ opacity: 0, scale: 0.7, rotate: -20 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.7, rotate: 20 }}
                    transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                    className="flex items-center justify-center"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="voice-bars"
                    initial={{ opacity: 0, scale: 0.7 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.7 }}
                    transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                    className="flex items-center justify-center"
                  >
                    <WaveformBars active={isListening} />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
