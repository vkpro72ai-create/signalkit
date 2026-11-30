import { useMemo, type ReactNode } from 'react';
import { parseBriefMarkdown, safeBriefLink, type BriefBlock } from '../lib/brief-markdown';
import styles from './research-brief-reader.module.css';

const inlineTokens = /(!?\[[^\]\n]+\]\([^\s\n]+\)|```[^\n]+?```|`[^\n`]+`|\*\*[^\n]+?\*\*|__[^\n]+?__|(?<!\w)\*[^\n*]+\*(?!\w)|(?<!\w)_[^\n_]+_(?!\w)|<https?:\/\/[^\s>]+>)/g;

function inline(text: string, depth = 0): ReactNode {
  if (depth >= 3) return text;
  return text.split(inlineTokens).map((piece, index) => {
    if (!(index % 2)) return piece;
    if (piece.startsWith('`')) { const length = piece.startsWith('```') ? 3 : 1; return <code key={index}>{piece.slice(length, -length)}</code>; }
    if (piece.startsWith('**') || piece.startsWith('__')) return <strong key={index}>{inline(piece.slice(2, -2), depth + 1)}</strong>;
    if (piece.startsWith('*') || piece.startsWith('_')) return <em key={index}>{inline(piece.slice(1, -1), depth + 1)}</em>;
    const link = /^(!?)\[([^\]]+)\]\(([^\n]+)\)$/.exec(piece);
    if (link?.[1]) return link[2]; // Never fetch images embedded in source text.
    const label = link?.[2] ?? piece.slice(1, -1);
    const href = safeBriefLink(link?.[3] ?? label);
    return href ? <a key={index} href={href} rel="noreferrer noopener">{inline(label, depth + 1)}</a> : label;
  });
}

function render(block: BriefBlock, index: number): ReactNode {
  switch (block.kind) {
    case 'heading': {
      const Tag = (['h2', 'h2', 'h3', 'h4', 'h5', 'h6'] as const)[block.depth - 1] ?? 'h6';
      return <Tag key={index} id={block.id}>{inline(block.text)}</Tag>;
    }
    case 'paragraph': return <p key={index}>{inline(block.text)}</p>;
    case 'code': return <pre key={index}><code>{block.text}</code></pre>;
    case 'rule': return <hr key={index} />;
    case 'quote': return <blockquote key={index}>{block.body.map(render)}</blockquote>;
    case 'list': {
      const items = block.items.map((item, n) => <li key={n}>{inline(item.text)}{item.nested.map(render)}</li>);
      return block.ordered ? <ol key={index} start={block.start}>{items}</ol> : <ul key={index}>{items}</ul>;
    }
    case 'table': return <div key={index} className={styles.tableScroll}><table>
      <thead><tr>{block.headers.map((cell, n) => <th key={n} scope="col">{inline(cell)}</th>)}</tr></thead>
      <tbody>{block.rows.map((row, n) => <tr key={n}>{block.headers.map((_, c) => <td key={c}>{inline(row[c] ?? '')}</td>)}</tr>)}</tbody>
    </table></div>;
  }
}

export function ResearchBriefReader({ markdown, contents, language }: { markdown: string; contents: string; language?: string }) {
  const blocks = useMemo(() => parseBriefMarkdown(markdown), [markdown]);
  const sections = blocks.filter((block) => block.kind === 'heading');
  return <article className={styles.reader} lang={language} dir="auto">
    {sections.length > 1 && <details className={styles.outline}>
      <summary>{contents}</summary>
      <ol>{sections.map(({ id, text }) => <li key={id}><a href={`#${id}`}>{text.replace(/[*_`]/g, '')}</a></li>)}</ol>
    </details>}
    {blocks.map(render)}
  </article>;
}
