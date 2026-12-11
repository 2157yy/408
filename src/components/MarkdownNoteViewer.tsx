import { useMemo, useState } from 'react';

export interface StudyNoteDoc {
  id: string;
  title: string;
  category: string;
  subtitle?: string;
  sourceRel?: string;
  charCount: number;
  imageCount: number;
  headings: string[];
  content: string;
}

type Block =
  | { type: 'h'; level: number; text: string; id: string }
  | { type: 'p'; text: string }
  | { type: 'img'; src: string; alt: string }
  | { type: 'code'; lang: string; code: string }
  | { type: 'ul'; items: string[] }
  | { type: 'quote'; text: string }
  | { type: 'table'; headers: string[]; rows: string[][] };

// 把挤在同一行里的多张图片（`![](a)![](b)`）拆成每张图独占一行，避免被当成一整段文字
function normalizeImages(md: string): string {
  return md.replace(/(!\[[^\]]*\]\([^)\n]+\))\s*(?=!\[)/g, '$1\n\n').replace(/(!\[[^\]]*\]\([^)\n]+\))[ \t]+(?=\S)/g, '$1\n\n');
}

function parseMarkdownBlocks(md: string): Block[] {
  const lines = normalizeImages((md || '').replace(/\r\n/g, '\n')).split('\n');
  const blocks: Block[] = [];
  let i = 0;
  let hIdx = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Standalone image
    const imgM = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgM) {
      blocks.push({ type: 'img', alt: imgM[1] || '笔记配图', src: imgM[2] });
      i++;
      continue;
    }

    // Heading
    const hM = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hM) {
      hIdx++;
      blocks.push({ type: 'h', level: hM[1].length, text: hM[2].trim(), id: `nh-${hIdx}` });
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'quote', text: qLines.join('\n') });
      continue;
    }

    // Markdown table
    if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const splitRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = splitRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Bullet / numbered list
    if (/^([-*+]|\d+\.)\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*+]|\d+\.)\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^([-*+]|\d+\.)\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Regular paragraph (stop at image/heading/list/code/blank)
    const pLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        cur.startsWith('#') ||
        cur.startsWith('```') ||
        cur.startsWith('>') ||
        /^!\[([^\]]*)\]\(([^)]+)\)$/.test(cur) ||
        /^([-*+]|\d+\.)\s+/.test(cur)
      ) {
        break;
      }
      pLines.push(cur);
      i++;
    }
    if (pLines.length) {
      blocks.push({ type: 'p', text: pLines.join(' ') });
    } else {
      i++;
    }
  }

  return blocks;
}

function renderInline(text: string) {
  // Split by **bold** and `code`
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={idx} className="md-inline-code">{part.slice(1, -1)}</code>;
    }
    return <span key={idx}>{part}</span>;
  });
}

function resolveNoteImgSrc(src: string): string {
  if (/^https:\/\/(img-blog|i-blog)\.csdnimg\.cn\//i.test(src)) {
    return `/api/img-proxy?url=${encodeURIComponent(src)}`;
  }
  return src;
}

export function MarkdownNoteViewer({
  note,
}: {
  note: StudyNoteDoc;
  /** 已废弃：不再提供网盘跳转，全部在网页内阅读 */
  driveUrl?: string;
}) {
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const [imgSearch, setImgSearch] = useState('');
  const [onlyImages, setOnlyImages] = useState(false);

  const blocks = useMemo(() => parseMarkdownBlocks(note.content), [note.content]);
  const toc = useMemo(
    () => blocks.filter((b): b is Extract<Block, { type: 'h' }> => b.type === 'h' && b.level <= 2),
    [blocks]
  );

  const visibleBlocks = useMemo(() => {
    const q = imgSearch.trim().toLowerCase();
    return blocks.filter((b) => {
      if (onlyImages) return b.type === 'img' || b.type === 'h';
      if (!q) return true;
      if (b.type === 'h' || b.type === 'p' || b.type === 'quote') return b.text.toLowerCase().includes(q);
      if (b.type === 'code') return b.code.toLowerCase().includes(q);
      if (b.type === 'ul') return b.items.some((it) => it.toLowerCase().includes(q));
      if (b.type === 'table') {
        return (
          b.headers.some((h) => h.toLowerCase().includes(q)) ||
          b.rows.some((r) => r.some((c) => c.toLowerCase().includes(q)))
        );
      }
      return false;
    });
  }, [blocks, imgSearch, onlyImages]);

  return (
    <article className="md-note-viewer">
      <div className="md-note-head">
        <div>
          <div className="md-note-tags">
            <span className="md-cat-pill">{note.category}</span>
            <span className="md-stat-pill">{note.charCount.toLocaleString()} 字</span>
            {note.imageCount > 0 && <span className="md-stat-pill">🖼 {note.imageCount} 张图解</span>}
          </div>
          <h2>{note.title}</h2>
          {note.subtitle && <p className="md-note-sub">{note.subtitle}</p>}
        </div>
      </div>

      <div className="md-note-controls">
        <label className="mm-search" style={{ maxWidth: '340px' }}>
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={imgSearch}
            onChange={(e) => setImgSearch(e.target.value)}
            placeholder="在当前笔记中筛选关键词…"
          />
        </label>
        {note.imageCount > 0 && (
          <button
            type="button"
            className={`md-filter-btn ${onlyImages ? 'active' : ''}`}
            onClick={() => setOnlyImages((v) => !v)}
          >
            {onlyImages ? '✓ 仅看配图与标题' : `只看配图画廊 (${note.imageCount})`}
          </button>
        )}
      </div>

      {toc.length > 1 && !imgSearch && (
        <nav className="md-toc" aria-label="笔记目录">
          <strong>章节速跳：</strong>
          <div className="md-toc-chips">
            {toc.slice(0, 28).map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              >
                {h.text}
              </button>
            ))}
          </div>
        </nav>
      )}

      <div className={`md-note-body ${onlyImages ? 'gallery-mode' : ''}`}>
        {(() => {
          let figNo = 0;
          const figTotal = blocks.filter((x) => x.type === 'img').length;
          return visibleBlocks.map((b, idx) => {
          if (b.type === 'h') {
            if (b.level === 1) return <h2 key={idx} id={b.id} className="md-h1">{b.text}</h2>;
            if (b.level === 2) return <h3 key={idx} id={b.id} className="md-h2">{b.text}</h3>;
            return <h4 key={idx} id={b.id} className="md-h3">{b.text}</h4>;
          }
          if (b.type === 'p') return <p key={idx} className="md-p">{renderInline(b.text)}</p>;
          if (b.type === 'quote') return <blockquote key={idx} className="md-quote">{renderInline(b.text)}</blockquote>;
          if (b.type === 'code') {
            return (
              <pre key={idx} className="md-code">
                <code>{b.code}</code>
              </pre>
            );
          }
          if (b.type === 'ul') {
            return (
              <ul key={idx} className="md-ul">
                {b.items.map((it, j) => (
                  <li key={j}>{renderInline(it)}</li>
                ))}
              </ul>
            );
          }
          if (b.type === 'table') {
            return (
              <div key={idx} className="md-table-wrap">
                <table className="viz-table">
                  <thead>
                    <tr>
                      {b.headers.map((h, j) => <th key={j}>{renderInline(h)}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, ri) => (
                      <tr key={ri}>
                        {r.map((c, ci) => <td key={ci}>{renderInline(c)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
          const resolvedSrc = resolveNoteImgSrc(b.src);
          figNo += 1;
          return (
            <figure key={idx} className="md-figure">
              <button type="button" className="md-img-btn" onClick={() => setZoomImg(resolvedSrc)}>
                <img src={resolvedSrc} alt={b.alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
              </button>
              {figTotal > 3 && <figcaption className="md-figcap">图 {figNo} / {figTotal}</figcaption>}
            </figure>
          );
          });
        })()}
      </div>

      {zoomImg && (
        <div className="zoom-backdrop" role="presentation" onClick={() => setZoomImg(null)}>
          <div className="zoom-dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="zoom-close" onClick={() => setZoomImg(null)} aria-label="关闭大图">
              ×
            </button>
            <div className="zoom-image-wrap">
              <img src={zoomImg} alt="高清笔记配图" />
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
