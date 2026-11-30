import { lookup } from 'node:dns/promises';
import type { LookupAddress } from 'node:dns';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { extractText } from '../sources/html';

const MAX_BYTES = 768 * 1024;
const MAX_REDIRECTS = 2;
const UA = 'SignalKit/1.0 (public product reference analysis)';
const BLOCKED_NAMES = /(?:^|\.)(?:localhost|local|internal|home|onion|test|invalid)$/i;

type DocumentResponse = { url: string; html: string };
export type ReferencePage = { url: string; title: string; text: string; kind: 'app_store' | 'website' };

export function parsePublicReference(input: string, base?: URL): URL {
  const url = new URL(input, base);
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (
    url.protocol !== 'https:' || url.username || url.password || url.port ||
    !host.includes('.') || isIP(host) || BLOCKED_NAMES.test(host) ||
    url.toString().length > 2048
  ) throw new Error('public_https_reference_required');
  url.hash = '';
  return url;
}

export function isPublicIPv4(address: string): boolean {
  if (isIP(address) !== 4) return false;
  const [a, b, c] = address.split('.').map(Number);
  return !(
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  );
}

async function pinnedAddress(hostname: string, signal: AbortSignal): Promise<string> {
  signal.throwIfAborted();
  const records = await new Promise<LookupAddress[]>((resolve, reject) => {
    const cancel = () => reject(signal.reason);
    signal.addEventListener('abort', cancel, { once: true });
    void lookup(hostname, { family: 4, all: true }).then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', cancel));
  });
  if (!records.length || records.some(({ address }) => !isPublicIPv4(address))) {
    throw new Error('public_https_reference_required');
  }
  return records[0]!.address;
}

export async function fetchPublicReference(input: string): Promise<DocumentResponse> {
  const signal = AbortSignal.timeout(9000);
  let url = parsePublicReference(input);
  for (let step = 0; step <= MAX_REDIRECTS; step++) {
    const address = await pinnedAddress(url.hostname, signal);
    const res = await new Promise<{ body: string; redirect?: string }>((resolve, reject) => {
      const req = request(url, {
        method: 'GET', agent: false, signal, family: 4,
        // Resolve once, reject non-public targets, and connect to that exact
        // address. The HTTPS request still verifies TLS for the original host.
        lookup: (_name, _opts, callback) => callback(null, address, 4),
        headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,text/plain', 'accept-encoding': 'identity' },
      }, (response) => {
        const fail = () => { response.destroy(); reject(new Error('reference_unavailable')); };
        const code = response.statusCode ?? 0;
        if ([301, 302, 303, 307, 308].includes(code) && response.headers.location) {
          response.destroy();
          resolve({ body: '', redirect: response.headers.location });
          return;
        }
        if (
          code < 200 || code >= 300 ||
          !/^(?:text\/html|application\/xhtml\+xml|text\/plain)(?:\s*;|$)/i.test(response.headers['content-type'] ?? '') ||
          (response.headers['content-encoding'] && response.headers['content-encoding'] !== 'identity')
        ) { fail(); return; }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on('data', (chunk: Buffer) => {
          const remaining = MAX_BYTES - size;
          const selected = chunk.subarray(0, remaining);
          chunks.push(selected);
          size += selected.length;
          if (size >= MAX_BYTES) {
            resolve({ body: Buffer.concat(chunks).toString('utf8') });
            response.destroy();
          }
        });
        response.on('error', reject);
        response.on('end', () => resolve({ body: Buffer.concat(chunks).toString('utf8') }));
      });
      req.on('error', reject);
      req.end();
    });
    if (!res.redirect) return { url: url.toString(), html: res.body };
    url = parsePublicReference(res.redirect, url);
  }
  throw new Error('reference_unavailable');
}

const FOLLOW_LABELS = /(?:pricing|features|compare|help|faq|solution|workflow|docs|roadmap|changelog|use.case|review|тариф|сравнен|возможност)/i;
const attr = (tag: string, key: string): string => tag.match(new RegExp('\\b' + key + '\\s*=\\s*["\\\']([^"\\\']*)["\\\']', 'i'))?.[1] ?? '';
const clean = (value: string) => extractText(value).text;

export function readReferencePage(doc: DocumentResponse): ReferencePage {
  const url = new URL(doc.url);
  const page = extractText(doc.html);
  const metas = doc.html.match(/<meta\b[^>]*>/gi) ?? [];
  const get = (name: string) => metas.map((tag) =>
    (attr(tag, 'property') || attr(tag, 'name')).toLowerCase() === name ? clean(attr(tag, 'content')) : '',
  ).find(Boolean);
  const isAppStore = url.hostname === 'apps.apple.com' && /\/id\d+(?:\/|$)/.test(url.pathname);
  const structured: string[] = [];
  if (isAppStore) {
    for (const match of doc.html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try {
        const obj = JSON.parse(match[1]!) as Record<string, unknown>;
        if (!obj || typeof obj !== 'object') continue;
        for (const k of ['name', 'description', 'applicationCategory', 'operatingSystem']) {
          if (typeof obj[k] === 'string') structured.push(clean(obj[k] as string));
        }
      } catch { /* public markup is optional, and is never executed */ }
    }
  }
  const title = (get('og:title') || page.title || url.hostname).slice(0, 160);
  const text = [...new Set([get('og:description') || get('description') || '', ...structured, page.text].filter(Boolean))]
    .join('\n').slice(0, 4800);
  if (text.length < 60) throw new Error('reference_unavailable');
  return { url: doc.url, title, text, kind: isAppStore ? 'app_store' : 'website' };
}

/** Prefer visible product/pricing/docs links, not login, billing or account actions. */
export function followableReferenceLinks(doc: DocumentResponse): string[] {
  const origin = new URL(doc.url);
  if (origin.hostname === 'apps.apple.com') return [];
  const result = new Set<string>();
  for (const [, attrs, label] of doc.html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = attr(attrs!, 'href');
    if (!href || !FOLLOW_LABELS.test(clean(label!) + ' ' + href)) continue;
    try {
      const url = parsePublicReference(href, origin);
      if (url.origin !== origin.origin || url.pathname === origin.pathname || url.search ||
          /(?:login|logout|sign[/-]?up|checkout|account|cart|subscribe|delete|settings|password|token|callback)/i.test(url.pathname)) continue;
      result.add(url.toString());
      if (result.size >= 2) break;
    } catch { /* do not follow malformed or out-of-scope links */ }
  }
  return [...result];
}
