import { useEffect, useState } from 'react';

export const DEFAULT_YAYASAN_LOGO = '/src/assets/images/logo_yayasan_islami_1796390802228.jpg';

interface FoundationLogoProps {
  src?: string;
  alt?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<FoundationLogoProps['size']>, string> = {
  xs: 'w-8 h-8 rounded-md',
  sm: 'w-9 h-9 rounded-lg',
  md: 'w-12 h-12 rounded-xl',
  lg: 'w-16 h-16 rounded-xl',
};

export function FoundationLogo({
  src,
  alt = 'Logo Yayasan Cendekia Nusantara',
  size = 'sm',
  className = '',
}: FoundationLogoProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = src || DEFAULT_YAYASAN_LOGO;
  const sizeCls = SIZE_CLASSES[size];

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (failed || !resolvedSrc) {
    return (
      <div
        className={`${sizeCls} ${className} bg-emerald-900 border border-amber-600/50 flex items-center justify-center shrink-0`}
        aria-label={alt}
      >
        <svg viewBox="0 0 32 32" className="w-3/5 h-3/5 text-amber-300" aria-hidden="true">
          <rect
            x="6"
            y="6"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <rect
            x="6"
            y="6"
            width="20"
            height="20"
            transform="rotate(45 16 16)"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <circle cx="16" cy="16" r="3.5" fill="currentColor" />
        </svg>
      </div>
    );
  }

  return (
    <img
      key={resolvedSrc}
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeCls} ${className} object-cover bg-white border border-amber-700/25 shrink-0`}
    />
  );
}
