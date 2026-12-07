import { useState } from 'react';
import { motion } from 'motion/react';
import type { FolderAccent } from '../utils/workspaceLogic';
import { FolderIllustration } from './FolderIllustration';

interface SquircleCardProps {
  label: string;
  sublabel?: string;
  accent?: FolderAccent;
  isCreate?: boolean;
  isActive?: boolean;
  onClick: () => void;
  delay?: number;
  testId?: string;
}

export function SquircleCard({
  label,
  sublabel,
  accent = 'amber',
  isCreate = false,
  isActive = false,
  onClick,
  delay = 0,
  testId,
}: SquircleCardProps) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <motion.button
      type="button"
      layout
      data-testid={testId}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsHovered(true)}
      onBlur={() => setIsHovered(false)}
      initial={{ opacity: 0, scale: 0.88, y: 14 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.88, y: 10 }}
      whileHover={{ y: -5, scale: 1.025 }}
      whileTap={{ scale: 0.965, y: 0 }}
      transition={{
        type: 'spring',
        stiffness: 340,
        damping: 26,
        delay,
      }}
      className={[
        'group relative flex flex-col items-center justify-center',
        'w-44 h-44 sm:w-48 sm:h-48 p-5',
        'squircle-30 cursor-pointer select-none',
        'transition-colors duration-200',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-4',
        isActive
          ? 'bg-neutral-50 border border-neutral-300 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.12)]'
          : 'bg-[#FAFAFB] hover:bg-white border border-neutral-200/80 hover:border-neutral-300/90 shadow-[0_10px_28px_-14px_rgba(0,0,0,0.09)] hover:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.14)]',
      ].join(' ')}
    >
      <FolderIllustration
        accent={accent}
        isHovered={isHovered}
        isOpen={isActive}
        isCreateMode={isCreate}
        size="lg"
      />

      <span className="mt-2 font-display text-[14.5px] font-semibold text-neutral-800 whitespace-nowrap max-w-[146px] truncate">
        {label}
      </span>

      {sublabel && (
        <span className="mt-0.5 text-[11.5px] font-normal text-neutral-400 tabular-nums whitespace-nowrap">
          {sublabel}
        </span>
      )}
    </motion.button>
  );
}
