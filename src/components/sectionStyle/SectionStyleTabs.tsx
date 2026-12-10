import React from 'react';

export type SectionStyleNumber = 1 | 2 | 3 | 4 | 5;

/**
 * The Style 1 / Style 2 / Style 3 switcher shown in every section.
 * Classes also exposes Style 4 (admissions marketplace) and Style 5 (image-first cards).
 * Switching changes the section immediately and keeps the deep link in sync.
 */
export function SectionStyleTabs({
  active,
  onChange,
  label,
  className = '',
  count = 3,
}: {
  active: SectionStyleNumber;
  onChange: (style: SectionStyleNumber) => void;
  label: string;
  className?: string;
  count?: 3 | 4 | 5;
}) {
  const options: Array<{ value: SectionStyleNumber; label: string }> = [
    { value: 1, label: 'Style 1' },
    { value: 2, label: 'Style 2' },
    { value: 3, label: 'Style 3' },
    ...(count >= 4 ? [{ value: 4 as const, label: 'Style 4' }] : []),
    ...(count >= 5 ? [{ value: 5 as const, label: 'Style 5' }] : []),
  ];
  return (
    <div className={`flex justify-center px-2 py-2 sm:px-3 ${className}`}>
      <div
        className="no-scrollbar inline-flex max-w-full items-center overflow-x-auto overscroll-contain rounded-full border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-900"
        role="group"
        aria-label={label}
      >
        {options.map((option) => {
          const selected = active === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={`min-h-9 shrink-0 rounded-full px-3 text-xs font-bold transition sm:px-4 ${
                selected
                  ? 'bg-[#4A148C] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default SectionStyleTabs;
