import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Mail, Sparkles } from 'lucide-react';
import type { User } from 'firebase/auth';
import { MascotOrb } from './MascotOrb';
import {
  signInWithGooglePopup,
  signInWithOAuthProviderPopup,
  upsertUserProfile,
} from '../lib/firebase';
import {
  canContinueStep2,
  canContinueStep3,
  getAgeValidationMessage,
  isValidEmail,
  parseAge,
  sanitizeName,
  type AuthMethod,
  type OnboardingProfile,
  type OnboardingStep,
} from '../utils/onboardingLogic';

interface AuthOnboardingScreenProps {
  initialUser: User | null;
  onCompleteOnboarding: (profile: OnboardingProfile) => void;
}

const SLIDE_EASE = [0.22, 1, 0.36, 1] as const;

const stepVariants = {
  enter: (dir: number) => ({
    opacity: 0,
    x: dir > 0 ? 28 : -28,
    filter: 'blur(3px)',
  }),
  center: {
    opacity: 1,
    x: 0,
    filter: 'blur(0px)',
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir > 0 ? -24 : 24,
    filter: 'blur(2px)',
  }),
};

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  );
}

function MicrosoftIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="9.5" height="9.5" rx="1.2" fill="#F25022" />
      <rect x="12.5" y="2" width="9.5" height="9.5" rx="1.2" fill="#7FBA00" />
      <rect x="2" y="12.5" width="9.5" height="9.5" rx="1.2" fill="#00A4EF" />
      <rect x="12.5" y="12.5" width="9.5" height="9.5" rx="1.2" fill="#FFB900" />
    </svg>
  );
}

export function AuthOnboardingScreen({
  initialUser,
  onCompleteOnboarding,
}: AuthOnboardingScreenProps) {
  const [step, setStep] = useState<OnboardingStep>(initialUser ? 2 : 1);
  const [direction, setDirection] = useState<number>(1);
  const [authMethod, setAuthMethod] = useState<AuthMethod>('google');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(initialUser);
  const [emailInput, setEmailInput] = useState(initialUser?.email ?? '');
  const [nameInput, setNameInput] = useState('');
  const [ageInput, setAgeInput] = useState('');
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [isOver15, setIsOver15] = useState(false);
  const [showPrivacyInfo, setShowPrivacyInfo] = useState(false);

  const [authBusy, setAuthBusy] = useState<AuthMethod | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [providerNotice, setProviderNotice] = useState<{
    message: string;
    fallbackProvider?: AuthMethod;
  } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const goToStep = (nextStep: OnboardingStep) => {
    setDirection(nextStep > step ? 1 : -1);
    setProviderNotice(null);
    setSubmitError(null);
    setStep(nextStep);
  };

  const handleGoogleAuth = async () => {
    setProviderNotice(null);
    setAuthBusy('google');
    try {
      const user = await signInWithGooglePopup();
      setFirebaseUser(user);
      setAuthMethod('google');
      if (user.email) setEmailInput(user.email);
      goToStep(2);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setProviderNotice({
          message: 'Cerraste la ventana de Google antes de completar el acceso.',
        });
      } else {
        setProviderNotice({
          message:
            'No pudimos abrir la ventana de Google en este navegador. Puedes usar tu correo abajo para continuar.',
          fallbackProvider: 'google',
        });
      }
    } finally {
      setAuthBusy(null);
    }
  };

  const handleExternalOAuth = async (method: 'apple' | 'microsoft') => {
    setProviderNotice(null);
    setAuthBusy(method);
    const providerId = method === 'apple' ? 'apple.com' : 'microsoft.com';
    const label = method === 'apple' ? 'Apple' : 'Microsoft';
    try {
      const user = await signInWithOAuthProviderPopup(providerId);
      setFirebaseUser(user);
      setAuthMethod(method);
      if (user.email) setEmailInput(user.email);
      goToStep(2);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setProviderNotice({
          message: `Cerraste la ventana de ${label} antes de terminar.`,
        });
      } else {
        setProviderNotice({
          message: `El acceso directo con ${label} requiere activarse en Firebase Console; mientras tanto puedes continuar aquí o usar Google.`,
          fallbackProvider: method,
        });
      }
    } finally {
      setAuthBusy(null);
    }
  };

  const handleEmailContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(emailInput)) return;
    setProviderNotice(null);
    setAuthMethod('email');
    goToStep(2);
  };

  const handleFallbackProviderContinue = (method: AuthMethod) => {
    setProviderNotice(null);
    setAuthMethod(method);
    goToStep(2);
  };

  const step2Ready = canContinueStep2(nameInput);
  const step3Ready = canContinueStep3(ageInput, acceptedPrivacy, isOver15);
  const emailReady = isValidEmail(emailInput);
  const ageError = getAgeValidationMessage(ageInput);

  const handleStep2Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!step2Ready) return;
    goToStep(3);
  };

  const handleStep3Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!step3Ready || isSubmitting) return;
    const parsedAge = parseAge(ageInput);
    if (parsedAge === null) return;

    setSubmitError(null);
    setIsSubmitting(true);

    const cleanName = sanitizeName(nameInput);
    const cleanEmail = emailInput.trim() || firebaseUser?.email || undefined;

    const finalProfile: OnboardingProfile = {
      uid: firebaseUser?.uid,
      name: cleanName,
      age: parsedAge,
      acceptedPrivacy: true,
      isOver15: true,
      authProvider: authMethod,
      email: cleanEmail,
      completed: true,
    };

    try {
      if (firebaseUser?.uid) {
        await upsertUserProfile(firebaseUser.uid, {
          name: finalProfile.name,
          age: finalProfile.age,
          acceptedPrivacy: true,
          isOver15: true,
          authProvider: finalProfile.authProvider,
          email: finalProfile.email,
        });
      }
      onCompleteOnboarding(finalProfile);
    } catch {
      setSubmitError(
        'No se pudo guardar tu perfil en la nube en este momento. Intenta de nuevo.',
      );
      setIsSubmitting(false);
    }
  };

  const showcaseCopy =
    step === 1
      ? {
          eyebrow: 'Tu estudio de edición con IA',
          title: 'Tus ideas y tus videos, en una sola conversación.',
          subtitle:
            'Corta silencios, crea subtítulos, genera miniaturas y arma cada escena sin complicaciones técnicas.',
        }
      : step === 2
        ? {
            eyebrow: 'Personalización',
            title: sanitizeName(nameInput)
              ? `Mucho gusto, ${sanitizeName(nameInput)}.`
              : '¿Cómo prefieres que te llamemos?',
            subtitle:
              'La mascota de DECRAFT recordará tu nombre para guiarte en cada proyecto y ajuste visual.',
          }
        : {
            eyebrow: 'Seguridad y acceso',
            title: 'Casi listo para abrir tu mesa de trabajo.',
            subtitle:
              'Solo necesitamos confirmar tu edad y privacidad para desbloquear tu lienzo de proyectos.',
          };

  return (
    <motion.main
      key="onboarding-split-screen"
      aria-label="Inicio de sesión y bienvenida a DECRAFT"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.32, ease: SLIDE_EASE }}
      className="fixed inset-0 z-30 flex flex-col md:flex-row bg-white text-[#18181B] overflow-y-auto md:overflow-hidden"
    >
      {/* Left Section: Divided Auth & Step Flow */}
      <section className="w-full md:w-[54%] lg:w-[50%] min-h-full flex flex-col justify-between px-6 py-7 sm:px-12 sm:py-10 bg-white">
        {/* Top Minimal Brand + Segmented Step Bar */}
        <header className="w-full max-w-[400px] mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <MascotOrb size={34} withTile={false} label="DECRAFT" />
            <span className="font-display text-[17px] font-semibold tracking-[-0.025em] text-[#18181B]">
              DECRAFT
            </span>
          </div>

          <div
            className="flex items-center gap-1.5"
            aria-label={`Paso ${step} de 3`}
          >
            {[1, 2, 3].map((idx) => {
              const active = idx === step;
              const passed = idx < step;
              return (
                <motion.span
                  key={idx}
                  initial={false}
                  animate={{
                    width: active ? 26 : 12,
                    backgroundColor: active || passed ? '#2563EB' : '#E4E4E7',
                  }}
                  transition={{ duration: 0.3, ease: SLIDE_EASE }}
                  className="h-1.5 rounded-full block"
                />
              );
            })}
          </div>
        </header>

        {/* Animated Main Step Area */}
        <div className="w-full max-w-[400px] mx-auto my-auto py-8">
          <AnimatePresence mode="wait" custom={direction}>
            {step === 1 && (
              <motion.div
                key="onboarding-step-1"
                custom={direction}
                variants={stepVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.32, ease: SLIDE_EASE }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <h1 className="font-display text-[28px] sm:text-[31px] font-semibold tracking-[-0.03em] leading-[1.14] text-[#18181B]">
                    Comienza en DECRAFT
                  </h1>
                  <p className="text-[14.5px] leading-relaxed text-[#71717A]">
                    Elige cómo quieres iniciar sesión o crear tu cuenta para empezar a editar.
                  </p>
                </div>

                {/* OAuth Provider Stack */}
                <div className="space-y-2.5">
                  <motion.button
                    type="button"
                    disabled={authBusy !== null}
                    whileHover={{ y: -1.5, scale: 1.005 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => void handleGoogleAuth()}
                    className="w-full h-12 px-4 rounded-2xl border border-[#E4E4E7] bg-white hover:bg-[#FAFAFC] hover:border-[#D4D4D8] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-center gap-3 text-[14.5px] font-medium text-[#18181B] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <GoogleIcon />
                    <span>
                      {authBusy === 'google'
                        ? 'Conectando con Google...'
                        : 'Continuar con Google'}
                    </span>
                  </motion.button>

                  <motion.button
                    type="button"
                    disabled={authBusy !== null}
                    whileHover={{ y: -1.5, scale: 1.005 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => void handleExternalOAuth('apple')}
                    className="w-full h-12 px-4 rounded-2xl border border-[#18181B] bg-[#18181B] hover:bg-[#27272A] shadow-[0_6px_18px_-10px_rgba(24,24,27,0.45)] flex items-center justify-center gap-3 text-[14.5px] font-medium text-white transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <AppleIcon />
                    <span>
                      {authBusy === 'apple'
                        ? 'Conectando con Apple...'
                        : 'Continuar con Apple'}
                    </span>
                  </motion.button>

                  <motion.button
                    type="button"
                    disabled={authBusy !== null}
                    whileHover={{ y: -1.5, scale: 1.005 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => void handleExternalOAuth('microsoft')}
                    className="w-full h-12 px-4 rounded-2xl border border-[#E4E4E7] bg-white hover:bg-[#FAFAFC] hover:border-[#D4D4D8] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-center gap-3 text-[14.5px] font-medium text-[#18181B] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <MicrosoftIcon />
                    <span>
                      {authBusy === 'microsoft'
                        ? 'Conectando con Microsoft...'
                        : 'Continuar con Microsoft'}
                    </span>
                  </motion.button>
                </div>

                {/* Hairline Divider */}
                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-[#EBEBEB]" />
                  <span className="px-3 text-[12px] font-medium text-[#A1A1AA]">
                    o con tu correo
                  </span>
                  <div className="flex-grow border-t border-[#EBEBEB]" />
                </div>

                {/* Email Input + Animated Continue */}
                <form onSubmit={handleEmailContinue} className="space-y-3">
                  <div>
                    <label
                      htmlFor="onboarding-email"
                      className="block text-[12.5px] font-medium text-[#52525B] mb-1.5"
                    >
                      Correo electrónico
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="onboarding-email"
                        type="email"
                        autoComplete="email"
                        value={emailInput}
                        onChange={(e) => {
                          setEmailInput(e.target.value);
                          setProviderNotice(null);
                        }}
                        placeholder="nombre@ejemplo.com"
                        className="w-full h-12 pl-10 pr-4 rounded-2xl border border-[#E4E4E7] bg-[#FAFAFC] text-[14.5px] text-[#18181B] placeholder:text-[#A1A1AA] focus:bg-white focus:outline-none focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/10 transition-all"
                      />
                    </div>
                  </div>

                  <motion.button
                    type="submit"
                    disabled={!emailReady}
                    whileHover={emailReady ? { y: -1, scale: 1.008 } : undefined}
                    whileTap={emailReady ? { scale: 0.985 } : undefined}
                    className={`relative overflow-hidden w-full h-12 rounded-2xl text-[14.5px] font-medium flex items-center justify-center gap-2 transition-all duration-300 ${
                      emailReady
                        ? 'bg-[#2563EB] text-white shadow-[0_0_22px_rgba(37,99,235,0.42),0_10px_22px_-8px_rgba(37,99,235,0.5)] cursor-pointer'
                        : 'bg-[#F4F4F5] text-[#A1A1AA] border border-[#E4E4E7] shadow-none cursor-not-allowed'
                    }`}
                  >
                    <span>Continuar con correo</span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                </form>

                {/* Provider Notice */}
                <AnimatePresence>
                  {providerNotice && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="rounded-2xl border border-[#DBEAFE] bg-[#EFF6FF]/75 p-3.5 text-[12.5px] text-[#1E3A8A] space-y-2"
                    >
                      <p className="leading-relaxed">{providerNotice.message}</p>
                      {providerNotice.fallbackProvider && (
                        <button
                          type="button"
                          onClick={() =>
                            handleFallbackProviderContinue(
                              providerNotice.fallbackProvider!,
                            )
                          }
                          className="text-[12.5px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                        >
                          Continuar sin vincular cuenta →
                        </button>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="onboarding-step-2"
                custom={direction}
                variants={stepVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.32, ease: SLIDE_EASE }}
                className="space-y-6"
              >
                {/* Back Arrow Button */}
                <motion.button
                  type="button"
                  aria-label="Volver al inicio de sesión"
                  onClick={() => goToStep(1)}
                  whileHover={{ x: -2.5 }}
                  whileTap={{ scale: 0.94 }}
                  className="inline-flex items-center justify-center w-10 h-10 rounded-2xl border border-[#EBEBEB] bg-white hover:bg-[#FAFAFC] hover:border-[#D4D4D8] text-[#52525B] hover:text-[#18181B] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </motion.button>

                <div className="space-y-2">
                  <h1 className="font-display text-[28px] sm:text-[31px] font-semibold tracking-[-0.03em] leading-[1.14] text-[#18181B]">
                    ¿Cómo te llamas?
                  </h1>
                  <p className="text-[14.5px] leading-relaxed text-[#71717A]">
                    Escribe tu nombre para saludarte dentro del estudio.
                  </p>
                </div>

                <form onSubmit={handleStep2Submit} className="space-y-5">
                  <div>
                    <label
                      htmlFor="onboarding-name"
                      className="block text-[12.5px] font-medium text-[#52525B] mb-1.5"
                    >
                      Tu nombre
                    </label>
                    <input
                      id="onboarding-name"
                      type="text"
                      autoFocus
                      maxLength={80}
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="Ej. Sofía Martínez"
                      className="w-full h-12 px-4 rounded-2xl border border-[#E4E4E7] bg-[#FAFAFC] text-[15px] text-[#18181B] placeholder:text-[#A1A1AA] focus:bg-white focus:outline-none focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/10 transition-all"
                    />
                  </div>

                  {/* Continue Button: NO glow when empty, luminous cobalt glow when filled */}
                  <motion.button
                    type="submit"
                    data-testid="step2-continue-btn"
                    data-glowing={step2Ready ? 'true' : 'false'}
                    disabled={!step2Ready}
                    whileHover={step2Ready ? { y: -1.5, scale: 1.01 } : undefined}
                    whileTap={step2Ready ? { scale: 0.985 } : undefined}
                    className={`relative overflow-hidden w-full h-12 rounded-2xl text-[15px] font-medium flex items-center justify-center gap-2 transition-all duration-300 ${
                      step2Ready
                        ? 'bg-gradient-to-r from-[#2563EB] via-[#3B82F6] to-[#2563EB] text-white shadow-[0_0_26px_rgba(37,99,235,0.5),0_12px_26px_-8px_rgba(37,99,235,0.58)] cursor-pointer'
                        : 'bg-[#F4F4F5] text-[#A1A1AA] border border-[#E4E4E7] shadow-none cursor-not-allowed'
                    }`}
                  >
                    {step2Ready && (
                      <motion.span
                        aria-hidden="true"
                        initial={{ x: '-110%' }}
                        animate={{ x: '190%' }}
                        transition={{
                          repeat: Infinity,
                          repeatDelay: 1.8,
                          duration: 1.5,
                          ease: 'easeInOut',
                        }}
                        className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent skew-x-[-20deg]"
                      />
                    )}
                    <span className="relative z-10">Continuar</span>
                    <ArrowRight className="relative z-10 w-4 h-4" />
                  </motion.button>
                </form>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="onboarding-step-3"
                custom={direction}
                variants={stepVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.32, ease: SLIDE_EASE }}
                className="space-y-6"
              >
                {/* Back Arrow Button */}
                <motion.button
                  type="button"
                  aria-label="Volver a tu nombre"
                  onClick={() => goToStep(2)}
                  whileHover={{ x: -2.5 }}
                  whileTap={{ scale: 0.94 }}
                  className="inline-flex items-center justify-center w-10 h-10 rounded-2xl border border-[#EBEBEB] bg-white hover:bg-[#FAFAFC] hover:border-[#D4D4D8] text-[#52525B] hover:text-[#18181B] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </motion.button>

                <div className="space-y-2">
                  <h1 className="font-display text-[28px] sm:text-[31px] font-semibold tracking-[-0.03em] leading-[1.14] text-[#18181B]">
                    Un último paso, {sanitizeName(nameInput)}
                  </h1>
                  <p className="text-[14.5px] leading-relaxed text-[#71717A]">
                    Indícanos tu edad y confirma ambas casillas para crear tus proyectos.
                  </p>
                </div>

                <form onSubmit={(e) => void handleStep3Submit(e)} className="space-y-5">
                  <div>
                    <label
                      htmlFor="onboarding-age"
                      className="block text-[12.5px] font-medium text-[#52525B] mb-1.5"
                    >
                      Tu edad
                    </label>
                    <input
                      id="onboarding-age"
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      maxLength={3}
                      value={ageInput}
                      onChange={(e) => {
                        setAgeInput(e.target.value);
                        setSubmitError(null);
                      }}
                      placeholder="Ej. 22"
                      className="w-full h-12 px-4 rounded-2xl border border-[#E4E4E7] bg-[#FAFAFC] text-[15px] text-[#18181B] placeholder:text-[#A1A1AA] focus:bg-white focus:outline-none focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/10 transition-all"
                    />
                    <AnimatePresence>
                      {ageError && (
                        <motion.p
                          initial={{ opacity: 0, y: -3 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          className="mt-1.5 text-[12.5px] text-[#DC2626]"
                        >
                          {ageError}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Two Required Checkboxes */}
                  <div className="space-y-2.5">
                    <div className="space-y-1.5">
                      <label
                        className={`flex items-start gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer select-none ${
                          acceptedPrivacy
                            ? 'border-[#93C5FD] bg-[#EFF6FF]/65'
                            : 'border-[#E4E4E7] bg-[#FAFAFC] hover:border-[#D4D4D8]'
                        }`}
                      >
                        <span className="relative mt-0.5 flex items-center justify-center w-5 h-5 shrink-0">
                          <input
                            type="checkbox"
                            checked={acceptedPrivacy}
                            onChange={(e) => setAcceptedPrivacy(e.target.checked)}
                            className="peer sr-only"
                          />
                          <span
                            className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-all ${
                              acceptedPrivacy
                                ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-[0_2px_10px_rgba(37,99,235,0.35)]'
                                : 'bg-white border-[#D4D4D8]'
                            }`}
                          >
                            {acceptedPrivacy && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                          </span>
                        </span>
                        <span className="text-[13.5px] leading-snug text-[#27272A]">
                          Acepto la Política de privacidad y el uso de mis preferencias en DECRAFT.
                        </span>
                      </label>

                      <div className="px-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setShowPrivacyInfo((v) => !v)}
                          className="text-[12px] font-medium text-[#2563EB] hover:underline cursor-pointer"
                        >
                          {showPrivacyInfo
                            ? 'Ocultar resumen de privacidad'
                            : 'Ver resumen de privacidad'}
                        </button>
                      </div>
                    </div>

                    <AnimatePresence>
                      {showPrivacyInfo && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <p className="px-3.5 py-2.5 rounded-xl bg-[#F4F4F5] text-[12px] text-[#52525B] leading-relaxed">
                            Solo guardamos tu nombre, edad y preferencias de sesión para personalizar tu experiencia de edición. Nunca compartimos tus videos ni tus datos con terceros.
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <label
                      className={`flex items-start gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer select-none ${
                        isOver15
                          ? 'border-[#93C5FD] bg-[#EFF6FF]/65'
                          : 'border-[#E4E4E7] bg-[#FAFAFC] hover:border-[#D4D4D8]'
                      }`}
                    >
                      <span className="relative mt-0.5 flex items-center justify-center w-5 h-5 shrink-0">
                        <input
                          type="checkbox"
                          checked={isOver15}
                          onChange={(e) => setIsOver15(e.target.checked)}
                          className="peer sr-only"
                        />
                        <span
                          className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-all ${
                            isOver15
                              ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-[0_2px_10px_rgba(37,99,235,0.35)]'
                              : 'bg-white border-[#D4D4D8]'
                          }`}
                        >
                          {isOver15 && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                        </span>
                      </span>
                      <span className="text-[13.5px] leading-snug text-[#27272A]">
                        Confirmo que soy mayor de 15 años.
                      </span>
                    </label>
                  </div>

                  {submitError && (
                    <p className="text-[12.5px] text-[#DC2626]">{submitError}</p>
                  )}

                  <motion.button
                    type="submit"
                    data-testid="step3-continue-btn"
                    data-glowing={step3Ready ? 'true' : 'false'}
                    disabled={!step3Ready || isSubmitting}
                    whileHover={
                      step3Ready && !isSubmitting
                        ? { y: -1.5, scale: 1.01 }
                        : undefined
                    }
                    whileTap={
                      step3Ready && !isSubmitting ? { scale: 0.985 } : undefined
                    }
                    className={`relative overflow-hidden w-full h-12 rounded-2xl text-[15px] font-medium flex items-center justify-center gap-2 transition-all duration-300 ${
                      step3Ready
                        ? 'bg-gradient-to-r from-[#2563EB] via-[#3B82F6] to-[#2563EB] text-white shadow-[0_0_26px_rgba(37,99,235,0.5),0_12px_26px_-8px_rgba(37,99,235,0.58)] cursor-pointer'
                        : 'bg-[#F4F4F5] text-[#A1A1AA] border border-[#E4E4E7] shadow-none cursor-not-allowed'
                    }`}
                  >
                    {step3Ready && (
                      <motion.span
                        aria-hidden="true"
                        initial={{ x: '-110%' }}
                        animate={{ x: '190%' }}
                        transition={{
                          repeat: Infinity,
                          repeatDelay: 1.8,
                          duration: 1.5,
                          ease: 'easeInOut',
                        }}
                        className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent skew-x-[-20deg]"
                      />
                    )}
                    <span className="relative z-10">
                      {isSubmitting ? 'Preparando tu estudio...' : 'Continuar'}
                    </span>
                    <ArrowRight className="relative z-10 w-4 h-4" />
                  </motion.button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Subtle Footer */}
        <footer className="w-full max-w-[400px] mx-auto pt-2 flex items-center justify-between text-[12px] text-[#A1A1AA]">
          <span>DECRAFT Studio</span>
          <span>Paso {step} de 3</span>
        </footer>
      </section>

      {/* Right Section: Divided Editorial Artwork Showcase */}
      <aside className="hidden md:flex md:w-[46%] lg:w-[50%] relative p-6 lg:p-8 border-l border-[#EBEBEB] bg-[#FAF9F7] overflow-hidden">
        <motion.div
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, ease: SLIDE_EASE }}
          className="relative w-full h-full rounded-[28px] overflow-hidden border border-black/[0.06] bg-white shadow-[0_24px_60px_-24px_rgba(15,23,42,0.18)]"
        >
          <motion.img
            src="/assets/aistudio/dcfea3201fdf8bf1e0713afc8ab45cbf_9a499ec9.jpg"
            alt="Jardín clásico luminoso de DECRAFT"
            initial={{ scale: 1.04 }}
            animate={{ scale: 1 }}
            transition={{ duration: 1.1, ease: SLIDE_EASE }}
            className="w-full h-full object-cover object-center select-none"
          />

          {/* Gentle Top & Bottom Scrims for Legibility */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/25 via-black/5 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/55 via-black/20 to-transparent"
          />

          {/* Top Floating Frosted Pill */}
          <div className="absolute top-5 left-5 right-5 flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/88 backdrop-blur-md border border-white/75 shadow-sm">
              <MascotOrb size={22} withTile={false} label="DECRAFT" />
              <span className="font-display text-[12px] font-semibold tracking-[-0.01em] text-[#18181B]">
                DECRAFT Studio
              </span>
            </div>

            <span className="px-3 py-1.5 rounded-full bg-white/85 backdrop-blur-md border border-white/75 text-[11.5px] font-medium text-[#18181B] shadow-sm">
              {step === 1 ? 'Acceso' : step === 2 ? 'Perfil' : 'Confirmación'}
            </span>
          </div>

          {/* Bottom Frosted White Studio Card synced with current step */}
          <div className="absolute inset-x-5 bottom-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={`showcase-copy-${step}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.34, ease: SLIDE_EASE }}
                className="rounded-[24px] border border-white/80 bg-white/90 backdrop-blur-xl p-5 shadow-[0_20px_48px_-16px_rgba(15,23,42,0.28)] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold tracking-[0.06em] uppercase text-[#18181B]">
                    <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                    {showcaseCopy.eyebrow}
                  </span>
                  <span className="text-[11.5px] font-medium text-[#71717A]">
                    {sanitizeName(nameInput)
                      ? `Estudio de ${sanitizeName(nameInput)}`
                      : 'Vista previa'}
                  </span>
                </div>

                <h2 className="font-display text-[19px] lg:text-[21px] font-semibold tracking-[-0.025em] leading-[1.24] text-[#18181B]">
                  {showcaseCopy.title}
                </h2>
                <p className="text-[13px] leading-relaxed text-[#52525B]">
                  {showcaseCopy.subtitle}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </aside>
    </motion.main>
  );
}
