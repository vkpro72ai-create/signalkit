import { describe, expect, it } from 'vitest';
import { followableReferenceLinks, isPublicIPv4, parsePublicReference, readReferencePage } from './public-reference';
import { verifyReferenceFinding } from './reference-expansion.service';

describe('public product reference ingestion', () => {
  it('only accepts public-host HTTPS pages and validates redirect targets with the same policy', () => {
    const base = parsePublicReference('https://catalog.example.org/features#launch');
    expect(base.toString()).toBe('https://catalog.example.org/features');
    expect(parsePublicReference('/pricing', base).toString()).toBe('https://catalog.example.org/pricing');
    for (const value of ['ftp://catalog.example.org', 'https://localhost', 'https://127.0.0.1',
      'https://[::1]', 'https://a.local', 'https://a.example.org:8443', 'https://user@a.example.org']) {
      expect(() => parsePublicReference(value, base)).toThrow();
    }
  });

  it('permits a globally routable resolved address, not reserved or private ranges', () => {
    expect(isPublicIPv4('93.184.215.14')).toBe(true);
    for (const value of ['127.0.0.1', '169.254.169.254', '100.64.0.1', '10.0.0.1',
      '172.16.0.1', '192.168.0.1', '198.18.0.1', '224.0.0.1', '::ffff:127.0.0.1']) {
      expect(isPublicIPv4(value)).toBe(false);
    }
  });

  it('reads a public App Store listing from markup without running scripts', () => {
    const page = readReferencePage({
      url: 'https://apps.apple.com/us/app/sample/id12345',
      html: '<title>Sample</title><meta property="og:description" content="Organize inventory across multiple stores and reconcile stock daily."><script>alert(123)</script>',
    });
    expect(page.kind).toBe('app_store');
    expect(page.text).toContain('reconcile stock daily');
    expect(page.text).not.toContain('alert');
  });

  it('follows only bounded same-origin product links, excluding account and external actions', () => {
    const links = followableReferenceLinks({
      url: 'https://catalog.example.org/product',
      html: '<a href="/pricing">Pricing</a><a href="/account/checkout">Pricing</a><a href="https://other.example.org/pricing">Pricing</a><a href="/docs">Docs</a><a href="/faq">FAQ</a>',
    });
    expect(links).toEqual(['https://catalog.example.org/pricing', 'https://catalog.example.org/docs']);
  });
});

describe('reference findings', () => {
  it('keeps quotes only when the precise cited page contains them', () => {
    const source = new Map([['S1', 'Real inventory updates on every device.']]);
    expect(verifyReferenceFinding({ finding: 'Device sync', sourceId: 'S1', quote: 'inventory updates on every device' }, source))
      .toMatchObject({ status: 'observed', sourceId: 'S1' });
    expect(verifyReferenceFinding({ finding: 'Big claim', sourceId: 'S1', quote: 'Better than every competitor' }, source))
      .toEqual({ finding: 'Big claim', status: 'hypothesis' });
  });
});
