interface ComingSoonSubjectProps {
  subject: 'politics' | 'math';
  onGoSubject: (target: '408' | 'english') => void;
}

const SUBJECT_CONFIG = {
  politics: {
    code: '101 · POLITICS',
    badge: '即将上线 · 内容筹备中',
    title: '考研政治复习舱',
    subtitle: '已预留统一学习架构与云端同步通道，后续将分模块补充选择题刷题卡、考点思维导图与主观题背诵模板。',
    accent: '#9b352c',
    modules: [
      { name: '马克思主义基本原理', desc: '唯物论、辩证法、认识论与政治经济学高频概念辨析与真题卡片' },
      { name: '毛中特与新时代思想', desc: '核心会议精神、时间轴脉络、关键词精准定位与帽题专项' },
      { name: '中国近现代史纲要', desc: '重大历史转折、会议对比表与土地政策演变时间线' },
      { name: '思想道德与法治', desc: '法治思维、道德观与高频单多选陷阱题精练' },
      { name: '时政热点与冲刺背诵', desc: '年度时政清单、肖四/肖八分析题模板交互式默写' },
    ],
  },
  math: {
    code: '301 / 302 · MATHEMATICS',
    badge: '即将上线 · 内容筹备中',
    title: '考研数学复习舱',
    subtitle: '已预留统一学习架构与云端同步通道，后续将陆续补充公式速查卡、历年真题题型归类与错题复盘日志。',
    accent: '#284a6e',
    modules: [
      { name: '高等数学（微积分）', desc: '极限、中值定理、多元微分、重积分与曲线曲面积分常考题型库' },
      { name: '线性代数', desc: '矩阵初等变换、向量相关性、特征值与二次型化简核心套路' },
      { name: '概率论与数理统计', desc: '常见分布、数字特征、大数定律与参数估计解题模板（数一/数三）' },
      { name: '核心公式与二级结论卡', desc: '泰勒展开、积分公式与等价无穷小交互式翻卡自测' },
      { name: '真题套卷与错题诊断', desc: '按年份/考点刷题，自动记录薄弱题型并跨设备云端同步' },
    ],
  },
};

export function ComingSoonSubject({ subject, onGoSubject }: ComingSoonSubjectProps) {
  const cfg = SUBJECT_CONFIG[subject];
  return (
    <main className="coming-soon-view">
      <div className="coming-soon-card">
        <div className="coming-soon-top">
          <span className="coming-soon-code" style={{ color: cfg.accent }}>{cfg.code}</span>
          <span className="coming-soon-badge">{cfg.badge}</span>
        </div>
        <h1>{cfg.title}</h1>
        <p className="coming-soon-sub">{cfg.subtitle}</p>

        <div className="coming-soon-grid">
          {cfg.modules.map((m, i) => (
            <div key={m.name} className="coming-soon-module">
              <span className="module-index">{String(i + 1).padStart(2, '0')}</span>
              <div>
                <h3>{m.name}</h3>
                <p>{m.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="coming-soon-actions">
          <button type="button" className="coming-btn primary" onClick={() => onGoSubject('408')}>
            先刷 408 专业课 (200题)
          </button>
          <button type="button" className="coming-btn" onClick={() => onGoSubject('english')}>
            去考研英语（二）十年真题书架
          </button>
        </div>
      </div>
    </main>
  );
}
