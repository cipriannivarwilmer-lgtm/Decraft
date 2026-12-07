import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Minus } from 'lucide-react';
import { MascotOrb } from './MascotOrb';
import { formatCredits } from '../utils/decraftEngine';
import {
  formatPlanPrice,
  getPlanBillingLabel,
  getPlanPrice,
  PRICING_ENGINES,
  PRICING_FACTS,
  PRICING_PLANS,
  type BillingCycle,
  type PricingPlan,
} from '../utils/pricingLogic';

interface PricingPlansScreenProps {
  userName?: string;
  onSelectPlan: (plan: PricingPlan) => void;
  onDismiss?: () => void;
}

const EASE_OUT = [0.2, 0.8, 0.2, 1] as const;

function AnimatedCreditNumber({
  target,
  delayMs,
}: {
  target: number;
  delayMs: number;
}) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const start = performance.now() + delayMs;
    const duration = 900;

    const tick = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - start) / duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, delayMs]);

  return <>{formatCredits(display)}</>;
}

function AnimatedPriceAmount({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const from = prevRef.current;
    if (from === value) return;
    prevRef.current = value;

    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || value === 0) {
      setShown(value);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const duration = 420;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(from + (value - from) * eased);
      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setShown(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return <>{formatPlanPrice(shown)}</>;
}

function PricingPlanCard({
  plan,
  index,
  billing,
  onSelect,
}: {
  plan: PricingPlan;
  index: number;
  billing: BillingCycle;
  onSelect: (plan: PricingPlan) => void;
}) {
  const [spotlight, setSpotlight] = useState({ x: 50, y: 0, active: false });
  const price = getPlanPrice(plan, billing);
  const billLabel = getPlanBillingLabel(plan, billing);
  const isFeatured = Boolean(plan.featured);

  return (
    <motion.article
      data-testid={`pricing-card-${plan.id}`}
      initial={{ opacity: 0, y: 22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.65,
        delay: 0.2 + index * 0.08,
        ease: EASE_OUT,
      }}
      whileHover={{ y: -6 }}
      onPointerMove={(e) => {
        if (isFeatured) return;
        const rect = e.currentTarget.getBoundingClientRect();
        setSpotlight({
          x: ((e.clientX - rect.left) / rect.width) * 100,
          y: ((e.clientY - rect.top) / rect.height) * 100,
          active: true,
        });
      }}
      onPointerLeave={() =>
        setSpotlight((prev) => ({ ...prev, active: false }))
      }
      className={`relative flex flex-col gap-5 min-w-0 p-6 sm:p-7 rounded-[28px] border transition-[border-color,box-shadow] duration-300 ${
        isFeatured
          ? 'bg-[#111215] text-white border-[#111215] shadow-[0_26px_60px_-20px_rgba(17,18,21,0.45)] overflow-hidden'
          : 'bg-white text-[#18181B] border-[#E4E4E7] hover:border-[#18181B]/30 hover:shadow-[0_24px_52px_-22px_rgba(15,23,42,0.14)]'
      }`}
      style={
        !isFeatured && spotlight.active
          ? {
              backgroundImage: `radial-gradient(320px circle at ${spotlight.x}% ${spotlight.y}%, rgba(24,24,27,0.045), transparent 65%)`,
            }
          : undefined
      }
    >
      {/* Subtle Light Sheen Sweep on Featured Black Card */}
      {isFeatured && (
        <motion.span
          aria-hidden="true"
          initial={{ x: '-120%' }}
          animate={{ x: '220%' }}
          transition={{
            repeat: Infinity,
            repeatDelay: 4.5,
            duration: 1.8,
            ease: 'easeInOut',
          }}
          className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/[0.09] to-transparent skew-x-[-18deg]"
        />
      )}

      {/* Optional Plan Badge */}
      {plan.badge && (
        <span
          className={`self-start px-3 py-1 rounded-full text-[11.5px] font-semibold tracking-tight ${
            isFeatured
              ? 'bg-white text-[#111215]'
              : 'bg-[#18181B] text-white'
          }`}
        >
          {plan.badge}
        </span>
      )}

      <div className={plan.badge ? '-mt-2 space-y-2' : 'space-y-2 pt-1'}>
        <h2 className="font-display text-[25px] font-black italic uppercase tracking-[-0.02em] leading-none">
          {plan.name}
        </h2>
        <p
          className={`text-[14px] leading-snug min-h-[40px] ${
            isFeatured ? 'text-white/75' : 'text-[#71717A]'
          }`}
        >
          {plan.description}
        </p>
      </div>

      {/* Price Block */}
      <div>
        <div className="flex items-baseline gap-1.5">
          <span
            className={`font-display text-[20px] font-medium ${
              isFeatured ? 'text-white/70' : 'text-[#71717A]'
            }`}
          >
            $
          </span>
          <span className="font-display text-[48px] font-semibold leading-none tracking-[-0.045em] tabular-nums">
            <AnimatedPriceAmount value={price} />
          </span>
          <span
            className={`text-[13.5px] ${
              isFeatured ? 'text-white/70' : 'text-[#71717A]'
            }`}
          >
            {plan.priceUnitLabel}
          </span>
        </div>
        <p
          className={`mt-2 text-[12.5px] ${
            isFeatured ? 'text-white/65' : 'text-[#71717A]'
          }`}
        >
          {billLabel}
        </p>
      </div>

      {/* Primary Action Button */}
      <motion.button
        type="button"
        data-testid={`pricing-select-${plan.id}`}
        whileHover={{ scale: 1.015 }}
        whileTap={{ scale: 0.97 }}
        onClick={() => onSelect(plan)}
        className={`relative z-10 h-12 rounded-full text-[14.5px] font-semibold transition-colors cursor-pointer ${
          isFeatured
            ? 'bg-white text-[#111215] hover:bg-white/90'
            : 'border border-[#18181B] bg-white text-[#18181B] hover:bg-[#18181B] hover:text-white'
        }`}
      >
        {plan.ctaLabel}
      </motion.button>

      {/* Credits Box */}
      <div
        className={`rounded-2xl p-3.5 border ${
          isFeatured
            ? 'bg-white/[0.08] border-white/15'
            : 'bg-[#FAFAFC] border-[#EBEBEB]'
        }`}
      >
        <strong
          className={`block font-display text-[28px] font-semibold leading-tight tracking-[-0.035em] tabular-nums ${
            isFeatured ? 'text-white' : 'text-[#18181B]'
          }`}
        >
          <AnimatedCreditNumber
            target={plan.credits}
            delayMs={260 + index * 100}
          />
        </strong>
        <span
          className={`text-[12.5px] ${
            isFeatured ? 'text-white/75' : 'text-[#71717A]'
          }`}
        >
          {plan.videosSummary}
        </span>
      </div>

      {/* Features List */}
      <div className="space-y-2.5 flex-1">
        {plan.featuresLead && (
          <p
            className={`text-[12.5px] font-medium ${
              isFeatured ? 'text-white/75' : 'text-[#71717A]'
            }`}
          >
            {plan.featuresLead}
          </p>
        )}

        <ul className="space-y-2.5">
          {plan.features.map((feat, k) => (
            <motion.li
              key={feat.text}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{
                duration: 0.4,
                delay: 0.42 + index * 0.08 + k * 0.035,
                ease: EASE_OUT,
              }}
              className={`flex items-start gap-2.5 text-[13.5px] leading-snug ${
                feat.included
                  ? isFeatured
                    ? 'text-white/95'
                    : 'text-[#27272A]'
                  : 'text-[#A1A1AA]'
              }`}
            >
              {feat.included ? (
                <Check
                  className={`w-4 h-4 shrink-0 mt-0.5 stroke-[2.5] ${
                    isFeatured ? 'text-white' : 'text-[#18181B]'
                  }`}
                />
              ) : (
                <Minus className="w-4 h-4 shrink-0 mt-0.5 text-[#D4D4D8]" />
              )}
              <span>{feat.text}</span>
            </motion.li>
          ))}
        </ul>
      </div>
    </motion.article>
  );
}

export function PricingPlansScreen({
  userName,
  onSelectPlan,
  onDismiss,
}: PricingPlansScreenProps) {
  const [billing, setBilling] = useState<BillingCycle>('m');
  const basicPlan = PRICING_PLANS[0];

  return (
    <motion.main
      key="pricing-plans-screen"
      data-testid="pricing-plans-screen"
      aria-label="Planes y precios de DECRAFT"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.34, ease: EASE_OUT }}
      className="fixed inset-0 z-30 overflow-y-auto bg-white text-[#18181B]"
    >
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 pb-16">
        {/* Top Navigation Row */}
        <header className="h-[72px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <MascotOrb size={30} withTile={false} label="DECRAFT" />
            <span className="font-display text-[19px] font-black italic uppercase tracking-[-0.02em] text-[#18181B]">
              DECRAFT
            </span>
          </div>

          <motion.button
            type="button"
            data-testid="pricing-skip-free-btn"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => (onDismiss ? onDismiss() : onSelectPlan(basicPlan))}
            className="text-[13.5px] font-medium text-[#71717A] hover:text-[#18181B] transition-colors cursor-pointer"
          >
            {onDismiss ? 'Volver →' : 'Continuar gratis →'}
          </motion.button>
        </header>

        {/* Hero Heading */}
        <div className="text-center pt-8 sm:pt-12 pb-8 flex flex-col items-center gap-3.5">
          <motion.span
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: EASE_OUT }}
            className="text-[12.5px] font-semibold tracking-[0.12em] uppercase text-[#18181B]"
          >
            Planes{userName ? ` · Para ${userName}` : ''}
          </motion.span>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.06, ease: EASE_OUT }}
            className="font-display font-semibold text-[34px] sm:text-[52px] lg:text-[62px] leading-[1.04] tracking-[-0.04em] max-w-[780px] text-[#18181B] text-balance"
          >
            Elige cómo quieres editar
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.12, ease: EASE_OUT }}
            className="text-[16px] sm:text-[17px] text-[#71717A] max-w-[490px] text-balance"
          >
            Empieza gratis y sube cuando lo necesites. Todos los planes permiten uso comercial.
          </motion.p>
        </div>

        {/* Monthly / Annual Animated Toggle */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.18, ease: EASE_OUT }}
          className="flex flex-wrap items-center justify-center gap-3.5 mb-10"
        >
          <div
            role="group"
            aria-label="Facturación"
            className="relative inline-grid grid-cols-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-full p-1"
          >
            {(
              [
                { mode: 'm', label: 'Mensual' },
                { mode: 'y', label: 'Anual' },
              ] as const
            ).map((opt) => {
              const active = billing === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  data-testid={`pricing-billing-${opt.mode}`}
                  aria-pressed={active}
                  onClick={() => setBilling(opt.mode)}
                  className={`relative z-10 min-h-[38px] px-6 rounded-full text-[13.5px] font-medium transition-colors cursor-pointer ${
                    active ? 'text-white' : 'text-[#71717A] hover:text-[#18181B]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="pricing-billing-pill"
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute inset-0 rounded-full bg-[#18181B]"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <span className="text-[13px] font-medium text-[#52525B]">
            Paga 10 meses, recibe 12
          </span>
        </motion.div>

        {/* 4 Animated Plan Cards Grid */}
        <section
          aria-label="Lista de planes"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
        >
          {PRICING_PLANS.map((plan, idx) => (
            <PricingPlanCard
              key={plan.id}
              plan={plan}
              index={idx}
              billing={billing}
              onSelect={onSelectPlan}
            />
          ))}
        </section>

        {/* Two AI Engines Section */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.45, ease: EASE_OUT }}
          className="mt-14"
        >
          <span className="block text-[12px] font-semibold tracking-[0.1em] uppercase text-[#71717A] mb-3.5">
            Dos motores de IA
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {PRICING_ENGINES.map((engine) => (
              <div
                key={engine.name}
                className="p-6 rounded-[24px] border border-[#E4E4E7] bg-[#FAFAFC]"
              >
                <strong className="block font-display text-[19px] font-black italic uppercase tracking-[-0.02em] text-[#18181B] mb-1.5">
                  {engine.name}
                </strong>
                <span className="text-[14.5px] text-[#52525B] leading-relaxed">
                  {engine.summary}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[13px] text-[#71717A]">
            Editar gasta pocos créditos y crear gasta más. Antes de cada acción ves cuántos créditos costará.
          </p>
        </motion.section>

        {/* Three Facts / Guarantees */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.52, ease: EASE_OUT }}
          className="mt-12 border-t border-[#EBEBEB] grid grid-cols-1 sm:grid-cols-3"
        >
          {PRICING_FACTS.map((fact, idx) => (
            <div
              key={fact.title}
              className={`py-5 sm:py-6 ${
                idx > 0
                  ? 'border-t sm:border-t-0 sm:border-l border-[#EBEBEB] sm:pl-6'
                  : 'sm:pr-6'
              } ${idx === 1 ? 'sm:pr-6' : ''}`}
            >
              <strong className="block font-display text-[16px] font-semibold tracking-[-0.02em] text-[#18181B] mb-1">
                {fact.title}
              </strong>
              <span className="text-[14px] text-[#71717A] leading-relaxed">
                {fact.detail}
              </span>
            </div>
          ))}
        </motion.section>

        <p className="mt-4 text-[12.5px] text-[#8E8E93] max-w-[720px] leading-relaxed">
          Precios en USD, sujetos a cambio antes del lanzamiento. Los paquetes extra de créditos se compran aparte y vencen a los 90 días. Si usas el 10% o más de los créditos de tu plan, ya no aplica el reembolso.
        </p>
      </div>
    </motion.main>
  );
}
