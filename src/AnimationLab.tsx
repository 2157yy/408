import { useEffect, useMemo, useState } from 'react';
import { LAB_DEMOS, type AnimationKind, type LabDemo, type SubjectKey408 } from './four08/animationData';
import {
  AvlScene,
  CacheScene,
  CpuBusScene,
  CriticalPathScene,
  DijkstraScene,
  DmaScene,
  HeapScene,
  Ieee754Scene,
  InsertionSortScene,
  InterruptScene,
  KmpScene,
  PipelineScene,
  QuickSortScene,
  TopologicalScene,
} from './four08/ScenesDsCo';
import {
  BankerScene,
  ClockScene,
  CsmaScene,
  DnsTopologyScene,
  GbnScene,
  LruScene,
  PagingTlbScene,
  ProcessStateScene,
  PvSemaphoreScene,
  RoutingScene,
  SrScene,
  TcpCongestionScene,
  TcpHandshakeScene,
} from './four08/ScenesOsCn';

type FilterKey = 'all' | SubjectKey408;

const SUBJECT_FILTERS: { key: FilterKey; label: string; count: number }[] = [
  { key: 'all', label: '全部专题', count: LAB_DEMOS.length },
  { key: 'ds', label: '数据结构', count: LAB_DEMOS.filter((d) => d.subjectKey === 'ds').length },
  { key: 'co', label: '组成原理', count: LAB_DEMOS.filter((d) => d.subjectKey === 'co').length },
  { key: 'os', label: '操作系统', count: LAB_DEMOS.filter((d) => d.subjectKey === 'os').length },
  { key: 'cn', label: '计算机网络', count: LAB_DEMOS.filter((d) => d.subjectKey === 'cn').length },
];

const SPEEDS = [
  { label: '慢速', ms: 3200 },
  { label: '标准', ms: 2200 },
  { label: '快速', ms: 1300 },
];

function renderScene(id: AnimationKind, step: number) {
  switch (id) {
    case 'dijkstra':
      return <DijkstraScene step={step} />;
    case 'topological':
      return <TopologicalScene step={step} />;
    case 'critical':
      return <CriticalPathScene step={step} />;
    case 'insertion':
      return <InsertionSortScene step={step} />;
    case 'heap':
      return <HeapScene step={step} />;
    case 'quicksort':
      return <QuickSortScene step={step} />;
    case 'kmp':
      return <KmpScene step={step} />;
    case 'avl':
      return <AvlScene step={step} />;
    case 'cpu':
      return <CpuBusScene step={step} />;
    case 'interrupt':
      return <InterruptScene step={step} />;
    case 'cache':
      return <CacheScene step={step} />;
    case 'pipeline':
      return <PipelineScene step={step} />;
    case 'ieee754':
      return <Ieee754Scene step={step} />;
    case 'dma':
      return <DmaScene step={step} />;
    case 'process':
      return <ProcessStateScene step={step} />;
    case 'pv':
      return <PvSemaphoreScene step={step} />;
    case 'lru':
      return <LruScene step={step} />;
    case 'clock':
      return <ClockScene step={step} />;
    case 'paging':
      return <PagingTlbScene step={step} />;
    case 'banker':
      return <BankerScene step={step} />;
    case 'csma':
      return <CsmaScene step={step} />;
    case 'gbn':
      return <GbnScene step={step} />;
    case 'sr':
      return <SrScene step={step} />;
    case 'routing':
      return <RoutingScene step={step} />;
    case 'tcp':
      return <TcpHandshakeScene step={step} />;
    case 'tcp-close':
      return <TcpHandshakeScene step={step} closing />;
    case 'tcp-congestion':
      return <TcpCongestionScene step={step} />;
    case 'dns':
      return <DnsTopologyScene step={step} />;
  }
}

export interface AnimationLabProps {
  initialDemo?: string;
  onPracticeTopic?: (subjectLabel: string, chapter: number, keyword: string) => void;
}

export function AnimationLab({ initialDemo = 'dijkstra', onPracticeTopic }: AnimationLabProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selected, setSelected] = useState<AnimationKind>(() => {
    const found = LAB_DEMOS.find((d) => d.id === initialDemo);
    return found ? found.id : 'dijkstra';
  });
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(1);

  useEffect(() => {
    const found = LAB_DEMOS.find((d) => d.id === initialDemo);
    if (found) {
      setSelected(found.id);
      setStep(0);
      setPlaying(false);
      setFilter((prev) => (prev === 'all' || prev === found.subjectKey ? prev : 'all'));
    }
  }, [initialDemo]);

  const visibleDemos = useMemo(() => {
    if (filter === 'all') return LAB_DEMOS;
    return LAB_DEMOS.filter((d) => d.subjectKey === filter);
  }, [filter]);

  const demo: LabDemo = useMemo(
    () => LAB_DEMOS.find((d) => d.id === selected) || LAB_DEMOS[0],
    [selected]
  );

  const maxStep = demo.steps.length - 1;
  const stage = Math.min(step, maxStep);
  const currentStep = demo.steps[stage];

  // Auto-play timer
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setStep((s) => {
        if (s >= maxStep) {
          setPlaying(false);
          return maxStep;
        }
        return s + 1;
      });
    }, SPEEDS[speedIdx].ms);
    return () => window.clearInterval(timer);
  }, [playing, speedIdx, maxStep]);

  // Keyboard shortcuts (Left/Right to step, Space to play/pause)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        setStep((s) => Math.min(maxStep, s + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        setStep((s) => Math.max(0, s - 1));
      } else if (e.key === ' ' && tag !== 'BUTTON') {
        e.preventDefault();
        setPlaying((p) => {
          if (!p && step >= maxStep) setStep(0);
          return !p;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [maxStep, step]);

  const selectDemo = (id: AnimationKind) => {
    setSelected(id);
    setStep(0);
    setPlaying(false);
  };

  const handleTogglePlay = () => {
    if (!playing && stage >= maxStep) {
      setStep(0);
      setPlaying(true);
    } else {
      setPlaying((p) => !p);
    }
  };

  return (
    <main className="lab-view" id="animation-lab">
      <div className="lab-intro">
        <div>
          <span className="section-kicker">
            ANIMATION LAB · 28 INTERACTIVE 408 LESSONS · GROUNDED IN 2027 WANGDAO BOOK/
          </span>
          <h1>408 核心重难点交互动画实验室（28 讲）</h1>
          <p>
            基于 <code>book/</code> 四本 2027 王道教材全面重做原有 18 讲，并新增 KMP、AVL 旋转、快速排序划分、
            2路组相联 Cache、五段流水线冒险、IEEE 754、DMA、二级页表+TLB、银行家算法与 TCP 拥塞曲线 10 大硬核难点。
          </p>
        </div>
        <span className="lab-orbit" aria-hidden="true">✳</span>
      </div>

      {/* 4-Subject Filter Pills */}
      <div className="lab-filter-bar" role="tablist" aria-label="按408科目筛选动画">
        {SUBJECT_FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={filter === item.key}
            className={`lab-filter-pill ${filter === item.key ? 'active' : ''}`}
            onClick={() => {
              setFilter(item.key);
              if (item.key !== 'all' && demo.subjectKey !== item.key) {
                const first = LAB_DEMOS.find((d) => d.subjectKey === item.key);
                if (first) selectDemo(first.id);
              }
            }}
          >
            <span>{item.label}</span>
            <em>{item.count}</em>
          </button>
        ))}
      </div>

      <div className="lab-layout lab-layout-v2">
        <nav className="lab-menu lab-menu-v2" aria-label="28 讲动画知识点目录">
          {visibleDemos.map((item) => {
            const globalIdx = LAB_DEMOS.findIndex((d) => d.id === item.id) + 1;
            return (
              <button
                key={item.id}
                type="button"
                className={item.id === demo.id ? 'active' : ''}
                onClick={() => selectDemo(item.id)}
              >
                <span className="lab-num">{String(globalIdx).padStart(2, '0')}</span>
                <b className="lab-item-title">
                  {item.shortTitle}
                  {item.isNew && <i className="lab-new-tag">NEW</i>}
                </b>
                <small>
                  {item.subjectLabel} · 第{item.chapter}章
                </small>
              </button>
            );
          })}
        </nav>

        <section className="lab-card lab-card-v2">
          <div className="lab-card-head">
            <div>
              <div className="lab-meta-badges">
                <span className={`lab-subj-tag subj-${demo.subjectKey}`}>
                  {demo.subjectLabel} · 第 {demo.chapter} 章
                </span>
                <span className="lab-book-pill">📖 {demo.bookRef}</span>
                {demo.isNew && <span className="lab-new-pill">新增难点</span>}
              </div>
              <h2>{demo.title}</h2>
              <p>{demo.intro}</p>
            </div>
            <span className="lab-step-badge">
              {String(stage + 1).padStart(2, '0')} <i>/</i> {String(demo.steps.length).padStart(2, '0')}
            </span>
          </div>

          {/* Interactive SVG / Table / Curve Stage */}
          <div className="demo-stage demo-stage-v2">{renderScene(demo.id, stage)}</div>

          {/* Step Scrubber Pills */}
          <div className="lab-step-dots" role="tablist" aria-label="步骤切换">
            {demo.steps.map((s, idx) => (
              <button
                key={`${demo.id}-step-${idx}`}
                type="button"
                className={`lab-step-dot ${idx === stage ? 'active' : idx < stage ? 'passed' : ''}`}
                onClick={() => {
                  setPlaying(false);
                  setStep(idx);
                }}
                title={s.title}
              >
                <span>{String(idx + 1).padStart(2, '0')}</span>
              </button>
            ))}
          </div>

          {/* Current Formula / Register / Array State Ribbon */}
          {currentStep.formula && (
            <div className="lab-formula-bar">
              <span>状态公式</span>
              <code>{currentStep.formula}</code>
            </div>
          )}

          {/* Step Explainer */}
          <div className="step-explainer">
            <span className="step-number">{String(stage + 1).padStart(2, '0')}</span>
            <div>
              <span>这一步的核心变化</span>
              <h3>{currentStep.title}</h3>
              <p>{currentStep.text}</p>
            </div>
          </div>

          <div className="lab-progress">
            <span style={{ width: `${((stage + 1) / demo.steps.length) * 100}%` }} />
          </div>

          {/* Playback Controls */}
          <div className="lab-controls lab-controls-v2">
            <div className="lab-ctrl-left">
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStep(0);
                }}
                className="reset-demo"
              >
                ↺ <span>重头演示</span>
              </button>
              <button
                type="button"
                className={`lab-play-btn ${playing ? 'playing' : ''}`}
                onClick={handleTogglePlay}
              >
                {playing ? '⏸ 暂停' : stage >= maxStep ? '↻ 重新播放' : '▶ 自动播放'}
              </button>
              <button
                type="button"
                className="lab-speed-btn"
                onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
                title="切换自动播放速度"
              >
                速度：{SPEEDS[speedIdx].label}
              </button>
            </div>

            <div className="lab-ctrl-right">
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStep((s) => Math.max(0, s - 1));
                }}
                disabled={stage === 0}
              >
                ← 上一步
              </button>
              <button
                type="button"
                className="next-demo"
                onClick={() => {
                  setPlaying(false);
                  setStep((s) => Math.min(maxStep, s + 1));
                }}
                disabled={stage >= maxStep}
              >
                下一步 <span>→</span>
              </button>
            </div>
          </div>

          {/* Exam Tip + Jump to Matching 408 Cards */}
          <div className="lab-exam-bar">
            <div className="lab-exam-copy">
              <b>408 命题要点</b>
              <p>{demo.examTip}</p>
            </div>
            {onPracticeTopic && (
              <button
                type="button"
                className="lab-practice-btn"
                onClick={() => onPracticeTopic(demo.subjectLabel, demo.chapter, demo.practiceKeyword)}
              >
                去刷本考点真题 →
              </button>
            )}
          </div>
        </section>
      </div>

      <footer className="page-footer">
        <span>动画推演严格对照 book/ 四本 2027 王道教材页码 · 支持键盘 ← / → 切步与空格键播放</span>
        <span>具体真题边界条件请结合原题干与对应教材原图核对</span>
      </footer>
    </main>
  );
}
