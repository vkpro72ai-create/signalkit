'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Card, ErrorState, LoadingState, palette } from '../../components/ui';
import { useI18n, useT } from '../../lib/i18n';
import { apiGet, workspaceApi, type MeWorkspaces, type ProjectView } from '../../lib/api';
import { getRememberedResearch } from '../../lib/research-selection';

export default function SignalKitHome() {
  const t = useT();
  const ru = useI18n().locale === 'ru';
  const tr = (r: string, e: string) => ru ? r : e;
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectView[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const me = await apiGet<MeWorkspaces>('/me');
      const ws = me.memberships[0]?.workspace.id ?? null;
      setWorkspaceId(ws);
      if (ws) {
        const rows = await workspaceApi.listProjects(ws);
        const remembered = getRememberedResearch(ws);
        setProjects([
          ...rows.filter((p) => p.id === remembered),
          ...rows.filter((p) => p.id !== remembered && !/(?:^|\b)(?:test|smoke|scenario)(?:\b|$)|тест/i.test(p.name)),
        ].slice(0, 4));
      }
      setState('ready');
    } catch { setState('error'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function setup() {
    setBusy(true);
    try {
      await workspaceApi.create('My Product Lab');
      await load();
    } catch { setState('error'); }
    finally { setBusy(false); }
  }

  if (state === 'loading') return <LoadingState label={t('state.loading')} />;
  if (state === 'error') return <ErrorState title={t('state.error.title')} body={t('state.error.body')} action={<Button onClick={() => void load()}>{t('action.retry')}</Button>} />;

  return <div style={{ maxWidth: 1140, marginInline: 'auto' }}>
    <section style={{ border: '1px solid ' + palette.line, borderRadius: 18, padding: 'clamp(24px, 5vw, 54px)', background: 'linear-gradient(135deg, #f0f8f6 0%, #fff 72%)' }}>
      <p style={{ margin: '0 0 16px', letterSpacing: '0.13em', textTransform: 'uppercase', fontSize: 12, fontWeight: 700 }}>
        {tr('Рабочая область для продуктовых решений', 'Product decision workspace')}
      </p>
      <h1 style={{ maxWidth: 720, margin: '0 0 16px', fontSize: 'clamp(32px, 5vw, 58px)', lineHeight: 1.02, letterSpacing: '-0.045em' }}>
        {tr('Реши, что стоит строить', 'Decide what is worth building')}
      </h1>
      <p style={{ maxWidth: 630, color: palette.subtle, fontSize: 17, lineHeight: 1.5 }}>
        {tr('Изучи рынок, проверь идею или начни с существующего продукта. Получи аргументированное решение и следующий шаг.',
          'Study a market, validate an idea or start with an existing product. Get a reasoned decision and a practical next step.')}
      </p>
      {workspaceId
        ? <Link href="/signalkit/research/new" style={{ textDecoration: 'none' }}><Button>{tr('Начать исследование', 'Start research')}</Button></Link>
        : <Button onClick={() => void setup()} disabled={busy}>{t('radar.onboarding.createLab.cta')}</Button>}
    </section>
    {workspaceId && <>
      <section className="grid-2" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16, marginTop: 22 }}>
        <Card>
          <h2 style={{ marginTop: 0 }}>{tr('Развить по ссылке', 'Build a stronger concept')}</h2>
          <p style={{ color: palette.subtle }}>{tr('Вставь ссылку из App Store или с сайта. Сравни исходный продукт с идеей более сильного решения.',
            'Paste an App Store listing or website. Contrast the reference with a stronger competing idea.')}</p>
          <Link href="/signalkit/research/from-reference" style={{ textDecoration: 'none' }}><Button variant="secondary">{tr('Разобрать продукт', 'Analyse a product')}</Button></Link>
        </Card>
        <Card>
          <h2 style={{ marginTop: 0 }}>{tr('Проверить мою идею', 'Validate my idea')}</h2>
          <p style={{ color: palette.subtle }}>{tr('Проверь, кто купит, за что заплатит и с чего начать валидацию.',
            'Test who would buy, what they would pay for and where to start validating.')}</p>
          <Link href={projects[0] ? `/signalkit/opportunities?project=${projects[0].id}&mode=idea` : '/signalkit/research/new?mode=idea'}
            style={{ textDecoration: 'none' }}><Button variant="secondary">{tr('Проверить идею', 'Validate an idea')}</Button></Link>
        </Card>
      </section>
      <section style={{ marginTop: 28 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
          <h2>{tr('Продолжить работу', 'Continue your work')}</h2>
          <Link href="/signalkit/research">{tr('Все исследования', 'All research')}</Link>
        </div>
        <Card>
          {projects.length ? projects.map((p, i) => <Link key={p.id} href={`/signalkit/research/${p.id}`}
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingBlock: 12, borderTop: i ? `1px solid ${palette.line}` : undefined, textDecoration: 'none' }}>
            <span style={{ minWidth: 0 }}>
              <strong style={{ display: 'block', color: palette.ink, overflowWrap: 'anywhere' }}>{p.name}</strong>
              <span style={{ color: palette.subtle, fontSize: 13 }}>
                {t(p.status === 'draft' ? 'research.status.draft' : p.status === 'archived' ? 'research.status.archived' : 'research.status.active')}
                {p.targetCountry ? ` · ${p.targetCountry}` : ''}
              </span>
            </span>
            <span aria-hidden="true" style={{ color: palette.subtle, fontSize: 13 }}>{tr('Открыть', 'Open')} →</span>
          </Link>) : <span style={{ color: palette.subtle }}>{tr('Здесь появится первое исследование.', 'Your first research will appear here.')}</span>}
        </Card>
      </section>
    </>}
  </div>;
}
