import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useAppStore } from '../../core/appStore';
import { fa } from '../format';

interface BlockingOverlayProps {
  testId: string;
  labelledBy: string;
  buttonTestId: string;
  buttonLabel: string;
  onContinue: () => void;
  children: ReactNode;
}

/** پوشش توقف‌کنندهٔ بازی (جانشینی/شکست نرم): فوکوس را روی تنها دکمه نگه می‌دارد. */
function BlockingOverlay({
  testId,
  labelledBy,
  buttonTestId,
  buttonLabel,
  onContinue,
  children,
}: BlockingOverlayProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    buttonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Tab') {
        event.preventDefault();
        buttonRef.current?.focus();
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);

  return (
    <div className="overlay-backdrop" data-testid={testId}>
      <section
        className="overlay-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
      >
        {children}
        <button
          ref={buttonRef}
          type="button"
          className="btn btn--primary btn--wide overlay-card__action"
          data-testid={buttonTestId}
          onClick={onContinue}
        >
          {buttonLabel}
        </button>
      </section>
    </div>
  );
}

/** پوشش جانشینی مأمور پس از دستگیری: یادبود، نام جدید و وضعیت چک‌پوینت. */
export function SubstitutionOverlay() {
  const substitution = useAppStore((state) => state.substitution);
  const continueAfterCapture = useAppStore((state) => state.continueAfterCapture);

  if (!substitution) return null;

  const { fallen, replacement, fallenCount, evidenceTaken, targetDone } = substitution;

  return (
    <BlockingOverlay
      testId="substitution-overlay"
      labelledBy="substitution-title"
      buttonTestId="substitution-continue"
      buttonLabel="ادامه"
      onContinue={continueAfterCapture}
    >
      <p className="eyebrow">
        <span className="eyebrow__line" aria-hidden="true" />
        یادبود سلول · جانشینی مأمور
      </p>
      <h2 id="substitution-title" className="overlay-card__title" data-testid="substitution-title">
        مأمور {fallen} از دست رفت.
      </h2>
      <p className="overlay-card__lead">
        نام رمزی <strong>{fallen}</strong> در یادبود سلول ثبت شد؛ فهرست ادامه دارد و مأمور تازه از
        صدر تا ذیل جای او را می‌گیرد.
      </p>

      <div className="replacement-box">
        <div className="replacement-box__row">
          <span className="replacement-box__label">مأمور جدید</span>
          <strong className="replacement-box__name" data-testid="substitution-replacement">
            {replacement}
          </strong>
        </div>
        <div className="replacement-box__row">
          <span className="replacement-box__label">یادبود سلول</span>
          <span className="replacement-box__value" data-testid="substitution-fallen-count">
            {fa(fallenCount)} نام
          </span>
        </div>
      </div>

      <ul className="overlay-notes">
        <li>
          <strong>چک‌پوینت:</strong>{' '}
          {evidenceTaken
            ? targetDone
              ? 'دفتر کل برداشته شده و حکم اجرا شده است؛ با مأمور تازه از چک‌پوینت ادامه می‌دهی و فقط استخراج مانده است.'
              : 'دفتر کل برداشته شده است؛ با مأمور تازه از چک‌پوینت ادامه می‌دهی. کارت و دفتر مصرف‌شده‌اند و گاردها از نو مستقر می‌شوند.'
            : 'دفتر کل هنوز برداشته نشده است؛ عملیات با مأمور تازه از نقطهٔ ورود آغاز می‌شود.'}
        </li>
        <li>
          <strong>تجهیزات:</strong> طعمه‌های صوتی مصرف‌شدهٔ مأمور قبلی برنمی‌گردند؛ مأمور تازه با
          تجهیزات استاندارد وارد می‌شود.
        </li>
        <li>
          <strong>ماندگار:</strong> اعتبار، اطلاعات، پرونده‌های بازشده و پیشرفت فهرست دست‌نخورده
          می‌مانند.
        </li>
      </ul>
    </BlockingOverlay>
  );
}

/** پوشش شکست نرم وقتی حسابدار بازیکن را می‌بیند و فرار می‌کند (بدون تلفات). */
export function SoftFailOverlay() {
  const softFail = useAppStore((state) => state.softFail);
  const continueAfterSoftFail = useAppStore((state) => state.continueAfterSoftFail);

  if (!softFail) return null;

  return (
    <BlockingOverlay
      testId="softfail-overlay"
      labelledBy="softfail-title"
      buttonTestId="softfail-continue"
      buttonLabel="ادامه"
      onContinue={continueAfterSoftFail}
    >
      <p className="eyebrow">
        <span className="eyebrow__line" aria-hidden="true" />
        شکست نرم عملیات
      </p>
      <h2 id="softfail-title" className="overlay-card__title" data-testid="softfail-title">
        عملیات لو رفت
      </h2>
      <p className="overlay-card__lead" data-testid="softfail-message">
        {softFail.message}. حسابدار تو را دید و گریخت؛ عملیات بدون تلفات متوقف شد.
      </p>
      <ul className="overlay-notes">
        <li>
          <strong>چک‌پوینت:</strong>{' '}
          {softFail.hasCheckpoint
            ? 'دفتر کل برداشته شده است؛ از چک‌پوینت ادامه می‌دهی و گاردها از نو مستقر می‌شوند.'
            : 'هنوز دفتر کل برداشته نشده است؛ عملیات از نقطهٔ ورود آغاز می‌شود.'}
        </li>
        <li>
          <strong>نکته:</strong> حس نزدیکی حسابدار (۱٫۲ خانه) هنگام اجرای حکم سرکوب می‌شود؛ از پشت
          یا پهلو نزدیک شو و بیرون مخروط دید او بایست.
        </li>
        <li>این شکست در یادبود سلول ثبت نمی‌شود و نام رمزی مأمور تغییر نمی‌کند.</li>
      </ul>
    </BlockingOverlay>
  );
}
