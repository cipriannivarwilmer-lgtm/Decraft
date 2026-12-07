import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { buildThinkingPlan } from '../utils/thinkingSteps';

interface ThinkingTimelineCardProps {
  prompt: string;
  hasVideo: boolean;
  videoName?: string;
}

type StepPhase = 'pending' | 'active' | 'done';

export function ThinkingTimelineCard({
  prompt,
  hasVideo,
  videoName,
}: ThinkingTimelineCardProps) {
  const plan = useMemo(
    () => buildThinkingPlan(prompt, hasVideo, videoName),
    [prompt, hasVideo, videoName],
  );

  const [step1, setStep1] = useState<StepPhase>('active');
  const [step2, setStep2] = useState<StepPhase>('pending');
  const [step3, setStep3] = useState<StepPhase>('pending');
  const [step4, setStep4] = useState<StepPhase>('pending');
  const [subOpen, setSubOpen] = useState(false);
  const [subActive, setSubActive] = useState<[boolean, boolean, boolean]>([
    false,
    false,
    false,
  ]);
  const [subDone, setSubDone] = useState<[boolean, boolean, boolean]>([
    false,
    false,
    false,
  ]);
  const [du1, setDu1] = useState(0);
  const [du2, setDu2] = useState(0);

  useEffect(() => {
    setStep1('active');
    setStep2('pending');
    setStep3('pending');
    setStep4('pending');
    setSubOpen(false);
    setSubActive([false, false, false]);
    setSubDone([false, false, false]);
    setDu1(0);
    setDu2(0);

    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => {
      timers.push(window.setTimeout(fn, ms));
    };

    // Real-feeling smooth pacing tailored to live AI chat latency (~1–5s)
    at(700, () => {
      setStep1('done');
      setDu1(1);
    });
    at(880, () => {
      setStep2('active');
    });
    at(1650, () => {
      setStep2('done');
      setDu2(2);
    });
    at(1820, () => {
      setStep3('active');
    });
    at(2020, () => {
      setSubOpen(true);
      setSubActive([true, false, false]);
    });
    at(2850, () => {
      setSubDone([true, false, false]);
      setSubActive([true, true, false]);
    });
    at(3700, () => {
      setSubDone([true, true, false]);
      setSubActive([true, true, true]);
    });
    at(4700, () => {
      setSubDone([true, true, true]);
      setStep3('done');
      setStep4('active');
    });

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [prompt]);

  return (
    <motion.div
      data-testid="thinking-timeline-card"
      initial={{ opacity: 0, y: 10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.98 }}
      transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      className="thinking-card"
      aria-live="polite"
      aria-label="Progreso de pensamiento de la IA"
    >
      <ul className="thinking-list">
        {/* Step 1: Pensando */}
        <li className={`thinking-step s1 ${step1}`}>
          <div className="thinking-head">
            <span className="thinking-node">
              <i className="thinking-dot" />
              <svg className="thinking-ck" viewBox="0 0 12 12">
                <path pathLength={1} d="M2.8 6.4l2.2 2.2 4.2-4.6" />
              </svg>
            </span>
            <span className="thinking-title">{plan.step1Title}</span>
            <span className="thinking-meta">
              <em className="thinking-st">{plan.step1Status}</em>
              <em className="thinking-du">{du1}s</em>
            </span>
          </div>
        </li>

        {/* Step 2: Leyendo / Analizando */}
        <li className={`thinking-step s2 ${step2}`}>
          <div className="thinking-head">
            <span className="thinking-node">
              <i className="thinking-dot" />
              <svg className="thinking-ck" viewBox="0 0 12 12">
                <path pathLength={1} d="M2.8 6.4l2.2 2.2 4.2-4.6" />
              </svg>
            </span>
            <span className="thinking-title">{plan.step2Title}</span>
            <span className="thinking-meta">
              <em className="thinking-st">{plan.step2Status}</em>
              <em className="thinking-du">{du2}s</em>
            </span>
          </div>
        </li>

        {/* Step 3: Ejecutando / Redactando + Sub-steps */}
        <li className={`thinking-step s3 ${step3} ${subOpen ? 'open' : ''}`}>
          <div className="thinking-head">
            <span className="thinking-node">
              <i className="thinking-dot" />
              <svg className="thinking-ck" viewBox="0 0 12 12">
                <path pathLength={1} d="M2.8 6.4l2.2 2.2 4.2-4.6" />
              </svg>
            </span>
            <span className="thinking-title">{plan.step3Title}</span>
            <span className="thinking-meta">
              <em className="thinking-st">{plan.step3Status}</em>
            </span>
          </div>

          <div className="thinking-sub">
            <svg className="thinking-rc top" viewBox="0 0 15 20">
              <path pathLength={1} d="M1 0C1 11 14 8 14 20" />
            </svg>
            <i className="thinking-rl" />
            <svg className="thinking-rc bot" viewBox="0 0 15 22.5">
              <path pathLength={1} d="M14 0C14 12 1 9 1 22.5" />
            </svg>
            <i className="thinking-flow" />

            {plan.subSteps.map((sub, idx) => (
              <div
                key={sub.activeText}
                className={`thinking-si ${subActive[idx] ? 'on' : ''} ${
                  subDone[idx] ? 'done' : ''
                }`}
              >
                <span className="thinking-sd" />
                <span className="thinking-txt">
                  <b className="thinking-ta">{sub.activeText}</b>
                  <b className="thinking-td">{sub.doneText}</b>
                </span>
              </div>
            ))}
          </div>
        </li>

        {/* Step 4 */}
        <li className={`thinking-step s4 ${step4}`}>
          <div className="thinking-head">
            <span className="thinking-node">
              <i className="thinking-dot" />
            </span>
            <span className="thinking-title">{plan.step4Title}</span>
          </div>
        </li>

        {/* Step 5 */}
        <li className="thinking-step s5">
          <div className="thinking-head">
            <span className="thinking-node">
              <svg className="thinking-lk" viewBox="0 0 12 12">
                <rect x="2.4" y="5.3" width="7.2" height="5" rx="1.3" />
                <path d="M4 5.3V4a2 2 0 014 0v1.3" />
              </svg>
            </span>
            <span className="thinking-title">{plan.step5Title}</span>
            <span className="thinking-meta">
              <em className="thinking-pill">{plan.step5Pill}</em>
            </span>
          </div>
        </li>
      </ul>
    </motion.div>
  );
}
