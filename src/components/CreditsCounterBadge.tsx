import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Coins, Sparkles } from 'lucide-react';
import { formatCredits, type DecraftPlanTier } from '../utils/decraftEngine';
import { getPlanDisplayName, getPlanMaxCredits } from '../utils/pricingLogic';

interface CreditsCounterBadgeProps {
  plan: DecraftPlanTier;
  creditsRemaining: number;
  onOpenPlans?: () => void;
}

const EASE_OUT = [0.2, 0.8, 0.2, 1] as const;

export function CreditsCounterBadge({
  plan,
  creditsRemaining,
  onOpenPlans,
}: CreditsCounterBadgeProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const planLabel = getPlanDisplayName(plan);
  const maxCredits = getPlanMaxCredits(plan);
  const ratio =
    maxCredits > 0
      ? Math.max(0, Math.min(100, Math.round((creditsRemaining / maxCredits) * 100)))
      : 0;
  const isPaid = plan !== 'Free';

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative z-30 shrink-0">
      <motion.button
        type="button"
        data-testid="top-credits-counter"
        aria-label={`Plan ${planLabel}, ${formatCredits(creditsRemaining)} créditos disponibles`}
        aria-expanded={open}
        whileHover={{ y: -1, scale: 1.015 }}
        whileTap={{ scale: 0.96 }}
        transition={{ duration: 0.18, ease: EASE_OUT }}
        onClick={() => setOpen((prev) => !prev)}
        className="h-8 sm:h-9 pl-1.5 pr-3 rounded-full border border-[#E4E4E7] bg-white hover:border-[#D4D4D8] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
      >
        <span
          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold leading-none tracking-tight ${
            isPaid
              ? 'bg-[#18181B] text-white'
              : 'bg-[#F4F4F5] text-[#18181B] border border-[#E4E4E7]'
          }`}
        >
          {planLabel}
        </span>

        <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#18181B] tabular-nums">
          <Coins className="w-3.5 h-3.5 text-[#52525B] shrink-0" />
          <motion.span
            key={creditsRemaining}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
          >
            {formatCredits(creditsRemaining)}
          </motion.span>
          <span className="font-normal text-[#71717A] hidden xs:inline sm:inline">
            créditos
          </span>
        </span>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Resumen de créditos del plan"
            data-testid="credits-popover"
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.96 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="absolute right-0 top-11 w-[240px] rounded-2xl border border-[#E5E7EB] bg-white p-3.5 shadow-[0_20px_48px_-14px_rgba(15,23,42,0.16)] space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-[#71717A]">
                Plan actual
              </span>
              <span className="text-[12.5px] font-semibold text-[#18181B]">
                {planLabel}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="font-display text-[22px] font-semibold tracking-[-0.03em] text-[#18181B] tabular-nums">
                  {formatCredits(creditsRemaining)}
                </span>
                <span className="text-[11.5px] text-[#71717A] tabular-nums">
                  de {formatCredits(maxCredits)} cr
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-[#F4F4F5] overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${ratio}%` }}
                  transition={{ duration: 0.4, ease: EASE_OUT }}
                  className="h-full rounded-full bg-[#18181B]"
                />
              </div>
            </div>

            {onOpenPlans && (
              <button
                type="button"
                data-testid="credits-change-plan-btn"
                onClick={() => {
                  setOpen(false);
                  onOpenPlans();
                }}
                className="w-full h-9 rounded-xl border border-[#E4E4E7] bg-[#FAFAFC] hover:bg-[#18181B] hover:text-white hover:border-[#18181B] text-[12.5px] font-medium text-[#18181B] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Cambiar de plan</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
