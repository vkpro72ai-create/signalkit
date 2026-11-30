import type { Route } from 'next';
import type { MessageKey } from '@signalkit/i18n';

/**
 * Primary navigation — product sections only. Design System is an internal
 * dev route and is intentionally NOT listed here (reachable by direct URL).
 * Evidence/Sources is intentionally NOT here — evidence lives contextually
 * inside Opportunity / Pack / Project (see components/evidence-panel.tsx).
 */
export interface NavItem {
  href: Route;
  key: MessageKey;
}

export interface NavGroup {
  key: MessageKey;
  items: NavItem[];
}

export const NAV_HOME: NavItem = { href: '/signalkit', key: 'nav.home' };

/**
 * Primary workspace navigation. Opportunities, evidence, exports and
 * implementation details are contextual, not separate first-run choices.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    key: 'nav.group.opportunities',
    items: [
      { href: '/signalkit/research', key: 'nav.research' },
    ],
  },
  {
    key: 'nav.group.projects',
    items: [
      { href: '/signalkit/packs', key: 'nav.packs' },
    ],
  },
];

/** Flat view of every nav item (Home + all group items), in display order. */
export const NAV: NavItem[] = [NAV_HOME, ...NAV_GROUPS.flatMap((group) => group.items)];
