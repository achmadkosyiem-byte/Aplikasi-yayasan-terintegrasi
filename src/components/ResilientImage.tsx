import { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';

interface ResilientImageProps {
  src?: string;
  alt: string;
  fallbackTitle: string;
  fallbackSubtitle?: string;
  className?: string;
}

export function ResilientImage({
  src,
  alt,
  fallbackTitle,
  fallbackSubtitle,
  className = 'w-full h-full object-cover',
}: ResilientImageProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
    return (
      <div
        className="w-full h-full bg-gradient-to-br from-slate-100 via-slate-50 to-emerald-50/60 flex flex-col items-center justify-center p-6 text-center select-none"
        role="img"
        aria-label={alt}
      >
        <div className="w-10 h-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-emerald-800 mb-3">
          <Building2 className="w-5 h-5" />
        </div>
        <p className="text-sm font-medium text-slate-800 line-clamp-2 max-w-[24ch]">
          {fallbackTitle}
        </p>
        {fallbackSubtitle && (
          <p className="text-xs text-slate-500 mt-1">{fallbackSubtitle}</p>
        )}
      </div>
    );
  }

  return (
    <img
      key={src}
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
