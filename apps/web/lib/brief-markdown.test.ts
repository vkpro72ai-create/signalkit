import { describe, expect, it } from 'vitest';
import { parseBriefMarkdown, safeBriefLink } from './brief-markdown';

describe('research brief reader', () => {
  it('keeps sections, quotes, nested and numbered lists, tables, and code structure', () => {
    const md = [
      '## Задача', '',
      '> Увидеть данные до принятия решения.', '',
      '3. Найти объект', '   - Выбрать регион', '4. Проверить', '',
      '| Источник | Данные |', '| --- | --- |', '| Источник 1 | Цена |', '',
      '```', '## not a heading', '```',
    ].join('\n');
    const blocks = parseBriefMarkdown(md);
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'quote', 'list', 'table', 'code']);
    expect(blocks[0]).toMatchObject({ text: 'Задача', id: 'brief-1' });
    expect(blocks[2]).toMatchObject({ ordered: true, start: 3, items: [{ nested: [{ kind: 'list' }] }, { text: 'Проверить' }] });
    expect(blocks[3]).toMatchObject({ headers: ['Источник', 'Данные'], rows: [['Источник 1', 'Цена']] });
    expect(blocks[4]).toMatchObject({ text: '## not a heading' });
  });

  it('allows ordinary links and rejects dynamic, embedded and credential-bearing URLs', () => {
    expect(safeBriefLink('https://example.org/list')).toBe('https://example.org/list');
    expect(safeBriefLink('#brief-42')).toBe('#brief-42');
    for (const link of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'data:text/html,<b>x</b>', '//example.org', 'https://user:pass@example.org']) {
      expect(safeBriefLink(link)).toBeNull();
    }
  });
});
