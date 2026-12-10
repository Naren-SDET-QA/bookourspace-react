import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import SafeImage from '../SafeImage';

interface PgPhotoSideViewProps {
  title: string;
  photos: string[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
}

/**
 * Side-view PG photo gallery: large photo on the left, thumbnail strip on the
 * right. Escape closes this overlay without closing the listing underneath.
 */
export function PgPhotoSideView({ title, photos, index, onIndex, onClose }: PgPhotoSideViewProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const safePhotos = photos.filter(Boolean);
  const total = safePhotos.length;
  const current = total === 0 ? 0 : ((index % total) + total) % total;
  const src = safePhotos[current] || '';

  useEffect(() => {
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        onClose();
        return;
      }
      if (total < 2) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        onIndex((current + 1) % total);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onIndex((current - 1 + total) % total);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey, true);
    };
  }, [current, onClose, onIndex, total]);

  if (total === 0) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex bg-slate-950/95 text-white"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} photos`}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between px-4">
          <p className="text-sm font-semibold">
            {current + 1} / {total}
          </p>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"
            aria-label="Close photo gallery"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>
        <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-6">
          {total > 1 && (
            <button
              type="button"
              onClick={() => onIndex((current - 1 + total) % total)}
              className="absolute left-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              aria-label="Previous photo"
            >
              <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            </button>
          )}
          <SafeImage
            category="pg"
            src={src}
            alt={`${title} photo ${current + 1}`}
            className="max-h-full max-w-full object-contain"
          />
          {total > 1 && (
            <button
              type="button"
              onClick={() => onIndex((current + 1) % total)}
              className="absolute right-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              aria-label="Next photo"
            >
              <ChevronRight className="h-6 w-6" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <aside className="hidden h-full w-28 shrink-0 overflow-y-auto border-l border-white/10 bg-black/40 p-2 sm:block md:w-36" aria-label="Photo side view">
        <div className="grid gap-2">
          {safePhotos.map((photo, photoIndex) => (
            <button
              key={`${photo}-${photoIndex}`}
              type="button"
              onClick={() => onIndex(photoIndex)}
              aria-current={photoIndex === current ? 'true' : undefined}
              aria-label={`Show photo ${photoIndex + 1}`}
              className={`overflow-hidden rounded-lg border-2 ${photoIndex === current ? 'border-white' : 'border-transparent opacity-70 hover:opacity-100'}`}
            >
              <SafeImage category="pg" src={photo} alt="" className="aspect-[4/3] w-full object-cover" />
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}
