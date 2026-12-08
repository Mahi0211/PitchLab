import type { ReactNode } from 'react';

function renderInlineFormatting(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-dark-on-surface">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={`i-${keyIdx++}`} className="italic text-dark-on-surface/90">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={`c-${keyIdx++}`}
          className="px-1.5 py-0.5 rounded bg-dark-surface-container-high font-mono text-[12px] text-dark-primary"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

function isTableSeparatorLine(line: string): boolean {
  return /^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(line);
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

export function MarkdownReportRenderer({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code blocks
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing fence
      blocks.push(
        <pre
          key={`code-${key++}`}
          className="bg-dark-surface-dim border border-dark-outline-variant rounded p-3 overflow-x-auto font-mono text-[12px] text-dark-on-surface leading-relaxed"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${key++}`} className="border-dark-outline-variant/70 my-1" />);
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      if (level === 1) {
        blocks.push(
          <h3
            key={`h1-${key++}`}
            className="font-headline text-title-md text-dark-primary border-b border-dark-primary/30 pb-1.5 pt-1"
          >
            {renderInlineFormatting(text)}
          </h3>
        );
      } else if (level === 2) {
        blocks.push(
          <h4
            key={`h2-${key++}`}
            className="font-headline text-title-sm text-dark-primary pt-3 first:pt-0 border-t border-dark-outline-variant/50 first:border-t-0"
          >
            {renderInlineFormatting(text)}
          </h4>
        );
      } else {
        blocks.push(
          <h5 key={`h3-${key++}`} className="font-headline text-label-lg text-dark-secondary pt-1">
            {renderInlineFormatting(text)}
          </h5>
        );
      }
      i += 1;
      continue;
    }

    // Markdown table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
      const headers = splitTableCells(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableCells(lines[i]));
        i += 1;
      }
      blocks.push(
        <div
          key={`tbl-${key++}`}
          className="overflow-x-auto rounded border border-dark-outline-variant bg-dark-surface-dim/60"
        >
          <table className="w-full text-left border-collapse text-body-sm">
            <thead>
              <tr className="border-b border-dark-outline-variant bg-dark-surface-container-high/60 font-label text-[11px] text-dark-on-surface-variant uppercase">
                {headers.map((h, idx) => (
                  <th key={idx} className="py-2 px-3 font-semibold">
                    {renderInlineFormatting(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, rIdx) => (
                <tr
                  key={rIdx}
                  className="border-b border-dark-outline-variant/40 last:border-b-0 hover:bg-dark-surface-container/40"
                >
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="py-2 px-3 text-dark-on-surface/90 align-top">
                      {renderInlineFormatting(r[cIdx] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${key++}`}
          className="bg-[#12291E]/75 border-l-2 border-dark-primary rounded-r px-3.5 py-2 font-body text-body-sm text-dark-on-surface leading-relaxed"
        >
          {renderInlineFormatting(quoteLines.join(' '))}
        </blockquote>
      );
      continue;
    }

    // Bullet list (-, *, +) or ordered list (1., 2.)
    const ulMatch = raw.match(/^\s*[-*+]\s+(.+)$/);
    const olMatch = raw.match(/^\s*\d+\.\s+(.+)$/);
    if (ulMatch || olMatch) {
      const isOrdered = Boolean(olMatch);
      const items: string[] = [];
      while (i < lines.length) {
        const line = lines[i];
        const nextMatch = isOrdered
          ? line.match(/^\s*\d+\.\s+(.+)$/)
          : line.match(/^\s*[-*+]\s+(.+)$/);
        if (!nextMatch) break;
        items.push(nextMatch[1]);
        i += 1;
      }

      if (isOrdered) {
        blocks.push(
          <ol key={`ol-${key++}`} className="list-decimal pl-5 flex flex-col gap-1.5 text-body-sm text-dark-on-surface/95">
            {items.map((item, idx) => (
              <li key={idx} className="leading-relaxed pl-1">
                {renderInlineFormatting(item)}
              </li>
            ))}
          </ol>
        );
      } else {
        blocks.push(
          <ul key={`ul-${key++}`} className="flex flex-col gap-1.5 text-body-sm text-dark-on-surface/95">
            {items.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                <span className="text-dark-primary mt-0.5 select-none">•</span>
                <span className="flex-1">{renderInlineFormatting(item)}</span>
              </li>
            ))}
          </ul>
        );
      }
      continue;
    }

    // Paragraph (join consecutive plain text lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const candidate = lines[i].trim();
      if (
        !candidate ||
        candidate.startsWith('#') ||
        candidate.startsWith('>') ||
        candidate.startsWith('```') ||
        /^(-{3,}|\*{3,})$/.test(candidate) ||
        /^\s*[-*+]\s+/.test(lines[i]) ||
        /^\s*\d+\.\s+/.test(lines[i]) ||
        (candidate.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(candidate);
      i += 1;
    }
    blocks.push(
      <p key={`p-${key++}`} className="font-body text-body-md text-dark-on-surface/95 leading-relaxed">
        {renderInlineFormatting(paraLines.join(' '))}
      </p>
    );
  }

  return <div className="flex flex-col gap-3">{blocks}</div>;
}
