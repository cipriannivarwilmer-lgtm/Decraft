import { motion } from 'motion/react';
import type { FolderAccent } from '../utils/workspaceLogic';

interface FolderIllustrationProps {
  accent?: FolderAccent;
  isHovered?: boolean;
  isOpen?: boolean;
  isCreateMode?: boolean;
  size?: 'md' | 'lg';
}

const FOLDER_PALETTES: Record<
  FolderAccent,
  {
    back: string;
    pocket: string;
    frontTop: string;
    frontBottom: string;
    stroke: string;
    highlight: string;
  }
> = {
  amber: {
    back: '#E59A2D',
    pocket: '#C87F18',
    frontTop: '#FFC966',
    frontBottom: '#F5A623',
    stroke: '#D98A1A',
    highlight: 'rgba(255, 255, 255, 0.55)',
  },
  sky: {
    back: '#3B82F6',
    pocket: '#2563EB',
    frontTop: '#93C5FD',
    frontBottom: '#60A5FA',
    stroke: '#3B82F6',
    highlight: 'rgba(255, 255, 255, 0.55)',
  },
  rose: {
    back: '#E11D48',
    pocket: '#BE123C',
    frontTop: '#FDA4AF',
    frontBottom: '#FB7185',
    stroke: '#E11D48',
    highlight: 'rgba(255, 255, 255, 0.5)',
  },
  emerald: {
    back: '#059669',
    pocket: '#047857',
    frontTop: '#6EE7B7',
    frontBottom: '#34D399',
    stroke: '#059669',
    highlight: 'rgba(255, 255, 255, 0.5)',
  },
};

export function FolderIllustration({
  accent = 'amber',
  isHovered = false,
  isOpen = false,
  isCreateMode = false,
  size = 'lg',
}: FolderIllustrationProps) {
  const palette = FOLDER_PALETTES[accent];
  const lifted = isHovered || isOpen;
  const dims = size === 'lg' ? 'w-24 h-24' : 'w-20 h-20';

  return (
    <div className={`relative flex items-center justify-center select-none ${dims}`}>
      {/* Soft ambient ground shadow */}
      <motion.div
        aria-hidden="true"
        className="absolute bottom-1.5 w-16 h-2.5 rounded-full bg-neutral-900/10 blur-[3px]"
        animate={{
          scaleX: lifted ? 1.08 : 0.96,
          opacity: lifted ? 0.16 : 0.1,
        }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      />

      <svg
        viewBox="0 0 120 110"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`frontGrad-${accent}`} x1="60" y1="42" x2="60" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.frontTop} />
            <stop offset="100%" stopColor={palette.frontBottom} />
          </linearGradient>
          <linearGradient id={`backGrad-${accent}`} x1="60" y1="20" x2="60" y2="85" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.back} />
            <stop offset="100%" stopColor={palette.pocket} />
          </linearGradient>
        </defs>

        {/* Back Folder Shell with Tab */}
        <path
          d="M14 29C14 23.4772 18.4772 19 24 19H44.5C47.7 19 50.7 20.5 52.6 23L56 27.5C57.2 29 59 30 61 30H96C101.523 30 106 34.4772 106 40V84C106 89.5228 101.523 94 96 94H24C18.4772 94 14 89.5228 14 84V29Z"
          fill={`url(#backGrad-${accent})`}
        />

        {/* Inner dark pocket shadow */}
        <rect x="18" y="34" width="84" height="50" rx="8" fill={palette.pocket} opacity="0.65" />

        {/* OBJECT 1 (Left): Crisp Lined Document / Note Card */}
        <motion.g
          animate={{
            y: lifted ? -11 : -2,
            x: lifted ? -4 : 0,
            rotate: lifted ? -10 : -5,
          }}
          transition={{ type: 'spring', stiffness: 360, damping: 22 }}
          style={{ originX: '36px', originY: '62px' }}
        >
          <rect
            x="22"
            y="24"
            width="30"
            height="38"
            rx="5"
            fill="#FFFFFF"
            stroke="#E5E7EB"
            strokeWidth="1.2"
          />
          <rect x="27" y="30" width="14" height="3.2" rx="1.6" fill="#60A5FA" />
          <rect x="27" y="36.5" width="20" height="2" rx="1" fill="#D1D5DB" />
          <rect x="27" y="41" width="17" height="2" rx="1" fill="#D1D5DB" />
          <rect x="27" y="45.5" width="12" height="2" rx="1" fill="#E5E7EB" />
        </motion.g>

        {/* OBJECT 2 (Center-Right): Coral/Pink Photo/Design Card */}
        <motion.g
          animate={{
            y: lifted ? -14 : -3,
            x: lifted ? 3 : 0,
            rotate: lifted ? 8 : 4,
          }}
          transition={{ type: 'spring', stiffness: 340, damping: 21, delay: 0.02 }}
          style={{ originX: '64px', originY: '60px' }}
        >
          <rect
            x="48"
            y="20"
            width="32"
            height="38"
            rx="6"
            fill="#FFF1F2"
            stroke="#FECDD3"
            strokeWidth="1.2"
          />
          <rect x="52.5" y="25" width="23" height="15" rx="3" fill="#FDA4AF" />
          <circle cx="58.5" cy="30.5" r="2.3" fill="#FFF1F2" />
          <path d="M54 38.5L59.5 33L64 37L67.5 34L74 38.5H54Z" fill="#FB7185" />
          <rect x="53" y="43.5" width="16" height="2.2" rx="1.1" fill="#FECDD3" />
        </motion.g>

        {/* OBJECT 3 (Far Right): Mint Sketch / Sticky Pad */}
        <motion.g
          animate={{
            y: lifted ? -9 : -1,
            x: lifted ? 6 : 0,
            rotate: lifted ? 14 : 7,
          }}
          transition={{ type: 'spring', stiffness: 320, damping: 20, delay: 0.04 }}
          style={{ originX: '84px', originY: '64px' }}
        >
          <rect
            x="70"
            y="26"
            width="25"
            height="34"
            rx="5"
            fill="#ECFDF5"
            stroke="#A7F3D0"
            strokeWidth="1.2"
          />
          <circle cx="82.5" cy="36" r="5" fill="#34D399" opacity="0.85" />
          <path
            d="M80.3 36L81.8 37.5L85 34.3"
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </motion.g>

        {/* OBJECT 4 (Peeking Pencil / Stylus) */}
        <motion.g
          animate={{
            y: lifted ? -15 : -3,
            x: lifted ? -1 : 0,
            rotate: lifted ? -4 : 1,
          }}
          transition={{ type: 'spring', stiffness: 380, damping: 22, delay: 0.03 }}
          style={{ originX: '48px', originY: '58px' }}
        >
          <rect x="44" y="15" width="6" height="32" rx="2.5" fill="#818CF8" />
          <rect x="44" y="15" width="6" height="6" rx="2" fill="#FDA4AF" />
          <rect x="44" y="20" width="6" height="2" fill="#E0E7FF" />
        </motion.g>

        {/* Front Folder Flap (tilts gently forward when hovered/open) */}
        <motion.g
          animate={{
            y: lifted ? 3 : 0,
            scaleY: lifted ? 0.93 : 1,
          }}
          transition={{ type: 'spring', stiffness: 320, damping: 24 }}
          style={{ originX: '60px', originY: '94px' }}
        >
          <path
            d="M11 49C11 44.5817 14.5817 41 19 41H101C105.418 41 109 44.5817 109 49L105.6 85C105.1 90.1 100.8 94 95.6 94H24.4C19.2 94 14.9 90.1 14.4 85L11 49Z"
            fill={`url(#frontGrad-${accent})`}
            stroke={palette.stroke}
            strokeOpacity="0.35"
            strokeWidth="1.2"
          />
          {/* Top glossy highlight rim */}
          <path
            d="M19 42.5H101"
            stroke={palette.highlight}
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Cute minimal folder notch / badge */}
          <rect x="46" y="62" width="28" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.45" />
          {isCreateMode && (
            <g transform="translate(82, 66)">
              <circle cx="12" cy="12" r="12" fill="#18181B" />
              <path
                d="M12 7.5V16.5M7.5 12H16.5"
                stroke="#FFFFFF"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </g>
          )}
        </motion.g>
      </svg>
    </div>
  );
}
