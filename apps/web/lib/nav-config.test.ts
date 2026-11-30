import { describe, it, expect } from 'vitest';
import { NAV, NAV_HOME, NAV_GROUPS } from './nav-config';

describe('primary navigation invariants', () => {
  it('does not list Sources/Evidence as a top-level nav item', () => {
    expect(NAV.some((item) => item.key === 'nav.sources')).toBe(false);
  });

  it('renames the research/search container to "Opportunity Search" (not "Projects")', () => {
    expect(NAV.some((item) => item.href === '/signalkit/research' && item.key === 'nav.research')).toBe(true);
  });

  it('keeps only overview, research, and packs in primary navigation', () => {
    expect(NAV.map((item) => item.href)).toEqual(['/signalkit', '/signalkit/research', '/signalkit/packs']);
  });

  it('has no duplicate hrefs', () => {
    const hrefs = NAV.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe('grouped sidebar structure', () => {
  it('Home stays outside every group, and NAV is exactly Home followed by every group item in order', () => {
    expect(NAV_HOME.key).toBe('nav.home');
    expect(NAV[0]).toEqual(NAV_HOME);
    expect(NAV.slice(1)).toEqual(NAV_GROUPS.flatMap((g) => g.items));
  });
});
