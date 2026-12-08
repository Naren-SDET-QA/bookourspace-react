import { ArrowLeft } from 'lucide-react';

export const MODULE_HOME_BACK_NAME = 'Back to Home';
export const MODULE_HOME_BACK_LABEL = 'Home';

/**
 * Named back control for every marketplace module. The destination is the
 * Super-App home hub. The word "Home" stays visible on phone and desktop.
 */
export function ModuleHomeBackButton({
  onClick,
  className = '',
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      data-testid="module-home-back"
      onClick={onClick}
      title={MODULE_HOME_BACK_NAME}
      aria-label={MODULE_HOME_BACK_NAME}
      className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 text-[11px] font-black text-[#4338CA] transition hover:bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/90 dark:text-indigo-300 ${className}`.trim()}
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{MODULE_HOME_BACK_LABEL}</span>
    </button>
  );
}
