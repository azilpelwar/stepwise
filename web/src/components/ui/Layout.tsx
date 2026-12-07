import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Icon, type IconName } from './Icon';
import { applyTheme, getAppliedTheme, getSystemTheme, readStoredTheme, type ThemeName } from '../../design/tokens';

/* ---------- Brand mark ---------- */

/** Solid accent square with three white rising bars (steps), as in the prototype. The only solid-accent mark. */
export function BrandMark({ size = 28 }: { size?: number }) {
  const unit = size / 28;
  return (
    <span
      className="inline-flex shrink-0 items-end justify-center bg-ds-accent"
      style={{ width: size, height: size, borderRadius: Math.round(8 * unit), paddingBottom: Math.round(5 * unit) }}
      aria-hidden="true"
    >
      {[8, 13, 18].map((h) => (
        <span
          key={h}
          className="block bg-white"
          style={{ width: 4 * unit, height: h * unit, borderRadius: 2 * unit, margin: `0 ${1.5 * unit}px` }}
        />
      ))}
    </span>
  );
}

/* ---------- Theme toggle ---------- */

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeName>(() => getAppliedTheme());
  const next: ThemeName = theme === 'dark' ? 'light' : 'dark';

  // Follow the OS theme until the user picks one (FR-52).
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (readStoredTheme()) return;
      const sys = getSystemTheme();
      document.documentElement.setAttribute('data-theme', sys);
      setTheme(sys);
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return (
    <button
      type="button"
      onClick={() => {
        applyTheme(next);
        setTheme(next);
      }}
      aria-label={`Switch to ${next} theme`}
      className="rounded-ds p-2 text-ds-muted transition-colors hover:bg-ds-canvas hover:text-ds-text"
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
    </button>
  );
}

/* ---------- App shell ---------- */

export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
}

/** CSS variable on `<html>` holding the mobile bottom nav's height in px (0 when it is hidden, from `md`). */
export const NAV_HEIGHT_VAR = '--app-nav-h';

/**
 * Publishes the element's rendered height as `NAV_HEIGHT_VAR`, kept current with a ResizeObserver, so fixed
 * bars on a screen can sit right above the bottom nav without hard-coding its size.
 */
function useNavHeightVar(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    const root = document.documentElement;
    if (!el) return;
    const publish = () => root.style.setProperty(NAV_HEIGHT_VAR, `${Math.round(el.getBoundingClientRect().height)}px`);
    publish();
    if (typeof ResizeObserver === 'undefined') return () => root.style.removeProperty(NAV_HEIGHT_VAR);
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty(NAV_HEIGHT_VAR);
    };
  }, [ref]);
}

/**
 * Sticky top bar on the card surface: brand left, nav centre-right, theme toggle + account at the end.
 * On small screens the nav moves to a fixed bottom bar. Pass your router's link component through
 * `renderLink` so navigation stays client-side (e.g. React Router's NavLink).
 */
export function AppShell({
  appName,
  nav,
  activePath,
  renderLink,
  renderBrand,
  account,
  footer,
  children,
}: {
  appName: string;
  nav: NavItem[];
  activePath: string;
  renderLink: (item: NavItem, className: string, content: ReactNode) => ReactNode;
  /** Wraps the brand (mark + name) in a link, usually to the home route. Without it the brand is plain text. */
  renderBrand?: (className: string, content: ReactNode) => ReactNode;
  account?: ReactNode;
  /** Shown under every screen, above the mobile bottom bar. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  const mobileNavRef = useRef<HTMLElement>(null);
  useNavHeightVar(mobileNavRef);
  const brand = (
    <>
      <BrandMark />
      <span className="text-[19px] font-medium tracking-tight text-ds-text">{appName}</span>
    </>
  );
  const isActive = (to: string) => activePath === to || activePath.startsWith(`${to}/`);
  const linkClass = (to: string) =>
    `flex items-center gap-2 rounded-ds px-3 py-2 text-sm font-medium transition-colors duration-200 ${
      isActive(to) ? 'bg-ds-accent-soft text-ds-accent-text' : 'text-ds-muted hover:bg-ds-canvas hover:text-ds-text'
    }`;

  return (
    <div className="min-h-screen bg-ds-canvas">
      <header className="sticky top-0 z-40 border-b border-ds-border bg-ds-card">
        <div className="mx-auto flex h-16 max-w-ds items-center justify-between px-6">
          {renderBrand ? (
            renderBrand('flex items-center gap-2.5 rounded-ds', brand)
          ) : (
            <div className="flex items-center gap-2.5">{brand}</div>
          )}
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {nav.map((item) => (
              <span key={item.to}>
                {renderLink(
                  item,
                  linkClass(item.to),
                  <>
                    <Icon name={item.icon} size={18} />
                    <span>{item.label}</span>
                  </>,
                )}
              </span>
            ))}
            <div className="ml-4 flex items-center gap-3 border-l border-ds-border pl-4">
              <ThemeToggle />
              {account}
            </div>
          </nav>
          <div className="flex items-center gap-3 md:hidden">
            <ThemeToggle />
            {account}
          </div>
        </div>
      </header>

      <nav
        ref={mobileNavRef}
        aria-label="Main mobile"
        className="fixed inset-x-0 bottom-0 z-40 grid gap-0.5 border-t border-ds-border bg-ds-card px-1 py-1.5 md:hidden"
        style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}
      >
        {nav.map((item) => (
          <span key={item.to}>
            {renderLink(
              item,
              `${linkClass(item.to)} flex-col !gap-1 !px-1 text-[11px]`,
              <>
                <Icon name={item.icon} size={18} />
                <span>{item.label}</span>
              </>,
            )}
          </span>
        ))}
      </nav>

      <div className="flex min-h-[calc(100vh-4rem)] flex-col pb-20 md:pb-0">
        <main className="flex-1">{children}</main>
        {footer && (
          <footer className="border-t border-ds-border">
            <div className="mx-auto flex max-w-ds flex-wrap justify-between gap-x-6 gap-y-1.5 px-6 pb-7 pt-5 text-[13px] text-ds-muted">
              {footer}
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}

/* ---------- Page ---------- */

/** Every screen: header band (title 28–30px / 500, muted description, actions right), then content at max width. */
export function PageShell({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** At most one primary Button here; the rest secondary/ghost. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="animate-fade-in">
      <div className="border-b border-ds-border bg-ds-card">
        <div className="mx-auto flex max-w-ds flex-wrap items-start justify-between gap-4 px-6 py-6">
          <div className="min-w-0">
            <h1 className="text-[28px] font-medium tracking-tight text-ds-text sm:text-[30px]">{title}</h1>
            {description && <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-ds-muted">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      </div>
      <div className="mx-auto max-w-ds space-y-6 px-6 py-8">{children}</div>
    </div>
  );
}

/** Narrow centred column for auth, settings and single forms: one card, one primary button. */
export function NarrowShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-ds-canvas px-4 py-12">
      <div className="w-full max-w-[480px] animate-fade-in">{children}</div>
    </div>
  );
}
