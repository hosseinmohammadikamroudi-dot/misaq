import { useAppStore } from '../../core/appStore';
import { RATING_DESCRIPTIONS, RATING_LABELS } from '../../core/dossiers';
import { fa, faFixed, faSigned } from '../format';

/** صفحهٔ نتیجهٔ عملیات: ارزیابی، تفکیک پاداش، جمع دارایی‌ها و بازگشت به هاب. */
export function ResultScreen() {
  const result = useAppStore((state) => state.result);
  const returnToHub = useAppStore((state) => state.returnToHub);
  const startMission = useAppStore((state) => state.startMission);

  if (!result) {
    return (
      <main className="screen screen--result" data-testid="result">
        <p className="screen__loading">در حال ثبت نتیجه…</p>
      </main>
    );
  }

  const { reward, stats, totals } = result;
  const ratingLabel = RATING_LABELS[result.rating];

  return (
    <main className="screen screen--result" data-testid="result">
      <div className="result-shell">
        <header className="result-head">
          <p className="eyebrow">
            <span className="eyebrow__line" aria-hidden="true" />
            گزارش عملیات · {result.missionTitle}
          </p>
          <h1 id="result-title" className="screen__title result-title">
            عملیات کامل شد
          </h1>
          <p className="result-lede">
            مأمور <strong data-testid="result-callsign">{result.callsign}</strong> حکم را اجرا و از
            حصار ساحلی استخراج کرد.
          </p>
        </header>

        <div className="result-grid">
          <section
            className="result-card result-card--rating"
            data-testid="result-rating"
            data-rating={result.rating}
            aria-labelledby="result-rating-heading"
          >
            <h2 id="result-rating-heading" className="section-title">
              ارزیابی میدان
            </h2>
            <p className="result-rating__value">
              <span className={`rating-badge rating-badge--${result.rating}`} data-testid="result-rating-label">
                {ratingLabel}
              </span>
              <span className="result-rating__mult">× {faFixed(reward.multiplier, 1)}</span>
            </p>
            <p className="result-rating__desc">{RATING_DESCRIPTIONS[result.rating]}</p>
            <dl className="result-stats" data-testid="result-stats">
              <div>
                <dt>آلارم‌ها</dt>
                <dd>{fa(stats.alarms)}</dd>
              </div>
              <div>
                <dt>شناسایی کامل</dt>
                <dd>{fa(stats.fullDetections)}</dd>
              </div>
              <div>
                <dt>کشف جسد</dt>
                <dd>{stats.bodyFound ? 'بله' : 'خیر'}</dd>
              </div>
              <div>
                <dt>دوربین</dt>
                <dd>{stats.cameraTriggered ? 'شناسایی کرد' : 'فعال نشد'}</dd>
              </div>
            </dl>
          </section>

          <section className="result-card" aria-labelledby="result-reward-heading">
            <h2 id="result-reward-heading" className="section-title">
              تفکیک پاداش
            </h2>
            <dl className="reward-list">
              <div>
                <dt>
                  ارزیابی {ratingLabel} ({fa(reward.base)} × {faFixed(reward.multiplier, 1)})
                </dt>
                <dd data-testid="result-evaluation">{fa(reward.evaluationCredits)} اعتبار</dd>
              </div>
              <div>
                <dt>دفتر کل (مدرک)</dt>
                <dd data-testid="result-evidence">
                  {result.evidenceTaken
                    ? `${faSigned(reward.evidenceCredits)} اعتبار · ${faSigned(reward.intel)} اطلاعات`
                    : 'برداشته نشد'}
                </dd>
              </div>
              {result.isRepeat ? (
                <div className="reward-list__repeat" data-testid="result-repeat-penalty">
                  <dt>تکرار مأموریت (× {faFixed(reward.repeatFactor, 1)} اعتبار)</dt>
                  <dd>پاداش اعتبار نصف شد</dd>
                </div>
              ) : null}
              <div className="reward-list__total">
                <dt>اعتبار این عملیات</dt>
                <dd data-testid="result-reward">{faSigned(reward.credits)} اعتبار</dd>
              </div>
              <div>
                <dt>اطلاعات این عملیات</dt>
                <dd>{faSigned(reward.intel)} اطلاعات</dd>
              </div>
              <div>
                <dt>حرارت این عملیات</dt>
                <dd>{reward.heatGain === 0 ? 'بدون افزایش' : `${faSigned(reward.heatGain)} حرارت`}</dd>
              </div>
            </dl>
            {result.isRepeat ? (
              <p className="result-card__note">
                این مأموریت پیش‌تر کامل شده بود؛ پاداش اعتبار تکرار نصف محاسبه شد.
              </p>
            ) : null}
          </section>

          <section className="result-card result-card--totals" aria-labelledby="result-totals-heading">
            <h2 id="result-totals-heading" className="section-title">
              وضعیت سلول پس از عملیات
            </h2>
            <dl className="totals-grid">
              <div>
                <dt>اعتبار کل</dt>
                <dd data-testid="result-total-credits">{fa(totals.credits)}</dd>
              </div>
              <div>
                <dt>اطلاعات کل</dt>
                <dd data-testid="result-total-intel">{fa(totals.intel)}</dd>
              </div>
              <div>
                <dt>حرارت</dt>
                <dd data-testid="result-total-heat">{fa(totals.heat)}</dd>
              </div>
              <div>
                <dt>یادبود سلول</dt>
                <dd data-testid="result-total-fallen">{fa(totals.fallenCount)} نفر</dd>
              </div>
            </dl>
            <div className="result-actions">
              <button
                type="button"
                className="btn btn--primary btn--wide"
                data-testid="result-hub"
                onClick={returnToHub}
              >
                بازگشت به هاب
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--wide"
                data-testid="result-repeat"
                onClick={() => startMission()}
              >
                تکرار مأموریت (پاداش نصف)
              </button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
