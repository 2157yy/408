import { InteractiveMindMap } from '../components/InteractiveMindMap';
import { LINEAR_ALGEBRA_MINDMAP } from '../data/mindmaps';

export function MathStudio() {
  return (
    <div className="app-shell">
      <header className="masthead compact-masthead">
        <div className="hero-copy">
          <div className="eyebrow">2027 KAOYAN MATHEMATICS · 线性代数全景思维导图（已上线）</div>
          <h1>考研数学冲刺工作台</h1>
          <p>
            已基于你《研计划》中的《线性代数》导图联网补全全部六章核心框架（保留你的第四章齐次/非齐次求解原笔记，补齐公共解/同解以及行列式、矩阵、向量、特征值、二次型）；高数与概率模块可随时继续扩充。
          </p>
        </div>
        <div className="hero-stats">
          <span><b>6</b> 章线性代数全覆盖</span>
          <i>·</i>
          <span><b>支持</b> 逐节点打卡背诵</span>
        </div>
      </header>

      <main className="pol-view" style={{ marginTop: '18px' }}>
        <InteractiveMindMap doc={LINEAR_ALGEBRA_MINDMAP} />
      </main>
    </div>
  );
}
