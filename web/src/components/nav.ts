import type { NavItem } from '@/components/ui';

export const APP_NAME = 'Stepwise';

/** Nav from docs/SCREENS.md: "Problems" and "About" (no login, no logout). The theme follows the OS (D-056). */
export const NAV: NavItem[] = [
  { to: '/', label: 'Problems', icon: 'home' },
  { to: '/about', label: 'About', icon: 'info' },
];

/** FR-2: shown on every screen, word for word. */
export const FOOTER_TEXT =
  'Not affiliated with LeetCode. Problem summaries, examples and scenarios are original. Solutions are MIT licensed.';

/** CR-5.3: the source repository, linked from About ("How Stepwise was built"). */
export const REPO_URL = 'https://github.com/azilpelwar/stepwise';

/** CR-5.5: the author's other work, in the footer beside the FR-2 line. */
export const AUTHOR_NAME = 'Ankur Zilpelwar';
export const AUTHOR_SITE = { href: 'https://zilpelwar.com', label: 'zilpelwar.com' } as const;
