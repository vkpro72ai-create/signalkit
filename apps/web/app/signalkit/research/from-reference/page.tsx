'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { LOCALE_LANGUAGE_NAMES, SUPPORTED_LOCALES, resolveOutputLocale, type LocaleCode, type ReferenceExpansionView } from '@signalkit/shared';
import { spacing, typography } from '@signalkit/ui';
import { Button, Card, LoadingState, PageHeader, palette } from '../../../../components/ui';
import { apiPost, firstWorkspaceId, workspaceApi, type ProjectView } from '../../../../lib/api';
import { useI18n } from '../../../../lib/i18n';

const field = { padding: '10px 12px', border: '1px solid ' + palette.line, borderRadius: 8, width: '100%', boxSizing: 'border-box' as const };

export default function FromReferencePage() {
  const router = useRouter();
  const { locale } = useI18n();
  const ru = locale === 'ru';
  const tr = (r: string, e: string) => ru ? r : e;
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectView[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [url, setUrl] = useState('');
  const [other, setOther] = useState('');
  const [angle, setAngle] = useState('');
  const [language, setLanguage] = useState<LocaleCode | undefined>();
  const [projectId, setProjectId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const ws = await firstWorkspaceId();
        if (!active) return;
        setWorkspaceId(ws);
        if (ws) {
          const rows = await workspaceApi.listProjects(ws);
          if (active) setProjects(rows);
        }
      } catch { if (active) setError('workspace_load_failed'); }
      finally { if (active) setLoaded(true); }
    })();
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiPost<ReferenceExpansionView>('/workspaces/' + workspaceId + '/reference-expansions', {
        url: url.trim(), projectId: projectId || undefined, language: language ?? locale,
        relatedUrls: other.split('\n').map((value) => value.trim()).filter(Boolean).slice(0, 2),
        angle: angle.trim() || undefined,
      });
      router.push(`/signalkit/opportunities/${result.nicheId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'reference_generation_failed');
      setBusy(false);
    }
  }

  const effectiveLocale = resolveOutputLocale(language, locale);
  const errorText = error === 'public_https_reference_required'
    ? tr('Укажи публичную HTTPS-ссылку на продукт.', 'Enter a public HTTPS product URL.')
    : error === 'reference_unavailable'
      ? tr('Страница недоступна или не отдаёт описание продукта. Попробуй публичную страницу продукта или его страницу в App Store.', 'The page was unavailable or did not expose a product description. Try its public product page or App Store listing.')
      : error === 'reference_generation_rate_limited'
        ? tr('Провайдер AI временно ограничил запросы. Попробуй позже.', 'The AI provider rate-limited this request. Try again later.')
        : error === 'http_403'
          ? tr('В этой рабочей области не хватает прав для создания исследования.', 'You do not have permission to create research in this workspace.')
          : tr('Не удалось завершить анализ. Проверь модель в настройках AI Engine и попробуй ещё раз.', 'The analysis did not complete. Check the AI Engine model settings and retry.');

  return <div style={{ maxWidth: 760 }}>
    <PageHeader title={tr('Развить по ссылке', 'Build a stronger concept')}
      subtitle={tr('Разбери существующий продукт и выбери, как сделать решение заметно сильнее для конкретного покупателя.',
        'Study an existing product and decide how to build a materially better solution for a specific buyer.')} />
    {!loaded && <LoadingState label={tr('Загрузка рабочей области…', 'Loading workspace…')} />}
    {loaded && !workspaceId && <Card>
      <p>{tr('Сначала создай или открой рабочую область.', 'Create or open a workspace first.')}</p>
      <Link href="/signalkit">{tr('На обзор', 'Go to overview')}</Link>
    </Card>}
    {error && <p role="alert" style={{ color: '#991b1b' }}>{errorText}</p>}
    {workspaceId && <Card>
      <form onSubmit={submit} style={{ display: 'grid', gap: spacing.md }} aria-busy={busy}>
        <label style={{ display: 'grid', gap: spacing.xs, fontWeight: typography.weight.semibold }}>
          {tr('Страница продукта или App Store', 'Product page or App Store listing')}
          <input type="url" inputMode="url" value={url} onChange={(event) => setUrl(event.target.value)} required disabled={busy}
            maxLength={2048} placeholder="https://apps.apple.com/…" style={field} />
        </label>
        <label style={{ display: 'grid', gap: spacing.xs }}>
          {tr('Какой угол проверить? · Необязательно', 'What angle should we test? · Optional')}
          <textarea value={angle} onChange={(event) => setAngle(event.target.value)} maxLength={1200} disabled={busy}
            placeholder={tr('Например: команды, готовые платить за автоматизацию этого процесса.', 'For example: teams willing to pay to automate this workflow.')} rows={3} style={field} />
        </label>
        <label style={{ display: 'grid', gap: spacing.xs }}>
          {tr('Язык результата', 'Result language')}
          <select style={field} disabled={busy} value={effectiveLocale} onChange={(event) => setLanguage(resolveOutputLocale(event.target.value))}>
            {SUPPORTED_LOCALES.map((key) => <option key={key} value={key}>{key === 'ru' ? 'Русский' : LOCALE_LANGUAGE_NAMES[key]}</option>)}
          </select>
        </label>
        <details>
          <summary style={{ cursor: 'pointer' }}>{tr('Дополнительные источники и исследование', 'Additional sources and research')}</summary>
          <label style={{ display: 'grid', gap: spacing.xs, marginTop: spacing.md }}>
            {tr('До двух ссылок для сравнения, по одной на строку', 'Up to two comparison links, one per line')}
            <textarea style={field} rows={2} value={other} onChange={(event) => setOther(event.target.value)} disabled={busy} maxLength={4097} />
          </label>
          <label style={{ display: 'grid', gap: spacing.xs, marginTop: spacing.md }}>
            {tr('Сохранить в', 'Save in')}
            <select style={field} value={projectId} onChange={(event) => setProjectId(event.target.value)} disabled={busy}>
              <option value="">{tr('Новое исследование', 'New research')}</option>
              {projects.filter((project) => project.status !== 'archived').map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          </label>
        </details>
        <div style={{ color: palette.subtle, fontSize: typography.size.sm }}>
          {tr('Получишь разбор, альтернативные направления и черновик конкурирующего продукта. Публичные факты будут отделены от предположений.',
            'Get an analysis, alternative directions and a draft competing product. Public observations are separated from hypotheses.')}
        </div>
        <div><Button type="submit" disabled={busy || !url.trim()}>
          {busy ? tr('Изучаем страницу и варианты развития…', 'Reading the page and developing options…') : tr('Разобрать и предложить более сильный продукт', 'Analyse and propose a stronger product')}
        </Button></div>
      </form>
    </Card>}
  </div>;
}
