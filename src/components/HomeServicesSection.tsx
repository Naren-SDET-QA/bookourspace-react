import type { MarketplaceListing } from '../types/marketplace';
import { HomeTriangleExperience } from './HomeTriangleExperience';
import type { ServicesStyle } from '../lib/sectionStyleSettings';

interface HomeServicesSectionProps {
  listings: MarketplaceListing[];
  isLoading?: boolean;
  initialCategoryId?: string;
  /** Voice / hub search text applied to the locked Style 2 (triangle) search. */
  incomingSearchQuery?: string;
  incomingSearchNonce?: number;
  onOpenVoiceSearch?: () => void;
  /** Published admin label (live-page config). Unused while Style 2 is locked. */
  moduleLabel?: string;
  moduleHeadline?: string;
  onClose: () => void;
  /** Render in the page flow under the common header instead of as a full-screen dialog. */
  inline?: boolean;
  /** Centrally published style. Services always render Style 2 (triangle). */
  style?: ServicesStyle;
}

/**
 * Customer Services is locked to Style 2 (triangle). Style 1 and Style 3 stay
 * out of the UI so a stored preference or `#services/old` cannot reopen them.
 */
export function HomeServicesSection({
  incomingSearchQuery,
  incomingSearchNonce = 0,
  onOpenVoiceSearch,
  onClose,
  inline = false,
}: HomeServicesSectionProps) {
  return (
    <div
      className={
        inline
          ? 'flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100'
          : 'fixed inset-0 z-[71] flex flex-col overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100'
      }
      role={inline ? undefined : 'dialog'}
      aria-modal={inline ? undefined : true}
      aria-labelledby="services-section-title"
      data-testid="services-triangle-shell"
    >
      <h1 id="services-section-title" className="sr-only">
        BookOurSpace Services
      </h1>
      <HomeTriangleExperience
        inline={inline}
        onClose={onClose}
        incomingQuery={incomingSearchQuery}
        incomingNonce={incomingSearchNonce}
        onOpenVoiceSearch={onOpenVoiceSearch}
      />
    </div>
  );
}
