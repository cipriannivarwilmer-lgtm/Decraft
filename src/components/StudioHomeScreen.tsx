import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AudioLines,
  ChevronsLeft,
  ChevronsRight,
  History,
  Image as ImageIcon,
  LayoutGrid,
  LogOut,
  Menu,
  Palette,
  Plus,
  Scissors,
  X,
} from 'lucide-react';
import { ChatComposerCard } from './ChatComposerCard';
import { CreditsCounterBadge } from './CreditsCounterBadge';
import { MascotOrb } from './MascotOrb';
import type { DecraftSessionState } from '../utils/decraftEngine';
import { formatThreadTimestamp, type ChatThread } from '../utils/chatHistoryLogic';
import type { ChatMode } from '../utils/workspaceLogic';
import type { ChatDrawerUserAccount } from './ChatHistoryDrawer';
import {
  classifyAttachmentKind,
  type ChatAttachment,
  type ChatModelId,
  type ComposerToolId,
} from '../utils/chatComposerLogic';
import {
  STUDIO_NAV_ITEMS,
  type StudioNavSectionId,
} from '../utils/studioHomeLogic';

interface StudioHomeScreenProps {
  mode: ChatMode;
  selectedModel: ChatModelId;
  decraftSession: DecraftSessionState;
  savedThreads: ChatThread[];
  userAccount?: ChatDrawerUserAccount | null;
  onChangeMode: (mode: ChatMode) => void;
  onChangeModel: (modelId: ChatModelId) => void;
  onStartChatPrompt: (prompt: string, attachments?: ChatAttachment[]) => void;
  onSelectVideoFile: (file: File) => void;
  onUseDemoVideo?: () => void;
  onSelectHistoryThread: (threadId: string) => void;
  onOpenPlans?: () => void;
  onSignOut?: () => void;
  onOpenLiveMode?: () => void;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

function getNavIcon(id: StudioNavSectionId) {
  switch (id) {
    case 'new_project':
      return <Plus className="w-4 h-4 shrink-0" />;
    case 'templates':
      return <LayoutGrid className="w-4 h-4 shrink-0" />;
    case 'brand_kit':
      return <Palette className="w-4 h-4 shrink-0" />;
    case 'thumbnails':
      return <ImageIcon className="w-4 h-4 shrink-0" />;
    case 'clips':
      return <Scissors className="w-4 h-4 shrink-0" />;
    case 'subtitles':
      return <AudioLines className="w-4 h-4 shrink-0" />;
    case 'history':
      return <History className="w-4 h-4 shrink-0" />;
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'D';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function readHomeFileAsBase64(file: File): Promise<string | undefined> {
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

export function StudioHomeScreen({
  decraftSession,
  savedThreads,
  userAccount,
  selectedModel,
  onChangeMode,
  onChangeModel,
  onStartChatPrompt,
  onSelectVideoFile,
  onSelectHistoryThread,
  onOpenPlans,
  onSignOut,
  onOpenLiveMode,
}: StudioHomeScreenProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [activeNav, setActiveNav] = useState<StudioNavSectionId>('new_project');
  const [promptDraft, setPromptDraft] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [activeTool, setActiveTool] = useState<ComposerToolId>('ai-edit');
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const createItems = STUDIO_NAV_ITEMS.filter((i) => i.group === 'create');
  const productionItems = STUDIO_NAV_ITEMS.filter((i) => i.group === 'production');
  const firstName = userAccount?.name?.trim().split(/\s+/)[0] || '';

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
            dataBase64 = await readHomeFileAsBase64(file);
          }
        }

        return {
          id: `home-att-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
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

  const handleSubmitPrompt = () => {
    const trimmed = promptDraft.trim();
    if (!trimmed && attachments.length === 0) return;
    const finalPrompt =
      trimmed ||
      `Revisa ${attachments.length === 1 ? 'este archivo' : 'estos archivos'} y dime cómo podemos usarlos en el video.`;
    const sentAttachments = attachments;
    setPromptDraft('');
    setAttachments([]);
    onStartChatPrompt(finalPrompt, sentAttachments);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectVideoFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('video/')) {
      onSelectVideoFile(file);
    } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleAddAttachments(e.dataTransfer.files);
    }
  };

  const handleVoiceDictate = () => {
    onOpenLiveMode?.();
  };

  const renderSidebarBody = (isMobile = false) => (
    <div className="flex flex-col h-full w-full bg-[#FAF9F7] select-none">
      {/* Sidebar Top Brand Row */}
      <div className="h-14 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <MascotOrb size={28} withTile={false} label="DECRAFT" />
          <span className="font-display text-[16px] font-semibold tracking-[-0.02em] text-[#18181B] whitespace-nowrap">
            DECRAFT
          </span>
        </div>

        <motion.button
          type="button"
          data-testid={isMobile ? 'close-mobile-sidebar-btn' : 'collapse-sidebar-btn'}
          onClick={() =>
            isMobile ? setMobileDrawerOpen(false) : setSidebarOpen(false)
          }
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          aria-label="Ocultar barra lateral"
          title="Ocultar barra lateral"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#71717A] hover:text-[#18181B] hover:bg-black/[0.04] transition-colors cursor-pointer"
        >
          {isMobile ? (
            <X className="w-4 h-4" />
          ) : (
            <ChevronsLeft className="w-4 h-4" />
          )}
        </motion.button>
      </div>

      {/* Scrollable Navigation Sections */}
      <nav
        aria-label="Navegación del estudio"
        className="flex-1 overflow-y-auto chat-scroll px-3 py-1 space-y-5"
      >
        {/* Group 1: Crear */}
        <div className="space-y-1">
          <p className="px-2.5 pb-1 text-[11.5px] font-medium text-[#8E8E93]">
            Crear
          </p>
          {createItems.map((item, idx) => {
            const active = activeNav === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                data-testid={`studio-nav-${item.id}`}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: 0.24,
                  delay: idx * 0.03,
                  ease: EASE_OUT_EXPO,
                }}
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.985 }}
                onClick={() => {
                  setActiveNav(item.id);
                  if (isMobile) setMobileDrawerOpen(false);
                }}
                className={`relative w-full h-9 px-2.5 rounded-xl flex items-center gap-2.5 text-[13.5px] transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#18181B] font-medium'
                    : 'text-[#52525B] hover:text-[#18181B] hover:bg-black/[0.03]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={isMobile ? 'studio-nav-bg-mob' : 'studio-nav-bg'}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-[#ECECEB]/90"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5">
                  {getNavIcon(item.id)}
                  <span>{item.label}</span>
                </span>
              </motion.button>
            );
          })}
        </div>

        {/* Group 2: Producción */}
        <div className="space-y-1">
          <p className="px-2.5 pb-1 text-[11.5px] font-medium text-[#8E8E93]">
            Producción
          </p>
          {productionItems.map((item, idx) => {
            const active = activeNav === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                data-testid={`studio-nav-${item.id}`}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: 0.24,
                  delay: (idx + createItems.length) * 0.03,
                  ease: EASE_OUT_EXPO,
                }}
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.985 }}
                onClick={() => {
                  setActiveNav(item.id);
                  if (isMobile) setMobileDrawerOpen(false);
                }}
                className={`relative w-full h-9 px-2.5 rounded-xl flex items-center gap-2.5 text-[13.5px] transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#18181B] font-medium'
                    : 'text-[#52525B] hover:text-[#18181B] hover:bg-black/[0.03]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={isMobile ? 'studio-nav-bg-mob' : 'studio-nav-bg'}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-[#ECECEB]/90"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5">
                  {getNavIcon(item.id)}
                  <span>{item.label}</span>
                </span>
              </motion.button>
            );
          })}
        </div>
      </nav>

      {/* Bottom User Account Card */}
      {userAccount && (
        <div className="p-3 border-t border-[#EBEBEB] shrink-0">
          <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-white border border-[#EBEBEB] shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
            <div className="flex items-center gap-2.5 min-w-0">
              {userAccount.photoUrl ? (
                <img
                  src={userAccount.photoUrl}
                  alt={userAccount.name}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-lg object-cover shrink-0 border border-[#EBEBEB]"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#2563EB] to-[#60A5FA] text-white font-display text-[12px] font-semibold flex items-center justify-center shrink-0">
                  {getInitials(userAccount.name)}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold text-[#18181B] truncate leading-tight">
                  {userAccount.name}
                </p>
                <p className="text-[11px] text-[#71717A] truncate leading-tight mt-0.5">
                  {userAccount.email || `Plan ${decraftSession.plan}`}
                </p>
              </div>
            </div>

            {onSignOut && (
              <motion.button
                type="button"
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                onClick={onSignOut}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#A1A1AA] hover:text-[#18181B] hover:bg-[#F4F4F5] transition-colors shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </motion.button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <motion.div
      data-testid="studio-home-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.99 }}
      transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
      className="fixed inset-0 z-20 flex bg-[#FAF9F7] text-[#18181B] overflow-hidden"
    >
      <input
        ref={fileInputRef}
        data-testid="studio-home-file-input"
        type="file"
        accept="video/*"
        className="sr-only"
        aria-label="Subir video desde tu galería"
        onChange={handleFilePick}
      />

      {/* Desktop Animated Collapsible Left Sidebar */}
      <AnimatePresence initial={false}>
        {sidebarOpen && (
          <motion.aside
            aria-label="Barra lateral de DECRAFT"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 256, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="hidden md:flex shrink-0 h-full overflow-hidden border-r border-[#EBEBEB]"
          >
            <div className="w-[256px] h-full shrink-0">{renderSidebarBody(false)}</div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Mobile Slide-Over Sidebar */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <motion.button
              type="button"
              aria-label="Cerrar menú"
              onClick={() => setMobileDrawerOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/20 backdrop-blur-[1px]"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="relative z-10 w-[272px] max-w-[84%] h-full border-r border-[#EBEBEB] shadow-xl"
            >
              {renderSidebarBody(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main White Content Canvas */}
      <main
        aria-label="Panel principal de proyecto"
        className="relative flex-1 h-full bg-white md:rounded-tl-[18px] md:mt-1.5 md:border-t md:border-l md:border-[#EBEBEB]/80 overflow-y-auto chat-scroll flex flex-col"
      >
        {/* Top Utility Bar (shows expand toggle when sidebar collapsed or on mobile) */}
        <div className="h-12 px-4 sm:px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              whileTap={{ scale: 0.92 }}
              aria-label="Abrir menú lateral"
              className="md:hidden w-9 h-9 rounded-xl border border-[#EBEBEB] bg-white hover:bg-[#F4F4F5] flex items-center justify-center text-[#52525B] cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </motion.button>

            <AnimatePresence>
              {!sidebarOpen && (
                <motion.button
                  type="button"
                  data-testid="expand-sidebar-btn"
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Mostrar barra lateral"
                  title="Mostrar barra lateral"
                  className="hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[#EBEBEB] bg-white hover:bg-[#F4F4F5] text-[12.5px] font-medium text-[#52525B] hover:text-[#18181B] transition-colors cursor-pointer"
                >
                  <ChevronsRight className="w-3.5 h-3.5" />
                  <span>Menú</span>
                </motion.button>
              )}
            </AnimatePresence>
          </div>

          <CreditsCounterBadge
            plan={decraftSession.plan}
            creditsRemaining={decraftSession.creditsRemaining}
            onOpenPlans={onOpenPlans}
          />
        </div>

        {/* Drag-and-drop visual overlay */}
        <AnimatePresence>
          {isDraggingFile && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute inset-4 z-30 rounded-3xl border-2 border-dashed border-[#2563EB] bg-[#EFF6FF]/75 backdrop-blur-xs flex flex-col items-center justify-center gap-2"
            >
              <MascotOrb size={72} withTile={false} label="Soltar video" />
              <p className="font-display text-[17px] font-semibold text-[#1E3A8A]">
                Suelta tu video para abrir el editor
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Centered Minimalist Workspace Hero + Composer */}
        <div className="w-full max-w-[700px] mx-auto my-auto px-5 sm:px-8 pt-2 pb-28 sm:pb-36 flex flex-col">
          {/* Top Mascot + Headline */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
            className="flex flex-col items-center text-center mb-7"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.86 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
              whileHover={{ scale: 1.06, y: -3 }}
              className="inline-flex"
            >
              <MascotOrb size={108} withTile={false} label="DECRAFT IA" />
            </motion.div>
            <h1 className="mt-4 font-display text-[28px] sm:text-[34px] font-semibold tracking-[-0.025em] leading-[1.18] text-[#18181B] text-balance">
              {firstName
                ? `¿Qué creamos hoy, ${firstName}?`
                : '¿Por dónde empezamos?'}
            </h1>
          </motion.div>

          {/* Main Animated Reference Composer Bar */}
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.44, delay: 0.06, ease: EASE_OUT_EXPO }}
          >
            <ChatComposerCard
              variant="home"
              menuPlacement="down"
              inputTestId="studio-home-composer-input"
              layoutIdNamespace="studio-home"
              draft={promptDraft}
              attachments={attachments}
              selectedModel={selectedModel}
              activeTool={activeTool}
              hasVideo={false}
              isWorking={false}
              isListening={false}
              onChangeDraft={setPromptDraft}
              onAddAttachments={(files) => void handleAddAttachments(files)}
              onRemoveAttachment={handleRemoveAttachment}
              onSelectModel={onChangeModel}
              onSelectTool={(toolId, mappedMode) => {
                setActiveTool(toolId);
                onChangeMode(mappedMode);
              }}
              onToggleVoice={handleVoiceDictate}
              onSubmit={handleSubmitPrompt}
              onQuickUploadVideo={() => fileInputRef.current?.click()}
            />
          </motion.div>

          {/* Contextual Area only when History or Brand Kit is explicitly selected in the sidebar */}
          <AnimatePresence mode="wait">
            {activeNav === 'history' ? (
              <motion.section
                key="section-history"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
                className="mt-7"
              >
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="text-[13.5px] font-semibold text-[#18181B]">
                    Tus conversaciones recientes
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveNav('new_project')}
                    className="text-[12px] font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>

                {savedThreads.length === 0 ? (
                  <p className="py-4 text-[13px] text-[#71717A] border-t border-[#F1F1F3]">
                    Todavía no tienes chats guardados. Escribe arriba para iniciar el primero.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F1F1F3] border-t border-[#F1F1F3]">
                    {savedThreads.slice(0, 4).map((thread) => (
                      <button
                        key={thread.id}
                        type="button"
                        onClick={() => onSelectHistoryThread(thread.id)}
                        className="w-full py-2.5 px-1 flex items-center justify-between gap-3 text-left hover:bg-[#FAFAFC] rounded-lg transition-colors cursor-pointer"
                      >
                        <span className="text-[13.5px] font-medium text-[#18181B] truncate">
                          {thread.title}
                        </span>
                        <span className="text-[12px] text-[#8E8E93] shrink-0">
                          {formatThreadTimestamp(thread.updatedAt)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </motion.section>
            ) : activeNav === 'brand_kit' ? (
              <motion.section
                key="section-brandkit"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
                className="mt-7 rounded-2xl border border-[#EBEBEB] bg-[#FAFAFC] p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-[13.5px] font-semibold text-[#18181B]">
                    Kit de marca y estilo guardado
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      onStartChatPrompt(
                        'Quiero actualizar o aplicar mi kit de marca en un nuevo proyecto.',
                      )
                    }
                    className="text-[12.5px] font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Editar con IA →
                  </button>
                </div>
                <p className="text-[13px] text-[#52525B] leading-relaxed">
                  {decraftSession.brandKit}
                </p>
                <p className="text-[12.5px] text-[#71717A] leading-relaxed">
                  Estilo: {decraftSession.userStyle}
                </p>
              </motion.section>
            ) : null}
          </AnimatePresence>
        </div>
      </main>
    </motion.div>
  );
}
