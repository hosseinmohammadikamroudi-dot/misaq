import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

interface ModalProps {
  titleId: string;
  testId: string;
  onClose: () => void;
  /** بستن با Esc و کلیک روی پس‌زمینه (برای منوی توقف خاموش است؛ Esc در صحنه مدیریت می‌شود). */
  dismissible?: boolean;
  showClose?: boolean;
  closeLabel?: string;
  wide?: boolean;
  children: ReactNode;
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** پوستهٔ مودال دسترسی‌پذیر: نقش dialog، تلهٔ فوکوس، بستن با Esc و بازگرداندن فوکوس. */
export function Modal({
  titleId,
  testId,
  onClose,
  dismissible = true,
  showClose = true,
  closeLabel = 'بستن',
  wide = false,
  children,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const getFocusable = (): HTMLElement[] =>
      Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (element) => !element.hasAttribute('hidden') && element.tabIndex !== -1,
      );

    const first = getFocusable()[0];
    (first ?? dialog).focus();

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && dismissible) {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = getFocusable();
      if (items.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      const index = active ? items.indexOf(active) : -1;
      if (event.shiftKey) {
        if (index <= 0) {
          event.preventDefault();
          items[items.length - 1].focus();
        }
      } else if (index === -1 || index === items.length - 1) {
        event.preventDefault();
        items[0].focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      if (previous?.isConnected) previous.focus();
    };
  }, [dismissible]);

  return (
    <div
      className="modal-backdrop"
      data-testid="modal-backdrop"
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`modal${wide ? ' modal--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid={testId}
        tabIndex={-1}
      >
        {showClose ? (
          <button
            type="button"
            className="modal__close"
            data-testid="modal-close"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
            <span className="modal__close-text">{closeLabel}</span>
          </button>
        ) : null}
        {children}
      </div>
    </div>
  );
}
