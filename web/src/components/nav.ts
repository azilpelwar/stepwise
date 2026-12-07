import type { NavItem } from '@/components/ui';

export const APP_NAME = 'Stepwise';

/** Nav from docs/SCREENS.md: "Problems" and "About", plus the theme toggle (no login, no logout). */
export const NAV: NavItem[] = [
  { to: '/', label: 'Problems', icon: 'home' },
  { to: '/about', label: 'About', icon: 'info' },
];

/** FR-2: shown on every screen, word for word. */
export const FOOTER_TEXT =
  'Not affiliated with LeetCode. Problem summaries, examples and scenarios are original. Solutions are MIT licensed.';
