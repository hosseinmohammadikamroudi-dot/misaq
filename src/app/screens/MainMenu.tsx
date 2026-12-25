import {
  APP_VERSION,
  GAME_NAME_FA,
  GAME_SUBTITLE_FA,
  GAME_TAGLINE_FA,
  PHASE_LABEL_FA,
} from '../../core/constants';
import { useAppStore } from '../../core/appStore';
import { fa } from '../format';

interface MenuItem {
  id: 'start' | 'guide' | 'settings';
  index: string;
  label: string;
  hint: string;
  primary?: boolean;
}

const MENU_ITEMS: MenuItem[] = [
  { id: 'start', index: '۰۱', label: 'شروع عملیات', hint: 'ورود به تختهٔ فهرست', primary: true },
  { id: 'guide', index: '۰۲', label: 'راهنما', hint: 'کنترل‌ها، دید، صدا و قواعد' },
  { id: 'settings', index: '۰۳', label: 'تنظیمات', hint: 'صدا و ذخیرهٔ محلی' },
];

/** صفحهٔ آغازین: هویت بصری، منوی اصلی و دسترسی به راهنما/تنظیمات. */
export function MainMenu() {
  const openHub = useAppStore((state) => state.openHub);
  const openModal = useAppStore((state) => state.openModal);

  const handleSelect = (id: MenuItem['id']): void => {
    if (id === 'start') openHub();
    else openModal(id);
  };

  return (
    <main className="main-menu" data-testid="main-menu">
      <header className="main-menu__header">
        <p className="eyebrow">
          <span className="eyebrow__line" aria-hidden="true" />
          سلول شعلهٔ ۷ — فهرست صدر تا ذیل
        </p>
        <h1 className="main-menu__title">{GAME_NAME_FA}</h1>
        <p className="main-menu__subtitle">{GAME_SUBTITLE_FA}</p>
        <p className="main-menu__tagline">{GAME_TAGLINE_FA}</p>
      </header>

      <nav className="menu" aria-label="منوی اصلی">
        {MENU_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`menu__item${item.primary ? ' menu__item--primary' : ''}`}
            data-testid={`menu-${item.id}`}
            onClick={() => handleSelect(item.id)}
          >
            <span className="menu__index" aria-hidden="true">
              {item.index}
            </span>
            <span className="menu__text">
              <span className="menu__label">{item.label}</span>
              <span className="menu__hint">{item.hint}</span>
            </span>
          </button>
        ))}
      </nav>

      <footer className="main-menu__footer">
        <span>{PHASE_LABEL_FA}</span>
        <span className="main-menu__dot" aria-hidden="true">
          ◆
        </span>
        <span>نسخهٔ {fa(APP_VERSION)}</span>
      </footer>
    </main>
  );
}
