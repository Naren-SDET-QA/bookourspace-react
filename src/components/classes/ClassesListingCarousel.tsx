import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CourseListing } from '../../data/classesTimingsData';
import { pickKindShowcase } from './classesListingKind';
import { ClassesServiceCard } from './ClassesServiceCard';
import {
  fillShelf,
  type ClassesShelfDef,
  type ShelfCardItem,
} from './classesShelfCatalog';

type CarouselProps = {
  title: string;
  count: number;
  items: ShelfCardItem[];
  onOpen: (course: CourseListing) => void;
  onViewAll?: () => void;
  showHeading?: boolean;
};

export function ClassesListingCarousel({ title, count, items, onOpen, onViewAll, showHeading = true }: CarouselProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const syncArrows = useCallback(() => {
    const node = scroller.current;
    if (!node) return;
    const max = node.scrollWidth - node.clientWidth - 4;
    setCanPrev(node.scrollLeft > 4);
    setCanNext(max > 4 && node.scrollLeft < max);
  }, []);

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    syncArrows();
    node.addEventListener('scroll', syncArrows, { passive: true });
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncArrows) : null;
    observer?.observe(node);
    return () => {
      node.removeEventListener('scroll', syncArrows);
      observer?.disconnect();
    };
  }, [syncArrows, items.length]);

  const scrollByPage = (direction: -1 | 1) => {
    const node = scroller.current;
    if (!node) return;
    node.scrollBy({ left: direction * node.clientWidth * 0.9, behavior: 'smooth' });
  };

  return (
    <section className="relative pt-1" aria-label={title}>
      <div className="mb-3 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          {showHeading ? (
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h2 className="truncate text-[16px] font-semibold tracking-tight text-[#222] sm:text-[18px]">{title}</h2>
              {count > 0 ? (
                <span className="text-[12px] font-medium text-[#6a6a6a]">
                  {count} {count === 1 ? 'listing' : 'listings'}
                </span>
              ) : null}
            </div>
          ) : (
            <span className="sr-only">{title}</span>
          )}
        </div>
        {onViewAll ? (
          <button
            type="button"
            onClick={onViewAll}
            aria-label={`View all ${title}`}
            className="shrink-0 text-[13px] font-semibold text-[#222] underline decoration-[#ddd] underline-offset-4 hover:decoration-[#222]"
          >
            View all
          </button>
        ) : null}
        <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
          <button
            type="button"
            onClick={() => scrollByPage(-1)}
            disabled={!canPrev}
            aria-label={`Previous ${title} listings`}
            className="grid h-8 w-8 place-items-center rounded-full border border-[#b0b0b0] bg-white text-[#222] shadow-sm disabled:cursor-default disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => scrollByPage(1)}
            disabled={!canNext}
            aria-label={`Next ${title} listings`}
            className="grid h-8 w-8 place-items-center rounded-full border border-[#b0b0b0] bg-white text-[#222] shadow-sm disabled:cursor-default disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      <div ref={scroller} className="bos-listing-carousel">
        {items.map((item) => (
          <ClassesServiceCard key={item.id} course={item} onOpen={onOpen} layout="shelf" />
        ))}
      </div>
    </section>
  );
}

export function ClassesSectionShelves({
  shelves,
  courses,
  onOpen,
  onViewAll,
  titleMode = 'full',
  inventory,
}: {
  shelves: ClassesShelfDef[];
  courses: CourseListing[];
  onOpen: (course: CourseListing) => void;
  onViewAll?: (shelf: ClassesShelfDef) => void;
  /** Subject-only titles on a class page so the page heading stays unique. */
  titleMode?: 'full' | 'subject';
  /** Unfiltered catalogue used to decide whether sample cards are allowed. */
  inventory?: CourseListing[];
}) {
  if (shelves.length === 0) return null;
  return (
    <div className="space-y-7 sm:space-y-8">
      {shelves.map((shelf) => {
        const items = fillShelf(courses, shelf, inventory);
        if (items.length === 0) return null;
        const count = items.length;
        return (
          <ClassesListingCarousel
            key={shelf.id}
            title={titleMode === 'subject' ? shelf.subjectLabel : shelf.title}
            count={count}
            items={items}
            onOpen={onOpen}
            onViewAll={onViewAll ? () => onViewAll(shelf) : undefined}
          />
        );
      })}
    </div>
  );
}

export function ClassesListingsStrip({
  title,
  courses,
  onOpen,
  onViewAll,
  showHeading = true,
}: {
  title: string;
  courses: CourseListing[];
  onOpen: (course: CourseListing) => void;
  onViewAll?: () => void;
  showHeading?: boolean;
}) {
  if (courses.length === 0) return null;
  return (
    <ClassesListingCarousel
      title={title}
      count={courses.length}
      items={courses}
      onOpen={onOpen}
      onViewAll={onViewAll}
      showHeading={showHeading}
    />
  );
}

export function ClassesKindShowcase({
  courses,
  onOpen,
}: {
  courses: CourseListing[];
  onOpen: (course: CourseListing) => void;
}) {
  const picked = pickKindShowcase(courses);
  if (picked.length === 0) return null;
  return (
    <div className="mt-3">
      <ClassesListingCarousel
        title="Admissions, tuition and training"
        count={picked.length}
        items={picked}
        onOpen={onOpen}
      />
    </div>
  );
}
