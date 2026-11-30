import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service';
import type { LlmRouterService } from '../llm/llm-router.service';
import { PackService } from '../packs/pack.service';
import { fetchPublicReference } from './public-reference';
import { ReferenceExpansionService } from './reference-expansion.service';

vi.mock('./public-reference', async (importOriginal) => ({
  ...await importOriginal<typeof import('./public-reference')>(),
  fetchPublicReference: vi.fn(),
}));

const testDb = process.env.SIGNALKIT_TEST_POSTGRES_URL;
const appUrl = 'https://apps.apple.com/us/app/inventory-example/id123456';
const quote = 'Reconcile inventory across your stores daily.';
const choice = {
  name: 'Сверка поставок',
  buyer: 'Владельцы небольших сетей',
  problem: 'Расхождения между поставками и остатками',
  advantage: 'Сверка в момент приёмки',
  expansion: 'Интеграция с учётными системами',
  monetization: 'Подписка на торговую точку',
  tradeoff: 'Настройка занимает время',
};
const report = {
  summary: 'Публичное описание приложения обещает ежедневную сверку остатков.',
  strengths: [{ finding: 'Ежедневная сверка остатков', sourceId: 'S1', quote }],
  gaps: [{ finding: 'Поддержка оптовых поставок не подтверждена', sourceId: 'S2', quote }],
  adjacentOpportunities: [choice, { ...choice, name: 'Прогноз закупок' }],
  recommended: {
    ...choice,
    thesis: 'Сделать сверку поставок частью процесса приёмки товара.',
    whyNow: 'Есть возможность проверить спрос на одном магазине.',
    mvp: ['Сопоставить накладную с остатками', 'Показать расхождения'],
    validation: ['Провести пять пробных сверок', 'Проверить готовность платить за подписку'],
    stopCondition: 'Остановиться, если покупатели не согласятся на пилот.',
    upsideMechanisms: ['Начать с одной точки', 'Расширить на всю сеть'],
  },
  unknowns: ['Готовность платить требует проверки'],
};

describe.runIf(Boolean(testDb))('reference workflow on a migrated test database', () => {
  let prisma: PrismaService;
  beforeAll(() => {
    const url = new URL(testDb!);
    if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.pathname !== '/signalkit_ci') {
      throw new Error('The reference workflow test requires an isolated local signalkit_ci database.');
    }
    prisma = new PrismaService({ datasourceUrl: testDb });
  });
  afterAll(() => prisma?.$disconnect());

  it('preserves existing opportunities, isolates workspace reads and carries Russian into the pack', async () => {
    const suffix = randomUUID();
    const owner = await prisma.user.create({ data: { email: `${suffix}@example.test` } });
    const workspace = await prisma.workspace.create({ data: { name: 'Test lab', slug: suffix, ownerId: owner.id } });
    const project = await prisma.project.create({ data: {
      name: 'Turkey market research', workspaceId: workspace.id, createdById: owner.id, targetCountry: 'TR', marketLanguage: 'tr',
    } });
    const existing = await prisma.niche.create({ data: { workspaceId: workspace.id, projectId: project.id, title: 'Existing opportunity' } });
    const run = vi.fn().mockResolvedValue({ validation: { ok: true }, content: JSON.stringify(report) });
    const router = { run } as unknown as LlmRouterService;
    const service = new ReferenceExpansionService(prisma, router);
    vi.mocked(fetchPublicReference).mockResolvedValue({
      url: appUrl,
      html: `<title>Inventory Example</title><meta property="og:description" content="${quote}">`,
    });

    const expanded = await service.expand(workspace.id, owner.id, { url: appUrl, projectId: project.id, language: 'ru' });

    expect(run).toHaveBeenCalledWith(expect.objectContaining({
      contract: expect.objectContaining({ outputLanguage: 'ru', marketLanguage: 'tr' }),
    }));
    expect(expanded.language).toBe('ru');
    expect(expanded.sources).toEqual([expect.objectContaining({ url: appUrl, kind: 'app_store' })]);
    expect(expanded.report.strengths[0]).toMatchObject({ status: 'observed', quote });
    expect(expanded.report.gaps[0]).toEqual({ status: 'hypothesis', finding: report.gaps[0]!.finding });
    expect(await service.get(workspace.id, expanded.nicheId)).toEqual(expanded);
    await expect(service.get('other-workspace', expanded.nicheId)).rejects.toMatchObject({ status: 404 });
    expect(await prisma.niche.findUnique({ where: { id: existing.id } })).not.toBeNull();
    expect(await prisma.sourceReference.count({ where: { projectId: project.id, url: appUrl } })).toBe(1);

    const packages = new PackService(prisma, router);
    const { pack, ctx } = await packages.createPackShellForJob(workspace.id, expanded.nicheId, {
      language: 'ru', depth: 'build_ready', vertical: 'mobile_consumer_app',
    });
    expect(pack.primaryLanguage).toBe('ru');
    expect(ctx.unresolvedQuestions).toEqual(expect.arrayContaining([
      expect.objectContaining({ text: report.recommended.stopCondition }),
    ]));
    expect(ctx.sourceRefs).toEqual(expect.arrayContaining([expect.objectContaining({ url: appUrl })]));
  });
});
