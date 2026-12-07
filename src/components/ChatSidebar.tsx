import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  FileText,
  Film,
  Info,
  RotateCw,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import {
  formatWorkDuration,
  type ChatMessage,
  type ChatMode,
} from '../utils/workspaceLogic';
import type { ChatThread } from '../utils/chatHistoryLogic';
import {
  classifyAttachmentKind,
  getChatModelById,
  type ChatAttachment,
  type ChatModelId,
  type ComposerToolId,
} from '../utils/chatComposerLogic';
import { ChatComposerCard } from './ChatComposerCard';
import {
  ChatHistoryDrawer,
  HistoryToggleIcon,
  type ChatDrawerUserAccount,
} from './ChatHistoryDrawer';
import { MascotOrb } from './MascotOrb';
import { ThinkingTimelineCard } from './ThinkingTimelineCard';

interface ChatSidebarProps {
  messages: ChatMessage[];
  threads: ChatThread[];
  activeThreadId: string;
  mode: ChatMode;
  selectedModel: ChatModelId;
  isWorking: boolean;
  activePrompt: string;
  videoName?: string;
  userName?: string;
  userAccount?: ChatDrawerUserAccount | null;
  hasVideo: boolean;
  onSendMessage: (text: string, attachments?: ChatAttachment[]) => void;
  onChangeMode: (mode: ChatMode) => void;
  onChangeModel: (modelId: ChatModelId) => void;
  onMessageFeedback: (messageId: string, vote: 'up' | 'down') => void;
  onRegenerate: (messageId: string) => void;
  onQuickUploadVideo: () => void;
  onQuickAddText: () => void;
  onSelectThread: (threadId: string) => void;
  onCreateNewChat: () => void;
  onDeleteThread: (threadId: string) => void;
  onSignOut?: () => void;
  onOpenLiveMode?: () => void;
}

function readFileAsBase64(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        resolve(undefined);
        return;
      }
      const commaIdx = reader.result.indexOf(',');
      resolve(commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : undefined);
    };
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

function ThinkingMascot({
  prompt,
  hasVideo,
  videoName,
}: {
  prompt: string;
  hasVideo: boolean;
  videoName?: string;
}) {
  return (
    <motion.div
      data-testid="thinking-mascot-indicator"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col items-start gap-3 py-1.5"
    >
      <div className="flex items-center gap-3 pl-1">
        <MascotOrb size={58} withTile={false} label="Mascota pensando" />
      </div>

      <ThinkingTimelineCard
        prompt={prompt}
        hasVideo={hasVideo}
        videoName={videoName}
      />
    </motion.div>
  );
}

export function ChatSidebar({
  messages,
  threads,
  activeThreadId,
  mode,
  selectedModel,
  isWorking,
  activePrompt,
  videoName,
  userName,
  userAccount,
  hasVideo,
  onSendMessage,
  onChangeMode,
  onChangeModel,
  onMessageFeedback,
  onRegenerate,
  onQuickUploadVideo,
  onQuickAddText,
  onSelectThread,
  onCreateNewChat,
  onDeleteThread,
  onSignOut,
  onOpenLiveMode,
}: ChatSidebarProps) {
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [activeTool, setActiveTool] = useState<ComposerToolId>('ai-edit');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [infoOpenId, setInfoOpenId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const threadEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isWorking]);

  const handleAddAttachments = async (incoming: FileList | File[]) => {
    const fileArray = Array.from(incoming);
    if (fileArray.length === 0) return;

    const prepared: ChatAttachment[] = await Promise.all(
      fileArray.map(async (file, idx) => {
        const kind = classifyAttachmentKind(file.name, file.type);
        let previewUrl: string | undefined;
        let dataBase64: string | undefined;

        if (kind === 'image') {
          previewUrl = URL.createObjectURL(file);
          if (file.size <= 4 * 1024 * 1024) {
            dataBase64 = await readFileAsBase64(file);
          }
        }

        return {
          id: `att-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          kind,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          previewUrl,
          dataBase64,
        };
      }),
    );

    setAttachments((prev) => [...prev, ...prepared].slice(0, 6));
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = () => {
    const trimmed = draft.trim();
    if ((!trimmed && attachments.length === 0) || isWorking) return;
    const promptText =
      trimmed ||
      `Revisa ${attachments.length === 1 ? 'este archivo' : 'estos archivos'} y dime cómo podemos usarlos en el video.`;
    onSendMessage(promptText, attachments);
    setDraft('');
    setAttachments([]);
  };

  const handleCopy = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
    setCopiedId(msg.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === msg.id ? null : prev));
    }, 1500);
  };

  const handleVoiceToggle = () => {
    onOpenLiveMode?.();
  };

  const isEmptyWelcome = messages.length === 0 && !isWorking;
  const activeModelOption = getChatModelById(selectedModel);

  return (
    <motion.aside
      aria-label="Barra de chat"
      initial={{ x: -24, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="relative overflow-hidden flex flex-col h-full w-full md:w-[368px] lg:w-[392px] shrink-0 bg-white border-b md:border-b-0 md:border-r border-[#EBEBEB]"
    >
      {/* Collapsible Chat History Drawer */}
      <ChatHistoryDrawer
        isOpen={historyOpen}
        threads={threads}
        activeThreadId={activeThreadId}
        userAccount={userAccount}
        onClose={() => setHistoryOpen(false)}
        onSelectThread={onSelectThread}
        onCreateNewChat={onCreateNewChat}
        onDeleteThread={onDeleteThread}
        onSignOut={onSignOut}
      />

      {/* Top Minimal Chat Header with History Toggle */}
      <div className="h-12 px-3 flex items-center shrink-0 bg-white/95 backdrop-blur-xs">
        <motion.button
          type="button"
          data-testid="toggle-history-btn"
          onClick={() => setHistoryOpen((prev) => !prev)}
          whileHover={{ scale: 1.07, y: -0.5 }}
          whileTap={{ scale: 0.9 }}
          transition={{ type: 'spring', stiffness: 440, damping: 24 }}
          aria-label={historyOpen ? 'Cerrar historial de chat' : 'Abrir historial de chat'}
          aria-expanded={historyOpen}
          title={historyOpen ? 'Cerrar historial' : 'Historial de chat'}
          className="w-9 h-9 rounded-xl border border-[#EBEBEB] bg-white hover:bg-[#EFF6FF] hover:border-[#BFDBFE] text-[#3F3F46] hover:text-[#18181B] shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex items-center justify-center transition-colors cursor-pointer"
        >
          <HistoryToggleIcon isOpen={historyOpen} />
        </motion.button>
      </div>

      {/* Message Thread or Welcome Screen */}
      <div className="flex-1 overflow-y-auto chat-scroll px-4 pt-2 pb-4 flex flex-col">
        <AnimatePresence initial={false}>
          {isEmptyWelcome ? (
            <motion.div
              key="chat-welcome-hero"
              data-testid="chat-welcome-screen"
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="my-auto flex flex-col items-center justify-center text-center px-4 py-6"
            >
              <MascotOrb size={98} withTile={false} label="Mascota del chat" />
              <h2 className="mt-4 font-display text-[20px] font-semibold tracking-[-0.015em] text-[#18181B]">
                {userName ? `¿Qué hacemos hoy, ${userName}?` : '¿Qué hacemos hoy?'}
              </h2>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#71717A] max-w-[24ch]">
                Pídeme títulos, ideas o adjunta fotos y archivos para tu video.
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="chat-messages-list"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-5"
            >
              {messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                      className="flex flex-col items-end gap-1.5"
                    >
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap justify-end gap-1 max-w-[88%]">
                          {msg.attachments.map((att) => (
                            <span
                              key={att.id}
                              className="inline-flex items-center gap-1.5 h-7 px-2 rounded-xl bg-white border border-[#E6E6EA] text-[11.5px] font-medium text-[#18181B] shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                            >
                              {att.kind === 'image' && att.previewUrl ? (
                                <img
                                  src={att.previewUrl}
                                  alt={att.name}
                                  className="w-4 h-4 rounded object-cover"
                                />
                              ) : att.kind === 'video' ? (
                                <Film className="w-3.5 h-3.5 text-[#2563EB]" />
                              ) : (
                                <FileText className="w-3.5 h-3.5 text-[#71717A]" />
                              )}
                              <span className="max-w-[110px] truncate">{att.name}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="max-w-[85%] rounded-2xl bg-[#F3F4F6] px-4 py-2 text-[14px] leading-snug text-[#18181B]">
                        {msg.text}
                      </div>
                    </motion.div>
                  );
                }

                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-1.5 relative"
                  >
                    {msg.durationSeconds !== undefined && (
                      <p className="text-[12.5px] text-[#8E8E93] tabular-nums">
                        {formatWorkDuration(msg.durationSeconds)}
                      </p>
                    )}

                    <div className="text-[14.5px] leading-[1.55] text-[#18181B] whitespace-pre-line">
                      {msg.text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
                        part.startsWith('**') && part.endsWith('**') ? (
                          <strong key={idx} className="font-semibold text-[#111114]">
                            {part.slice(2, -2)}
                          </strong>
                        ) : (
                          part
                        ),
                      )}
                    </div>

                    <div className="pt-1.5 flex items-center justify-between text-[#A1A1AA]">
                      <div className="flex items-center gap-1">
                        <motion.button
                          type="button"
                          onClick={() => handleCopy(msg)}
                          whileHover={{ scale: 1.12 }}
                          whileTap={{ scale: 0.88 }}
                          aria-label="Copiar respuesta"
                          className="p-1.5 rounded-lg hover:bg-[#F4F4F5] hover:text-[#52525B] transition-colors cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-[15px] h-[15px] text-emerald-600" />
                          ) : (
                            <Copy className="w-[15px] h-[15px]" />
                          )}
                        </motion.button>

                        <motion.button
                          type="button"
                          onClick={() => onMessageFeedback(msg.id, 'up')}
                          whileHover={{ scale: 1.12 }}
                          whileTap={{ scale: 0.88 }}
                          aria-label="Me gusta esta respuesta"
                          aria-pressed={msg.feedback === 'up'}
                          className={`p-1.5 rounded-lg hover:bg-[#F4F4F5] transition-colors cursor-pointer ${
                            msg.feedback === 'up'
                              ? 'text-[#18181B] bg-[#F4F4F5]'
                              : 'hover:text-[#52525B]'
                          }`}
                        >
                          <ThumbsUp className="w-[15px] h-[15px]" />
                        </motion.button>

                        <motion.button
                          type="button"
                          onClick={() => onMessageFeedback(msg.id, 'down')}
                          whileHover={{ scale: 1.12 }}
                          whileTap={{ scale: 0.88 }}
                          aria-label="No me gusta esta respuesta"
                          aria-pressed={msg.feedback === 'down'}
                          className={`p-1.5 rounded-lg hover:bg-[#F4F4F5] transition-colors cursor-pointer ${
                            msg.feedback === 'down'
                              ? 'text-[#18181B] bg-[#F4F4F5]'
                              : 'hover:text-[#52525B]'
                          }`}
                        >
                          <ThumbsDown className="w-[15px] h-[15px]" />
                        </motion.button>

                        <motion.button
                          type="button"
                          onClick={() => onRegenerate(msg.id)}
                          disabled={isWorking}
                          whileHover={!isWorking ? { scale: 1.12, rotate: 35 } : undefined}
                          whileTap={!isWorking ? { scale: 0.88 } : undefined}
                          aria-label="Regenerar respuesta"
                          className="p-1.5 rounded-lg hover:bg-[#F4F4F5] hover:text-[#52525B] transition-colors cursor-pointer disabled:opacity-40"
                        >
                          <RotateCw className="w-[15px] h-[15px]" />
                        </motion.button>
                      </div>

                      <div className="relative">
                        <motion.button
                          type="button"
                          onClick={() =>
                            setInfoOpenId((prev) => (prev === msg.id ? null : msg.id))
                          }
                          whileHover={{ scale: 1.12 }}
                          whileTap={{ scale: 0.88 }}
                          aria-label="Información de respuesta"
                          aria-expanded={infoOpenId === msg.id}
                          className="p-1.5 rounded-lg hover:bg-[#F4F4F5] hover:text-[#52525B] transition-colors cursor-pointer"
                        >
                          <Info className="w-[15px] h-[15px]" />
                        </motion.button>

                        <AnimatePresence>
                          {infoOpenId === msg.id && (
                            <motion.div
                              initial={{ opacity: 0, y: 4, scale: 0.96 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 4, scale: 0.96 }}
                              transition={{ duration: 0.16 }}
                              className="absolute right-0 bottom-8 z-20 w-56 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-[12px] text-[#52525B] shadow-md"
                            >
                              {msg.modelLabel ?? activeModelOption.label} · Modo {mode}.
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
              <AnimatePresence>
                {isWorking && (
                  <ThinkingMascot
                    prompt={activePrompt}
                    hasVideo={hasVideo}
                    videoName={videoName}
                  />
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        <div ref={threadEndRef} />
      </div>

      {/* Bottom Animated Reference Composer Card */}
      <ChatComposerCard
        draft={draft}
        attachments={attachments}
        selectedModel={selectedModel}
        activeTool={activeTool}
        hasVideo={hasVideo}
        isWorking={isWorking}
        isListening={false}
        onChangeDraft={setDraft}
        onAddAttachments={(files) => void handleAddAttachments(files)}
        onRemoveAttachment={handleRemoveAttachment}
        onSelectModel={onChangeModel}
        onSelectTool={(toolId, mappedMode) => {
          setActiveTool(toolId);
          onChangeMode(mappedMode);
        }}
        onToggleVoice={handleVoiceToggle}
        onSubmit={handleSubmit}
        onQuickUploadVideo={onQuickUploadVideo}
        onQuickAddText={onQuickAddText}
      />
    </motion.aside>
  );
}
