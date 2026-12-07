import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { LogOut } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AuthOnboardingScreen } from './components/AuthOnboardingScreen';
import { ChatSidebar } from './components/ChatSidebar';
import { CreditsCounterBadge } from './components/CreditsCounterBadge';
import { LiveStudioOverlay } from './components/LiveStudioOverlay';
import { PricingPlansScreen } from './components/PricingPlansScreen';
import { SquircleCard } from './components/SquircleCard';
import { StudioHomeScreen } from './components/StudioHomeScreen';
import { VideoEditor } from './components/VideoEditor';
import { VideoUploadSquircle } from './components/VideoUploadSquircle';
import { auth, fetchUserProfile, signOutFirebase } from './lib/firebase';
import {
  clearLocalOnboardingProfile,
  loadLocalOnboardingProfile,
  persistLocalOnboardingProfile,
  type OnboardingProfile,
} from './utils/onboardingLogic';
import {
  type ChatMessage,
  type ChatMode,
} from './utils/workspaceLogic';
import {
  ACTIVE_THREAD_STORAGE_KEY,
  createEmptyThread,
  deleteThreadFromHistory,
  deriveThreadTitle,
  loadSavedThreadsFromStorage,
  persistSavedThreadsToStorage,
  upsertThreadInHistory,
  type ChatThread,
} from './utils/chatHistoryLogic';
import {
  createDefaultDecraftSession,
  type DecraftEditorAction,
  type DecraftSessionState,
} from './utils/decraftEngine';
import {
  applyPlanToDecraftSession,
  PRICING_PLANS,
  type PricingPlan,
} from './utils/pricingLogic';
import {
  DEFAULT_CHAT_MODEL_ID,
  getChatModelById,
  type ChatAttachment,
  type ChatModelId,
} from './utils/chatComposerLogic';

function getInitialAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

interface UploadedVideoState {
  name: string;
  url: string;
  duration: number;
}

async function createSampleVideoBlobUrl(): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
    return '';
  }

  const stream = canvas.captureStream(24);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
    ? 'video/webm;codecs=vp8'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const done = new Promise<string>((resolve) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      resolve(URL.createObjectURL(blob));
    };
  });

  recorder.start();
  let frame = 0;
  const totalFrames = 8;
  const drawTimer = window.setInterval(() => {
    const t = frame / totalFrames;
    const grad = ctx.createLinearGradient(0, 0, 640, 360);
    grad.addColorStop(0, '#E0F2FE');
    grad.addColorStop(0.5, '#EDE9FE');
    grad.addColorStop(1, '#FEF3C7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 640, 360);

    ctx.beginPath();
    ctx.arc(320 + Math.cos(t * Math.PI * 2) * 90, 180 + Math.sin(t * Math.PI * 2) * 35, 58, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(139, 92, 246, 0.25)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(320 - Math.cos(t * Math.PI * 2) * 60, 180 - Math.sin(t * Math.PI * 2) * 28, 36, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.3)';
    ctx.fill();

    frame += 1;
    if (frame >= totalFrames) {
      window.clearInterval(drawTimer);
      recorder.stop();
    }
  }, 24);

  return done;
}

export default function App() {
  const autostart = getInitialAutostart();

  const [onboardingProfile, setOnboardingProfile] = useState<OnboardingProfile | null>(
    () =>
      typeof window !== 'undefined'
        ? loadLocalOnboardingProfile(window.localStorage)
        : null,
  );
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(() => autostart);
  const [hasOpenedStudioHome, setHasOpenedStudioHome] = useState(autostart);
  const [hasEnteredWorkspace, setHasEnteredWorkspace] = useState(false);
  const [manualPricingOpen, setManualPricingOpen] = useState(false);
  const [liveModeOpen, setLiveModeOpen] = useState(false);
  const [uploadedVideo, setUploadedVideo] = useState<UploadedVideoState | null>(null);
  const [initialHistoryState] = useState(() => {
    const storage = typeof window !== 'undefined' ? window.localStorage : undefined;
    const loaded = loadSavedThreadsFromStorage(storage);
    const savedActiveId = storage?.getItem(ACTIVE_THREAD_STORAGE_KEY) ?? null;
    const matched = savedActiveId ? loaded.find((t) => t.id === savedActiveId) : undefined;
    const starter = matched ?? createEmptyThread();
    return {
      threads: loaded,
      activeThread: starter,
    };
  });

  const [savedThreads, setSavedThreads] = useState<ChatThread[]>(initialHistoryState.threads);
  const [activeThreadId, setActiveThreadId] = useState<string>(
    initialHistoryState.activeThread.id,
  );
  const [activeThreadCreatedAt, setActiveThreadCreatedAt] = useState<number>(
    initialHistoryState.activeThread.createdAt,
  );
  const [messages, setMessages] = useState<ChatMessage[]>(
    initialHistoryState.activeThread.messages,
  );
  const [chatMode, setChatMode] = useState<ChatMode>('Automático');
  const [selectedModel, setSelectedModel] = useState<ChatModelId>(
    DEFAULT_CHAT_MODEL_ID,
  );
  const [isWorking, setIsWorking] = useState(false);
  const [activePrompt, setActivePrompt] = useState('');
  const [mobilePane, setMobilePane] = useState<'chat' | 'workspace'>('workspace');
  const [addTextSignal, setAddTextSignal] = useState(0);
  const [decraftSession, setDecraftSession] = useState<DecraftSessionState>(() => {
    const base = createDefaultDecraftSession();
    const matchedPlan = onboardingProfile?.selectedPlan
      ? PRICING_PLANS.find((p) => p.tier === onboardingProfile.selectedPlan)
      : undefined;
    return matchedPlan ? applyPlanToDecraftSession(base, matchedPlan) : base;
  });
  const [externalAiAction, setExternalAiAction] = useState<{
    seq: number;
    actions: DecraftEditorAction[];
  }>({ seq: 0, actions: [] });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(ACTIVE_THREAD_STORAGE_KEY, activeThreadId);
    } catch {
      // Ignore storage access errors
    }
  }, [activeThreadId]);

  useEffect(() => {
    if (messages.length === 0) return;
    const now = Date.now();
    const updatedThread: ChatThread = {
      id: activeThreadId,
      title: deriveThreadTitle(messages),
      createdAt: activeThreadCreatedAt,
      updatedAt: now,
      messages,
    };
    setSavedThreads((prev) => {
      const next = upsertThreadInHistory(prev, updatedThread);
      persistSavedThreadsToStorage(
        typeof window !== 'undefined' ? window.localStorage : undefined,
        next,
      );
      return next;
    });
  }, [messages, activeThreadId, activeThreadCreatedAt]);

  const quickUploadInputRef = useRef<HTMLInputElement>(null);
  const editorContextRef = useRef<{
    hasVideo: boolean;
    videoName?: string;
    durationSeconds?: number;
    aspectRatio?: string;
    activeText?: string;
  }>({ hasVideo: false });

  useEffect(() => {
    if (autostart) {
      setAuthReady(true);
      return;
    }

    let cancelled = false;
    const timeoutId = window.setTimeout(() => {
      if (!cancelled) setAuthReady(true);
    }, 650);

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (cancelled) return;
      setFirebaseUser(user);
      if (user) {
        try {
          const remoteProfile = await fetchUserProfile(user.uid);
          if (!cancelled && remoteProfile) {
            setOnboardingProfile((prev) => {
              const merged: OnboardingProfile = {
                ...remoteProfile,
                selectedPlan: prev?.selectedPlan ?? remoteProfile.selectedPlan,
              };
              persistLocalOnboardingProfile(window.localStorage, merged);
              return merged;
            });
          }
        } catch {
          // Leave existing onboarding state if remote read is unavailable
        }
      }
      if (!cancelled) {
        window.clearTimeout(timeoutId);
        setAuthReady(true);
      }
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      unsubscribe();
    };
  }, [autostart]);

  const handleCompleteOnboarding = (profile: OnboardingProfile) => {
    if (typeof window !== 'undefined') {
      persistLocalOnboardingProfile(window.localStorage, profile);
    }
    setOnboardingProfile(profile);
  };

  const handleSelectPlan = (plan: PricingPlan) => {
    setDecraftSession((prev) => applyPlanToDecraftSession(prev, plan));
    setManualPricingOpen(false);
    setOnboardingProfile((prev) => {
      if (!prev) return prev;
      const updated: OnboardingProfile = {
        ...prev,
        selectedPlan: plan.tier,
      };
      if (typeof window !== 'undefined') {
        persistLocalOnboardingProfile(window.localStorage, updated);
      }
      return updated;
    });
  };

  const handleSignOut = () => {
    if (typeof window !== 'undefined') {
      clearLocalOnboardingProfile(window.localStorage);
    }
    setOnboardingProfile(null);
    setDecraftSession(createDefaultDecraftSession());
    setManualPricingOpen(false);
    setHasOpenedStudioHome(false);
    setHasEnteredWorkspace(false);
    void signOutFirebase().catch(() => {});
  };

  const handleLauncherCreate = () => {
    if (messages.length > 0 && !isWorking) {
      const fresh = createEmptyThread();
      setActiveThreadId(fresh.id);
      setActiveThreadCreatedAt(fresh.createdAt);
      setMessages([]);
    }
    setHasEnteredWorkspace(false);
    setHasOpenedStudioHome(true);
  };

  const handleSelectVideoFile = useCallback((file: File) => {
    const objectUrl = URL.createObjectURL(file);
    setUploadedVideo((prev) => {
      if (prev?.url && prev.url.startsWith('blob:')) {
        URL.revokeObjectURL(prev.url);
      }
      return {
        name: file.name,
        url: objectUrl,
        duration: 30,
      };
    });
    editorContextRef.current = {
      hasVideo: true,
      videoName: file.name,
      durationSeconds: 30,
      aspectRatio: '16:9',
      activeText: 'Título del Video',
    };
  }, []);

  const handleUseDemoVideo = useCallback(async () => {
    const url = await createSampleVideoBlobUrl();
    setUploadedVideo({
      name: 'Mi-Video-Studio.webm',
      url,
      duration: 24,
    });
    editorContextRef.current = {
      hasVideo: true,
      videoName: 'Mi-Video-Studio.webm',
      durationSeconds: 24,
      aspectRatio: '16:9',
      activeText: 'Título del Video',
    };
  }, []);

  const requestAiReply = useCallback(
    async (
      userPrompt: string,
      historyForApi: ChatMessage[],
      attachmentsForApi: ChatAttachment[] = [],
    ) => {
      const startedAt = Date.now();
      setActivePrompt(userPrompt);
      setIsWorking(true);
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: userPrompt,
            history: historyForApi.map((m) => ({
              role: m.role,
              text: m.text,
            })),
            editorContext: {
              ...editorContextRef.current,
              mode: chatMode,
            },
            sessionState: decraftSession,
            selectedModel,
            attachments: attachmentsForApi.map((att) => ({
              name: att.name,
              kind: att.kind,
              mimeType: att.mimeType,
              dataBase64: att.dataBase64,
            })),
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          durationSeconds?: number;
          updatedSession?: DecraftSessionState;
          editorActions?: DecraftEditorAction[];
          error?: string;
        };

        if (!res.ok || !data.reply) {
          throw new Error(data.error || 'No se pudo obtener respuesta de la IA.');
        }

        if (data.updatedSession) {
          setDecraftSession(data.updatedSession);
        }
        if (Array.isArray(data.editorActions) && data.editorActions.length > 0) {
          setExternalAiAction((prev) => ({
            seq: prev.seq + 1,
            actions: data.editorActions!,
          }));
        }

        const elapsedMs = Date.now() - startedAt;
        if (elapsedMs < 1850) {
          await new Promise((resolve) => setTimeout(resolve, 1850 - elapsedMs));
        }

        const assistantMsg: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          durationSeconds: data.durationSeconds ?? 2,
          feedback: null,
          modelLabel: getChatModelById(selectedModel).label,
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        const errText =
          err instanceof Error
            ? err.message
            : 'Ocurrió un error al conectar con el asistente.';
        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-err-${Date.now()}`,
            role: 'assistant',
            text: `No pude responder en este momento: ${errText}`,
            durationSeconds: 1,
            feedback: null,
            modelLabel: getChatModelById(selectedModel).label,
          },
        ]);
      } finally {
        setIsWorking(false);
      }
    },
    [chatMode, decraftSession, selectedModel],
  );

  const handleSendMessage = (
    text: string,
    attachments: ChatAttachment[] = [],
  ) => {
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      attachments:
        attachments.length > 0
          ? attachments.map((att) => ({
              id: att.id,
              name: att.name,
              kind: att.kind,
              previewUrl: att.previewUrl,
            }))
          : undefined,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    void requestAiReply(text, messages, attachments);
  };

  const handleMessageFeedback = (messageId: string, vote: 'up' | 'down') => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? { ...m, feedback: m.feedback === vote ? null : vote }
          : m,
      ),
    );
  };

  const handleRegenerate = (messageId: string) => {
    const idx = messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return;

    const priorUsers = messages.slice(0, idx).filter((m) => m.role === 'user');
    const lastPrompt = priorUsers[priorUsers.length - 1]?.text ?? 'Hola';
    const historyBefore = messages.slice(0, Math.max(0, idx - 1));
    void requestAiReply(lastPrompt, historyBefore);
  };

  const handleCreateNewChat = () => {
    if (isWorking) return;
    const fresh = createEmptyThread();
    setActiveThreadId(fresh.id);
    setActiveThreadCreatedAt(fresh.createdAt);
    setMessages([]);
  };

  const handleSelectThread = (threadId: string) => {
    if (isWorking) return;
    const target = savedThreads.find((t) => t.id === threadId);
    if (!target) return;
    setActiveThreadId(target.id);
    setActiveThreadCreatedAt(target.createdAt);
    setMessages(target.messages);
  };

  const handleDeleteThread = (threadId: string) => {
    const nextThreads = deleteThreadFromHistory(savedThreads, threadId);
    setSavedThreads(nextThreads);
    persistSavedThreadsToStorage(
      typeof window !== 'undefined' ? window.localStorage : undefined,
      nextThreads,
    );

    if (threadId === activeThreadId) {
      const fallback = nextThreads[0];
      if (fallback) {
        setActiveThreadId(fallback.id);
        setActiveThreadCreatedAt(fallback.createdAt);
        setMessages(fallback.messages);
      } else {
        const fresh = createEmptyThread();
        setActiveThreadId(fresh.id);
        setActiveThreadCreatedAt(fresh.createdAt);
        setMessages([]);
      }
    }
  };

  const showOnboarding = !autostart && !onboardingProfile;
  const showPricing =
    manualPricingOpen ||
    (!autostart &&
      Boolean(onboardingProfile) &&
      !onboardingProfile?.selectedPlan);

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-state={
          hasEnteredWorkspace
            ? 'workspace'
            : showOnboarding
              ? 'onboarding'
              : showPricing
                ? 'pricing'
                : hasOpenedStudioHome
                  ? 'studio-home'
                  : 'launcher'
        }
        className="h-screen w-screen overflow-hidden bg-white text-[#18181B]"
      >
        <input
          ref={quickUploadInputRef}
          type="file"
          accept="video/*"
          className="sr-only"
          aria-label="Seleccionar video desde menú rápido"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleSelectVideoFile(file);
            e.target.value = '';
          }}
        />

        <AnimatePresence mode="wait">
          {!authReady && !onboardingProfile && !autostart ? (
            <motion.div
              key="auth-loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-white"
            />
          ) : showOnboarding ? (
            <AuthOnboardingScreen
              key="auth-onboarding-screen"
              initialUser={firebaseUser}
              onCompleteOnboarding={handleCompleteOnboarding}
            />
          ) : showPricing ? (
            <PricingPlansScreen
              key="pricing-plans-screen"
              userName={onboardingProfile?.name}
              onSelectPlan={handleSelectPlan}
              onDismiss={
                manualPricingOpen
                  ? () => setManualPricingOpen(false)
                  : undefined
              }
            />
          ) : !hasOpenedStudioHome ? (
            <motion.main
              key="launcher-screen"
              aria-label="Inicio"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-0 z-20 flex flex-col items-center justify-center bg-white p-6"
            >
              <div className="fixed top-4 right-4 sm:top-5 sm:right-5 flex items-center gap-2 z-30">
                {onboardingProfile && (
                  <>
                    <span className="hidden sm:inline-flex px-3.5 py-1.5 rounded-xl border border-[#EBEBEB] bg-[#FAFAFC] text-[13px] text-[#52525B]">
                      Hola, <strong className="font-medium text-[#18181B] ml-1">{onboardingProfile.name}</strong>
                    </span>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={handleSignOut}
                      aria-label="Cerrar sesión"
                      title="Cerrar sesión"
                      className="h-8 sm:h-9 px-3 rounded-xl border border-[#EBEBEB] bg-white hover:bg-[#FAFAFC] text-[12.5px] font-medium text-[#52525B] hover:text-[#18181B] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Salir</span>
                    </motion.button>
                  </>
                )}
                <CreditsCounterBadge
                  plan={decraftSession.plan}
                  creditsRemaining={decraftSession.creditsRemaining}
                  onOpenPlans={() => setManualPricingOpen(true)}
                />
              </div>

              <SquircleCard
                testId="launcher-new-project-btn"
                label="Nuevo proyecto +"
                accent="amber"
                isCreate
                onClick={handleLauncherCreate}
              />
            </motion.main>
          ) : !hasEnteredWorkspace ? (
            <StudioHomeScreen
              key="studio-home-screen"
              mode={chatMode}
              selectedModel={selectedModel}
              decraftSession={decraftSession}
              savedThreads={savedThreads}
              userAccount={
                onboardingProfile
                  ? {
                      name: onboardingProfile.name,
                      email:
                        onboardingProfile.email || firebaseUser?.email || undefined,
                      photoUrl: firebaseUser?.photoURL ?? null,
                    }
                  : null
              }
              onChangeMode={setChatMode}
              onChangeModel={setSelectedModel}
              onStartChatPrompt={(prompt, attachments) => {
                handleSendMessage(prompt, attachments);
                setMobilePane('chat');
                setHasEnteredWorkspace(true);
              }}
              onSelectVideoFile={(file) => {
                handleSelectVideoFile(file);
                setMobilePane('workspace');
                setHasEnteredWorkspace(true);
              }}
              onUseDemoVideo={async () => {
                await handleUseDemoVideo();
                setMobilePane('workspace');
                setHasEnteredWorkspace(true);
              }}
              onSelectHistoryThread={(threadId) => {
                handleSelectThread(threadId);
                setMobilePane('chat');
                setHasEnteredWorkspace(true);
              }}
              onOpenPlans={() => setManualPricingOpen(true)}
              onSignOut={handleSignOut}
              onOpenLiveMode={() => setLiveModeOpen(true)}
            />
          ) : (
            <motion.div
              key="workspace-screen"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="h-full w-full flex flex-col md:flex-row overflow-hidden bg-white"
            >
              {/* Mobile-only pane switcher */}
              <div className="flex md:hidden items-center justify-center gap-1 p-2 border-b border-[#EBEBEB] bg-white shrink-0">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F4F4F5]">
                  <button
                    type="button"
                    onClick={() => setMobilePane('chat')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      mobilePane === 'chat'
                        ? 'bg-white text-neutral-900 shadow-xs'
                        : 'text-neutral-600'
                    }`}
                  >
                    Chat IA
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobilePane('workspace')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      mobilePane === 'workspace'
                        ? 'bg-white text-neutral-900 shadow-xs'
                        : 'text-neutral-600'
                    }`}
                  >
                    Editor de video
                  </button>
                </div>
              </div>

              {/* Left Chat Sidebar */}
              <div
                className={`${
                  mobilePane === 'chat' ? 'flex' : 'hidden'
                } md:flex flex-1 md:flex-initial min-h-0 h-full`}
              >
                <ChatSidebar
                  messages={messages}
                  threads={savedThreads}
                  activeThreadId={activeThreadId}
                  mode={chatMode}
                  selectedModel={selectedModel}
                  isWorking={isWorking}
                  activePrompt={activePrompt}
                  videoName={uploadedVideo?.name}
                  userName={onboardingProfile?.name}
                  userAccount={
                    onboardingProfile
                      ? {
                          name: onboardingProfile.name,
                          email:
                            onboardingProfile.email || firebaseUser?.email || undefined,
                          photoUrl: firebaseUser?.photoURL ?? null,
                        }
                      : null
                  }
                  hasVideo={Boolean(uploadedVideo)}
                  onSendMessage={handleSendMessage}
                  onChangeMode={setChatMode}
                  onChangeModel={setSelectedModel}
                  onMessageFeedback={handleMessageFeedback}
                  onRegenerate={handleRegenerate}
                  onQuickUploadVideo={() => quickUploadInputRef.current?.click()}
                  onQuickAddText={() => setAddTextSignal((n) => n + 1)}
                  onSelectThread={handleSelectThread}
                  onCreateNewChat={handleCreateNewChat}
                  onDeleteThread={handleDeleteThread}
                  onSignOut={handleSignOut}
                  onOpenLiveMode={() => setLiveModeOpen(true)}
                />
              </div>

              {/* Right Workspace: Header Credits Bar + Video Upload Squircle / Light Video Editor */}
              <main
                aria-label="Espacio del editor de video"
                className={`${
                  mobilePane === 'workspace' ? 'flex' : 'hidden'
                } md:flex flex-col flex-1 min-h-0 h-full bg-white overflow-hidden`}
              >
                <div className="h-11 px-4 border-b border-[#EBEBEB] bg-white flex items-center justify-end shrink-0">
                  <CreditsCounterBadge
                    plan={decraftSession.plan}
                    creditsRemaining={decraftSession.creditsRemaining}
                    onOpenPlans={() => setManualPricingOpen(true)}
                  />
                </div>

                <div className="flex-1 min-h-0 w-full overflow-hidden">
                  <AnimatePresence>
                    {!uploadedVideo ? (
                      <motion.div
                        key="upload-squircle-view"
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="w-full h-full flex items-center justify-center"
                      >
                        <VideoUploadSquircle
                          onSelectVideoFile={handleSelectVideoFile}
                          onUseDemoVideo={() => void handleUseDemoVideo()}
                        />
                      </motion.div>
                    ) : (
                      <motion.div
                        key="video-editor-view"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                        className="w-full h-full"
                      >
                        <VideoEditor
                          videoName={uploadedVideo.name}
                          videoUrl={uploadedVideo.url}
                          initialDuration={uploadedVideo.duration}
                          externalAddTextSignal={addTextSignal}
                          externalAiAction={externalAiAction}
                          onReplaceVideoFile={handleSelectVideoFile}
                          onEditorSnapshotChange={(snap) => {
                            editorContextRef.current = snap;
                          }}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </main>
            </motion.div>
          )}
        </AnimatePresence>

        <LiveStudioOverlay
          isOpen={liveModeOpen}
          onClose={() => setLiveModeOpen(false)}
          onSelectVideoFile={(file) => {
            handleSelectVideoFile(file);
            setMobilePane('workspace');
            setHasEnteredWorkspace(true);
          }}
        />
      </div>
    </MotionConfig>
  );
}
