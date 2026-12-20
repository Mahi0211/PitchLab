import { type ReactNode, useState } from 'react';

interface SectionTheme {
  containerClass: string;
  headerClass: string;
  iconBgClass: string;
  icon: string;
}

function classifySectionTheme(headingText: string): SectionTheme {
  const h = headingText.toLowerCase();

  if (
    h.includes('verdict') ||
    h.includes('final recommendation') ||
    h.includes('best pick') ||
    h.includes('decision') ||
    h.includes('bottom line') ||
    h.includes('summary') && h.includes('final')
  ) {
    return {
      containerClass:
        'border border-amber-400/45 bg-gradient-to-br from-amber-400/[0.11] via-[#151104]/75 to-transparent shadow-[0_6px_24px_-12px_rgba(251,191,36,0.28)]',
      headerClass: 'text-amber-300 border-b border-amber-400/20',
      iconBgClass: 'bg-amber-400/20 text-amber-300',
      icon: 'emoji_events',
    };
  }

  if (
    h.includes('weakness') ||
    h.includes('avoid') ||
    h.includes('risk') ||
    h.includes('problem') ||
    h.includes('gap') ||
    h.includes('cons') ||
    h.includes('bottleneck') ||
    h.includes('leak')
  ) {
    return {
      containerClass:
        'border border-rose-400/25 border-l-[3px] border-l-rose-400 bg-rose-950/[0.18]',
      headerClass: 'text-rose-300 border-b border-rose-400/15',
      iconBgClass: 'bg-rose-400/15 text-rose-300',
      icon: 'warning',
    };
  }

  if (
    h.includes('strength') ||
    h.includes('pros') ||
    h.includes('what works') ||
    h.includes('benefit') ||
    h.includes('recommended build') ||
    h.includes('improvement') ||
    h.includes('upgrade')
  ) {
    return {
      containerClass:
        'border border-dark-primary/30 border-l-[3px] border-l-dark-primary bg-emerald-950/[0.22]',
      headerClass: 'text-dark-primary border-b border-dark-primary/15',
      iconBgClass: 'bg-dark-primary/15 text-dark-primary',
      icon: 'verified',
    };
  }

  if (
    h.includes('build') ||
    h.includes('progression') ||
    h.includes('stat') ||
    h.includes('attribute') ||
    h.includes('current build')
  ) {
    return {
      containerClass:
        'border border-sky-400/25 border-l-[3px] border-l-sky-400 bg-sky-950/[0.18]',
      headerClass: 'text-sky-300 border-b border-sky-400/15',
      iconBgClass: 'bg-sky-400/15 text-sky-300',
      icon: 'tune',
    };
  }

  if (
    h.includes('comparison') ||
    h.includes('alternative') ||
    h.includes('option') ||
    h.includes('evaluation') ||
    h.includes('candidate') ||
    h.includes('squad')
  ) {
    return {
      containerClass:
        'border border-violet-400/25 border-l-[3px] border-l-violet-400 bg-violet-950/[0.16]',
      headerClass: 'text-violet-300 border-b border-violet-400/15',
      iconBgClass: 'bg-violet-400/15 text-violet-300',
      icon: 'compare_arrows',
    };
  }

  return {
    containerClass: 'border border-white/[0.08] bg-white/[0.025]',
    headerClass: 'text-white border-b border-white/[0.07]',
    iconBgClass: 'bg-white/10 text-dark-primary',
    icon: 'analytics',
  };
}

const STATUS_BADGE_MAP: Array<{ match: RegExp; className: string }> = [
  {
    match: /^(TOP PICK|BEST PICK|RECOMMENDED|CONFIRMED)$/i,
    className: 'bg-amber-400/18 border-amber-400/55 text-amber-300',
  },
  {
    match: /^(STRONG ALT|KEEP)$/i,
    className: 'bg-sky-400/18 border-sky-400/50 text-sky-300',
  },
  {
    match: /^(SITUATIONAL|ADJUST|EXPERIMENTAL)$/i,
    className: 'bg-dark-primary/15 border-dark-primary/45 text-dark-primary',
  },
  {
    match: /^(AVOID|NOT RECOMMENDED|REBUILD|HIGH|OVER BUDGET)$/i,
    className: 'bg-rose-500/18 border-rose-400/55 text-rose-300',
  },
];

function maybeRenderStatusBadge(raw: string, keyPrefix: string): ReactNode | null {
  const cleaned = raw.replace(/\*\*/g, '').replace(/`/g, '').trim();
  for (const item of STATUS_BADGE_MAP) {
    if (item.match.test(cleaned)) {
      return (
        <span
          key={keyPrefix}
          className={`inline-flex items-center px-2 py-0.5 rounded-full border font-mono text-[9.5px] font-bold uppercase tracking-wide whitespace-nowrap ${item.className}`}
        >
          {cleaned}
        </span>
      );
    }
  }
  return null;
}

function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/api/') ||
    trimmed.startsWith('data:image/')
  );
}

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
      const inner = token.slice(2, -2);
      const pill = maybeRenderStatusBadge(inner, `sb-${keyIdx++}`);
      if (pill) {
        tokens.push(pill);
      } else {
        tokens.push(
          <strong key={`b-${keyIdx++}`} className="font-semibold text-white">
            {inner}
          </strong>
        );
      }
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={`i-${keyIdx++}`} className="italic text-slate-200/90">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      const inner = token.slice(1, -1);
      const pill = maybeRenderStatusBadge(inner, `sc-${keyIdx++}`);
      if (pill) {
        tokens.push(pill);
      } else {
        tokens.push(
          <code
            key={`c-${keyIdx++}`}
            className="px-1.5 py-0.2 rounded bg-sky-400/10 border border-sky-400/20 font-mono text-[11px] text-sky-300"
          >
            {inner}
          </code>
        );
      }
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

function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="rounded-xl border border-white/10 bg-[#070B0E] overflow-hidden">
      <div className="px-3 py-1.5 bg-white/[0.04] border-b border-white/[0.08] flex items-center justify-between font-mono text-[10px]">
        <span className="text-slate-400 uppercase">{lang || 'data'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="text-sky-300 hover:text-white transition-colors"
        >
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto font-mono text-[11.5px] text-slate-200 leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderBodyBlocks(lines: string[], startKey: number): { nodes: ReactNode[]; nextKey: number } {
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = startKey;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Markdown image: ![alt](url)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch && isSafeImageUrl(imgMatch[2])) {
      blocks.push(
        <figure
          key={`img-${key++}`}
          className="rounded-xl overflow-hidden border border-white/10 bg-black/40"
        >
          <img
            src={imgMatch[2].trim()}
            alt={imgMatch[1] || 'Tactical visual'}
            className="w-full max-h-[300px] object-contain"
          />
          {imgMatch[1] && (
            <figcaption className="px-3 py-1.5 font-mono text-[10px] text-slate-400 border-t border-white/10">
              {imgMatch[1]}
            </figcaption>
          )}
        </figure>
      );
      i += 1;
      continue;
    }

    // Fenced code blocks
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(<CodeBlock key={`code-${key++}`} code={codeLines.join('\n')} lang={lang} />);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${key++}`} className="border-white/[0.08] my-0.5" />);
      i += 1;
      continue;
    }

    // Subheadings (### or #### inside a section card)
    const subHeading = trimmed.match(/^(#{3,5})\s+(.+)$/);
    if (subHeading) {
      blocks.push(
        <h5
          key={`sh-${key++}`}
          className="font-headline text-[12px] font-bold text-slate-100 uppercase tracking-wide pt-1 flex items-center gap-1.5"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-dark-primary/80 shrink-0" aria-hidden="true" />
          <span>{renderInlineFormatting(subHeading[2])}</span>
        </h5>
      );
      i += 1;
      continue;
    }

    // Markdown table with semantic verdict badges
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
          className="overflow-x-auto rounded-xl border border-white/12 bg-[#080E0C]/85"
        >
          <table className="w-full text-left border-collapse text-[11.5px]">
            <thead>
              <tr className="border-b border-white/12 bg-white/[0.05] font-mono text-[10px] text-slate-300 uppercase tracking-wide">
                {headers.map((h, idx) => (
                  <th key={idx} className="py-2 px-2.5 font-semibold whitespace-nowrap">
                    {renderInlineFormatting(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, rIdx) => (
                <tr
                  key={rIdx}
                  className="border-b border-white/[0.05] last:border-b-0 even:bg-white/[0.02] hover:bg-white/[0.045] transition-colors"
                >
                  {headers.map((_, cIdx) => {
                    const cellRaw = r[cIdx] ?? '';
                    const badge = maybeRenderStatusBadge(cellRaw, `tb-${rIdx}-${cIdx}`);
                    return (
                      <td key={cIdx} className="py-2 px-2.5 text-slate-200 align-top">
                        {badge ?? renderInlineFormatting(cellRaw)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Callout blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <div
          key={`bq-${key++}`}
          className="rounded-xl border border-amber-400/35 bg-amber-400/[0.08] px-3.5 py-2.5 flex items-start gap-2.5"
        >
          <span
            className="material-symbols-outlined text-[16px] text-amber-300 shrink-0 mt-0.5"
            aria-hidden="true"
          >
            lightbulb
          </span>
          <p className="font-body text-[12.5px] text-amber-50/95 leading-relaxed flex-1">
            {renderInlineFormatting(quoteLines.join(' '))}
          </p>
        </div>
      );
      continue;
    }

    // Bullet / Ordered list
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
          <ol key={`ol-${key++}`} className="flex flex-col gap-2 text-[12.5px] text-slate-200">
            {items.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                <span className="w-5 h-5 rounded-full bg-white/10 border border-white/15 font-mono text-[10px] font-bold text-white flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="flex-1">{renderInlineFormatting(item)}</span>
              </li>
            ))}
          </ol>
        );
      } else {
        blocks.push(
          <ul key={`ul-${key++}`} className="flex flex-col gap-1.5 text-[12.5px] text-slate-200">
            {items.map((item, idx) => {
              const kvMatch = item.match(/^\*\*([^*:]{2,42}):?\*\*\s*(?:[—–:-]\s*)?(.+)$/);
              if (kvMatch) {
                return (
                  <li
                    key={idx}
                    className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-2.5 py-2 flex items-start gap-2 leading-relaxed"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-dark-primary mt-2 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="flex-1 min-w-0">
                      <span className="font-semibold text-white mr-1.5">
                        {kvMatch[1].replace(/:$/, '')}:
                      </span>
                      <span className="text-slate-200/90">
                        {renderInlineFormatting(kvMatch[2])}
                      </span>
                    </div>
                  </li>
                );
              }
              return (
                <li key={idx} className="flex items-start gap-2 leading-relaxed pl-0.5">
                  <span className="text-dark-primary mt-0.5 select-none">•</span>
                  <span className="flex-1">{renderInlineFormatting(item)}</span>
                </li>
              );
            })}
          </ul>
        );
      }
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (i < lines.length) {
      const candidate = lines[i].trim();
      if (
        !candidate ||
        candidate.startsWith('#') ||
        candidate.startsWith('>') ||
        candidate.startsWith('```') ||
        /^!\[([^\]]*)\]\(([^)]+)\)$/.test(candidate) ||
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
      <p key={`p-${key++}`} className="font-body text-[12.5px] text-slate-200/95 leading-relaxed">
        {renderInlineFormatting(paraLines.join(' '))}
      </p>
    );
  }

  return { nodes: blocks, nextKey: key };
}

export function MarkdownReportRenderer({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');

  // Split content into semantic sections whenever a top-level heading (# / ## / ###) appears
  const sections: Array<{ heading?: string; body: string[] }> = [];
  let current: { heading?: string; body: string[] } = { body: [] };
  let insideFence = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      insideFence = !insideFence;
      current.body.push(line);
      continue;
    }
    if (!insideFence) {
      const topHeading = trimmed.match(/^(#{1,3})\s+(.+)$/);
      if (topHeading) {
        if (current.heading || current.body.some((b) => b.trim().length > 0)) {
          sections.push(current);
        }
        current = { heading: topHeading[2].trim(), body: [] };
        continue;
      }
    }
    current.body.push(line);
  }
  if (current.heading || current.body.some((b) => b.trim().length > 0)) {
    sections.push(current);
  }

  let runningKey = 0;

  return (
    <div className="flex flex-col gap-3">
      {sections.map((sec, idx) => {
        const rendered = renderBodyBlocks(sec.body, runningKey);
        runningKey = rendered.nextKey;

        if (!sec.heading) {
          return (
            <div key={`intro-${idx}`} className="flex flex-col gap-2.5">
              {rendered.nodes}
            </div>
          );
        }

        const theme = classifySectionTheme(sec.heading);
        return (
          <section
            key={`sec-${idx}`}
            className={`rounded-xl overflow-hidden ${theme.containerClass}`}
          >
            <header
              className={`px-3.5 py-2 flex items-center gap-2 font-headline text-[12.5px] font-bold ${theme.headerClass}`}
            >
              <span
                className={`w-6 h-6 rounded-lg inline-flex items-center justify-center shrink-0 ${theme.iconBgClass}`}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  {theme.icon}
                </span>
              </span>
              <span className="leading-snug">{renderInlineFormatting(sec.heading)}</span>
            </header>
            <div className="px-3.5 py-3 flex flex-col gap-2.5">{rendered.nodes}</div>
          </section>
        );
      })}
    </div>
  );
}
