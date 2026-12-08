/* ==================== OPERATING SYSTEMS (6) & COMPUTER NETWORKS (8) SCENES ==================== */

export function ProcessStateScene({ step }: { step: number }) {
  const states = [
    { id: 'new', label: '创建态', x: 52, y: 86 },
    { id: 'ready', label: '就绪态', x: 168, y: 42 },
    { id: 'run', label: '运行态', x: 312, y: 42 },
    { id: 'block', label: '阻塞态', x: 240, y: 138 },
    { id: 'exit', label: '终止态', x: 420, y: 86 },
  ];
  const activeState = ['ready', 'run', 'ready', 'block', 'ready'][Math.min(step, 4)];
  const queues = [
    { ready: ['P1', 'P2'], run: '空闲', block: [] },
    { ready: ['P2'], run: 'P1', block: [] },
    { ready: ['P1'], run: 'P2', block: [] },
    { ready: [], run: 'P1', block: ['P2 (等磁盘)'] },
    { ready: ['P2'], run: 'P1', block: [] },
  ][Math.min(step, 4)];

  return (
    <div className="viz-split">
      <svg className="viz-svg" viewBox="0 0 468 175" role="img" aria-label="进程五态转换状态机">
        <defs>
          <marker id="p-arr" markerWidth="7" markerHeight="7" refX="26" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill="#708d7b" />
          </marker>
          <marker id="p-arr-hot" markerWidth="7" markerHeight="7" refX="26" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill="#c6723b" />
          </marker>
        </defs>
        {/* Legal transitions */}
        <line x1="52" y1="86" x2="168" y2="42" stroke={step === 0 ? '#c6723b' : '#95aa9a'} strokeWidth={step === 0 ? 2.8 : 1.6} markerEnd={step === 0 ? 'url(#p-arr-hot)' : 'url(#p-arr)'} />
        <path d="M 192 32 Q 240 12 288 32" fill="none" stroke={step === 1 ? '#c6723b' : '#95aa9a'} strokeWidth={step === 1 ? 2.8 : 1.6} markerEnd={step === 1 ? 'url(#p-arr-hot)' : 'url(#p-arr)'} />
        <path d="M 288 52 Q 240 72 192 52" fill="none" stroke={step === 2 ? '#c6723b' : '#95aa9a'} strokeWidth={step === 2 ? 2.8 : 1.6} markerEnd={step === 2 ? 'url(#p-arr-hot)' : 'url(#p-arr)'} />
        <line x1="312" y1="42" x2="240" y2="138" stroke={step === 3 ? '#c6723b' : '#95aa9a'} strokeWidth={step === 3 ? 2.8 : 1.6} markerEnd={step === 3 ? 'url(#p-arr-hot)' : 'url(#p-arr)'} />
        <line x1="240" y1="138" x2="168" y2="42" stroke={step === 4 ? '#c6723b' : '#95aa9a'} strokeWidth={step === 4 ? 2.8 : 1.6} markerEnd={step === 4 ? 'url(#p-arr-hot)' : 'url(#p-arr)'} />
        <line x1="312" y1="42" x2="420" y2="86" stroke="#c3ccc3" strokeWidth="1.5" markerEnd="url(#p-arr)" />

        <text x="240" y="16" textAnchor="middle" fontSize="9.5" fill="#4f6c5a">调度分派</text>
        <text x="240" y="76" textAnchor="middle" fontSize="9.5" fill="#8f5a30">时间片到/抢占</text>
        <text x="304" y="102" fontSize="9.5" fill="#9a4b25">等I/O或资源</text>
        <text x="150" y="104" fontSize="9.5" fill="#2d6649">事件完成唤醒</text>
        <text x="240" y="168" textAnchor="middle" fontSize="9.5" fill="#b43a2c">✗ 绝不允许：阻塞态 ↛ 运行态</text>

        {states.map((s) => {
          const hot = s.id === activeState;
          return (
            <g key={s.id}>
              <rect x={s.x - 30} y={s.y - 16} width="60" height="32" rx="16" fill={hot ? '#fbe4cf' : '#fffdf8'} stroke={hot ? '#c6723b' : '#527863'} strokeWidth={hot ? 2.6 : 1.8} />
              <text x={s.x} y={s.y + 4} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={hot ? '#8f3f13' : '#233b30'}>{s.label}</text>
            </g>
          );
        })}
      </svg>
      <div className="viz-side-boxes">
        <div className="viz-box">
          <span>CPU 运行中</span>
          <div className="viz-chips"><b className="chip-hot">{queues.run}</b></div>
        </div>
        <div className="viz-box">
          <span>就绪队列 Ready</span>
          <div className="viz-chips">{queues.ready.length ? queues.ready.map((p) => <b key={p} className="chip-ok">{p}</b>) : <em>空</em>}</div>
        </div>
        <div className="viz-box">
          <span>阻塞队列 Blocked</span>
          <div className="viz-chips">{queues.block.length ? queues.block.map((p) => <b key={p} className="chip-bad">{p}</b>) : <em>空</em>}</div>
        </div>
      </div>
    </div>
  );
}

export function PvSemaphoreScene({ step }: { step: number }) {
  const st = [
    { empty: 3, full: 0, mutex: 1, slots: ['', '', ''], code: '初始化：empty=3, full=0, mutex=1', blocked: '' },
    { empty: 2, full: 0, mutex: 0, slots: ['A', '', ''], code: '生产者：P(empty) → P(mutex) → 写入槽0', blocked: '' },
    { empty: 2, full: 1, mutex: 1, slots: ['A', '', ''], code: '生产者：V(mutex) → V(full) 唤醒消费者', blocked: '' },
    { empty: -1, full: 3, mutex: 1, slots: ['A', 'B', 'C'], code: '满仓时新生产者 P(empty) → empty=-1 阻塞！', blocked: '1 个生产者等待空槽' },
    { empty: 0, full: 2, mutex: 1, slots: ['', 'B', 'C'], code: '消费者：P(full) → P(mutex) 取走 A → V(mutex) → V(empty)', blocked: '已唤醒等待生产者 ✓' },
  ][Math.min(step, 4)];

  return (
    <div className="viz-stack">
      <div className="pv-code-bar">{st.code}</div>
      <div className="pv-main-row">
        <div className={`sem-badge ${st.empty < 0 ? 'bad' : ''}`}>
          <small>empty (空槽)</small>
          <b>{st.empty}</b>
        </div>
        <div className={`sem-badge ${st.mutex === 0 ? 'hot' : ''}`}>
          <small>mutex (互斥锁)</small>
          <b>{st.mutex}</b>
        </div>
        <div className="pv-slots">
          {st.slots.map((item, i) => (
            <div key={i} className={`pv-slot ${item ? 'filled' : ''}`}>
              <small>槽 {i}</small>
              <b>{item || '空'}</b>
            </div>
          ))}
        </div>
        <div className="sem-badge ok">
          <small>full (数据)</small>
          <b>{st.full}</b>
        </div>
      </div>
      {st.blocked && <div className="viz-note-line">{st.blocked}</div>}
    </div>
  );
}

export function LruScene({ step }: { step: number }) {
  const seq = [7, 0, 1, 2, 0, 3, 0, 4];
  const cols = [
    { frames: ['7', '·', '·'], hit: false },
    { frames: ['7', '0', '·'], hit: false },
    { frames: ['7', '0', '1'], hit: false },
    { frames: ['2*', '0', '1'], hit: false },
    { frames: ['2', '0', '1'], hit: true },
    { frames: ['2', '0', '3*'], hit: false },
    { frames: ['2', '0', '3'], hit: true },
    { frames: ['4*', '0', '3'], hit: false },
  ];
  const visibleCount = [3, 4, 5, 6, 8][Math.min(step, 4)];
  const faults = cols.slice(0, visibleCount).filter((c) => !c.hit).length;

  return (
    <div className="viz-stack">
      <div className="viz-bars-meta">
        <span>物理页框数 = 3 · 绿色 = 命中 (HIT) · 橙色 = 缺页置换</span>
        <span className="pill-hot">当前缺页：{faults} / {visibleCount}</span>
      </div>
      <table className="viz-table">
        <thead>
          <tr>
            <th>访问页</th>
            {seq.map((p, i) => (
              <th key={i} className={i === visibleCount - 1 ? 'cell-hot' : ''}>{p}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[0, 1, 2].map((r) => (
            <tr key={r}>
              <td><b>框 {r}</b></td>
              {cols.map((c, i) => {
                if (i >= visibleCount) return <td key={i}>·</td>;
                const val = c.frames[r];
                const replaced = val.includes('*');
                return (
                  <td key={i} className={replaced ? 'cell-hot' : c.hit && val === String(seq[i]) ? 'cell-ok' : ''}>
                    {val.replace('*', '')}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <td><b>状态</b></td>
            {cols.map((c, i) => (
              <td key={i} className={i < visibleCount ? (c.hit ? 'cell-ok' : 'cell-bad') : ''}>
                {i < visibleCount ? (c.hit ? 'HIT' : '缺页') : ''}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function ClockScene({ step }: { step: number }) {
  const framesPerStep = [
    [
      { f: 'F0', p: 'A', a: 1, m: 0 },
      { f: 'F1', p: 'B', a: 1, m: 1 },
      { f: 'F2', p: 'C', a: 0, m: 1 },
      { f: 'F3', p: 'D', a: 1, m: 0 },
    ],
    [
      { f: 'F0', p: 'A', a: 1, m: 0 },
      { f: 'F1', p: 'B', a: 1, m: 1 },
      { f: 'F2', p: 'C', a: 0, m: 1 },
      { f: 'F3', p: 'D', a: 1, m: 0 },
    ],
    [
      { f: 'F0', p: 'A', a: 0, m: 0 },
      { f: 'F1', p: 'B', a: 0, m: 1 },
      { f: 'F2', p: 'C(淘汰!)', a: 0, m: 1 },
      { f: 'F3', p: 'D', a: 1, m: 0 },
    ],
    [
      { f: 'F0', p: 'A', a: 0, m: 0 },
      { f: 'F1', p: 'B', a: 0, m: 1 },
      { f: 'F2', p: '新页X', a: 1, m: 0 },
      { f: 'F3', p: 'D', a: 1, m: 0 },
    ],
  ][Math.min(step, 3)];
  const ptrIdx = [0, 0, 2, 3][Math.min(step, 3)];
  const coords = [
    { x: 160, y: 30, lx: 160, ly: 66 },
    { x: 265, y: 95, lx: 222, ly: 95 },
    { x: 160, y: 160, lx: 160, ly: 124 },
    { x: 55, y: 95, lx: 98, ly: 95 },
  ];
  const roundLabel = [
    '第 1 轮开始：找 (0,0)',
    '第 1 轮一圈无 (0,0) → 进第 2 轮',
    '第 2 轮：F0/F1 清零 A → 选中 F2(0,1)!',
    '装入 X(1,0) 到 F2 · 指针移至 F3',
  ][Math.min(step, 3)];

  return (
    <div className="viz-stack">
      <div className="viz-strip-title">{roundLabel}</div>
      <svg className="viz-svg" viewBox="0 0 320 190" role="img" aria-label="改进型 CLOCK 时钟表盘">
        <circle cx="160" cy="95" r="64" fill="none" stroke="#c8d4c7" strokeWidth="2" strokeDasharray="5 4" />
        {/* Clock hand */}
        <line x1="160" y1="95" x2={coords[ptrIdx].lx} y2={coords[ptrIdx].ly} stroke="#c6723b" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="160" cy="95" r="6" fill="#c6723b" />
        {framesPerStep.map((item, i) => {
          const isPtr = i === ptrIdx;
          const isNew = step === 3 && i === 2;
          return (
            <g key={item.f}>
              <rect
                x={coords[i].x - 42}
                y={coords[i].y - 20}
                width="84"
                height="40"
                rx="8"
                fill={isNew ? '#dceee0' : isPtr ? '#fbe4cf' : '#fffdf8'}
                stroke={isNew ? '#2e6a4b' : isPtr ? '#c6723b' : '#799382'}
                strokeWidth={isPtr || isNew ? 2.4 : 1.6}
              />
              <text x={coords[i].x} y={coords[i].y - 3} textAnchor="middle" fontSize="11" fontWeight="700" fill="#23372d">
                {item.f}: {item.p}
              </text>
              <text x={coords[i].x} y={coords[i].y + 12} textAnchor="middle" fontSize="10" fill="#5e7165">
                (A={item.a}, M={item.m})
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function PagingTlbScene({ step }: { step: number }) {
  const boxes = [
    { k: 'TLB 快表', val: step >= 3 ? '已回填 #42' : step >= 1 ? 'MISS 未命中' : '并行查找', hot: step === 1 },
    { k: '① 页目录 (CR3)', val: step >= 2 ? 'PD[1] → 框#18' : '待查', hot: step === 2 },
    { k: '② 二级页表', val: step >= 3 ? 'PT[2] → 框#42' : '待查', hot: step === 3 },
    { k: '③ 物理地址 PA', val: step >= 4 ? '0x0002A345' : 'PFN | Off', hot: step === 4 },
  ];
  return (
    <div className="viz-stack">
      <div className="bit-bar">
        <div className={`bit-seg ${step === 2 ? 'hot' : ''}`} style={{ flex: 10 }}>
          <small>页目录号 PD (10b)</small>
          <b>1</b>
        </div>
        <div className={`bit-seg ${step === 3 ? 'hot' : ''}`} style={{ flex: 10 }}>
          <small>页表号 PT (10b)</small>
          <b>2</b>
        </div>
        <div className={`bit-seg ${step === 4 ? 'ok' : ''}`} style={{ flex: 12 }}>
          <small>页内偏移 Offset (12b)</small>
          <b>0x345</b>
        </div>
      </div>
      <div className="viz-flow-cards">
        {boxes.map((b) => (
          <div key={b.k} className={`viz-flow-card ${b.hot ? 'hot' : ''}`}>
            <small>{b.k}</small>
            <b>{b.val}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BankerScene({ step }: { step: number }) {
  const rows = [
    { p: 'P0', alloc: '0, 1, 0', need: '7, 4, 3', doneAt: 3 },
    { p: 'P1', alloc: '2, 0, 0', need: '1, 2, 2', doneAt: 1 },
    { p: 'P2', alloc: '3, 0, 2', need: '6, 0, 0', doneAt: 4 },
    { p: 'P3', alloc: '2, 1, 1', need: '0, 1, 1', doneAt: 2 },
  ];
  const workVec = ['(3, 3, 2)', '(5, 3, 2)', '(7, 4, 3)', '(7, 5, 3)', '(10, 5, 5)'][Math.min(step, 4)];
  const seq = ['', 'P1', 'P1 → P3', 'P1 → P3 → P0', 'P1 → P3 → P0 → P2 ✓'][Math.min(step, 4)];

  return (
    <div className="viz-stack">
      <div className="viz-bars-meta">
        <span className="pill-hot">当前可用 Work = {workVec}</span>
        <span>安全序列：{seq || '待搜索…'}</span>
      </div>
      <table className="viz-table">
        <thead>
          <tr>
            <th>进程</th>
            <th>Allocation 已占</th>
            <th>Need 尚需</th>
            <th>Finish 状态</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const done = step >= r.doneAt;
            const cur = step === r.doneAt;
            return (
              <tr key={r.p} className={cur ? 'row-hot' : done ? 'row-ok' : ''}>
                <td><b>{r.p}</b></td>
                <td>({r.alloc})</td>
                <td>({r.need})</td>
                <td>{cur ? '✓ Need ≤ Work，运行并回收!' : done ? '✓ 已完成' : '等待中'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function CsmaScene({ step }: { step: number }) {
  return (
    <svg className="viz-svg" viewBox="0 0 460 170" role="img" aria-label="CSMA/CD 争用期 2τ 碰撞检测">
      <text x="26" y="24" fontSize="12" fontWeight="700" fill="#2c4e3d">主机 A</text>
      <text x="394" y="24" fontSize="12" fontWeight="700" fill="#2c4e3d">主机 B</text>
      <line x1="45" y1="34" x2="45" y2="152" stroke="#99ad9d" strokeWidth="2" />
      <line x1="415" y1="34" x2="415" y2="152" stroke="#99ad9d" strokeWidth="2" />
      {/* A sends at t=0 */}
      <line x1="45" y1="42" x2={step >= 1 ? 395 : 220} y2={step >= 1 ? 92 : 66} stroke="#36694e" strokeWidth="2.8" />
      <text x="145" y="52" fontSize="10" fill="#2c5942">t=0 A 发帧（传播时延 τ）</text>
      {/* B sends just before arrival -> collision */}
      {step >= 1 && (
        <>
          <line x1="415" y1="88" x2="395" y2="92" stroke="#c03e2d" strokeWidth="2.8" />
          <circle cx="395" cy="92" r="8" fill="#fae2dc" stroke="#c03e2d" strokeWidth="2" />
          <text x="395" y="96" textAnchor="middle" fontSize="11" fontWeight="700" fill="#c03e2d">✕</text>
          <text x="255" y="84" fontSize="10" fontWeight="700" fill="#b33222">t = τ−δ 碰撞!</text>
        </>
      )}
      {/* Jam/collision echo travels back to A at 2τ */}
      {step >= 2 && (
        <>
          <line x1="395" y1="92" x2="45" y2="144" stroke="#c6723b" strokeWidth="2.6" strokeDasharray="5 3" />
          <text x="150" y="138" fontSize="10.5" fontWeight="700" fill="#a5501a">t ≈ 2τ A 听到碰撞回波 → L_min ≥ 2τ·R</text>
        </>
      )}
      {step >= 3 && (
        <rect x="85" y="148" width="290" height="20" rx="5" fill="#edf4ec" stroke="#98b49b" />
      )}
      {step >= 3 && (
        <text x="230" y="162" textAnchor="middle" fontSize="10" fontWeight="700" fill="#2d5742">
          二进制指数退避：随机 r ∈ [0, 2^k−1]，等 r×2τ 重传
        </text>
      )}
    </svg>
  );
}

export function GbnScene({ step }: { step: number }) {
  const frames = [0, 1, 2, 3, 4, 5, 6];
  const st = [
    { winStart: 0, status: ['sent', 'sent', 'sent', 'sent', '', '', ''], note: '连发 0,1,2,3 · 发送窗口 W_T = 4' },
    { winStart: 2, status: ['ok', 'ok', 'lost', 'sent', 'sent', '', ''], note: '0,1 累计确认 ACK1 · 帧 2 丢失!' },
    { winStart: 2, status: ['ok', 'ok', 'lost', 'drop', 'drop', '', ''], note: '接收方 W_R=1 丢弃失序帧 3,4 · 重复发 ACK1' },
    { winStart: 2, status: ['ok', 'ok', 'hot', 'hot', 'hot', '', ''], note: '帧 2 超时 → 回退重传 [2, 3, 4] 全部帧!' },
  ][Math.min(step, 3)];

  return (
    <div className="viz-stack">
      <div className="viz-strip-title">{st.note}</div>
      <div className="viz-cells wide">
        {frames.map((n, i) => {
          const inWin = i >= st.winStart && i < st.winStart + 4;
          const s = st.status[i];
          return (
            <div key={n} className={`viz-cell ${inWin ? 'in-win' : ''} ${s === 'ok' ? 'ok' : s === 'lost' || s === 'drop' ? 'bad' : s === 'hot' || s === 'sent' ? 'hot' : ''}`}>
              <small>帧 {n}</small>
              <b>{s === 'ok' ? '✓' : s === 'lost' ? '丢' : s === 'drop' ? '弃' : s === 'hot' ? '重发' : s === 'sent' ? '发' : '·'}</b>
              <em>{inWin ? '窗口内' : ''}</em>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SrScene({ step }: { step: number }) {
  const nums = [0, 1, 2, 3, 4, 5, 6, 7];
  const st = [
    {
      wS: 0, wR: 0,
      send: ['发', '发', '发', '发', '', '', '', ''],
      recv: ['待', '待', '待', '待', '', '', '', ''],
      note: '双窗口 W_T = W_R = 4 (≤ 2^(n-1))',
    },
    {
      wS: 2, wR: 2,
      send: ['✓', '✓', '丢', '发', '发', '', '', ''],
      recv: ['交', '交', '缺', '存', '存', '', '', ''],
      note: '帧 2 丢失，接收窗缓存乱序帧 3,4 并单独发 ACK3, ACK4！',
    },
    {
      wS: 2, wR: 2,
      send: ['✓', '✓', '待', '✓', '✓', '', '', ''],
      recv: ['交', '交', '缺', '存', '存', '', '', ''],
      note: '发送方将 3,4 标已确认，只等帧 2 超时',
    },
    {
      wS: 5, wR: 5,
      send: ['✓', '✓', '补✓', '✓', '✓', '发', '', ''],
      recv: ['交', '交', '交', '交', '交', '待', '', ''],
      note: '仅重传帧 2 → 批量交付 2,3,4 → 双窗口连跳 3 格！',
    },
  ][Math.min(step, 3)];

  return (
    <div className="viz-stack">
      <div className="viz-strip-title">{st.note}</div>
      <div className="sr-row">
        <span className="kmp-label">发送窗</span>
        {nums.map((n, i) => (
          <div key={n} className={`kmp-cell ${i >= st.wS && i < st.wS + 4 ? 'in-win' : ''} ${st.send[i].includes('✓') ? 'ok' : st.send[i] === '丢' ? 'bad' : st.send[i] ? 'hot' : ''}`}>
            <small>{n}</small>
            <b>{st.send[i] || '·'}</b>
          </div>
        ))}
      </div>
      <div className="sr-row">
        <span className="kmp-label">接收窗</span>
        {nums.map((n, i) => (
          <div key={n} className={`kmp-cell ${i >= st.wR && i < st.wR + 4 ? 'in-win' : ''} ${st.recv[i] === '交' ? 'ok' : st.recv[i] === '缺' ? 'bad' : st.recv[i] === '存' ? 'hot' : ''}`}>
            <small>{n}</small>
            <b>{st.recv[i] || '·'}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RoutingScene({ step }: { step: number }) {
  const routes = [
    { net: '192.168.0.0/16', mask: '/16', hop: 'R1 (E0)', match: true, best: false },
    { net: '192.168.1.0/24', mask: '/24', hop: 'R3 (E1)', match: true, best: false },
    { net: '192.168.1.128/25', mask: '/25', hop: 'R2 (E2)', match: true, best: true },
    { net: '192.168.1.192/26', mask: '/26', hop: 'R4 (E3)', match: false, best: false },
  ];
  return (
    <div className="viz-stack">
      <div className="viz-bars-meta">
        <span className="pill-hot">目的 IP：192.168.1.135</span>
        <span>{step >= 3 ? 'IP 不变，MAC 换为 (E2 → R2) ✓' : '按位与掩码，选最长前缀'}</span>
      </div>
      <table className="viz-table">
        <thead>
          <tr>
            <th>目的网络 / 掩码</th>
            <th>掩码长度</th>
            <th>下一跳</th>
            <th>匹配判定</th>
          </tr>
        </thead>
        <tbody>
          {routes.map((r) => (
            <tr key={r.net} className={step >= 2 && r.best ? 'row-ok' : step >= 1 && !r.match ? 'row-dim' : ''}>
              <td><code>{r.net}</code></td>
              <td><b>{r.mask}</b></td>
              <td>{r.hop}</td>
              <td>
                {step === 0
                  ? '待比对'
                  : !r.match
                    ? '✗ 不匹配'
                    : step >= 2 && r.best
                      ? '★ 最长前缀胜出！'
                      : '✓ 命中（前缀较短）'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TcpHandshakeScene({ step, closing = false }: { step: number; closing?: boolean }) {
  const pkts = closing
    ? [
        { dir: 'R', text: '① FIN=1, seq=u', at: 0 },
        { dir: 'L', text: '② ACK=1, seq=v, ack=u+1（进入半关闭）', at: 1 },
        { dir: 'L', text: '③ FIN=1, ACK=1, seq=w, ack=u+1', at: 2 },
        { dir: 'R', text: '④ ACK=1, seq=u+1, ack=w+1', at: 3 },
      ]
    : [
        { dir: 'R', text: '① SYN=1, seq=100（占 1 序号）', at: 1 },
        { dir: 'L', text: '② SYN=1, ACK=1, seq=300, ack=101', at: 2 },
        { dir: 'R', text: '③ ACK=1, seq=101, ack=301（可带数据）', at: 3 },
      ];
  const cState = closing
    ? ['FIN-WAIT-1', 'FIN-WAIT-2', 'FIN-WAIT-2', 'TIME-WAIT(2MSL)'][Math.min(step, 3)]
    : ['CLOSED', 'SYN-SENT', 'SYN-SENT', 'ESTABLISHED ✓'][Math.min(step, 3)];
  const sState = closing
    ? ['ESTABLISHED', 'CLOSE-WAIT', 'LAST-ACK', 'CLOSED ✓'][Math.min(step, 3)]
    : ['LISTEN', 'LISTEN', 'SYN-RCVD', 'ESTABLISHED ✓'][Math.min(step, 3)];

  return (
    <svg className="viz-svg" viewBox="0 0 460 185" role="img" aria-label={closing ? 'TCP 四次挥手' : 'TCP 三次握手'}>
      <defs>
        <marker id="tcp-r" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 z" fill="#2e6a4b" />
        </marker>
        <marker id="tcp-l" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 z" fill="#b8622b" />
        </marker>
      </defs>
      <rect x="14" y="10" width="112" height="40" rx="8" fill="#edf4ee" stroke="#36694e" strokeWidth="1.8" />
      <text x="70" y="27" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#223e30">客户端 Client</text>
      <text x="70" y="42" textAnchor="middle" fontSize="9.5" fill="#4f6d5c">{cState}</text>

      <rect x="334" y="10" width="112" height="40" rx="8" fill="#faf1e6" stroke="#b8622b" strokeWidth="1.8" />
      <text x="390" y="27" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#6d3a15">服务器 Server</text>
      <text x="390" y="42" textAnchor="middle" fontSize="9.5" fill="#8f582c">{sState}</text>

      <line x1="70" y1="50" x2="70" y2="175" stroke="#b9c7ba" strokeWidth="2" />
      <line x1="390" y1="50" x2="390" y2="175" stroke="#d9c3ac" strokeWidth="2" />

      {pkts.map((p, idx) => {
        if (step < p.at) return null;
        const y1 = 68 + idx * 27;
        const y2 = y1 + 14;
        const right = p.dir === 'R';
        return (
          <g key={p.text}>
            <line
              x1={right ? 74 : 386}
              y1={y1}
              x2={right ? 382 : 78}
              y2={y2}
              stroke={right ? '#2e6a4b' : '#b8622b'}
              strokeWidth="2.4"
              markerEnd={right ? 'url(#tcp-r)' : 'url(#tcp-l)'}
            />
            <rect x="128" y={y1 - 8} width="204" height="17" rx="4" fill="#fffdf8" opacity="0.92" />
            <text x="230" y={y1 + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill={right ? '#214d36' : '#8d4518'}>
              {p.text}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function TcpCongestionScene({ step }: { step: number }) {
  // Real (RTT, cwnd) points for classic Wangdao 408 curve
  const allPts: [number, number][] = [
    [0, 1], [1, 2], [2, 4], [3, 8], [4, 16], // step 0: slow start
    [6, 18], [8, 20], [10, 22], [12, 24],     // step 1: congestion avoidance
    [12, 1],                                   // step 2: timeout drop to 1!
    [13, 2], [14, 4], [15, 8], [16, 12], [18, 14], [20, 16], // step 3: slow start to 12 -> CA to 16
    [20, 8], [21, 9], [22, 10], [23, 11],     // step 4: 3-ACK fast recovery to 8 -> linear +1
  ];
  const cut = [5, 9, 10, 16, allPts.length][Math.min(step, 4)];
  const pts = allPts.slice(0, cut);
  const toX = (rtt: number) => 42 + rtt * 17.5;
  const toY = (cwnd: number) => 152 - cwnd * 5.2;
  const poly = pts.map(([r, c]) => `${toX(r)},${toY(c)}`).join(' ');
  const ssthresh = step < 2 ? 16 : step < 4 ? 12 : 8;

  return (
    <svg className="viz-svg" viewBox="0 0 465 182" role="img" aria-label="TCP 拥塞控制 cwnd 折线图">
      {/* Axes */}
      <line x1="42" y1="18" x2="42" y2="152" stroke="#6c7e71" strokeWidth="1.6" />
      <line x1="42" y1="152" x2="452" y2="152" stroke="#6c7e71" strokeWidth="1.6" />
      <text x="42" y="11" textAnchor="middle" fontSize="10" fontWeight="700" fill="#53685a">cwnd</text>
      <text x="415" y="169" fontSize="10" fill="#53685a">轮次 RTT</text>

      {/* ssthresh dashed line */}
      <line x1="42" y1={toY(ssthresh)} x2="448" y2={toY(ssthresh)} stroke="#c6723b" strokeWidth="1.4" strokeDasharray="5 4" />
      <text x="50" y={toY(ssthresh) + 12} fontSize="10" fontWeight="700" fill="#b1541d">当前 ssthresh = {ssthresh}</text>

      {/* Y grid labels */}
      {[8, 16, 24].map((v) => (
        <g key={v}>
          <line x1="38" y1={toY(v)} x2="42" y2={toY(v)} stroke="#6c7e71" />
          <text x="34" y={toY(v) + 3} textAnchor="end" fontSize="9.5" fill="#78867c">{v}</text>
        </g>
      ))}

      {/* cwnd polyline */}
      <polyline points={poly} fill="none" stroke="#2c6348" strokeWidth="2.8" strokeLinejoin="round" />
      {pts.map(([r, c], i) => (
        <circle key={i} cx={toX(r)} cy={toY(c)} r={i === pts.length - 1 ? 4.5 : 2.6} fill={i === pts.length - 1 ? '#c6723b' : '#2c6348'} />
      ))}

      {/* Event annotations */}
      {step >= 2 && <text x={toX(12)} y="22" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#c03e2d">超时! cwnd→1</text>}
      {step >= 4 && <text x={toX(20)} y="58" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1f4d78">3-ACK 快恢复→8</text>}
    </svg>
  );
}

export function DnsTopologyScene({ step }: { step: number }) {
  const nodes = [
    { id: '主机', x: 52, y: 122 },
    { id: '本地 DNS', x: 185, y: 122 },
    { id: '根 DNS', x: 350, y: 34 },
    { id: '.com 顶级域', x: 385, y: 95 },
    { id: '权威 DNS', x: 350, y: 156 },
  ];
  const hops = [
    { a: 0, b: 1, tag: '①递归查询', at: 0 },
    { a: 1, b: 2, tag: '②③迭代查根', at: 1 },
    { a: 1, b: 3, tag: '④⑤查.com', at: 2 },
    { a: 1, b: 4, tag: '⑥⑦拿IP', at: 3 },
  ];
  return (
    <svg className="viz-svg" viewBox="0 0 460 185" role="img" aria-label="DNS 递归与迭代查询拓扑">
      {hops.map((h, i) => {
        const show = step >= h.at;
        const hot = step === h.at;
        const mx = (nodes[h.a].x + nodes[h.b].x) / 2;
        const my = (nodes[h.a].y + nodes[h.b].y) / 2;
        return show ? (
          <g key={i}>
            <line
              x1={nodes[h.a].x}
              y1={nodes[h.a].y}
              x2={nodes[h.b].x}
              y2={nodes[h.b].y}
              stroke={hot ? '#c6723b' : '#4a7a5f'}
              strokeWidth={hot ? 2.8 : 2}
              strokeDasharray={h.a === 1 ? '5 3' : undefined}
            />
            <rect x={mx - 34} y={my - 9} width="68" height="16" rx="4" fill="#fffdf8" />
            <text x={mx} y={my + 3} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={hot ? '#a44a16' : '#355c47'}>
              {h.tag}
            </text>
          </g>
        ) : null;
      })}
      {nodes.map((n, i) => {
        const active = (step === 0 && i <= 1) || (step === 1 && (i === 1 || i === 2)) || (step === 2 && (i === 1 || i === 3)) || (step === 3 && (i === 0 || i === 1 || i === 4));
        return (
          <g key={n.id}>
            <rect x={n.x - 42} y={n.y - 16} width="84" height="32" rx="8" fill={active ? '#fbe5d1' : '#fffdf8'} stroke={active ? '#c6723b' : '#6c8776'} strokeWidth={active ? 2.4 : 1.6} />
            <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#23372d">{n.id}</text>
          </g>
        );
      })}
      <text x="16" y="176" fontSize="9.5" fill="#6f7e74">实线 = 递归查询（主机→本地DNS） · 虚线 = 迭代查询（本地DNS→根/顶级/权威）</text>
    </svg>
  );
}
