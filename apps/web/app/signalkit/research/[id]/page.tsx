'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { ResearchBriefView } from '@signalkit/shared';
import { spacing } from '@signalkit/ui';
import { ResearchBriefReader } from '../../../../components/research-brief-reader';
import { Button, Card, ErrorState, LoadingState, PageHeader, palette } from '../../../../components/ui';
import { firstWorkspaceId, workspaceApi } from '../../../../lib/api';
import { useI18n } from '../../../../lib/i18n';
import { rememberResearch } from '../../../../lib/research-selection';

type View = { projectId: string; workspaceId: string; brief: ResearchBriefView };
type TranslationState = { key: string; parts: (string | null)[]; errors: number[] };

export default function ResearchDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { locale, t } = useI18n();
  const tr = (ru: string, en: string) => locale === 'ru' ? ru : en;
  const [view, setView] = useState<View | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [readOriginal, setReadOriginal] = useState(false);
  const [translation, setTranslation] = useState<TranslationState | null>(null);
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const currentView = view?.projectId === id ? view : null;
  const brief = currentView?.brief;
  const translationKey = currentView ? `${id}/${currentView.brief.revision}/${locale}` : '';
  const activeTranslation = translation?.key === translationKey ? translation : null;
  const needsTranslation = Boolean(brief?.parts.length && brief.sourceLocale !== locale);

  useEffect(() => {
    let active = true;
    setFailed(false);
    setReadOriginal(false);
    setView(null);
    void (async () => {
      try {
        const workspaceId = await firstWorkspaceId();
        if (!workspaceId) throw new Error('no workspace');
        const response = await workspaceApi.getBrief(workspaceId, id);
        if (active) {
          rememberResearch(workspaceId, id);
          setView({ projectId: id, workspaceId, brief: response });
        }
      } catch {
        if (active) setFailed(true);
      }
    })();
    return () => { active = false; };
  }, [id, loadAttempt]);

  useEffect(() => {
    if (!currentView || !needsTranslation || !currentView.brief.translationAvailable) return;
    let active = true;
    const { workspaceId, brief } = currentView;
    const parts: (string | null)[] = brief.parts.map(() => null);
    const errors = new Set<number>();
    function publish() {
      if (active) setTranslation({ key: translationKey, parts: [...parts], errors: [...errors] });
    }
    async function run(indices: number[]) {
      setRetry(null);
      for (const index of indices) errors.delete(index);
      publish();
      let next = 0;
      const worker = async () => {
        while (active && next < indices.length) {
          const part = indices[next++]!;
          try {
            const result = await workspaceApi.translateBrief(workspaceId, id, { locale, revision: brief.revision, part });
            if (active) parts[part] = result.markdown;
          } catch {
            if (active) errors.add(part);
          }
          publish();
        }
      };
      await Promise.all([worker(), worker()]);
      if (active && errors.size) setRetry(() => () => void run([...errors]));
    }
    setReadOriginal(false);
    void run(parts.map((_, index) => index));
    return () => { active = false; };
  }, [currentView, id, locale, needsTranslation, translationKey]);

  if (failed) return <ErrorState title={t('state.error.title')} body={t('state.error.body')}
    action={<Button onClick={() => setLoadAttempt((n) => n + 1)}>{t('action.retry')}</Button>} />;
  if (!brief) return <LoadingState label={t('state.loading')} />;

  const originals = brief.parts.join('');
  const progress = activeTranslation?.parts.filter((part) => part !== null).length ?? 0;
  const useOriginal = readOriginal || !needsTranslation || !brief.translationAvailable;
  const prefix: string[] = [];
  for (const part of activeTranslation?.parts ?? []) {
    if (part === null) break;
    prefix.push(part);
  }
  const markdown = useOriginal ? originals : prefix.join('');
  const incomplete = needsTranslation && progress < brief.parts.length;
  const hasErrors = Boolean(activeTranslation?.errors.length);
  const status = brief.status === 'draft' ? 'research.status.draft' : brief.status === 'archived' ? 'research.status.archived' : 'research.status.active';

  return <div style={{ maxWidth: 1030, marginInline: 'auto' }}>
    <Link href="/signalkit/research">← {t('nav.research')}</Link>
    <PageHeader title={brief.name} subtitle={[t(status), brief.targetCountry].filter(Boolean).join(' · ')}
      action={<Link href={`/signalkit/opportunities?project=${id}`} style={{ textDecoration: 'none' }}>{t('research.viewOpportunities')} →</Link>} />
    <Card style={{ padding: 'clamp(16px, 4vw, 36px)' }}>
      <div style={{ display: 'flex', gap: spacing.md, justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center', marginBottom: spacing.md }}>
        <h2 style={{ margin: 0 }}>{tr('Бриф исследования', 'Research brief')}</h2>
        {needsTranslation && brief.translationAvailable && <div style={{ display: 'flex', gap: spacing.xs }}>
          <Button variant={readOriginal ? 'secondary' : 'primary'} onClick={() => setReadOriginal(false)}>{tr('Перевод', 'Translation')}</Button>
          <Button variant={readOriginal ? 'primary' : 'secondary'} onClick={() => setReadOriginal(true)}>{tr('Оригинал', 'Original')}</Button>
        </div>}
      </div>
      {!originals && <p>{tr('У этого исследования ещё нет брифа.', 'This research does not have a brief yet.')}</p>}
      {needsTranslation && !brief.translationAvailable && <p role="status" style={{ color: palette.subtle }}>
        {tr('Бриф превышает лимит автоматического перевода. Ниже — полный оригинал с разметкой.', 'This brief exceeds the automatic translation limit. The full formatted original is below.')}
      </p>}
      {!useOriginal && incomplete && <p role="status" style={{ color: palette.subtle }}>
        {hasErrors
          ? tr('Не все части перевелись. Можно повторить перевод или открыть оригинал.', 'Some parts could not be translated. Retry or open the original.')
          : tr('Переводим бриф по частям…', 'Translating the brief in parts…')} {progress}/{brief.parts.length}
      </p>}
      {!useOriginal && retry && hasErrors && <Button variant="secondary" onClick={retry}>{t('action.retry')}</Button>}
      {markdown && <ResearchBriefReader markdown={markdown} contents={tr('Содержание', 'Contents')}
        language={useOriginal ? brief.sourceLocale ?? undefined : locale} />}
    </Card>
  </div>;
}
