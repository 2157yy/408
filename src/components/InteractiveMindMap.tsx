import { useMemo, useState } from 'react';

export interface MindMapNode {
  id: string;
  title: string;
  note?: string;
  tag?: 'mine' | 'enriched' | 'highfreq';
  children?: MindMapNode[];
}

export interface MindMapDoc {
  id: string;
  subject: 'politics' | '408' | 'math';
  title: string;
  subtitle: string;
  originalSummary: string;
  enrichedSummary: string;
  roots: MindMapNode[];
}

function collectIds(nodes: MindMapNode[], out: string[] = []): string[] {
  for (const n of nodes) {
    out.push(n.id);
    if (n.children?.length) collectIds(n.children, out);
  }
  return out;
}

function filterTree(nodes: MindMapNode[], query: string): MindMapNode[] {
  if (!query) return nodes;
  const q = query.toLowerCase();
  const out: MindMapNode[] = [];
  for (const n of nodes) {
    const selfHit =
      n.title.toLowerCase().includes(q) || (n.note ? n.note.toLowerCase().includes(q) : false);
    const filteredChildren = n.children ? filterTree(n.children, query) : [];
    if (selfHit || filteredChildren.length > 0) {
      out.push({
        ...n,
        children: selfHit && filteredChildren.length === 0 ? n.children : filteredChildren,
      });
    }
  }
  return out;
}

function countLeaves(nodes: MindMapNode[]): number {
  let c = 0;
  for (const n of nodes) {
    if (!n.children?.length) c += 1;
    else c += countLeaves(n.children);
  }
  return c;
}

export function InteractiveMindMap({ doc }: { doc: MindMapDoc }) {
  const storageKey = `kaoyan-mm-done-${doc.id}`;
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const init = new Set<string>();
    for (const r of doc.roots) {
      init.add(r.id);
      for (const ch of r.children || []) {
        init.add(ch.id);
      }
    }
    return init;
  });
  const [doneIds, setDoneIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });

  const allIds = useMemo(() => collectIds(doc.roots), [doc.roots]);
  const totalLeaves = useMemo(() => countLeaves(doc.roots), [doc.roots]);
  const visibleRoots = useMemo(() => filterTree(doc.roots, search.trim()), [doc.roots, search]);

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleDone = (id: string) => {
    setDoneIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(storageKey, JSON.stringify([...next]));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const expandAll = () => setExpanded(new Set(allIds));
  const collapseToTop = () => setExpanded(new Set(doc.roots.map((r) => r.id)));

  const renderNode = (node: MindMapNode, depth: number) => {
    const hasChildren = Boolean(node.children && node.children.length > 0);
    const isOpen = Boolean(search.trim()) || expanded.has(node.id);
    const isDone = doneIds.has(node.id);

    return (
      <li key={node.id} className={`mm-item depth-${Math.min(depth, 4)}`}>
        <div className={`mm-node-row ${isDone ? 'done' : ''} ${depth === 0 ? 'root-node' : ''}`}>
          {hasChildren ? (
            <button
              type="button"
              className="mm-toggle-btn"
              onClick={() => toggleExpand(node.id)}
              aria-expanded={isOpen}
              aria-label={isOpen ? '收起子节点' : '展开子节点'}
            >
              {isOpen ? '▾' : '▸'}
            </button>
          ) : (
            <span className="mm-dot" aria-hidden="true">•</span>
          )}

          <button
            type="button"
            className={`mm-check-btn ${isDone ? 'checked' : ''}`}
            onClick={() => toggleDone(node.id)}
            title={isDone ? '取消已背标记' : '标记为已掌握'}
            aria-label="标记掌握状态"
          >
            {isDone ? '✓' : ''}
          </button>

          <div className="mm-node-body" onClick={() => hasChildren && toggleExpand(node.id)}>
            <div className="mm-node-head">
              <span className="mm-node-title">{node.title}</span>
              {node.tag === 'mine' && <span className="mm-badge mine">原导图</span>}
              {node.tag === 'enriched' && <span className="mm-badge enriched">已补全</span>}
              {node.tag === 'highfreq' && <span className="mm-badge highfreq">高频必背</span>}
              {hasChildren && <span className="mm-child-count">{node.children!.length}</span>}
            </div>
            {node.note && <p className="mm-node-note">{node.note}</p>}
          </div>
        </div>

        {hasChildren && isOpen && (
          <ul className="mm-branch">
            {node.children!.map((child) => renderNode(child, depth + 1))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <section className="mm-shell">
      <div className="mm-header">
        <div>
          <h2>{doc.title}</h2>
          <p className="mm-subtitle">{doc.subtitle}</p>
          <div className="mm-meta-pills">
            <span className="mm-pill mine">保留原导图：{doc.originalSummary}</span>
            <span className="mm-pill enriched">网站补全（不动 Obsidian）：{doc.enrichedSummary}</span>
          </div>
        </div>
        <div className="mm-stats-box">
          <strong>{doneIds.size}</strong>
          <span>/ {totalLeaves} 要点已打卡</span>
        </div>
      </div>

      <div className="mm-toolbar">
        <label className="mm-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="在思维导图中搜概念、定理、公式或高频考点…"
          />
        </label>
        <div className="mm-toolbar-btns">
          <button type="button" onClick={expandAll}>全部展开</button>
          <button type="button" onClick={collapseToTop}>仅看主干</button>
        </div>
      </div>

      {visibleRoots.length === 0 ? (
        <div className="empty-state" style={{ padding: '32px 16px' }}>
          <p>未在当前导图中找到匹配 “{search}” 的节点。</p>
        </div>
      ) : (
        <ul className="mm-tree-root">
          {visibleRoots.map((r) => renderNode(r, 0))}
        </ul>
      )}
    </section>
  );
}
