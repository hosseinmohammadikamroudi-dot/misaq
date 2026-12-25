import { activeCheckpoint, useAppStore } from '../../core/appStore';
import { BALANCE, MISSION, MISSION_ID } from '../../core/gameData';
import { fa } from '../format';

/** بریفینگ کوتاه پروندهٔ «باران بندر» پیش از ورود به مأموریت. */
export function BriefingScreen() {
  const save = useAppStore((state) => state.save);
  const openHub = useAppStore((state) => state.openHub);
  const startMission = useAppStore((state) => state.startMission);

  if (!save) {
    return (
      <main className="screen briefing" data-testid="briefing">
        <p className="screen__loading">در حال آماده‌سازی بریفینگ…</p>
      </main>
    );
  }

  const profile = save.profile;
  const checkpoint = activeCheckpoint(profile);
  const completedRating = profile.completedMissions[MISSION_ID];
  const primaryLabel = checkpoint
    ? 'ادامه از چک‌پوینت'
    : completedRating
      ? 'تکرار مأموریت'
      : 'شروع عملیات';

  return (
    <main className="screen briefing" data-testid="briefing">
      <div className="briefing__inner">
        <header className="briefing__top">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            data-testid="briefing-back"
            onClick={openHub}
          >
            بازگشت به هاب
          </button>
          <p className="eyebrow">
            <span className="eyebrow__line" aria-hidden="true" />
            بریفینگ عملیات · ردهٔ {fa(MISSION.rank)} — ذیل فهرست
          </p>
        </header>

        <div className="briefing__layout">
          <article className="briefing__main">
            <h1 className="screen__title briefing__title" data-testid="briefing-title">
              {MISSION.title}
            </h1>
            <p className="briefing__lede">{MISSION.summary}</p>

            <div className="briefing__block">
              <h2 className="section-title">اهداف</h2>
              <ol className="objective-list">
                <li className="objective-list__item objective-list__item--main">
                  <span className="objective-list__tag">اصلی</span>
                  <div>
                    <strong>اجرای حکم {MISSION.targetName}</strong>
                    <p>
                      حسابدار در دفتر سرپرست است؛ مخروط دید ۱۰۰ درجه، برد ۴ خانه و حس نزدیکی ۱٫۲ خانه.
                      فقط وقتی غافل است (یا در حال اجرای حکم) می‌توانی حکم را اجرا کنی: تعامل ۲٫۵ ثانیه‌ای
                      در فاصلهٔ حداکثر ۱٫۲ خانه.
                    </p>
                  </div>
                </li>
                <li className="objective-list__item objective-list__item--main">
                  <span className="objective-list__tag">اصلی</span>
                  <div>
                    <strong>استخراج از {MISSION.extraction.label}</strong>
                    <p>
                      پس از اجرای حکم به ناحیهٔ حصار ساحلی در غرب نقشه برگرد و ۲ ثانیه تعامل کن. پیش از
                      اجرای حکم، استخراج ممکن نیست.
                    </p>
                  </div>
                </li>
                <li className="objective-list__item">
                  <span className="objective-list__tag objective-list__tag--side">جانبی</span>
                  <div>
                    <strong>برداشتن دفتر کل (چک‌پوینت)</strong>
                    <p>
                      دفتر کل روی میز دفتر سرپرست است؛ ۲ ثانیه تعامل، ۱ اطلاعات و ۱۰۰ اعتبار اضافه
                      می‌کند و چک‌پوینت عملیات را فعال می‌کند.{' '}
                      <span className="briefing__inline-note">
                        کارت دفتر کنار درِ شمالی انبار، درِ کارتی دفتر را باز می‌کند.
                      </span>
                    </p>
                  </div>
                </li>
                <li className="objective-list__item">
                  <span className="objective-list__tag objective-list__tag--side">جانبی</span>
                  <div>
                    <strong>فیوز دوربین و چراغ‌های اسکله</strong>
                    <p>
                      جعبهٔ فیوز دوربین را خاموش کن تا دوربین مداربسته از کار بیفتد، یا فیوز چراغ‌های
                      اسکله را بکش تا در ناحیهٔ اسکله مخفی‌تر شوی (ضریب دید ۰٫۷۵ به‌جای ۱٫۰).
                    </p>
                  </div>
                </li>
              </ol>
            </div>
          </article>

          <aside className="briefing__side">
            {checkpoint ? (
              <div className="callout callout--active" data-testid="briefing-checkpoint">
                <span className="callout__title">چک‌پوینت فعال</span>
                <p>
                  دفتر کل برداشته شده است.{' '}
                  {checkpoint.targetDone
                    ? 'حکم اجرا شده؛ فقط استخراج از حصار ساحلی مانده.'
                    : 'حکم اجرا نشده؛ از نقطهٔ ورود با گاردهای ریست‌شده ادامه می‌دهی.'}
                </p>
              </div>
            ) : (
              <div className="callout">
                <span className="callout__title">هشدار میدان</span>
                <p>
                  اگر گاردی تو را دستگیر کند، نامت در یادبود سلول می‌ماند و مأموری تازه با نام بعدی
                  ادامه می‌دهد — از چک‌پوینت اگر دفتر کل را برداشته باشی، وگرنه از آغاز.
                </p>
              </div>
            )}

            <div className="briefing__panel">
              <h2 className="section-title">تمهیدات</h2>
              <dl className="brief-facts">
                <div>
                  <dt>مأمور فعال</dt>
                  <dd>{profile.callsign ?? '—'}</dd>
                </div>
                <div>
                  <dt>گاردها</dt>
                  <dd>{fa(MISSION.guards.length)} گشت‌زن</dd>
                </div>
                <div>
                  <dt>طعمهٔ صوتی</dt>
                  <dd>
                    {fa(BALANCE.player.noisemakerCount)} عدد · برد {fa(BALANCE.player.noisemakerRange)}{' '}
                    خانه
                  </dd>
                </div>
                <div>
                  <dt>دید خزیده</dt>
                  <dd>
                    {fa(BALANCE.player.crouchVisibility)} برابر ایستاده · ضریب سایه{' '}
                    {fa(BALANCE.light.shade)}
                  </dd>
                </div>
                <div>
                  <dt>ذخیرهٔ محلی</dt>
                  <dd>
                    {completedRating
                      ? 'عملیات پیش‌تر کامل شده؛ پاداش تکرار نصف می‌شود.'
                      : 'اعتبار، اطلاعات و یادبود در مرورگر ذخیره می‌شوند.'}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="briefing__panel briefing__panel--keys">
              <h2 className="section-title">کنترل‌های کلیدی</h2>
              <ul className="quick-keys">
                <li>
                  <kbd>کلیک</kbd> حرکت / تعامل / خنثی‌سازی
                </li>
                <li>
                  <kbd>Shift</kbd> خزیدن (نگه‌داشتن)
                </li>
                <li>
                  <kbd>Space</kbd> مکث تاکتیکی
                </li>
                <li>
                  <kbd>۱</kbd> طعمهٔ صوتی، سپس کلیک مقصد
                </li>
                <li>
                  <kbd>Tab</kbd> نمایش دید و مسیر گشت
                </li>
                <li>
                  <kbd>Esc</kbd> لغو / منوی توقف
                </li>
              </ul>
            </div>

            <div className="briefing__actions">
              <button
                type="button"
                className="btn btn--primary btn--wide"
                data-testid="briefing-start"
                onClick={() => startMission({ resume: Boolean(checkpoint) })}
              >
                {primaryLabel}
              </button>
              {checkpoint ? (
                <button
                  type="button"
                  className="btn btn--ghost btn--wide"
                  data-testid="briefing-restart"
                  onClick={() => startMission({ resume: false })}
                >
                  شروع از نو (پاک‌شدن چک‌پوینت)
                </button>
              ) : null}
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
