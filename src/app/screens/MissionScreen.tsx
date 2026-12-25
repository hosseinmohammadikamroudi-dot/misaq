import type { MouseEvent } from 'react';
import { useAppStore } from '../../core/appStore';
import { fa, faFixed } from '../format';

/** جلوگیری از گرفتن فوکوس با کلیک ماوس روی دکمه‌های HUD تا کلیدهای بازی فعال بمانند. */
function keepGameFocus(event: MouseEvent<HTMLButtonElement>): void {
  event.preventDefault();
}

/**
 * HUD مأموریت: هدف، نام رمزی، سنجهٔ دید، وضعیت هشدار، طعمهٔ صوتی،
 * مکث تاکتیکی، نوار اقدام و کلیدهای میان‌بر. پس‌زمینهٔ HUD رویداد ماوس را نمی‌گیرد.
 */
export function MissionScreen() {
  const hud = useAppStore((state) => state.hud);
  const sendCommand = useAppStore((state) => state.sendCommand);
  const openPauseMenu = useAppStore((state) => state.openPauseMenu);

  return (
    <main className="mission-hud" data-testid="mission">
      {hud ? (
        <>
          <div className="hud-top">
            <section className="hud-panel hud-objective" aria-labelledby="hud-objective-title">
              <p className="hud-objective__meta">
                <span className="hud-callsign">
                  مأمور فعال: <strong data-testid="hud-callsign">{hud.callsign}</strong>
                </span>
                <span className="hud-sep" aria-hidden="true">
                  ◆
                </span>
                <span>{hud.missionTitle}</span>
              </p>
              <h1 id="hud-objective-title" className="hud-objective__title" data-testid="hud-objective-title">
                {hud.objectiveTitle}
              </h1>
              <p className="hud-objective__detail" data-testid="hud-objective-detail">
                {hud.objectiveDetail}
              </p>
              <p
                className="hud-alert"
                data-testid="hud-alert"
                data-alert={hud.alert}
                role="status"
                aria-live="polite"
              >
                <span className="hud-alert__dot" aria-hidden="true" />
                {hud.alertText}
                {hud.alarmCount > 0 ? (
                  <span className="hud-alert__count"> · {fa(hud.alarmCount)} آلارم</span>
                ) : null}
              </p>
            </section>

            <section className="hud-panel hud-visibility" aria-label="سنجهٔ دید و وضعیت بدن">
              <div className="hud-visibility__row">
                <span className="hud-visibility__icon" aria-hidden="true" />
                <div className="hud-visibility__text">
                  <span className="hud-visibility__label">سنجهٔ دید</span>
                  <strong className="hud-visibility__value" data-testid="hud-visibility">
                    {faFixed(hud.visibility, 2)}
                  </strong>
                </div>
              </div>
              <div className="hud-visibility__stance" data-testid="hud-stance" data-crouched={hud.crouched}>
                <span className={`hud-stance${hud.crouched ? ' hud-stance--crouched' : ''}`}>
                  {hud.crouched ? 'خزیده (ضریب ۰٫۸)' : 'ایستاده (ضریب ۱٫۰)'}
                </span>
              </div>
              <p className="hud-visibility__hint">
                نور مکان × وضعیت بدن؛ عدد کمتر یعنی دیرتر دیده می‌شوی.
              </p>
            </section>
          </div>

          {hud.paused ? (
            <div className="hud-paused" data-testid="hud-paused" role="status" aria-live="assertive">
              <span className="hud-paused__mark" aria-hidden="true">
                ❙❙
              </span>
              <span className="hud-paused__title">مکث تاکتیکی</span>
              <span className="hud-paused__sub">جهان ایستاده است — می‌توانی فرمان بدهی</span>
            </div>
          ) : null}

          <div className="hud-bottom">
            <div className="hud-center" aria-live="polite">
              {hud.action ? (
                <div
                  className="hud-action"
                  data-testid="hud-action"
                  role="progressbar"
                  aria-label={hud.action.label}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(hud.action.progress * 100)}
                >
                  <span className="hud-action__label">
                    <span data-testid="hud-action-label">{hud.action.label}</span>
                    <span className="hud-action__cancel">Esc لغو</span>
                  </span>
                  <span className="hud-action__track" aria-hidden="true">
                    <span
                      className="hud-action__fill"
                      style={{ inlineSize: `${Math.min(100, Math.max(0, hud.action.progress * 100))}%` }}
                    />
                  </span>
                </div>
              ) : null}
              {hud.prompt ? (
                <div className="hud-prompt" data-testid="hud-prompt">
                  {hud.prompt}
                </div>
              ) : null}
              {!hud.action && !hud.prompt ? (
                <div className="hud-keys" aria-hidden="true">
                  <span>
                    <kbd>کلیک</kbd> حرکت / تعامل
                  </span>
                  <span>
                    <kbd>Shift</kbd> خزیدن
                  </span>
                  <span>
                    <kbd>Space</kbd> مکث
                  </span>
                  <span>
                    <kbd>Tab</kbd> دید گاردها
                  </span>
                  <span>
                    <kbd>۱</kbd> طعمهٔ صوتی
                  </span>
                </div>
              ) : null}
            </div>

            <div className="hud-controls" role="toolbar" aria-label="کنترل‌های مأموریت">
              <button
                type="button"
                className={`hud-btn${hud.noisemakerSelected ? ' hud-btn--active' : ''}`}
                data-testid="hud-noisemaker"
                aria-pressed={hud.noisemakerSelected}
                disabled={hud.noisemakers <= 0}
                title="طعمهٔ صوتی: کلید ۱ سپس کلیک مقصد تا ۵ خانه"
                onMouseDown={keepGameFocus}
                onClick={() => sendCommand({ type: 'selectNoisemaker' })}
              >
                <span className="hud-btn__key" aria-hidden="true">
                  ۱
                </span>
                <span>طعمهٔ صوتی</span>
                <span className="hud-btn__count" data-testid="hud-noisemakers">
                  {fa(hud.noisemakers)}
                </span>
              </button>

              <button
                type="button"
                className={`hud-btn${hud.paused ? ' hud-btn--active hud-btn--paused' : ''}`}
                data-testid="hud-pause"
                aria-pressed={hud.paused}
                title="مکث تاکتیکی (Space)"
                onMouseDown={keepGameFocus}
                onClick={() => sendCommand({ type: 'togglePause' })}
              >
                <span className="hud-btn__key" aria-hidden="true">
                  ␣
                </span>
                <span>{hud.paused ? 'ادامه' : 'مکث'}</span>
              </button>

              <button
                type="button"
                className={`hud-btn${hud.showVision ? ' hud-btn--active' : ''}`}
                data-testid="hud-vision"
                aria-pressed={hud.showVision}
                title="نمایش دید گاردها و مسیر گشت (نگه‌داشتن Tab)"
                onMouseDown={keepGameFocus}
                onClick={() => sendCommand({ type: 'setVision', show: !hud.showVision })}
              >
                <span className="hud-btn__key" aria-hidden="true">
                  Tab
                </span>
                <span>دید گاردها</span>
              </button>

              <button
                type="button"
                className="hud-btn"
                data-testid="hud-menu"
                title="منوی توقف (Esc)"
                onMouseDown={keepGameFocus}
                onClick={() => openPauseMenu(hud.paused)}
              >
                <span className="hud-btn__key" aria-hidden="true">
                  Esc
                </span>
                <span>منو</span>
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="mission-hud__loading" role="status">
          در حال ورود به عملیات…
        </div>
      )}
    </main>
  );
}
