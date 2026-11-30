type ListItem = { text: string; nested: BriefBlock[] };
export type BriefBlock =
  | { kind: 'heading'; depth: number; id: string; text: string }
  | { kind: 'paragraph' | 'code'; text: string }
  | { kind: 'quote'; body: BriefBlock[] }
  | { kind: 'rule' }
  | { kind: 'list'; ordered: boolean; start: number; items: ListItem[] }
  | { kind: 'table'; headers: string[]; rows: string[][] };

const heading = /^ {0,3}(#{1,6})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/;
const listItem = /^( {0,24})([-+*]|\d{1,6}[.)])[ \t]+(.+)$/;
const fence = /^ {0,3}(`{3,}|~{3,}).*$/;
const rule = /^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/;
const quote = /^ {0,3}>\s?/;
const tableDivider = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;
const cells = (row: string) => row.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));

export function parseBriefMarkdown(source: string): BriefBlock[] {
  const blocks = (lines: string[], prefix: string, depth: number): BriefBlock[] => {
    const out: BriefBlock[] = [];
    let i = 0;
    const startsBlock = (line: string, next: string) => !line.trim() || heading.test(line)
      || fence.test(line) || rule.test(line) || quote.test(line) || listItem.test(line)
      || (line.includes('|') && tableDivider.test(next));
    while (i < lines.length) {
      const line = lines[i]!;
      if (!line.trim()) { i++; continue; }
      const h = heading.exec(line);
      if (h) { out.push({ kind: 'heading', depth: h[1]!.length, id: `brief-${prefix}${i + 1}`, text: h[2]! }); i++; continue; }
      const f = fence.exec(line)?.[1];
      if (f) {
        const body: string[] = [];
        for (i++; i < lines.length; i++) {
          const closing = fence.exec(lines[i]!)?.[1];
          if (closing && closing[0] === f[0] && closing.length >= f.length) { i++; break; }
          body.push(lines[i]!);
        }
        out.push({ kind: 'code', text: body.join('\n') });
        continue;
      }
      if (rule.test(line)) { out.push({ kind: 'rule' }); i++; continue; }
      if (quote.test(line) && depth < 8) {
        const body: string[] = [];
        const key = i;
        for (; i < lines.length && quote.test(lines[i]!); i++) body.push(lines[i]!.replace(quote, ''));
        out.push({ kind: 'quote', body: blocks(body, `${prefix}q${key}-`, depth + 1) });
        continue;
      }
      const item = listItem.exec(line);
      if (item && depth < 8) {
        const items: ListItem[] = [];
        const indent = item[1]!.length;
        const ordered = /^\d/.test(item[2]!);
        const start = ordered ? Number(item[2]!.slice(0, -1)) : 1;
        let entry: RegExpExecArray | null;
        while ((entry = listItem.exec(lines[i] ?? '')) && entry[1]!.length === indent && /^\d/.test(entry[2]!) === ordered) {
          const text = entry[3]!;
          const nestedLines: string[] = [];
          const at = i++;
          while (i < lines.length && lines[i]!.trim() && (lines[i]!.match(/^ */)?.[0].length ?? 0) > indent) {
            nestedLines.push(lines[i++]!.slice(indent + 1));
          }
          items.push({ text, nested: blocks(nestedLines, `${prefix}l${at}-`, depth + 1) });
        }
        out.push({ kind: 'list', ordered, start, items });
        continue;
      }
      if (line.includes('|') && tableDivider.test(lines[i + 1] ?? '')) {
        const headers = cells(line);
        const rows: string[][] = [];
        for (i += 2; i < lines.length && lines[i]!.includes('|') && lines[i]!.trim(); i++) rows.push(cells(lines[i]!));
        out.push({ kind: 'table', headers, rows });
        continue;
      }
      const body = [line.trim()];
      for (i++; i < lines.length && !startsBlock(lines[i]!, lines[i + 1] ?? ''); i++) body.push(lines[i]!.trim());
      out.push({ kind: 'paragraph', text: body.join(' ') });
    }
    return out;
  };
  return blocks(source.split('\n'), '', 0);
}

export function safeBriefLink(value: string): string | null {
  if (value.startsWith('#brief-') && /^#[a-z\d-]+$/i.test(value)) return value;
  try {
    const url = new URL(value);
    return ['https:', 'http:', 'mailto:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
