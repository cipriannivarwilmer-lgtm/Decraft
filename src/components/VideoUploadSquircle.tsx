import { useRef, useState } from 'react';
import { motion } from 'motion/react';

interface VideoUploadSquircleProps {
  onSelectVideoFile: (file: File) => void;
  onUseDemoVideo: () => void;
}

export function VideoUploadSquircle({
  onSelectVideoFile,
  onUseDemoVideo,
}: VideoUploadSquircleProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectVideoFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('video/')) {
      onSelectVideoFile(file);
    }
  };

  const active = isHovered || isDragging;

  return (
    <div className="flex flex-col items-center justify-center w-full h-full p-6">
      <input
        ref={inputRef}
        data-testid="video-upload-input"
        type="file"
        accept="video/*"
        className="sr-only"
        aria-label="Seleccionar video de galería"
        onChange={handleFileChange}
      />

      <motion.button
        type="button"
        data-testid="upload-video-squircle-btn"
        onClick={() => inputRef.current?.click()}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocus={() => setIsHovered(true)}
        onBlur={() => setIsHovered(false)}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        initial={{ opacity: 0, scale: 0.88, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: -8 }}
        whileHover={{ y: -5, scale: 1.025 }}
        whileTap={{ scale: 0.965 }}
        transition={{ type: 'spring', stiffness: 330, damping: 24 }}
        className={[
          'group relative flex flex-col items-center justify-center',
          'w-48 h-48 sm:w-52 sm:h-52 p-5 squircle-30 cursor-pointer select-none',
          'transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-4',
          isDragging
            ? 'bg-sky-50/70 border-2 border-dashed border-sky-400 shadow-[0_18px_40px_-14px_rgba(14,165,233,0.2)]'
            : 'bg-[#FAFAFB] hover:bg-white border border-neutral-200/85 hover:border-neutral-300 shadow-[0_12px_32px_-14px_rgba(0,0,0,0.09)] hover:shadow-[0_20px_44px_-14px_rgba(0,0,0,0.14)]',
        ].join(' ')}
      >
        {/* Cute animated Video Folder / Clapper & Audio Objects SVG */}
        <div className="relative w-24 h-24 flex items-center justify-center">
          <motion.div
            aria-hidden="true"
            className="absolute bottom-1 w-16 h-2.5 rounded-full bg-neutral-900/10 blur-[3px]"
            animate={{ scaleX: active ? 1.08 : 0.95, opacity: active ? 0.16 : 0.1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
          />

          <svg
            viewBox="0 0 120 110"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full overflow-visible"
            aria-hidden="true"
          >
            {/* Floating Music Note Left */}
            <motion.g
              animate={{
                y: active ? -12 : -2,
                x: active ? -5 : 0,
                rotate: active ? -12 : -4,
              }}
              transition={{ type: 'spring', stiffness: 340, damping: 20 }}
            >
              <rect
                x="18"
                y="24"
                width="26"
                height="32"
                rx="7"
                fill="#EFF6FF"
                stroke="#BFDBFE"
                strokeWidth="1.2"
              />
              <path
                d="M33 34V44.5C33 46.1569 31.6569 47.5 30 47.5C28.3431 47.5 27 46.1569 27 44.5C27 42.8431 28.3431 41.5 30 41.5C30.7 41.5 31.3 41.7 31.8 42.1V35.5L36.5 34V37L33 38"
                stroke="#3B82F6"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </motion.g>

            {/* Floating Video Frame Right */}
            <motion.g
              animate={{
                y: active ? -13 : -3,
                x: active ? 5 : 0,
                rotate: active ? 10 : 5,
              }}
              transition={{ type: 'spring', stiffness: 320, damping: 20, delay: 0.03 }}
            >
              <rect
                x="72"
                y="22"
                width="30"
                height="34"
                rx="7"
                fill="#F5F3FF"
                stroke="#DDD6FE"
                strokeWidth="1.2"
              />
              <rect x="78" y="29" width="18" height="13" rx="3" fill="#A78BFA" />
              <path d="M85 32.5L90.5 35.5L85 38.5V32.5Z" fill="#FFFFFF" />
            </motion.g>

            {/* Main Soft Video Card Center */}
            <motion.g
              animate={{
                y: active ? -4 : 0,
                scale: active ? 1.04 : 1,
              }}
              transition={{ type: 'spring', stiffness: 320, damping: 22 }}
              style={{ originX: '60px', originY: '66px' }}
            >
              <rect
                x="24"
                y="38"
                width="72"
                height="50"
                rx="14"
                fill="#18181B"
              />
              <rect
                x="29"
                y="43"
                width="62"
                height="40"
                rx="10"
                fill="#27272A"
              />
              {/* Play triangle inside center card */}
              <circle cx="60" cy="63" r="12" fill="#FFFFFF" fillOpacity="0.94" />
              <path d="M57 58L66 63L57 68V58Z" fill="#18181B" />

              {/* Upload arrow badge */}
              <motion.g
                animate={{ y: active ? -2 : 0 }}
                transition={{ type: 'spring', stiffness: 380, damping: 20 }}
              >
                <circle cx="91" cy="82" r="12" fill="#0EA5E9" stroke="#FFFFFF" strokeWidth="2.5" />
                <path
                  d="M91 86.5V77.5M91 77.5L87.5 81M91 77.5L94.5 81"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </motion.g>
            </motion.g>
          </svg>
        </div>

        <span className="mt-2 font-display text-[15px] font-semibold text-neutral-800 whitespace-nowrap">
          Subir video
        </span>
        <span className="mt-0.5 text-[11.5px] text-neutral-400 whitespace-nowrap">
          Desde tu galería
        </span>
      </motion.button>

      <motion.button
        type="button"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.25 }}
        onClick={onUseDemoVideo}
        className="mt-4 text-[12.5px] font-medium text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
      >
        O abrir con video de ejemplo
      </motion.button>
    </div>
  );
}
