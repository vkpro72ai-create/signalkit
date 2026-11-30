export const MAX_BRIEF_CHARS = 100_000;
const PART_CHARS = 3_800;

/** Repair a legacy flattened paste only when a line has multiple Markdown headings. */
export function prepareBriefMarkdown(source: string): string {
  let fence = '';
  return source.replace(/\r\n?/g, '\n').trim().split('\n').map((line) => {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (fence[0] === marker[0] && marker.length >= fence.length) fence = '';
      return line;
    }
    if (fence || (line.match(/(?:^|\s)#{2,6}(?=\s+\S)/g)?.length ?? 0) < 2) return line;
    return line.split(/(`[^`\n]*`)/).map((piece, index) => index % 2 ? piece : piece
      .replace(/[ \t]+(?=#{2,6}[ \t]+\S)/g, '\n\n')
      .replace(/[ \t]+(?=>[ \t]+\S)/g, '\n\n')
      .replace(/[ \t]+(?=[-+][ \t]+\S|\d{1,2}\.\s+\S)/g, '\n'),
    ).join('');
  }).join('\n');
}

/** Keep every character and prefer breaks at Markdown blocks, then lines/words. */
export function splitBriefMarkdown(markdown: string): string[] {
  const parts: string[] = [];
  for (let offset = 0; offset < markdown.length;) {
    let end = Math.min(offset + PART_CHARS, markdown.length);
    if (end < markdown.length) {
      const window = markdown.slice(offset, end);
      const minimum = Math.floor(PART_CHARS / 2);
      const lineBreak = window.lastIndexOf('\n');
      const blockBreak = window.lastIndexOf('\n\n');
      const wordBreak = window.lastIndexOf(' ');
      if (blockBreak >= minimum) end = offset + blockBreak + 2;
      else if (lineBreak >= minimum) end = offset + lineBreak + 1;
      else if (wordBreak >= minimum) end = offset + wordBreak + 1;
      // Do not cut a UTF-16 surrogate pair mid-emoji.
      if (/[\uDC00-\uDFFF]/.test(markdown.charAt(end))) end--;
    }
    parts.push(markdown.slice(offset, end));
    offset = end;
  }
  return parts;
}

export function languageSample(markdown: string): string {
  return markdown
    .replace(/^ {0,3}(?:`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}(?:`{3,}|~{3,})[^\n]*$/gm, ' ')
    .replace(/https?:\/\/[^\s<>)]+|`[^`\n]*`/g, ' ')
    .replace(/[^\p{L}\p{M}\s]/gu, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, 3500);
}

/** Leave code and links out of the model's hands; restore the exact originals. */
export function protectBriefLiterals(markdown: string) {
  const placeholders: string[] = [];
  const marker = /@@SKBRIEF_\d+@@/g;
  const protectedText = markdown.replace(
    /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[ \t]*$|`+[^\n]*?`+|https?:\/\/[^\s<>)]+|(?<=\]\()(?!(?:https?):\/\/)[^\s)]+|@@SKBRIEF_\d+@@/gm,
    (literal) => `@@SKBRIEF_${placeholders.push(literal) - 1}@@`,
  );
  return {
    protectedText,
    restore(translated: string) {
      const seen = translated.match(marker) ?? [];
      if (seen.length !== placeholders.length || seen.some((token, index) => token !== `@@SKBRIEF_${index}@@`)) return null;
      return translated.replace(marker, (_token) => placeholders[Number(_token.slice(10, -2))] ?? '');
    },
  };
}

export function markdownStructure(markdown: string): string[] {
  return markdown.split('\n').flatMap((line) => {
    const prefix = /^\s*(#{1,6}|>+|[-*+]|\d+[.)])\s+/.exec(line)?.[1];
    return prefix ? [prefix] : [];
  });
}
