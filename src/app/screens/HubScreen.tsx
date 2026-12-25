import {
  activeCheckpoint,
  missionCtaLabel,
  useAppStore,
} from '../../core/appStore';
import { BALANCE, MISSION, MISSION_ID } from '../../core/gameData';
import { DOSSIERS, RATING_LABELS } from '../../core/dossiers';
import { fa } from '../format';

/** هاب آزمایشی: تختهٔ فهرست ۹ نفره، نوار وضعیت سلول و کارت پروندهٔ فعال. */
export function HubScreen() {
  const save = useAppStore((state) => state.save);
  const openBriefing = useAppStore((state) => state.openBriefing);
  const openMenu = useAppStore((state) => state.openMenu);
  const openModal = useAppStore((state) => state.openModal);

  if (!save) {
    return (
      <main className="screen hub" data-testid="hub">
        <p className="screen__loading">در حال خواندن پروندهٔ سلول…</p>
      </main>
    );
  }

  const profile = save.profile;
  const completedRating = profile.completedMissions[MISSION_ID];
  const checkpoint = activeCheckpoint(profile);
  const ctaLabel = missionCtaLabel(profile);

  return (
    <main className="screen hub" data-testid="hub">
      <div className="hub__inner">
        <header className="hub__top">
          <div className="hub__brand">
            <p className="eyebrow">
              <span className="eyebrow__line" aria-hidden="true" />
              سلول شعلهٔ ۷ — شبکهٔ میثاق
            </p>
            <h1 className="screen__title">تختهٔ فهرست</h1>
          </div>
          <div className="hub__top-actions">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              data-testid="hub-guide"
              onClick={() => openModal('guide')}
            >
              راهنما
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              data-testid="hub-settings"
              onClick={() => openModal('settings')}
            >
              تنظیمات
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              data-testid="hub-menu"
              onClick={() => openMenu()}
            >
              منوی اصلی
            </button>
          </div>
        </header>

        <section className="status-strip" aria-label="وضعیت سلول">
          <div className="status-strip__item status-strip__item--operative">
            <span className="status-strip__label">مأمور فعال</span>
            <strong className="status-strip__value" data-testid="hub-callsign">
              {profile.callsign ?? '—'}
            </strong>
          </div>
          <div className="status-strip__item">
            <span className="status-strip__label">اعتبار</span>
            <strong className="status-strip__value" data-testid="hub-credits">
              {fa(profile.credits)}
            </strong>
          </div>
          <div className="status-strip__item">
            <span className="status-strip__label">اطلاعات</span>
            <strong className="status-strip__value" data-testid="hub-intel">
              {fa(profile.intel)}
            </strong>
          </div>
          <div className="status-strip__item">
            <span className="status-strip__label">حرارت</span>
            <strong className="status-strip__value" data-testid="hub-heat">
              {fa(profile.heat)}
              <span className="status-strip__max"> / {fa(BALANCE.heat.max)}</span>
            </strong>
          </div>
          <div className="status-strip__item">
            <span className="status-strip__label">یادبود سلول</span>
            <strong className="status-strip__value" data-testid="hub-fallen">
              {fa(profile.fallenOperatives.length)}
              <span className="status-strip__unit"> نفر</span>
            </strong>
          </div>
        </section>

        <div className="hub__grid">
          <section className="list-board" aria-labelledby="list-board-title">
            <div className="list-board__head">
              <h2 id="list-board-title" className="section-title">
                فهرست شورای سایه
              </h2>
              <span className="list-board__legend">از صدر تا ذیل · ردهٔ ۹ فعال</span>
            </div>
            <ol className="dossier-list">
              {DOSSIERS.map((entry) => {
                const locked = entry.rank !== MISSION.rank;
                if (locked) {
                  return (
                    <li key={entry.rank} className="dossier-list__item">
                      <button
                        type="button"
                        className="dossier-row dossier-row--locked"
                        data-testid={`dossier-${entry.rank}`}
                        data-locked="true"
                        disabled
                        aria-label={`ردهٔ ${fa(entry.rank)} — ${entry.epithet} — در دسترس نیست`}
                      >
                        <span className="dossier-row__rank" aria-hidden="true">
                          {fa(entry.rank)}
                        </span>
                        <span className="dossier-row__main">
                          <span className="dossier-row__epithet">{entry.epithet}</span>
                          <span className="dossier-row__role">{entry.role}</span>
                        </span>
                        <span className="dossier-row__status">در دسترس نیست</span>
                      </button>
                    </li>
                  );
                }
                return (
                  <li key={entry.rank} className="dossier-list__item">
                    <div
                      className="dossier-row dossier-row--active"
                      data-testid={`dossier-${entry.rank}`}
                      data-active="true"
                      aria-label={`ردهٔ ${fa(entry.rank)} — ${entry.epithet} — پروندهٔ فعال`}
                    >
                      <span className="dossier-row__rank" aria-hidden="true">
                        {fa(entry.rank)}
                      </span>
                      <span className="dossier-row__main">
                        <span className="dossier-row__epithet">{entry.epithet}</span>
                        <span className="dossier-row__role">
                          {entry.role} · {entry.note}
                        </span>
                      </span>
                      <span className="dossier-row__badges">
                        {completedRating ? (
                          <span className="badge badge--done" data-testid="dossier-completed">
                            تکمیل‌شده · {RATING_LABELS[completedRating]}
                          </span>
                        ) : null}
                        <span className="badge badge--active">فعال</span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          <aside className="dossier-card" data-testid="dossier-card" aria-labelledby="dossier-title">
            <p className="eyebrow">
              <span className="eyebrow__line" aria-hidden="true" />
              پروندهٔ فعال · ردهٔ {fa(MISSION.rank)}
            </p>
            <h2 id="dossier-title" className="dossier-card__title">
              {MISSION.title}
            </h2>
            <p className="dossier-card__meta">
              هدف: {MISSION.targetName} · {MISSION.rankLabel}
            </p>
            <p className="dossier-card__summary">{MISSION.summary}</p>

            <ul className="dossier-card__facts" aria-label="مشخصات عملیات">
              <li>
                <span>گاردها</span>
                <strong>{fa(MISSION.guards.length)}</strong>
              </li>
              <li>
                <span>دوربین</span>
                <strong>{fa(1)}</strong>
              </li>
              <li>
                <span>طعمهٔ صوتی</span>
                <strong>{fa(BALANCE.player.noisemakerCount)}</strong>
              </li>
              <li>
                <span>مخفیگاه جسد</span>
                <strong>{fa(MISSION.hideSpots.length)}</strong>
              </li>
            </ul>

            {checkpoint ? (
              <p className="dossier-card__notice" data-testid="hub-checkpoint">
                <span className="dossier-card__notice-mark" aria-hidden="true">
                  ◆
                </span>
                چک‌پوینت فعال: دفتر کل برداشته شده
                {checkpoint.targetDone ? ' و حکم اجرا شده' : ''} — ادامه از همین نقطه.
              </p>
            ) : completedRating ? (
              <p className="dossier-card__notice dossier-card__notice--done">
                <span className="dossier-card__notice-mark" aria-hidden="true">
                  ◆
                </span>
                ارزیابی پیشین: {RATING_LABELS[completedRating]} — تکرار مأموریت پاداش اعتبار را نصف
                می‌کند.
              </p>
            ) : (
              <p className="dossier-card__notice dossier-card__notice--quiet">
                <span className="dossier-card__notice-mark" aria-hidden="true">
                  ◆
                </span>
                دفتر کل روی میز دفتر سرپرست، چک‌پوینت عملیات را فعال می‌کند.
              </p>
            )}

            <button
              type="button"
              className="btn btn--primary btn--wide"
              data-testid="mission-cta"
              onClick={openBriefing}
            >
              {ctaLabel}
            </button>
            <p className="dossier-card__hint">بریفینگ کوتاه پیش از ورود به عملیات</p>
          </aside>
        </div>

        <footer className="hub__footer">
          <span className="hub__quote">«ما باشیم یا نباشیم، میثاق می‌ماند.»</span>
          <span className="hub__hint">برای شروع: پروندهٔ «باران بندر» را باز کن.</span>
        </footer>
      </div>
    </main>
  );
}
