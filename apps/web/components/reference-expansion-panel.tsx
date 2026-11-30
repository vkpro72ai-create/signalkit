'use client';

import type { ExpansionDirection, ReferenceExpansionView, ReferenceFinding } from '@signalkit/shared';
import { spacing, typography } from '@signalkit/ui';
import { Card, palette } from './ui';
import { useI18n } from '../lib/i18n';

type Translate = (ru: string, en: string) => string;

function Fields({ value, tr }: { value: ExpansionDirection; tr: Translate }) {
  return <dl style={{ display: 'grid', gap: spacing.xs, margin: 0 }}>
    {[
      [tr('Покупатель', 'Buyer'), value.buyer],
      [tr('Задача', 'Problem'), value.problem],
      [tr('Почему выберут нас', 'Why we could win'), value.advantage],
      [tr('Как расти дальше', 'Expansion path'), value.expansion],
      [tr('За что могут платить', 'Monetization hypothesis'), value.monetization],
      [tr('Что может помешать', 'Trade-off'), value.tradeoff],
    ].map(([label, body]) => <div key={label}>
      <dt style={{ fontWeight: typography.weight.semibold }}>{label}</dt><dd style={{ margin: 0, color: palette.subtle }}>{body}</dd>
    </div>)}
  </dl>;
}

function Findings({ items, report, tr }: { items: ReferenceFinding[]; report: ReferenceExpansionView; tr: Translate }) {
  if (!items.length) return <p>{tr('Недостаточно данных для вывода.', 'Not enough data for a finding.')}</p>;
  return <ul style={{ paddingInlineStart: spacing.lg }}>
    {items.map((item, index) => {
      const source = report.sources.find((s) => s.id === item.sourceId);
      return <li key={index} style={{ marginBottom: spacing.sm }}>
        <strong>{item.status === 'observed' ? tr('Наблюдение', 'Observation') : tr('Гипотеза', 'Hypothesis')}: </strong>{item.finding}
        {source && <small style={{ display: 'block', color: palette.subtle }}>“{item.quote}” · <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></small>}
      </li>;
    })}
  </ul>;
}

export function ReferenceExpansionPanel({ view }: { view: ReferenceExpansionView }) {
  const { locale } = useI18n();
  const tr: Translate = (ru, en) => locale === 'ru' ? ru : en;
  const { report } = view;
  const rec = report.recommended;
  return <section style={{ display: 'grid', gap: spacing.md, marginBottom: spacing.xl }}>
    <Card>
      <p style={{ color: palette.subtle, marginTop: 0 }}>{tr('Рекомендованная гипотеза', 'Recommended hypothesis')}</p>
      <h2 style={{ marginTop: 0 }}>{rec.name}</h2>
      <p>{rec.thesis}</p>
      <Fields value={rec} tr={tr} />
      <p><strong>{tr('Почему сейчас', 'Why now')}: </strong>{rec.whyNow}</p>
    </Card>
    <Card>
      <h2 style={{ marginTop: 0 }}>{tr('Откуда может взяться рост', 'What could drive outsized growth')}</h2>
      <ul>{rec.upsideMechanisms.map((item, i) => <li key={i}>{item}</li>)}</ul>
      <h3>{tr('Что войдёт в первую версию', 'Smallest viable product')}</h3>
      <ul>{rec.mvp.map((item, i) => <li key={i}>{item}</li>)}</ul>
      <h3>{tr('Что проверить перед разработкой', 'What to validate before building')}</h3>
      <ol>{rec.validation.map((item, i) => <li key={i}>{item}</li>)}</ol>
      <p><strong>{tr('Когда остановиться', 'When to stop')}: </strong>{rec.stopCondition}</p>
    </Card>
    <Card>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: typography.weight.semibold }}>{tr('Альтернативные направления', 'Alternative directions')}</summary>
        {report.adjacentOpportunities.map((item, i) => <div key={i}><h3>{item.name}</h3><Fields value={item} tr={tr} /></div>)}
      </details>
    </Card>
    <Card>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: typography.weight.semibold }}>{tr('Разбор исходного продукта и источники', 'Reference product and evidence')}</summary>
        <p>{report.summary}</p>
        <h3>{tr('Что сделано хорошо', 'What works well')}</h3>
        <Findings items={report.strengths} report={view} tr={tr} />
        <h3>{tr('Где можно выиграть', 'Where a competitor could win')}</h3>
        <Findings items={report.gaps} report={view} tr={tr} />
        <h3>{tr('Что пока не подтверждено', 'What remains unknown')}</h3>
        <ul>{report.unknowns.map((item, i) => <li key={i}>{item}</li>)}</ul>
        <p>{tr('Выводы ограничены прочитанными страницами. Заявления продукта не равны независимой проверке спроса.',
          'Findings are limited to the pages read. Product claims are not independent proof of demand.')}</p>
        {view.unavailableSourceCount > 0 && <p>{tr('Источников не удалось прочитать', 'Sources that could not be read')}: {view.unavailableSourceCount}</p>}
        <ul>{view.sources.map((s) => <li key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> · <time dateTime={s.collectedAt}>{new Date(s.collectedAt).toLocaleDateString(locale)}</time></li>)}</ul>
      </details>
    </Card>
  </section>;
}
