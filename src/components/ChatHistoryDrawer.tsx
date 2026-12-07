import { useId, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LogOut, MessageSquare, Trash2 } from 'lucide-react';
import {
  formatThreadTimestamp,
  type ChatThread,
} from '../utils/chatHistoryLogic';

interface HistoryToggleIconProps {
  isOpen: boolean;
}

/**
 * Custom animated squircle icon replicating the user's reference shape:
 * bold solid dark top cap nested cleanly inside a concentric 30% rounded frame,
 * with transparent masked interior and smooth spring motion on open/close.
 */
export function HistoryToggleIcon({ isOpen }: HistoryToggleIconProps) {
  const maskId = `history-icon-mask-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <motion.svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="overflow-visible"
      initial={false}
      animate={{
        rotate: isOpen ? -6 : 0,
        scale: isOpen ? 0.96 : 1,
      }}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
    >
      <defs>
        <mask id={maskId}>
          <rect x="0" y="0" width="24" height="24" fill="#FFFFFF" />
          <motion.rect
            x="4.4"
            width="15.2"
            rx="4.2"
            fill="#000000"
            initial={false}
            animate={{
              y: isOpen ? 6.6 : 7.6,
              height: isOpen ? 13 : 12,
            }}
            transition={{ type: 'spring', stiffness: 420, damping: 26 }}
          />
        </mask>
      </defs>

      <rect
        x="2.5"
        y="2.5"
        width="19"
        height="19"
        rx="6"
        fill="currentColor"
        mask={`url(#${maskId})`}
      />

      <motion.rect
        x="6.8"
        y="10.4"
        width="10.4"
        height="1.6"
        rx="0.8"
        fill="#2563EB"
        initial={false}
        animate={{
          opacity: isOpen ? 1 : 0,
          scaleX: isOpen ? 1 : 0.4,
        }}
        style={{ transformOrigin: '12px 11.2px' }}
        transition={{ type: 'spring', stiffness: 440, damping: 26 }}
      />
    </motion.svg>
  );
}

/**
 * Rounded open-corner square + diagonal stylus icon matching the user's attachment.
 */
export function ComposeChatIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12.5 3.75H7.25C5.18 3.75 3.5 5.43 3.5 7.5V16.75C3.5 18.82 5.18 20.5 7.25 20.5H16.5C18.57 20.5 20.25 18.82 20.25 16.75V11.5" />
      <path d="M18.1 3.9a1.85 1.85 0 0 1 2.62 2.62L12.1 15.14l-3.45.82.82-3.45Z" />
    </svg>
  );
}

interface NewChatBubbleButtonProps {
  onClick: () => void;
  testId?: string;
  compact?: boolean;
}

export function NewChatBubbleButton({
  onClick,
  testId = 'drawer-new-chat-btn',
  compact = false,
}: NewChatBubbleButtonProps) {
  const [pulseKey, setPulseKey] = useState(0);

  const handlePress = () => {
    setPulseKey((k) => k + 1);
    onClick();
  };

  return (
    <motion.button
      type="button"
      data-testid={testId}
      onClick={handlePress}
      aria-label="Nuevo chat"
      title="Nuevo chat"
      whileHover={{ scale: 1.08, y: -1.5, rotate: -3 }}
      whileTap={{ scale: 0.86, y: 1, rotate: 4 }}
      transition={{ type: 'spring', stiffness: 460, damping: 22 }}
      className={`relative shrink-0 inline-flex items-center justify-center border border-[#BFDBFE] bg-gradient-to-br from-[#EFF6FF] via-white to-[#DBEAFE]/70 text-[#18181B] hover:text-[#2563EB] hover:border-[#93C5FD] shadow-[0_6px_16px_-6px_rgba(37,99,235,0.34),inset_0_1px_0_rgba(255,255,255,0.9)] transition-colors cursor-pointer group ${
        compact
          ? 'w-9 h-9 rounded-[14px] rounded-bl-[5px]'
          : 'w-11 h-11 rounded-[18px] rounded-bl-[5px]'
      }`}
    >
      <AnimatePresence>
        {pulseKey > 0 && (
          <motion.span
            key={pulseKey}
            aria-hidden="true"
            initial={{ opacity: 0.65, scale: 0.78 }}
            animate={{ opacity: 0, scale: 1.48 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className={`pointer-events-none absolute inset-0 border-2 border-[#3B82F6] ${
              compact
                ? 'rounded-[14px] rounded-bl-[5px]'
                : 'rounded-[18px] rounded-bl-[5px]'
            }`}
          />
        )}
      </AnimatePresence>

      <motion.span
        animate={pulseKey > 0 ? { rotate: [0, -12, 8, 0], scale: [1, 1.14, 1] } : undefined}
        transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 inline-flex items-center justify-center group-hover:scale-105 transition-transform"
      >
        <ComposeChatIcon size={compact ? 16 : 19} />
      </motion.span>
    </motion.button>
  );
}

export interface ChatDrawerUserAccount {
  name: string;
  email?: string;
  photoUrl?: string | null;
}

interface ChatHistoryDrawerProps {
  isOpen: boolean;
  threads: ChatThread[];
  activeThreadId: string;
  userAccount?: ChatDrawerUserAccount | null;
  onClose: () => void;
  onSelectThread: (threadId: string) => void;
  onCreateNewChat: () => void;
  onDeleteThread: (threadId: string) => void;
  onSignOut?: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'D';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function ChatHistoryDrawer({
  isOpen,
  threads,
  activeThreadId,
  userAccount,
  onClose,
  onSelectThread,
  onCreateNewChat,
  onDeleteThread,
  onSignOut,
}: ChatHistoryDrawerProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="absolute inset-0 z-40 flex overflow-hidden">
          {/* Full-width White History Panel filling the entire Chat Sidebar */}
          <motion.aside
            data-testid="chat-history-drawer"
            aria-label="Historial de chat"
            initial={{ x: '-100%', opacity: 0.55 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '-100%', opacity: 0.3 }}
            transition={{
              type: 'spring',
              stiffness: 360,
              damping: 33,
              mass: 0.85,
            }}
            className="relative z-10 flex flex-col w-full h-full bg-white"
          >
            {/* Drawer Header */}
            <div className="h-12 px-3.5 flex items-center justify-between border-b border-[#F1F1F3] shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
                <span className="font-display text-[14px] font-semibold tracking-[-0.015em] text-[#18181B]">
                  Historial de chat
                </span>
              </div>

              <motion.button
                type="button"
                data-testid="close-history-btn"
                onClick={onClose}
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                aria-label="Ocultar historial de chat"
                title="Ocultar historial"
                className="w-9 h-9 rounded-xl border border-[#EBEBEB] bg-white hover:bg-[#EFF6FF] hover:border-[#BFDBFE] flex items-center justify-center text-[#52525B] hover:text-[#18181B] transition-colors cursor-pointer"
              >
                <HistoryToggleIcon isOpen={true} />
              </motion.button>
            </div>

            {/* Saved Conversations List occupying full spacious area */}
            <div className="flex-1 overflow-y-auto chat-scroll px-3 py-3 space-y-1.5">
              {threads.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28 }}
                  className="h-full flex flex-col items-center justify-center text-center px-6 py-10"
                >
                  <motion.div
                    animate={{ y: [0, -4, 0] }}
                    transition={{
                      duration: 3.2,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mb-3.5"
                  >
                    <MessageSquare className="w-5 h-5" />
                  </motion.div>
                  <p className="text-[14px] font-medium text-[#27272A]">
                    Aún no hay chats guardados
                  </p>
                  <p className="mt-1.5 text-[12.5px] text-[#8E8E93] leading-relaxed max-w-[26ch]">
                    Tus conversaciones con DECRAFT aparecerán aquí con total claridad.
                  </p>
                </motion.div>
              ) : (
                <AnimatePresence initial={false}>
                  {threads.map((thread, idx) => {
                    const isActive = thread.id === activeThreadId;
                    const msgCount = thread.messages.length;
                    return (
                      <motion.div
                        key={thread.id}
                        layout
                        initial={{ opacity: 0, x: -14 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -18, height: 0, marginBottom: 0 }}
                        transition={{
                          duration: 0.24,
                          delay: Math.min(idx * 0.035, 0.22),
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="relative group"
                      >
                        <motion.button
                          type="button"
                          data-testid={`history-thread-${thread.id}`}
                          onClick={() => {
                            onSelectThread(thread.id);
                            onClose();
                          }}
                          whileHover={{ x: 2 }}
                          whileTap={{ scale: 0.985 }}
                          transition={{ type: 'spring', stiffness: 450, damping: 28 }}
                          className={`w-full text-left rounded-2xl px-3.5 py-2.5 pr-10 transition-colors cursor-pointer relative ${
                            isActive
                              ? 'bg-[#EFF6FF] text-[#18181B]'
                              : 'hover:bg-[#F4F4F5] text-[#3F3F46]'
                          }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="active-history-bar"
                              className="absolute left-0 top-2.5 bottom-2.5 w-[3.5px] rounded-full bg-[#2563EB]"
                              transition={{
                                type: 'spring',
                                stiffness: 420,
                                damping: 30,
                              }}
                            />
                          )}

                          <div className="flex items-center gap-2.5 pl-1">
                            <MessageSquare
                              className={`w-4 h-4 shrink-0 ${
                                isActive ? 'text-[#2563EB]' : 'text-[#A1A1AA]'
                              }`}
                            />
                            <span className="text-[13.5px] font-medium truncate leading-snug">
                              {thread.title}
                            </span>
                          </div>

                          <div className="mt-1 pl-[26px] flex items-center gap-1.5 text-[11.5px] text-[#8E8E93]">
                            <span>
                              {msgCount} {msgCount === 1 ? 'mensaje' : 'mensajes'}
                            </span>
                            <span>·</span>
                            <span>{formatThreadTimestamp(thread.updatedAt)}</span>
                          </div>
                        </motion.button>

                        <motion.button
                          type="button"
                          aria-label={`Eliminar conversación ${thread.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteThread(thread.id);
                          }}
                          whileHover={{ scale: 1.14 }}
                          whileTap={{ scale: 0.88 }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-xl flex items-center justify-center text-[#A1A1AA] hover:text-rose-600 hover:bg-rose-50 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </motion.button>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
            </div>

            {/* Bottom Account Bar + Animated Chat-Bubble New Chat Icon */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="shrink-0 px-3 py-3 border-t border-[#F1F1F3] bg-gradient-to-t from-[#FAFAFC] to-white flex items-center gap-2.5"
            >
              {userAccount ? (
                <motion.div
                  data-testid="drawer-user-account-card"
                  whileHover={{ y: -1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                  className="flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-2xl border border-[#EBEBEB] bg-white shadow-[0_4px_14px_-8px_rgba(15,23,42,0.1)]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {userAccount.photoUrl ? (
                      <img
                        src={userAccount.photoUrl}
                        alt={userAccount.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-xl object-cover shrink-0 border border-[#EBEBEB]"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#60A5FA] text-white font-display text-[13px] font-semibold flex items-center justify-center shrink-0 shadow-[0_4px_12px_-3px_rgba(37,99,235,0.4)]">
                        {getInitials(userAccount.name)}
                      </div>
                    )}

                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#18181B] truncate leading-tight">
                        {userAccount.name}
                      </p>
                      <p className="text-[11px] text-[#71717A] truncate leading-tight mt-0.5">
                        {userAccount.email || 'Cuenta DECRAFT'}
                      </p>
                    </div>
                  </div>

                  {onSignOut && (
                    <motion.button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSignOut();
                      }}
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.9 }}
                      aria-label="Cerrar sesión"
                      title="Cerrar sesión"
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#18181B] hover:bg-[#F4F4F5] transition-colors shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </motion.button>
                  )}
                </motion.div>
              ) : (
                <div className="flex-1 min-w-0 px-2 py-1.5">
                  <p className="text-[12.5px] font-medium text-[#52525B] truncate">
                    Nuevo chat rápido
                  </p>
                </div>
              )}

              <NewChatBubbleButton
                testId="drawer-new-chat-btn"
                onClick={() => {
                  onCreateNewChat();
                  window.setTimeout(() => {
                    onClose();
                  }, 170);
                }}
              />
            </motion.div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
