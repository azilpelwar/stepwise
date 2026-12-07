import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { APP_NAME, FOOTER_TEXT, NAV } from '@/components/nav';
import { AppShell } from '@/components/ui';

export function AppLayout() {
  const { pathname } = useLocation();
  return (
    <AppShell
      appName={APP_NAME}
      nav={NAV}
      // A problem page belongs to "Problems" (prototype: the nav item stays active on /p/:slug).
      activePath={pathname.startsWith('/p/') ? '/' : pathname}
      renderLink={(item, className, content) => (
        <NavLink to={item.to} end className={className}>
          {content}
        </NavLink>
      )}
      renderBrand={(className, content) => (
        <Link to="/" className={className} aria-label={`${APP_NAME} home`}>
          {content}
        </Link>
      )}
      footer={<p>{FOOTER_TEXT}</p>}
    >
      <Outlet />
    </AppShell>
  );
}
