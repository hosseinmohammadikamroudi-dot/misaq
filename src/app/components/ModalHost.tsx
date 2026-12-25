import { activeCheckpoint, useAppStore } from '../../core/appStore';
import { APP_VERSION, PHASE_LABEL_FA } from '../../core/constants';
import { RATING_DESCRIPTIONS, RATING_LABELS } from '../../core/dossiers';
import { fa } from '../format';
import { Modal } from './Modal';

function GuideContent() {
  return (
    <div className="guide">
      <p className="eyebrow">
        <span className="eyebrow__line" aria-hidden="true" />
        راهنمای میدان
      </p>
      <h2 id="guide-modal-title" className="modal__title">
        راهنمای عملیات
      </h2>
      <p className="modal__lead">
        در «باران بندر» باید پیش از آن‌که گاردها یا دوربین تو را کامل شناسایی کنند، وارد دفتر سرپرست شوی،
        حکم حسابدار را اجرا کنی و از حصار ساحلی بیرون بزنی.
      </p>

      <section className="guide__section" aria-labelledby="guide-controls">
        <h3 id="guide-controls" className="guide__heading">
          کنترل‌ها
        </h3>
        <dl className="key-list">
          <div className="key-list__row">
            <dt>کلیک چپ روی زمین یا شیء</dt>
            <dd>حرکت، تعامل، خنثی‌سازی گارد یا اجرای حکم</dd>
          </div>
          <div className="key-list__row">
            <dt>
              <kbd>Shift</kbd> (نگه‌داشتن)
            </dt>
            <dd>خزیدن؛ کندتر اما مخفی‌تر (ضریب دید ۰٫۸) و کم‌صداتر</dd>
          </div>
          <div className="key-list__row">
            <dt>
              <kbd>Space</kbd>
            </dt>
            <dd>مکث تاکتیکی؛ جهان می‌ایستد ولی می‌توانی فرمان بدهی</dd>
          </div>
          <div className="key-list__row">
            <dt>
              <kbd>۱</kbd> سپس کلیک روی مقصد
            </dt>
            <dd>طعمهٔ صوتی تا ۵ خانه دورتر؛ پس از ۰٫۶ ثانیه صدایی با شعاع ۶ خانه</dd>
          </div>
          <div className="key-list__row">
            <dt>
              <kbd>Tab</kbd> (نگه‌داشتن)
            </dt>
            <dd>پررنگ‌شدن مخروط‌های دید و نمایش مسیر گشت دشمنان</dd>
          </div>
          <div className="key-list__row">
            <dt>
              <kbd>Esc</kbd> یا کلیک راست
            </dt>
            <dd>لغو انتخاب/فرمان؛ بار دوم بازکردن منوی توقف</dd>
          </div>
          <div className="key-list__row">
            <dt>
              <kbd>WASD</kbd> / کلیدهای جهت / کشیدن با کلید میانی
            </dt>
            <dd>جابه‌جایی دوربین؛ چرخ ماوس برای زوم ۰٫۷۵ تا ۱٫۵</dd>
          </div>
        </dl>
      </section>

      <section className="guide__section" aria-labelledby="guide-stealth">
        <h3 id="guide-stealth" className="guide__heading">
          دید، نور و صدا
        </h3>
        <ul className="guide__list">
          <li>
            <strong>سنجهٔ دید:</strong> ضریب نور مکان × وضعیت بدن. روشن ۱٫۰، سایه ۰٫۷، اسکلهٔ بدون چراغ
            ۰٫۷۵؛ خزیده ۰٫۸ برابر ایستاده. عدد کمتر یعنی دیرتر دیده می‌شوی.
          </li>
          <li>
            <strong>گاردها:</strong> مخروط ۷۰ درجه و برد ۷ خانه با خط دید. توجه‌شان را با دیدن تو یا حس
            نزدیکی (۱٫۶ خانه) بالا می‌برند: مشکوک، بررسی، جست‌وجو و در نهایت تعقیب.
          </li>
          <li>
            <strong>خنثی‌سازی:</strong> فقط از پشت یا پهلو، وقتی گارد در گشت است و متوجه تو نشده، در فاصلهٔ
            حداکثر ۱٫۲ خانه. جسد را در یکی از دو مخفیگاه کانتینری پنهان کن؛ وگرنه کشف می‌شود.
          </li>
          <li>
            <strong>هدف (حسابدار):</strong> مخروط دید ۱۰۰ درجه، برد ۴ خانه و حس نزدیکی ۱٫۲ خانه. اگر
            تو را ببیند فرار می‌کند و عملیات لو می‌رود.
          </li>
          <li>
            <strong>وسایل جانبی:</strong> کارت دفتر درِ کارتی دفتر را باز می‌کند؛ دفتر کل روی میز،
            چک‌پوینت و اطلاعات می‌دهد؛ فیوزها دوربین و چراغ‌های اسکله را خاموش می‌کنند.
          </li>
        </ul>
      </section>

      <section className="guide__section" aria-labelledby="guide-result">
        <h3 id="guide-result" className="guide__heading">
          ارزیابی، پاداش و جانشینی
        </h3>
        <ul className="guide__list">
          <li>
            <strong>{RATING_LABELS.silent}:</strong> {RATING_DESCRIPTIONS.silent} — ضریب ۱٫۵.
          </li>
          <li>
            <strong>{RATING_LABELS.clean}:</strong> {RATING_DESCRIPTIONS.clean} — ضریب ۱٫۰.
          </li>
          <li>
            <strong>{RATING_LABELS.bloody}:</strong> {RATING_DESCRIPTIONS.bloody} — ضریب ۰٫۷.
          </li>
          <li>
            دفتر کل ۱۰۰ اعتبار و ۱ اطلاعات اضافه می‌کند. تکرار مأموریت پاداش اعتبار را نصف می‌کند.
          </li>
          <li>
            <strong>مرگ مأمور:</strong> نام رمزی‌اش در یادبود سلول می‌ماند و مأموری تازه با نام بعدی
            ادامه می‌دهد. اگر دفتر کل را برداشته باشی از چک‌پوینت برمی‌گردی؛ وگرنه عملیات از آغاز شروع
            می‌شود.
          </li>
        </ul>
      </section>
    </div>
  );
}

function SettingsContent() {
  const soundEnabled = useAppStore((state) => state.soundEnabled);
  const setSoundEnabled = useAppStore((state) => state.setSoundEnabled);
  const save = useAppStore((state) => state.save);

  return (
    <div className="settings">
      <p className="eyebrow">
        <span className="eyebrow__line" aria-hidden="true" />
        تنظیمات
      </p>
      <h2 id="settings-modal-title" className="modal__title">
        تنظیمات بازی
      </h2>

      <div className="setting-row">
        <div className="setting-row__text">
          <span className="setting-row__label" id="sound-setting-label">
            صدای بازی
          </span>
          <span className="setting-row__hint">جلوه‌های صوتی کوتاه؛ بدون موسیقی پس‌زمینه</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={soundEnabled}
          aria-labelledby="sound-setting-label"
          className={`switch${soundEnabled ? ' switch--on' : ''}`}
          data-testid="sound-toggle"
          onClick={() => setSoundEnabled(!soundEnabled)}
        >
          <span className="switch__thumb" aria-hidden="true" />
          <span className="switch__label">{soundEnabled ? 'روشن' : 'خاموش'}</span>
        </button>
      </div>

      <div className="setting-row setting-row--static">
        <div className="setting-row__text">
          <span className="setting-row__label">ذخیرهٔ خودکار</span>
          <span className="setting-row__hint">
            چک‌پوینت، اعتبار، اطلاعات و یادبود در مرورگر همین دستگاه ذخیره می‌شوند.
          </span>
        </div>
        <span className="setting-row__value">
          {save ? `${fa(save.profile.fallenOperatives.length)} یادبود` : '—'}
        </span>
      </div>

      <p className="modal__footnote">
        {PHASE_LABEL_FA} · نسخهٔ {fa(APP_VERSION)}
      </p>
    </div>
  );
}

function PauseMenuContent() {
  const save = useAppStore((state) => state.save);
  const closePauseMenu = useAppStore((state) => state.closePauseMenu);
  const startMission = useAppStore((state) => state.startMission);
  const returnToHub = useAppStore((state) => state.returnToHub);
  const checkpoint = save ? activeCheckpoint(save.profile) : null;

  return (
    <div className="pause-menu">
      <p className="eyebrow">
        <span className="eyebrow__line" aria-hidden="true" />
        توقف عملیات
      </p>
      <h2 id="pause-modal-title" className="modal__title">
        منوی توقف
      </h2>
      <p className="modal__lead">
        {checkpoint
          ? checkpoint.targetDone
            ? 'چک‌پوینت فعال است: دفتر کل برداشته شده و حکم اجرا شده؛ فقط استخراج مانده است.'
            : 'چک‌پوینت فعال است: دفتر کل برداشته شده؛ با مأمور تازه از همین نقطه ادامه می‌دهی.'
          : 'هنوز چک‌پوینتی ثبت نشده است؛ خروج یا شروع دوباره یعنی آغاز از نقطهٔ ورود.'}
      </p>
      <div className="pause-menu__actions">
        <button
          type="button"
          className="btn btn--primary"
          data-testid="pause-resume"
          onClick={closePauseMenu}
        >
          ادامهٔ عملیات
        </button>
        <button
          type="button"
          className="btn btn--secondary"
          data-testid="pause-restart"
          onClick={() => startMission({ resume: Boolean(checkpoint) })}
        >
          {checkpoint ? 'شروع دوباره از چک‌پوینت' : 'شروع دوباره از آغاز'}
        </button>
        <button type="button" className="btn btn--ghost" data-testid="pause-hub" onClick={returnToHub}>
          بازگشت به هاب
        </button>
      </div>
      <p className="modal__footnote">
        جهان در منوی توقف ایستاده است. با «ادامهٔ عملیات» یا Esc به بازی برگرد.
      </p>
    </div>
  );
}

/** میزبان مودال‌های راهنما، تنظیمات و منوی توقف بر اساس وضعیت استور. */
export function ModalHost() {
  const modal = useAppStore((state) => state.modal);
  const closeModal = useAppStore((state) => state.closeModal);
  const closePauseMenu = useAppStore((state) => state.closePauseMenu);

  if (modal === 'guide') {
    return (
      <Modal titleId="guide-modal-title" testId="guide-modal" onClose={closeModal} closeLabel="بستن راهنما" wide>
        <GuideContent />
      </Modal>
    );
  }

  if (modal === 'settings') {
    return (
      <Modal
        titleId="settings-modal-title"
        testId="settings-modal"
        onClose={closeModal}
        closeLabel="بستن تنظیمات"
      >
        <SettingsContent />
      </Modal>
    );
  }

  if (modal === 'pause') {
    return (
      <Modal
        titleId="pause-modal-title"
        testId="pause-modal"
        onClose={closePauseMenu}
        dismissible
        showClose={false}
      >
        <PauseMenuContent />
      </Modal>
    );
  }

  return null;
}
