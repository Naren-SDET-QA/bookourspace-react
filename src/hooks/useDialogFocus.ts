import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * The control that opened the current dialog. Chromium does not focus every
 * control on click, so `document.activeElement` alone is not enough: remember
 * what the pointer went down on as well.
 */
let lastPointerOpener: HTMLElement | null = null;

if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      lastPointerOpener = target?.closest<HTMLElement>('button, a[href], input, select, textarea, [tabindex]') ?? null;
    },
    true,
  );
}

/**
 * Open dialogs in mount order. A dialog can open another on top of itself (the
 * provider wizard mounts the Universal Object Editor), and both hooks listen on
 * `document`. Without this stack each listener would consume the same Escape
 * keystroke and close every open dialog at once. Only the last entry — the
 * topmost dialog — may handle Escape or Tab.
 */
const openDialogTokens: symbol[] = [];

function removeDialogToken(token: symbol): void {
  const index = openDialogTokens.lastIndexOf(token);
  if (index >= 0) openDialogTokens.splice(index, 1);
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Gives a rendered overlay the keyboard behaviour of a modal dialog:
 * focus moves into the panel on open, Tab and Shift+Tab cycle inside it,
 * Escape closes it, and focus returns to the control that opened it.
 *
 * The overlay itself owns its `role="dialog"`, `aria-modal` and
 * `aria-labelledby` attributes; this hook only manages focus and Escape.
 */
export function useDialogFocus(
  isOpen: boolean,
  onClose: () => void,
  panelRef: RefObject<HTMLElement | null>,
  initialFocusRef?: RefObject<HTMLElement | null>,
  options?: { closeOnEscape?: boolean },
) {
  // An overlay whose owner already closes it on Escape must not call onClose
  // again: the owner's listener would re-run against stale state and can
  // close the screen underneath as well.
  const closeOnEscape = options?.closeOnEscape !== false;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Read only from the effect below, so the latest target always wins.
  const initialFocusTargetRef = useRef(initialFocusRef);
  initialFocusTargetRef.current = initialFocusRef;

  useLayoutEffect(() => {
    if (!isOpen) return;

    const token = Symbol('dialog');
    openDialogTokens.push(token);
    const isTopmost = () => openDialogTokens[openDialogTokens.length - 1] === token;

    const active = document.activeElement;
    // Prefer the trusted pointer-down target when available. WebKit may move
    // activeElement to the shell while React commits the overlay, but the
    // pointer target remains the actual control that opened it.
    const opener = lastPointerOpener?.isConnected
      ? lastPointerOpener
      : active instanceof HTMLElement && active !== document.body
        ? active
        : null;

    const focusTarget = () => {
      const target =
        initialFocusTargetRef.current?.current ??
        panelRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ??
        panelRef.current;
      target?.focus?.();
    };
    focusTarget();
    // WebKit can run a sibling effect (for example SpeechRecognition startup)
    // after the layout effect and return focus to body. Re-assert the same
    // semantic target on the next paint; this is lifecycle synchronization,
    // not a test delay.
    window.requestAnimationFrame(focusTarget);

    const onKeyDown = (event: KeyboardEvent) => {
      // A dialog stacked underneath keeps its own listener; it must stay inert
      // so one Escape closes only the topmost panel.
      if (!isTopmost()) return;
      if (event.key === 'Escape') {
        if (!closeOnEscape) return;
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((element) => element.getAttribute('aria-hidden') !== 'true');
      if (!focusable.length) {
        event.preventDefault();
        panelRef.current.focus?.();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      // WebKit may move focus to the document after a native Tab step when
      // the active element was changed during a dialog re-render. Re-enter
      // the modal before allowing the next Tab to escape it.
      if (!panelRef.current.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      removeDialogToken(token);
      // An opener removed while the dialog was open can no longer take focus.
      const restore = () => {
        if (!opener?.isConnected) return;
        opener.focus?.();
      };
      restore();
      // React commits the closing render after effect cleanup. Re-apply focus
      // across the closing commit so WebKit cannot leave focus on body. This
      // bounded frame handoff follows the lifecycle, not a test sleep.
      queueMicrotask(restore);
      let frame = 0;
      const restoreAfterCommit = () => {
        if (!opener?.isConnected || document.activeElement === opener || frame++ >= 3) return;
        restore();
        window.requestAnimationFrame(restoreAfterCommit);
      };
      window.requestAnimationFrame(restoreAfterCommit);
      // Some parent shells restore their own main-content focus in a passive
      // effect after this child unmounts. Yield one event-loop turn so the
      // child opener wins that documented handoff as well.
      window.setTimeout(restore, 0);
    };
  }, [isOpen, panelRef, closeOnEscape]);
}
