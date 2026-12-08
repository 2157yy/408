/* ==================== DATA STRUCTURES (8) & COMPUTER ORGANIZATION (6) SCENES ==================== */

export function DijkstraScene({ step }: { step: number }) {
  const nodes = [
    { id: 'V0', x: 65, y: 95 },
    { id: 'V1', x: 205, y: 40 },
    { id: 'V4', x: 205, y: 150 },
    { id: 'V3', x: 355, y: 150 },
    { id: 'V2', x: 355, y: 40 },
  ];
  const edges: [number, number, string, number][] = [
    [0, 1, '10', 0],
    [0, 2, '5', 0],
    [2, 1, '3', 1],
    [2, 4, '9', 1],
    [2, 3, '2', 1],
    [3, 4, '6', 2],
    [1, 4, '1', 3],
  ];
  const settledSets = [
    new Set([0]),
    new Set([0, 2]),
    new Set([0, 2, 3]),
    new Set([0, 2, 3, 1]),
    new Set([0, 2, 3, 1, 4]),
  ];
  const activeIdx = [0, 2, 3, 1, 4][Math.min(step, 4)];
  const settled = settledSets[Math.min(step, 4)];

  const distHistory = [
    ['0', '10', '∞', '∞', '5'],
    ['0', '8*', '14*', '7*', '5'],
    ['0', '8', '13*', '7', '5'],
    ['0', '8', '9*', '7', '5'],
    ['0', '8', '9', '7', '5'],
  ];
  const pathHistory = [
    ['—', 'V0', '—', '—', 'V0'],
    ['—', 'V4', 'V4', 'V4', 'V0'],
    ['—', 'V4', 'V3', 'V4', 'V0'],
    ['—', 'V4', 'V1', 'V4', 'V0'],
    ['—', 'V4', 'V1', 'V4', 'V0'],
  ];
  const dist = distHistory[Math.min(step, 4)];
  const prev = pathHistory[Math.min(step, 4)];
  const cols = ['V0', 'V1', 'V2', 'V3', 'V4'];

  return (
    <div className="viz-split">
      <svg className="viz-svg" viewBox="0 0 430 190" role="img" aria-label="Dijkstra 最短路有向图">
        <defs>
          <marker id="d-arr" markerWidth="7" markerHeight="7" refX="21" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill="#90a596" />
          </marker>
          <marker id="d-arr-hot" markerWidth="7" markerHeight="7" refX="21" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill="#c6723b" />
          </marker>
        </defs>
        {edges.map(([a, b, w, trigger], i) => {
          const isRelax = step === trigger;
          const isPast = step > trigger;
          const mx = (nodes[a].x + nodes[b].x) / 2;
          const my = (nodes[a].y + nodes[b].y) / 2;
          return (
            <g key={i}>
              <line
                x1={nodes[a].x}
                y1={nodes[a].y}
                x2={nodes[b].x}
                y2={nodes[b].y}
                stroke={isRelax ? '#c6723b' : isPast ? '#4e7c61' : '#c4cec3'}
                strokeWidth={isRelax ? 3 : isPast ? 2.2 : 1.5}
                markerEnd={isRelax ? 'url(#d-arr-hot)' : 'url(#d-arr)'}
              />
              <rect x={mx - 10} y={my - 9} width="20" height="16" rx="4" fill="#fbfaf6" />
              <text x={mx} y={my + 3} textAnchor="middle" fontSize="11" fontWeight={isRelax ? 700 : 500} fill={isRelax ? '#b3551f' : '#586d5f'}>
                {w}
              </text>
            </g>
          );
        })}
        {nodes.map((n, i) => {
          const isHot = i === activeIdx;
          const isDone = settled.has(i);
          return (
            <g key={n.id}>
              <circle
                cx={n.x}
                cy={n.y}
                r={19}
                fill={isHot ? '#f9e3cf' : isDone ? '#dcebe0' : '#fffdf8'}
                stroke={isHot ? '#c6723b' : isDone ? '#36684f' : '#b2beb3'}
                strokeWidth={isHot ? 3 : 2}
              />
              <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill={isHot ? '#8f4013' : '#264234'}>
                {n.id}
              </text>
            </g>
          );
        })}
      </svg>

      <table className="viz-table">
        <thead>
          <tr>
            <th>顶点</th>
            {cols.map((c) => <th key={c}>{c}</th>)}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><b>dist[]</b></td>
            {dist.map((v, i) => (
              <td key={i} className={v.includes('*') ? 'cell-hot' : ''}>
                {v.replace('*', '')}{v.includes('*') ? ' ↓' : ''}
              </td>
            ))}
          </tr>
          <tr>
            <td><b>path[]</b></td>
            {prev.map((v, i) => <td key={i}>{v}</td>)}
          </tr>
          <tr>
            <td><b>已确定</b></td>
            {[0, 1, 4, 3, 2].map((_, colIdx) => {
              const nodeOrder = [0, 1, 4, 3, 2][colIdx]; // map V0,V1,V2,V3,V4 -> nodes idx [0,1,4,3,2]
              const ok = settled.has(nodeOrder);
              return <td key={colIdx} className={ok ? 'cell-ok' : ''}>{ok ? '✓' : '·'}</td>;
            })}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function TopologicalScene({ step }: { step: number }) {
  const nodes = [
    { id: 'A', x: 65, y: 85 },
    { id: 'B', x: 185, y: 38 },
    { id: 'C', x: 185, y: 132 },
    { id: 'D', x: 320, y: 38 },
    { id: 'E', x: 320, y: 132 },
  ];
  const edges: [number, number, number][] = [
    [0, 1, 1],
    [0, 2, 1],
    [1, 3, 2],
    [2, 3, 3],
    [2, 4, 3],
    [3, 4, 4],
  ];
  const inDegs = [
    [0, 1, 1, 2, 2],
    [-1, 0, 0, 2, 2],
    [-1, -1, 0, 1, 2],
    [-1, -1, -1, 0, 1],
    [-1, -1, -1, -1, -1],
  ][Math.min(step, 4)];
  const outputs = [[], ['A'], ['A', 'B'], ['A', 'B', 'C'], ['A', 'B', 'C', 'D', 'E']][Math.min(step, 4)];
  const stacks = [['A'], ['B', 'C'], ['C'], ['D'], []][Math.min(step, 4)];

  return (
    <div className="viz-split">
      <svg className="viz-svg" viewBox="0 0 390 170" role="img" aria-label="DAG 拓扑排序">
        <defs>
          <marker id="t-arr" markerWidth="7" markerHeight="7" refX="21" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill="#7c9684" />
          </marker>
        </defs>
        {edges.map(([a, b, removedAt], i) => {
          const gone = step >= removedAt;
          return (
            <line
              key={i}
              x1={nodes[a].x}
              y1={nodes[a].y}
              x2={nodes[b].x}
              y2={nodes[b].y}
              stroke={gone ? '#dcded7' : '#588269'}
              strokeWidth={gone ? 1.2 : 2.2}
              strokeDasharray={gone ? '4 4' : undefined}
              markerEnd={gone ? undefined : 'url(#t-arr)'}
            />
          );
        })}
        {nodes.map((n, i) => {
          const deg = inDegs[i];
          const done = deg === -1;
          const zero = deg === 0;
          return (
            <g key={n.id}>
              <circle
                cx={n.x}
                cy={n.y}
                r={19}
                fill={done ? '#e9ece6' : zero ? '#f9e3cf' : '#fffdf8'}
                stroke={done ? '#b9c4b9' : zero ? '#c6723b' : '#4a735c'}
                strokeWidth={zero ? 3 : 2}
              />
              <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="13" fontWeight="700" fill={done ? '#98a39a' : '#243c30'}>
                {n.id}
              </text>
              <text x={n.x} y={n.y + 32} textAnchor="middle" fontSize="10" fill={zero ? '#b55620' : '#738278'}>
                {done ? '已输出' : `入度=${deg}`}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="viz-side-boxes">
        <div className="viz-box">
          <span>零入度栈 Stack</span>
          <div className="viz-chips">{stacks.length ? stacks.map((s) => <b key={s} className="chip-hot">{s}</b>) : <em>空</em>}</div>
        </div>
        <div className="viz-box">
          <span>拓扑输出序列 ({outputs.length}/5)</span>
          <div className="viz-chips">{outputs.length ? outputs.map((s) => <b key={s} className="chip-ok">{s}</b>) : <em>等待输出…</em>}</div>
        </div>
      </div>
    </div>
  );
}

export function CriticalPathScene({ step }: { step: number }) {
  const nodes = [
    { id: 'V1', x: 55, y: 88, ve: 0, vl: 0 },
    { id: 'V2', x: 175, y: 38, ve: 3, vl: 4 },
    { id: 'V3', x: 175, y: 138, ve: 2, vl: 2 },
    { id: 'V4', x: 300, y: 88, ve: 6, vl: 6 },
    { id: 'V5', x: 415, y: 88, ve: 9, vl: 9 },
  ];
  const acts = [
    { a: 0, b: 1, name: 'a1', w: 3, e: 0, l: 1, d: 1, crit: false },
    { a: 0, b: 2, name: 'a2', w: 2, e: 0, l: 0, d: 0, crit: true },
    { a: 1, b: 3, name: 'a3', w: 2, e: 3, l: 4, d: 1, crit: false },
    { a: 2, b: 3, name: 'a4', w: 4, e: 2, l: 2, d: 0, crit: true },
    { a: 2, b: 4, name: 'a5', w: 5, e: 2, l: 4, d: 2, crit: false },
    { a: 3, b: 4, name: 'a6', w: 3, e: 6, l: 6, d: 0, crit: true },
  ];

  return (
    <div className="viz-stack">
      <svg className="viz-svg" viewBox="0 0 470 185" role="img" aria-label="AOE 关键路径图">
        <defs>
          <marker id="c-arr" markerWidth="7" markerHeight="7" refX="21" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill="#899c8e" />
          </marker>
          <marker id="c-arr-crit" markerWidth="7" markerHeight="7" refX="21" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill="#c03e2d" />
          </marker>
        </defs>
        {acts.map((act, i) => {
          const lit = step >= 3 && act.crit;
          const mx = (nodes[act.a].x + nodes[act.b].x) / 2;
          const my = (nodes[act.a].y + nodes[act.b].y) / 2 + (act.name === 'a5' ? 14 : -4);
          return (
            <g key={i}>
              <line
                x1={nodes[act.a].x}
                y1={nodes[act.a].y}
                x2={nodes[act.b].x}
                y2={nodes[act.b].y}
                stroke={lit ? '#c03e2d' : '#96a89a'}
                strokeWidth={lit ? 3.2 : 1.8}
                markerEnd={lit ? 'url(#c-arr-crit)' : 'url(#c-arr)'}
              />
              <text x={mx} y={my} textAnchor="middle" fontSize="10.5" fontWeight={lit ? 700 : 500} fill={lit ? '#b22e1e' : '#536559'}>
                {act.name}={act.w}{step >= 2 ? ` (d=${act.d})` : ''}
              </text>
            </g>
          );
        })}
        {nodes.map((n) => (
          <g key={n.id}>
            <circle cx={n.x} cy={n.y} r={18} fill={step >= 3 && n.ve === n.vl ? '#fcebe8' : '#fffdf8'} stroke={step >= 3 && n.ve === n.vl ? '#c03e2d' : '#4a725c'} strokeWidth={2.2} />
            <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#22352c">{n.id}</text>
            <text x={n.x} y={n.y - 23} textAnchor="middle" fontSize="9.5" fill="#2e5e46">ve={n.ve}</text>
            {step >= 1 && <text x={n.x} y={n.y + 30} textAnchor="middle" fontSize="9.5" fill="#9c5121">vl={n.vl}</text>}
          </g>
        ))}
      </svg>
    </div>
  );
}

export function InsertionSortScene({ step }: { step: number }) {
  const frames = [
    { arr: [49, 38, 65, 97, 76, 13], sorted: 1, active: -1, temp: null as number | null },
    { arr: [38, 49, 65, 97, 76, 13], sorted: 2, active: 0, temp: 38 },
    { arr: [38, 49, 65, 97, 76, 13], sorted: 4, active: 3, temp: 97 },
    { arr: [38, 49, 65, 76, 97, 13], sorted: 5, active: 3, temp: 76 },
    { arr: [13, 38, 49, 65, 76, 97], sorted: 6, active: 0, temp: 13 },
  ];
  const f = frames[Math.min(step, 4)];
  return (
    <div className="viz-bars-wrap">
      <div className="viz-bars-meta">
        <span>绿色 = 局部有序区 ({f.sorted} 项)</span>
        {f.temp !== null && <span className="pill-hot">本趟插入 temp = {f.temp}</span>}
      </div>
      <div className="viz-bars">
        {f.arr.map((v, i) => (
          <div key={`${i}-${v}`} className={`viz-bar-col ${i < f.sorted ? 'sorted' : ''} ${i === f.active ? 'active' : ''}`}>
            <b>{v}</b>
            <div className="viz-bar-rect" style={{ height: `${24 + v * 1.15}px` }} />
            <small>[{i}]</small>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HeapScene({ step }: { step: number }) {
  const states = [
    { arr: [18, 45, 32, 70, 20, 60], hi: [2], sortedFrom: 6 },
    { arr: [18, 45, 60, 70, 20, 32], hi: [2, 5], sortedFrom: 6 },
    { arr: [18, 70, 60, 45, 20, 32], hi: [1, 3], sortedFrom: 6 },
    { arr: [70, 45, 60, 18, 20, 32], hi: [0, 1, 3], sortedFrom: 6 },
    { arr: [60, 45, 32, 18, 20, 70], hi: [0, 2], sortedFrom: 5 },
  ];
  const st = states[Math.min(step, 4)];
  const pos = [
    { x: 185, y: 30 },
    { x: 105, y: 84 },
    { x: 265, y: 84 },
    { x: 60, y: 142 },
    { x: 150, y: 142 },
    { x: 225, y: 142 },
  ];
  const links: [number, number][] = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5]];

  return (
    <div className="viz-split">
      <svg className="viz-svg" viewBox="0 0 360 172" role="img" aria-label="大根堆二叉树结构">
        {links.map(([p, c], i) => (
          <line
            key={i}
            x1={pos[p].x}
            y1={pos[p].y}
            x2={pos[c].x}
            y2={pos[c].y}
            stroke={c >= st.sortedFrom ? '#e2e5de' : '#8da393'}
            strokeWidth={c >= st.sortedFrom ? 1.2 : 2}
            strokeDasharray={c >= st.sortedFrom ? '4 4' : undefined}
          />
        ))}
        {st.arr.map((v, i) => {
          const isSorted = i >= st.sortedFrom;
          const isHot = st.hi.includes(i);
          return (
            <g key={i}>
              <circle
                cx={pos[i].x}
                cy={pos[i].y}
                r={18}
                fill={isSorted ? '#d7ead9' : isHot ? '#fae2cd' : '#fffdf8'}
                stroke={isSorted ? '#2e6a4b' : isHot ? '#c6723b' : '#587866'}
                strokeWidth={isHot ? 3 : 2}
              />
              <text x={pos[i].x} y={pos[i].y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#21352c">{v}</text>
              <text x={pos[i].x + 22} y={pos[i].y - 10} fontSize="9" fill="#8c9890">[{i + 1}]</text>
            </g>
          );
        })}
      </svg>
      <div className="viz-array-strip">
        <div className="viz-strip-title">顺序存储数组 A[1..6]（左=2i, 右=2i+1）</div>
        <div className="viz-cells">
          {st.arr.map((v, i) => (
            <div key={i} className={`viz-cell ${i >= st.sortedFrom ? 'ok' : st.hi.includes(i) ? 'hot' : ''}`}>
              <small>A[{i + 1}]</small>
              <b>{v}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function QuickSortScene({ step }: { step: number }) {
  const frames = [
    { arr: ['_', '38', '65', '97', '76', '13', '27'], low: 0, high: 6, pivotAt: -1 },
    { arr: ['27', '38', '65', '97', '76', '13', '_'], low: 0, high: 6, pivotAt: -1 },
    { arr: ['27', '38', '_', '97', '76', '13', '65'], low: 2, high: 6, pivotAt: -1 },
    { arr: ['27', '38', '13', '_', '76', '97', '65'], low: 3, high: 5, pivotAt: -1 },
    { arr: ['27', '38', '13', '49', '76', '97', '65'], low: 3, high: 3, pivotAt: 3 },
  ];
  const f = frames[Math.min(step, 4)];
  return (
    <div className="viz-stack">
      <div className="viz-bars-meta">
        <span className="pill-hot">暂存枢轴 pivot = 49</span>
        <span>low = {f.low} · high = {f.high}</span>
      </div>
      <div className="viz-cells wide">
        {f.arr.map((val, i) => (
          <div key={i} className={`viz-cell ${i === f.pivotAt ? 'ok' : val === '_' ? 'pit' : i === f.low || i === f.high ? 'hot' : ''}`}>
            <small>[{i}]</small>
            <b>{val === '_' ? '坑' : val}</b>
            <em>
              {i === f.low && i === f.high ? 'L=H' : i === f.low ? 'low↑' : i === f.high ? 'high↑' : ' '}
            </em>
          </div>
        ))}
      </div>
    </div>
  );
}

export function KmpScene({ step }: { step: number }) {
  const S = 'ababaababc'.split('');
  const T = 'ababc'.split('');
  const nextArr = [0, 1, 1, 2, 3];
  const frames = [
    { shift: 0, i: -1, j: -1, matchEnd: -1, mismatch: false },
    { shift: 0, i: 4, j: 4, matchEnd: 3, mismatch: true },
    { shift: 2, i: 4, j: 2, matchEnd: 2, mismatch: false },
    { shift: 5, i: 5, j: 0, matchEnd: 0, mismatch: false },
    { shift: 5, i: 9, j: 4, matchEnd: 4, mismatch: false },
  ];
  const f = frames[Math.min(step, 4)];

  return (
    <div className="viz-stack">
      <div className="kmp-grid">
        <div className="kmp-row">
          <span className="kmp-label">主串 S</span>
          {S.map((ch, idx) => (
            <div key={idx} className={`kmp-cell ${idx === f.i ? (f.mismatch ? 'bad' : 'hot') : ''}`}>
              <small>{idx + 1}</small>
              <b>{ch}</b>
            </div>
          ))}
        </div>
        <div className="kmp-row">
          <span className="kmp-label">模式 T</span>
          {Array.from({ length: f.shift }).map((_, k) => (
            <div key={`sp-${k}`} className="kmp-cell spacer" />
          ))}
          {T.map((ch, jIdx) => {
            const isCur = jIdx === f.j;
            const isMatched = f.j >= 0 && jIdx <= f.matchEnd && !(isCur && f.mismatch);
            return (
              <div key={jIdx} className={`kmp-cell ${isCur && f.mismatch ? 'bad' : isMatched ? 'ok' : ''}`}>
                <small>j={jIdx + 1}</small>
                <b>{ch}</b>
              </div>
            );
          })}
        </div>
      </div>
      <div className="viz-array-strip">
        <div className="viz-strip-title">模式串 next[] 表（1-based）</div>
        <div className="viz-cells">
          {nextArr.map((nv, idx) => (
            <div key={idx} className={`viz-cell ${f.j === idx ? 'hot' : ''}`}>
              <small>T[{idx + 1}]={T[idx]}</small>
              <b>{nv}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AvlScene({ step }: { step: number }) {
  const layouts = [
    {
      label: 'LL 失衡：BF(30)=+2 → 准备右单旋',
      nodes: [
        { v: 30, x: 250, y: 34, bf: '+2', bad: true },
        { v: 20, x: 165, y: 92, bf: '+1', bad: false },
        { v: 10, x: 95, y: 150, bf: '0', bad: false },
      ],
      edges: [[0, 1], [1, 2]] as [number, number][],
    },
    {
      label: 'LL 右单旋完成：20 登顶，全部 BF = 0 ✓',
      nodes: [
        { v: 20, x: 185, y: 40, bf: '0', bad: false },
        { v: 10, x: 105, y: 120, bf: '0', bad: false },
        { v: 30, x: 265, y: 120, bf: '0', bad: false },
      ],
      edges: [[0, 1], [0, 2]] as [number, number][],
    },
    {
      label: 'LR 失衡：BF(30)=+2, BF(20)=-1（折线型）',
      nodes: [
        { v: 30, x: 245, y: 34, bf: '+2', bad: true },
        { v: 20, x: 135, y: 92, bf: '-1', bad: false },
        { v: 25, x: 205, y: 150, bf: '0', bad: false },
      ],
      edges: [[0, 1], [1, 2]] as [number, number][],
    },
    {
      label: 'LR 第 1 步：左旋 20，掰直为 LL 形态',
      nodes: [
        { v: 30, x: 245, y: 34, bf: '+2', bad: true },
        { v: 25, x: 165, y: 92, bf: '+1', bad: false },
        { v: 20, x: 95, y: 150, bf: '0', bad: false },
      ],
      edges: [[0, 1], [1, 2]] as [number, number][],
    },
    {
      label: 'LR 第 2 步：右旋 30，孙子 25 成为新根 ✓',
      nodes: [
        { v: 25, x: 185, y: 40, bf: '0', bad: false },
        { v: 20, x: 105, y: 120, bf: '0', bad: false },
        { v: 30, x: 265, y: 120, bf: '0', bad: false },
      ],
      edges: [[0, 1], [0, 2]] as [number, number][],
    },
  ];
  const cur = layouts[Math.min(step, 4)];
  return (
    <div className="viz-stack">
      <div className="viz-strip-title">{cur.label}</div>
      <svg className="viz-svg" viewBox="0 0 370 176" role="img" aria-label="AVL 平衡二叉树旋转">
        {cur.edges.map(([a, b], i) => (
          <line key={i} x1={cur.nodes[a].x} y1={cur.nodes[a].y} x2={cur.nodes[b].x} y2={cur.nodes[b].y} stroke="#698976" strokeWidth={2.4} />
        ))}
        {cur.nodes.map((n) => (
          <g key={n.v}>
            <circle cx={n.x} cy={n.y} r={20} fill={n.bad ? '#fae3de' : '#e6f1e7'} stroke={n.bad ? '#c03e2d' : '#35664c'} strokeWidth={2.4} />
            <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="13" fontWeight="700" fill="#21352c">{n.v}</text>
            <text x={n.x + 28} y={n.y + 4} fontSize="10" fontWeight="700" fill={n.bad ? '#c03e2d' : '#4a6b58'}>BF={n.bf}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function CpuBusScene({ step }: { step: number }) {
  const units = [
    { id: 'PC', x: 32, y: 18 },
    { id: 'MAR', x: 120, y: 18 },
    { id: '主存', x: 208, y: 18 },
    { id: 'MDR', x: 296, y: 18 },
    { id: 'IR', x: 384, y: 18 },
    { id: 'R1/R0', x: 76, y: 122 },
    { id: 'Y', x: 186, y: 122 },
    { id: 'ALU', x: 280, y: 122 },
    { id: 'Z', x: 374, y: 122 },
  ];
  const activePerStep = [
    ['PC', 'MAR'],
    ['主存', 'MDR', 'IR'],
    ['R1/R0', 'MAR', '主存', 'MDR'],
    ['MDR', 'Y'],
    ['R1/R0', 'Y', 'ALU', 'Z'],
  ][Math.min(step, 4)];
  const busLabel = [
    '内部单总线传输：PCout → MARin（取指令地址）',
    '内部单总线传输：MDRout → IRin（指令送译码）',
    '内部单总线传输：R1out → MARin → 主存读 → MDR',
    '内部单总线传输：MDRout → Yin（第 1 操作数锁入 Y）',
    '内部单总线传输：R0out + Y → ALU → Z → R0in',
  ][Math.min(step, 4)];

  return (
    <svg className="viz-svg" viewBox="0 0 475 182" role="img" aria-label="单总线 CPU 数据通路">
      {/* Shared single bus */}
      <rect x="20" y="78" width="435" height="22" rx="6" fill="#e6efe5" stroke="#4d7b60" strokeWidth="2" />
      <text x="237" y="93" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#274b37">{busLabel}</text>
      {units.map((u) => {
        const hot = activePerStep.includes(u.id);
        const topRow = u.y < 70;
        const cx = u.x + 34;
        return (
          <g key={u.id}>
            <line
              x1={cx}
              y1={topRow ? u.y + 38 : u.y}
              x2={cx}
              y2={topRow ? 78 : 100}
              stroke={hot ? '#c6723b' : '#b8c3b7'}
              strokeWidth={hot ? 3 : 1.5}
            />
            <rect
              x={u.x}
              y={u.y}
              width="68"
              height="38"
              rx="7"
              fill={hot ? '#fbe8d7' : '#fffdf8'}
              stroke={hot ? '#c6723b' : '#8da091'}
              strokeWidth={hot ? 2.4 : 1.5}
            />
            <text x={cx} y={u.y + 23} textAnchor="middle" fontSize="12" fontWeight="700" fill={hot ? '#8f3f13' : '#2f493b'}>
              {u.id}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function InterruptScene({ step }: { step: number }) {
  const segs = [
    { label: '主程序', row: 0, x: 58, w: 60, at: 0 },
    { label: 'L1 (前段)', row: 1, x: 118, w: 62, at: 1 },
    { label: 'L3 (最高优)', row: 3, x: 180, w: 72, at: 2 },
    { label: 'L2 (次高优)', row: 2, x: 252, w: 68, at: 3 },
    { label: 'L1 (续跑)', row: 1, x: 320, w: 58, at: 4 },
    { label: '主程序', row: 0, x: 378, w: 62, at: 4 },
  ];
  const rows = ['主程序', '中断 L1', '中断 L2', '中断 L3'];
  return (
    <svg className="viz-svg" viewBox="0 0 460 175" role="img" aria-label="多级中断嵌套执行轨迹">
      {rows.map((r, i) => (
        <g key={r}>
          <text x="8" y={34 + i * 38} fontSize="11" fontWeight="600" fill="#4f6457">{r}</text>
          <line x1="58" y1={30 + i * 38} x2="446" y2={30 + i * 38} stroke="#e2e5dd" strokeDasharray="3 3" />
        </g>
      ))}
      {segs.map((s, i) => {
        const show = step >= s.at;
        const isCurrent = step === s.at || (step === 4 && i >= 4);
        const y = 18 + s.row * 38;
        return show ? (
          <g key={i}>
            <rect
              x={s.x}
              y={y}
              width={s.w}
              height="24"
              rx="5"
              fill={isCurrent ? '#f9e0cb' : '#dcebe0'}
              stroke={isCurrent ? '#c6723b' : '#3a6c52'}
              strokeWidth={isCurrent ? 2.2 : 1.5}
            />
            <text x={s.x + s.w / 2} y={y + 15} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#23372d">
              {s.label}
            </text>
          </g>
        ) : null;
      })}
      <text x="58" y="168" fontSize="10" fill="#7c8b80">时间轴 t → （L1 开中断后，L3 与 L2 同时请求 → 先 L3 再 L2 再回 L1）</text>
    </svg>
  );
}

export function CacheScene({ step }: { step: number }) {
  const isMiss = step === 3;
  return (
    <div className="viz-stack">
      <div className="bit-bar">
        <div className={`bit-seg ${step >= 2 ? 'hot' : ''}`} style={{ flex: 20 }}>
          <small>Tag 标记 (20b)</small>
          <b>{isMiss ? '0x0003F' : '0x00012'}</b>
        </div>
        <div className={`bit-seg ${step === 1 ? 'hot' : ''}`} style={{ flex: 8 }}>
          <small>Set 组号 (6b)</small>
          <b>3</b>
        </div>
        <div className="bit-seg" style={{ flex: 8 }}>
          <small>Offset (6b)</small>
          <b>0x08</b>
        </div>
      </div>

      <table className="viz-table">
        <thead>
          <tr>
            <th>Set 3 路号</th>
            <th>Valid</th>
            <th>Dirty</th>
            <th>LRU</th>
            <th>Tag 标记</th>
            <th>比对结果</th>
          </tr>
        </thead>
        <tbody>
          <tr className={isMiss ? 'row-hot' : ''}>
            <td><b>Way 0</b></td>
            <td>1</td>
            <td>{isMiss ? '0' : '1'}</td>
            <td>{isMiss ? '1 (新装)' : '0 (最旧)'}</td>
            <td><code>{isMiss ? '0x0003F' : '0x0000A'}</code></td>
            <td>{step < 2 ? '待比对' : isMiss ? 'MISS → 写回旧脏块并替换!' : 'Tag 不等'}</td>
          </tr>
          <tr className={step === 2 ? 'row-ok' : ''}>
            <td><b>Way 1</b></td>
            <td>1</td>
            <td>0</td>
            <td>{isMiss ? '0' : '1'}</td>
            <td><code>0x00012</code></td>
            <td>{step < 2 ? '待比对' : step === 2 ? '✓ HIT 命中!' : 'Tag 不等'}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function PipelineScene({ step }: { step: number }) {
  const isLoadUse = step === 3;
  const rows = isLoadUse
    ? [
        { name: 'I1: LW R1, 0(R2)', cells: ['IF', 'ID', 'EX', 'MEM*', 'WB', '', ''] },
        { name: 'I2: ADD R3, R1, R4', cells: ['', 'IF', 'ID', 'NOP', 'EX*', 'MEM', 'WB'] },
      ]
    : [
        { name: 'I1: ADD R1, R2, R3', cells: ['IF', 'ID', 'EX*', 'MEM', 'WB', '', ''] },
        { name: 'I2: SUB R4, R1, R5', cells: ['', 'IF', 'ID', step >= 2 ? 'EX*' : 'WAIT', step >= 2 ? 'MEM' : 'WAIT', step >= 2 ? 'WB' : 'EX', ''] },
      ];
  return (
    <div className="viz-stack">
      <div className="viz-strip-title">
        {isLoadUse ? 'Load-Use 冒险：MEM → EX 旁路仍须插入 1 拍气泡 (NOP)' : step >= 2 ? 'EX/MEM 旁路转发开启：I1.EX 直接前递给 I2.EX（0 停顿！）' : '时钟周期 C1–C7 流水线时空表'}
      </div>
      <table className="viz-table pipe-table">
        <thead>
          <tr>
            <th>指令</th>
            {[1, 2, 3, 4, 5, 6, 7].map((c) => <th key={c}>C{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}>
              <td><code>{r.name}</code></td>
              {r.cells.map((c, idx) => {
                const clean = c.replace('*', '');
                const cls = c === 'NOP' || c === 'WAIT' ? 'cell-bad' : c.includes('*') ? 'cell-hot' : clean ? 'cell-ok' : '';
                return <td key={idx} className={cls}>{clean}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Ieee754Scene({ step }: { step: number }) {
  return (
    <div className="viz-stack">
      <div className="viz-strip-title">十进制真值：<b>-13.625</b> → IEEE 754 单精度 32 位 float</div>
      <div className="bit-bar">
        <div className={`bit-seg ${step >= 0 ? 'hot' : ''}`} style={{ flex: 3 }}>
          <small>S (1位)</small>
          <b>1</b>
          <em>负号</em>
        </div>
        <div className={`bit-seg ${step >= 2 ? 'ok' : ''}`} style={{ flex: 10 }}>
          <small>E 移码阶码 (8位 = e+127)</small>
          <b>{step >= 2 ? '10000010' : '待加 127'}</b>
          <em>{step >= 2 ? '3 + 127 = 130' : 'e = +3'}</em>
        </div>
        <div className={`bit-seg ${step >= 1 ? 'ok' : ''}`} style={{ flex: 19 }}>
          <small>M 尾数 (23位，隐含 1.)</small>
          <b>{step >= 1 ? '10110100000000000000000' : '1101.101₂'}</b>
          <em>{step >= 1 ? '规格化 1.101101 × 2³' : '待左移规格化'}</em>
        </div>
      </div>
      {step >= 3 && (
        <div className="viz-hex-row">
          <span>32位十六进制表示：</span>
          <code>0xC15A0000</code>
          <span>（按小端序存主存：00 00 5A C1）</span>
        </div>
      )}
    </div>
  );
}

export function DmaScene({ step }: { step: number }) {
  const stages = [
    { k: '1. CPU 预处理', desc: '写 AR / WC / 命令', actor: 'CPU 参与' },
    { k: '2. 外设发 DREQ', desc: '读满缓冲 → 发 HRQ', actor: 'DMA 接管' },
    { k: '3. 周期挪用', desc: '仅挪 1 存取周期写主存', actor: '无现场保存' },
    { k: '4. 块结束中断', desc: 'WC=0 → 后处理校验', actor: '整块仅 1 次中断' },
  ];
  return (
    <div className="viz-flow-cards">
      {stages.map((s, i) => (
        <div key={s.k} className={`viz-flow-card ${i === step ? 'hot' : i < step ? 'ok' : ''}`}>
          <small>{s.actor}</small>
          <b>{s.k}</b>
          <p>{s.desc}</p>
        </div>
      ))}
    </div>
  );
}
