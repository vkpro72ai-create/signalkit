import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LlmRouterService } from '../llm/llm-router.service';
import type { PrismaService } from '../prisma/prisma.service';
import { prepareBriefMarkdown, protectBriefLiterals, splitBriefMarkdown } from './research-brief-markdown';
import { ResearchBriefService } from './research-brief.service';

const EN = '## Research goals\n\nOur main goal is to find repeat buyers who want to purchase this service for their business.\n\n- Keep the target market in focus.';
const RU = '## Цели исследования\n\nНаша основная задача — найти постоянных покупателей, которым нужна эта услуга для их бизнеса.\n\n- Не упускать из виду целевой рынок.';

function makeService(goal: string | null = EN) {
  const findFirst = vi.fn().mockResolvedValue(goal === null ? null : { goal, name: 'Sample research', status: 'active', targetCountry: 'US' });
  const prisma = { project: { findFirst } } as unknown as PrismaService;
  const run = vi.fn().mockResolvedValue({ content: JSON.stringify({ markdown: RU }), validation: { ok: true } });
  const service = new ResearchBriefService(prisma, { run } as unknown as LlmRouterService);
  return { service, findFirst, run };
}

describe('research brief Markdown', () => {
  it('restores headings, quotes and lists from a flattened paste', () => {
    const flat = 'Product brief ## Product promise > Understand any property. ## Buyer flow Find a place: - Paste a listing - Compare offers.';
    expect(prepareBriefMarkdown(flat)).toBe(
      'Product brief\n\n## Product promise\n\n> Understand any property.\n\n## Buyer flow Find a place:\n- Paste a listing\n- Compare offers.',
    );
  });

  it('does not lose any of a 43,000-character document at chunk boundaries', () => {
    const original = EN + '\n\n' + 'Long body with emoji 🏠. '.repeat(2100);
    const parts = splitBriefMarkdown(original);
    expect(parts.length).toBeGreaterThan(10);
    expect(parts.every((part) => part.length <= 3800 && !/[\uD800-\uDBFF]$/.test(part))).toBe(true);
    expect(parts.join('')).toBe(original);
  });

  it('keeps literal code and link destinations and rejects lost placeholders', () => {
    const source = 'Read [the docs](https://example.org/advice) and `project_id`.';
    const { protectedText, restore } = protectBriefLiterals(source);
    expect(protectedText).not.toContain('example.org');
    expect(restore(protectedText)).toBe(source);
    expect(restore(protectedText.replace('@@SKBRIEF_0@@', 'lost'))).toBeNull();
  });
});

describe('research brief translation', () => {
  beforeEach(() => vi.stubEnv('REDIS_URL', ''));
  afterEach(() => vi.unstubAllEnvs());

  it('does not use a model for the same language or a changed brief revision', async () => {
    const { service, run } = makeService();
    const brief = await service.get('ws', 'p1');
    expect(brief.sourceLocale).toBe('en');
    await expect(service.translate('ws', 'p1', 'u1', 'en', brief.revision, 0)).resolves.toEqual({ markdown: EN });
    await expect(service.translate('ws', 'p1', 'u1', 'ru', 'old', 0)).rejects.toMatchObject({ status: 409 });
    expect(run).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent calls, then serves a Russian formatted translation from cache', async () => {
    const { service, findFirst, run } = makeService();
    const brief = await service.get('ws', 'p1');
    const translate = () => service.translate('ws', 'p1', 'u1', 'ru', brief.revision, 0);
    expect(await Promise.all([translate(), translate()])).toEqual([{ markdown: RU }, { markdown: RU }]);
    expect(await translate()).toEqual({ markdown: RU });
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'p1', workspaceId: 'ws' } }));
    expect(run).toHaveBeenCalledOnce();
    expect(run).toHaveBeenCalledWith(expect.objectContaining({
      taskType: 'translation', contract: expect.objectContaining({ outputLanguage: 'ru' }),
    }));
    expect(brief.parts.join('')).toBe(EN);
  });

  it('does not generate for an inaccessible project or cache an incomplete translation', async () => {
    const none = makeService(null);
    await expect(none.service.get('other', 'p1')).rejects.toMatchObject({ status: 404 });
    expect(none.run).not.toHaveBeenCalled();
    const { service, run } = makeService();
    const brief = await service.get('ws', 'p1');
    run.mockResolvedValueOnce({ content: JSON.stringify({ markdown: 'Краткое резюме.' }), validation: { ok: true } });
    await expect(service.translate('ws', 'p1', 'u1', 'ru', brief.revision, 0)).rejects.toMatchObject({ status: 502 });
    await expect(service.translate('ws', 'p1', 'u1', 'ru', brief.revision, 0)).resolves.toEqual({ markdown: RU });
  });
});
