import { NavLink, Outlet, useLocation } from 'react-router';
import { APP_NAME, NAV } from '@/components/nav';
import { AppShell } from '@/components/ui';

export function AppLayout() {
  const { pathname } = useLocation();
  return (
    <AppShell
      appName={APP_NAME}
      nav={NAV}
      activePath={pathname}
      renderLink={(item, className, content) => (
        <NavLink to={item.to} end className={className}>
          {content}
        </NavLink>
      )}
    >
      <Outlet />
    </AppShell>
  );
}
