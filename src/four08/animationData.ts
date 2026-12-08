export type SubjectKey408 = 'ds' | 'co' | 'os' | 'cn';

export type AnimationKind =
  | 'dijkstra'
  | 'topological'
  | 'critical'
  | 'insertion'
  | 'heap'
  | 'quicksort'
  | 'kmp'
  | 'avl'
  | 'cpu'
  | 'interrupt'
  | 'cache'
  | 'pipeline'
  | 'ieee754'
  | 'dma'
  | 'process'
  | 'pv'
  | 'lru'
  | 'clock'
  | 'paging'
  | 'banker'
  | 'csma'
  | 'gbn'
  | 'sr'
  | 'routing'
  | 'tcp'
  | 'tcp-close'
  | 'tcp-congestion'
  | 'dns';

export interface LabStep {
  title: string;
  text: string;
  formula?: string;
}

export interface LabDemo {
  id: AnimationKind;
  title: string;
  shortTitle: string;
  subjectKey: SubjectKey408;
  subjectLabel: string;
  chapter: number;
  bookRef: string;
  isNew?: boolean;
  intro: string;
  examTip: string;
  practiceKeyword: string;
  steps: LabStep[];
}

export const LAB_DEMOS: LabDemo[] = [
  // ==================== 数据结构 (8 讲) ====================
  {
    id: 'dijkstra',
    title: 'Dijkstra 单源最短路：dist[] 与松弛表动态推演',
    shortTitle: 'Dijkstra 最短路',
    subjectKey: 'ds',
    subjectLabel: '数据结构',
    chapter: 6,
    bookRef: '《2027数据结构》6.4.2 最短路径 · PDF P.241',
    intro: '每次从未确定集合中选出 dist 最小的顶点加入已确定集 S，再用它的所有出边尝试松弛邻接点。',
    examTip: '408 必考：每轮固定 1 个顶点且其最短距离不再改变；不支持负权边，邻接矩阵时间复杂度 O(|V|²)。',
    practiceKeyword: 'Dijkstra',
    steps: [
      {
        title: '初始化起点 V0',
        text: '将起点 V0 标为已确定（final[0]=T），直接邻接点距离写入 dist[]：V0→V1=10，V0→V4=5，其余不可达记为 ∞。',
        formula: 'dist = [0, 10, ∞, ∞, 5] · S = {V0}',
      },
      {
        title: '第 1 轮：选最近点 V4 (dist=5) 并松弛',
        text: '未确定点中 V4 最小（5 < 10），确定 V4。经 V4 松弛：V4→V1 为 5+3=8 < 10（更新!）；V4→V2 为 5+9=14 < ∞；V4→V3 为 5+2=7 < ∞。',
        formula: 'dist[V1]: 10→8 (经V4), dist[V3]: ∞→7 (经V4)',
      },
      {
        title: '第 2 轮：选最近点 V3 (dist=7) 并松弛',
        text: '未确定点 {V1:8, V2:14, V3:7} 中 V3 最小，确定 V3。经 V3 松弛：V3→V2 为 7+6=13 < 14（更新!）。',
        formula: 'dist[V2]: 14→13 (经V3) · S = {V0, V4, V3}',
      },
      {
        title: '第 3 轮：选最近点 V1 (dist=8) 并松弛',
        text: '未确定点 {V1:8, V2:13} 中 V1 最小，确定 V1。经 V1 松弛：V1→V2 为 8+1=9 < 13（再次刷新最短路!）。',
        formula: 'dist[V2]: 13→9 (经V1) · 绕路 V0→V4→V1→V2 更短',
      },
      {
        title: '第 4 轮：确定 V2 (dist=9)，全部收敛',
        text: '所有顶点均已确定。沿 path[] 逆推即可还原任意点最短路径，如 V0→V2 完整路径为 V0→V4→V1→V2（总权 9）。',
        formula: '最终最短距离：V0:0, V1:8, V2:9, V3:7, V4:5',
      },
    ],
  },
  {
    id: 'topological',
    title: '拓扑排序（Kahn 队列法）：入度归零与判环',
    shortTitle: '拓扑排序',
    subjectKey: 'ds',
    subjectLabel: '数据结构',
    chapter: 6,
    bookRef: '《2027数据结构》6.4.4 拓扑排序 · PDF P.245',
    intro: '统计每个顶点的入度 inDegree[]，每轮弹出一个入度为 0 的顶点并删除其所有出边，更新后继入度。',
    examTip: '408 高频：若某时刻同时有多个入度为 0 的顶点，拓扑序列不唯一；若最终输出顶点数 < |V|，说明图中有环！',
    practiceKeyword: '拓扑',
    steps: [
      {
        title: '统计初始入度，入度为 0 者入栈',
        text: '扫描全部边得到初始入度：A:0, B:1, C:1, D:2, E:2。只有 A 入度为 0，先将 A 压入零入度栈。',
        formula: 'inDegree = [A:0, B:1, C:1, D:2, E:2] · 栈 = [A]',
      },
      {
        title: '输出 A，删去 A→B、A→C',
        text: '弹出 A 加入拓扑序列，将其邻接点 B、C 入度各减 1。此时 B 和 C 入度同时变为 0，依次入栈（因此拓扑序不唯一！）。',
        formula: '输出: [A] · B:1→0, C:1→0 · 栈 = [B, C]',
      },
      {
        title: '输出 B，删去 B→D',
        text: '弹出 B 加入输出序列，D 入度由 2 减为 1（仍未归零，暂不入栈）。',
        formula: '输出: [A, B] · D:2→1 · 栈 = [C]',
      },
      {
        title: '输出 C，删去 C→D、C→E',
        text: '弹出 C 加入输出序列，D 入度 1→0（入栈!），E 入度 2→1。',
        formula: '输出: [A, B, C] · D:1→0, E:2→1 · 栈 = [D]',
      },
      {
        title: '输出 D 解锁 E，输出 E 完成排序',
        text: '弹出 D 使 E 入度 1→0 入栈，随后弹出 E。共输出 5 个顶点等于 |V|，确认该图为无环 DAG。',
        formula: '完整拓扑序：[A, B, C, D, E]（count = 5 = |V|）',
      },
    ],
  },
  {
    id: 'critical',
    title: 'AOE 关键路径：ve 前推、vl 后推与余量计算',
    shortTitle: '关键路径',
    subjectKey: 'ds',
    subjectLabel: '数据结构',
    chapter: 6,
    bookRef: '《2027数据结构》6.4.5 关键路径 · PDF P.247',
    intro: '边表示活动（权值为工期），顶点表示事件。先沿拓扑序前推 ve，再沿逆拓扑序倒推 vl，余量 d=l−e=0 即关键活动。',
    examTip: '408 必考坑点：若存在多条并行关键路径，只缩短其中一条上的独有活动无法缩短总工期，必须缩短公共关键活动！',
    practiceKeyword: '关键路径',
    steps: [
      {
        title: '前推事件最早发生时间 ve（取最大值）',
        text: '源点 ve[V1]=0；V2=3，V3=2；V4 需同时等 V2→V4(3+2=5) 与 V3→V4(2+4=6) 都完工，故取 max(5,6)=6；汇点 V5=max(6+3, 2+5)=9。',
        formula: 've = [V1:0, V2:3, V3:2, V4:6, V5:9] · 总工期 = 9',
      },
      {
        title: '后推事件最迟发生时间 vl（取最小值）',
        text: '令 vl[V5]=ve[V5]=9；逆推 vl[V4]=9−3=6；vl[V2]=6−2=4；vl[V3]=min(6−4, 9−5)=2；vl[V1]=min(4−3, 2−2)=0。',
        formula: 'vl = [V1:0, V2:4, V3:2, V4:6, V5:9]',
      },
      {
        title: '计算每条活动的 e、l 与时间余量 d = l − e',
        text: 'a1(V1→V2,3): e=0, l=4−3=1, d=1；a2(V1→V3,2): e=0, l=2−2=0, d=0★；a4(V3→V4,4): e=2, l=6−4=2, d=0★；a6(V4→V5,3): e=6, l=9−3=6, d=0★。',
        formula: 'e(i) = ve[起点] · l(i) = vl[终点] − 权值 · d = l − e',
      },
      {
        title: '锁定全部关键活动，连成关键路径',
        text: '余量 d=0 的活动没有任何拖延空间：V1 → V3 → V4 → V5（总工期 2+4+3=9）。非关键活动如 a1 有 1 天缓冲余量。',
        formula: '关键路径：V1 —(2)→ V3 —(4)→ V4 —(3)→ V5',
      },
    ],
  },
  {
    id: 'insertion',
    title: '直接插入排序：有序区扩张与元素右移过程',
    shortTitle: '直接插入排序',
    subjectKey: 'ds',
    subjectLabel: '数据结构',
    chapter: 8,
    bookRef: '《2027数据结构》8.2.1 直接插入排序 · PDF P.348',
    intro: '每趟将无序区首元素暂存到 temp，从有序区末尾向左逐一比较，比 temp 大的元素依次右移一格，腾出空位插入。',
    examTip: '408 考点：稳定排序；基本有序时最好时间复杂度 O(n)；每趟结束前 i 个元素局部有序，但不能确定任何元素的最终位置！',
    practiceKeyword: '排序',
    steps: [
      {
        title: '初始状态：[49] 作为有序区',
        text: '第 0 个元素 49 天然有序，后续 [38, 65, 97, 76, 13] 为待插入的无序区。',
        formula: '有序区 [49] | 无序区 [38, 65, 97, 76, 13]',
      },
      {
        title: '第 1 趟：取出 temp = 38 插入',
        text: '38 < 49，将 49 右移到下标 1，空出下标 0 放入 38。有序区扩为 [38, 49]。',
        formula: 'temp=38 · 49 右移 · 结果 [38, 49 | 65, 97, 76, 13]',
      },
      {
        title: '第 2–3 趟：65 与 97 均大于有序区尾',
        text: '65 ≥ 49、97 ≥ 65，每次仅比较 1 次无需移动！这正是插入排序在基本有序时达到 O(n) 的原因。',
        formula: '比较 1 次即停 · 结果 [38, 49, 65, 97 | 76, 13]',
      },
      {
        title: '第 4 趟：取出 temp = 76 向左插空',
        text: '76 < 97（97 右移），76 ≥ 65（停止），将 76 放入下标 3。',
        formula: 'temp=76 · 97 右移 · 结果 [38, 49, 65, 76, 97 | 13]',
      },
      {
        title: '第 5 趟：最小元 temp = 13 触发全员右移',
        text: '13 依次小于 97、76、65、49、38，全部右移一格后 13 落位下标 0，排序完成！',
        formula: '最终有序：[13, 38, 49, 65, 76, 97]',
      },
    ],
  },
  {
    id: 'heap',
    title: '大根堆建堆与下坠调整：树形 + 数组双视图联动',
    shortTitle: '大根堆调整',
    subjectKey: 'ds',
    subjectLabel: '数据结构',
    chapter: 8,
    bookRef: '《2027数据结构》8.4.2 堆排序 · PDF P.366',
    intro: '完全二叉树按层存入数组 A[1..n]，左孩子 2i、右孩子 2i+1。建堆从最后一个非叶结点 ⌊n/2⌋ 向前逐一向下筛选（Heapify）。',
    examTip: '408 必考：自底向上建堆时间复杂度为 O(n) 而非 O(n log n)；堆排序不稳定，每趟确定 1 个最大元素到末尾，适合 Top-k！',
    practiceKeyword: '堆',
    steps: [
      {
        title: '初始完全二叉树（下标 1..6）',
        text: '初始数组 A[1..6] = [18, 45, 32, 70, 20, 60]。最后一个非叶结点为 ⌊6/2⌋ = 3（值 32）。',
        formula: '父结点 i 的孩子：左 2i，右 2i+1 · 起始 i = 3',
      },
      {
        title: '调整 i = 3：比较 32 与左孩子 60',
        text: '结点 3 (32) 只有左孩子结点 6 (60)，60 > 32，两者交换！数组同步变为 [18, 45, 60, 70, 20, 32]。',
        formula: 'swap(A[3], A[6]) · 32 ↔ 60',
      },
      {
        title: '调整 i = 2：比较 45 与孩子 70、20',
        text: '结点 2 (45) 的较大孩子是左孩子结点 4 (70)，70 > 45，交换后子树满足大根堆。',
        formula: 'swap(A[2], A[4]) · 45 ↔ 70',
      },
      {
        title: '调整 i = 1：18 沿较大孩子连续下坠',
        text: '根结点 1 (18) 的较大孩子为结点 2 (70)，交换 18↔70；18 下沉到位置 2 后再与较大孩子结点 4 (45) 交换，建堆完成！',
        formula: '18 ↔ 70，再 18 ↔ 45 · 建堆完成：[70, 45, 60, 18, 20, 32]',
      },
      {
        title: '输出堆顶 70 并重新筛选堆顶',
        text: '交换堆顶 70 与堆尾 32（70 归位到有序区 A[6]），32 沿较大孩子 60 下沉，新堆顶 60 浮出！',
        formula: '有序区 [..., 70] · 新大根堆 [60, 45, 32, 18, 20]',
      },
    ],
  },
  {
    id: 'quicksort',
    title: '快速排序 Partition：双指针挖坑填坑与枢轴归位',
    shortTitle: '快速排序划分',
    subjectKey: 'ds',
    subjectLabel: '数据结构',
    chapter: 8,
    bookRef: '《2027数据结构》8.3.2 快速排序 · PDF P.356',
    isNew: true,
    intro: '取左端 A[0] 为枢轴 pivot 留出第一个“坑”，交替移动 high（找小填左坑）与 low（找大填右坑），相遇处即枢轴最终位置。',
    examTip: '408 必考：快排每趟至少确定 1 个枢轴的最终位置（左小右大）；最好/平均 O(n log n)，初始有序时退化为 O(n²)，不稳定！',
    practiceKeyword: '快速排序',
    steps: [
      {
        title: '选定枢轴 pivot = 49，A[0] 成为空坑',
        text: '初始序列 [49, 38, 65, 97, 76, 13, 27]。暂存 pivot=49，low=0 指向空坑，high=6 指向末尾 27。',
        formula: 'pivot = 49 · low = 0 (坑) · high = 6',
      },
      {
        title: 'high 左移找 < 49：27 填入左坑 A[0]',
        text: 'A[6]=27 < 49，立即把 27 填入 A[low]=A[0]，此时 A[6] 变成新的空坑！',
        formula: 'A[0] ← 27 · 新坑在 high = 6',
      },
      {
        title: 'low 右移找 > 49：65 填入右坑 A[6]',
        text: 'low 跳过 27、38，在下标 2 遇到 65 > 49，将 65 填入 A[6]，下标 2 变成空坑。',
        formula: 'A[6] ← 65 · 新坑在 low = 2',
      },
      {
        title: 'high 左移找到 13 填 A[2]，low 找 97 填 A[5]',
        text: 'high 移到下标 5 找到 13 < 49 填入 A[2]；随后 low 移到下标 3 找到 97 > 49 填入 A[5]，下标 3 为坑。',
        formula: 'A[2] ← 13, A[5] ← 97 · 坑在 low = 3',
      },
      {
        title: 'low == high == 3 相遇：pivot = 49 最终归位！',
        text: 'high 跳过 76 后与 low 在下标 3 相遇，填入 pivot=49。左侧 [27, 38, 13] 全 < 49，右侧 [76, 97, 65] 全 > 49！',
        formula: '一趟划分完成：[27, 38, 13] [49] [76, 97, 65]',
      },
    ],
  },
  {
    id: 'kmp',
    title: 'KMP 模式匹配：主串 i 不回溯与 next[] 失配跳转',
    shortTitle: 'KMP 算法',
    subjectKey: 'ds',
    subjectLabel: '数据结构',
    chapter: 4,
    bookRef: '《2027数据结构》4.2.2 KMP 算法 · PDF P.124',
    isNew: true,
    intro: '利用已匹配前缀的最长相等前后缀信息（next 数组），失配时主串指针 i 绝不回退，只让模式串指针 j 跳到 next[j]。',
    examTip: '408 必考手算：王道串下标从 1 开始，next[1]=0, next[2]=1；求 nextval 时若 T[j]==T[next[j]] 须顺着 next 链继续继承！',
    practiceKeyword: 'KMP',
    steps: [
      {
        title: '预处理模式串 "ababc" 的 next[] 表',
        text: '下标从 1 开始：j=1→0，j=2→1，j=3("ab")→1，j=4("aba"最长前后缀"a")→2，j=5("abab"最长前后缀"ab")→3。',
        formula: 'T = a b a b c · next = [0, 1, 1, 2, 3]',
      },
      {
        title: '前 4 字符全部匹配，在 j=5 处失配',
        text: '主串 S="ababaababc"，i=1..4 与 j=1..4 连续匹配 ("abab")；到 i=5(\'a\') vs j=5(\'c\') 发生失配！',
        formula: 'S[5]=\'a\' ≠ T[5]=\'c\' · 查表 next[5] = 3',
      },
      {
        title: '主串 i=5 保持不动，模式串 j 跳回 next[5]=3',
        text: '直接复用已匹配的后缀 "ab" 对齐前缀 "ab"，比较 S[5](\'a\') 与 T[3](\'a\') —— 命中！省去暴力回溯。',
        formula: 'i 仍为 5，j: 5 → 3 · S[5]==T[3]==\'a\' 匹配!',
      },
      {
        title: '继续推进：S[6](\'a\') vs T[4](\'b\') 失配再跳',
        text: 'i=6 与 j=4 失配，查 next[4]=2；S[6](\'a\')≠T[2](\'b\') 再跳 next[2]=1，命中 S[6]==T[1]==\'a\'！',
        formula: 'j: 4 → 2 → 1 · i 始终单调前进不回退',
      },
      {
        title: 'i=6..10 与 j=1..5 连续命中，匹配成功！',
        text: '总时间复杂度严格控制在 O(n+m)，彻底消除暴力匹配的 O(n·m) 最坏退化。',
        formula: '匹配起始位置 = i − m + 1 = 6 · O(n+m)',
      },
    ],
  },
  {
    id: 'avl',
    title: 'AVL 平衡二叉树旋转：LL 右单旋与 LR 先左后右双旋',
    shortTitle: 'AVL 平衡旋转',
    subjectKey: 'ds',
    subjectLabel: '数据结构',
    chapter: 7,
    bookRef: '《2027数据结构》7.3.2 平衡二叉树 · PDF P.295',
    isNew: true,
    intro: '插入新结点后从插入点向上回溯，找到第一个 |平衡因子 BF| = 2 的“最小不平衡子树”，按插入方向执行 LL/RR/LR/RL 旋转。',
    examTip: '408 核心口诀：LL 右单旋、RR 左单旋；LR 先对左孩子左旋再对根右旋（把“孙子”提拔为新根），旋转前后中序序列严格不变！',
    practiceKeyword: 'BST',
    steps: [
      {
        title: '【LL 型失衡】插入 10 后根结点 30 的 BF = +2',
        text: '在 30→20 的左子树再插入 10，导致 30 左高 2、右高 0（BF=+2），属于“左孩子的左子树过高”（LL 型）。',
        formula: 'BF(30)=+2, BF(20)=+1 → 触发 LL 右单旋',
      },
      {
        title: '【LL 右单旋】20 上提为新根，30 右下沉',
        text: '将 20 顺时针右旋升为根，30 变为 20 的右孩子（若 20 原有右子树则挂作 30 的左子树）。全部 BF 归 0！',
        formula: '中序仍为 [10, 20, 30] · 全部 BF = 0',
      },
      {
        title: '【LR 型失衡】插入 25 到 30→20 的右子树',
        text: '假设初始为 30→左20，新插入 25 作为 20 的右孩子：BF(30)=+2、BF(20)=−1，符号相反，属于 LR 型折线失衡！',
        formula: 'BF(30)=+2, BF(20)=−1 → 须执行 LR 双旋',
      },
      {
        title: '【LR 第 1 步】对左孩子 20 左旋，掰直成 LL 形态',
        text: '先对子树 (20, 25) 逆时针左旋，让 25 上移取代 20 的位置，20 成为 25 的左孩子，此时变成标准 LL 直线！',
        formula: '局部左旋：30 → 左25 → 左20',
      },
      {
        title: '【LR 第 2 步】对根 30 右旋，孙子 25 登顶新根！',
        text: '对 30 执行右单旋，25 成为最终新根，左 20 右 30。可见 LR 双旋的本质就是把中间大小的“孙子”提拔为新根。',
        formula: '新根 25（左 20, 右 30）· 中序恒为 [20, 25, 30]',
      },
    ],
  },

  // ==================== 计算机组成原理 (6 讲) ====================
  {
    id: 'cpu',
    title: '单总线 CPU 取指与执行：微操作节拍与控制信号',
    shortTitle: 'CPU 单总线通路',
    subjectKey: 'co',
    subjectLabel: '组成原理',
    chapter: 5,
    bookRef: '《王道2027计组》5.3.4 单总线数据通路 · PDF P.220',
    intro: '单总线同一时钟拍只能有 1 个部件向总线送数据，ALU 需要暂存器 Y 与 Z 配合隔离输入输出，观察 ADD (R1), R0 的完整微操作。',
    examTip: '408 压轴大题常客：单总线结构下，两寄存器相加绝不能同一拍送总线，必须 T1 送 Y、T2 另一数上总线经 ALU 进 Z、T3 Z 写回！',
    practiceKeyword: '数据通路',
    steps: [
      {
        title: 'T1 取指第 1 拍：PC → 总线 → MAR，同时 PC+1',
        text: '控制信号 PCout、MARin 有效，指令地址经唯一内部总线送入 MAR，准备读主存。',
        formula: '(PC) → MAR · 信号：PCout, MARin, Read',
      },
      {
        title: 'T2 取指第 2 拍：主存读出指令 → MDR → IR',
        text: '主存按 MAR 地址取出指令字写入 MDR，随后 MDRout、IRin 有效，将指令送入指令寄存器 IR 供控制器译码。',
        formula: 'M(MAR) → MDR → IR · 信号：MDRout, IRin',
      },
      {
        title: 'T3 间址取数：R1 → MAR，读主存操作数至 MDR',
        text: '对于 ADD (R1), R0，先将 R1 中地址送 MAR 读主存，取出第一个源操作数暂存 MDR。',
        formula: '(R1) → MAR → M(MAR) → MDR',
      },
      {
        title: 'T4 运算准备：MDR → 总线 → 暂存器 Y',
        text: '因为内部总线只有一条，必须先把第一个操作数送进 ALU 前置暂存器 Y 锁存，腾出总线给下一拍。',
        formula: '(MDR) → Y · 信号：MDRout, Yin',
      },
      {
        title: 'T5–T6 执行与写回：R0 + Y → Z → R0',
        text: 'T5：R0 上总线与 Y 同时进入 ALU 相加，结果锁入输出暂存器 Z；T6：Zout、R0in 将结果写回目的寄存器 R0！',
        formula: 'T5: (R0)+(Y)→Z · T6: (Z)→R0',
      },
    ],
  },
  {
    id: 'interrupt',
    title: '多级中断响应与屏蔽字：嵌套执行轨迹推演',
    shortTitle: '多级中断与屏蔽字',
    subjectKey: 'co',
    subjectLabel: '组成原理',
    chapter: 5,
    bookRef: '《王道2027计组》5.5 异常和中断 & 7.3.2 多重中断 · PDF P.254 / P.316',
    intro: '每条指令执行末尾检测中断请求；硬件“中断隐指令”自动关中断、存 PC 断点、引出入口；多级中断按屏蔽字决定谁能打断谁。',
    examTip: '408 必考区分：中断隐指令（硬件）只存 PC 与关中断，保存通用寄存器现场与开中断由中断服务程序（软件）完成！屏蔽字 1 表示屏蔽。',
    practiceKeyword: '中断',
    steps: [
      {
        title: '指令末尾采样：硬件中断隐指令介入',
        text: 'CPU 在当前指令执行阶段结束检测到中断请求且开中断，硬件自动执行三件事：关中断 → 保存断点 PC → 形成向量地址。',
        formula: '硬件隐指令：关中断 + 保存 PC + 向量跳转',
      },
      {
        title: '保存现场、设置新屏蔽字并开中断',
        text: '进入 L1 服务程序后，由软件压栈保存通用寄存器与原屏蔽字，载入 L1 屏蔽字（允许更高优先级 L2、L3 打断），然后开中断！',
        formula: '处理次序 L3 > L2 > L1 · L1 屏蔽字 = [L1:1, L2:0, L3:0]',
      },
      {
        title: '嵌套打断：L2、L3 同时请求，优先响应 L3！',
        text: 'L1 运行期间同时到来 L2 与 L3 请求，按屏蔽字和优先级判定，L3 优先打断 L1 并入栈保存 L1 断点。',
        formula: '主程序 → L1（挂起） → L3 运行中',
      },
      {
        title: 'L3 完成后恢复现场，继续响应等待中的 L2',
        text: 'L3 执行完毕出栈恢复屏蔽字，立即响应挂起的更高优先级 L2（而非立刻回 L1）。',
        formula: 'L3 结束 → 响应 L2（因 L2 优先级 > L1）',
      },
      {
        title: 'L2 结束 → 续跑 L1 剩余部分 → 返回主程序',
        text: '所有高优先级服务依次弹出栈帧，最后恢复 L1 与主程序断点 PC，整段嵌套轨迹严丝合缝。',
        formula: '完整轨迹：主 → L1(前) → L3 → L2 → L1(后) → 主',
      },
    ],
  },
  {
    id: 'cache',
    title: 'Cache 2 路组相联：32 位地址划分与命中/LRU 替换',
    shortTitle: 'Cache 组相联映射',
    subjectKey: 'co',
    subjectLabel: '组成原理',
    chapter: 3,
    bookRef: '《王道2027计组》3.5.3 Cache 映射方式 · PDF P.123',
    isNew: true,
    intro: '将主存物理地址切分为 [Tag 主存字块标记 | Set 组号 | Offset 块内偏移]，用组号定位目标组，再并行比对组内各路 Valid 与 Tag。',
    examTip: '408 高频计算：Cache 总容量 = 行数 × (有效位1b + 写回脏位1b + LRU替换位 + Tag位数 + 数据块位数)，切勿漏算标记阵列！',
    practiceKeyword: 'Cache',
    steps: [
      {
        title: '拆分 32 位物理地址为 Tag / Set / Offset',
        text: '设块大小 64B（Offset=6b），共 64 组（Set=6b），则剩余高 20 位为 Tag。例如地址 0x0001_20C8 拆出 Set = 3, Tag = 0x00012。',
        formula: '32b = Tag(20b) | Set(6b) | Offset(6b)',
      },
      {
        title: '按组号 Set=3 定位到第 3 组的两路 Cache 行',
        text: '读取第 3 组的 Way 0（V=1, Tag=0x0000A, LRU=0）与 Way 1（V=1, Tag=0x00012, LRU=1）。',
        formula: '并行比较器同时核对 Way 0 与 Way 1 的 Valid & Tag',
      },
      {
        title: '情况一：Tag 相等且 Valid=1 → Cache 命中！',
        text: 'Way 1 的 Tag=0x00012 匹配成功！按 Offset=0x08 取出目标字送 CPU，并将 Way 1 更新为最近使用（LRU 翻转）。',
        formula: 'HIT! 直接返回数据，仅耗时 1 个时钟周期',
      },
      {
        title: '情况二：访问新块 Tag=0x0003F → 组满缺失触发 LRU 替换',
        text: '第 3 组两路 Tag 均不匹配（MISS）。Way 0 最久未用（LRU=0），若其 Dirty=1 先写回主存，再装入新块置 V=1, Tag=0x0003F！',
        formula: 'MISS → 淘汰 LRU=0 的 Way 0 → 从主存调入整块 64B',
      },
    ],
  },
  {
    id: 'pipeline',
    title: '五段指令流水线：Load-Use 数据冒险与旁路转发',
    shortTitle: '五段流水线与转发',
    subjectKey: 'co',
    subjectLabel: '组成原理',
    chapter: 5,
    bookRef: '《王道2027计组》5.6.4 流水线的冒险与处理 · PDF P.263',
    isNew: true,
    intro: '经典五段 IF/ID/EX/MEM/WB 理想吞吐率 CPI≈1，但后继指令用到前一条指令尚未写回的寄存器时会产生 RAW 数据冒险。',
    examTip: '408 必考细节：ALU→ALU 冒险靠 EX/MEM 旁路转发可实现 0 停顿；但 Load-Use（LW 后紧跟 ADD）即使有转发也必须插入 1 个气泡（Bubble）！',
    practiceKeyword: '流水线',
    steps: [
      {
        title: '理想五段重叠执行（无冒险时每拍完成 1 条）',
        text: 'I1(ADD R1,R2,R3) 在 C1~C5 走完 IF→ID→EX→MEM→WB，I2 紧随其后 C2 进入 IF，流水线满载后 CPI 趋近 1。',
        formula: '周期数 = k + (n − 1) = 5 + n − 1',
      },
      {
        title: 'RAW 冒险：I2(SUB R4, R1, R5) 依赖 I1 结果 R1',
        text: 'I1 要到 C5(WB) 才把 R1 写回寄存器堆，但 I2 在 C4(EX) 就急需 R1 作为 ALU 输入！',
        formula: '若无转发：I2 必须阻塞到 C5 后半拍，损失 2 拍',
      },
      {
        title: 'EX/MEM 旁路转发（Forwarding）：实现 0 停顿！',
        text: 'I1 在 C3(EX) 结束时结果已在 EX/MEM 流水段寄存器中算好，硬件直接经旁路多路器前递给 C4 的 I2(EX)，零气泡！',
        formula: 'Forward: I1.EX/MEM → I2.EX · 停顿 = 0 拍',
      },
      {
        title: 'Load-Use 冒险：LW R1, 0(R2) 紧跟 ADD R3, R1, R4',
        text: 'LW 直到 C4(MEM) 末尾才从数据 Cache 读出 R1，无法穿越时空给 C4(EX) 的 ADD 使用，必须硬件阻塞插入 1 拍气泡！',
        formula: '插入 1 个 Bubble(NOP) → C5 由 MEM/WB 旁路前递给 ADD.EX',
      },
    ],
  },
  {
    id: 'ieee754',
    title: 'IEEE 754 单精度浮点数：-13.625 的 32 位编码拆解',
    shortTitle: 'IEEE 754 浮点编码',
    subjectKey: 'co',
    subjectLabel: '组成原理',
    chapter: 2,
    bookRef: '《王道2027计组》2.3.1 IEEE 754 浮点数 · PDF P.66',
    isNew: true,
    intro: '32 位单精度 float = 符号位 S(1b) + 移码阶码 E(8b, 偏置 127) + 隐含最高位 1 的尾数 M(23b)，手算一步不差。',
    examTip: '408 必考：规格化数真值 (−1)^S × 1.M × 2^(E−127)；阶码全 0 表示 ±0 或非规格化数（隐含 0.M × 2^-126），全 1 表示 ±∞ 或 NaN！',
    practiceKeyword: '浮点',
    steps: [
      {
        title: '第 1 步：确定符号位 S 并转纯二进制',
        text: '负数故 S = 1。整数部分 13 = (1101)₂，小数部分 0.625 = 1/2 + 1/8 = (.101)₂，合得 -1101.101₂。',
        formula: '-13.625 = -(1101.101)₂ · S = 1',
      },
      {
        title: '第 2 步：向左规格化为 1.xxxx × 2^e',
        text: '小数点左移 3 位：1101.101₂ = 1.101101₂ × 2³。于是真指数 e = +3，隐藏最高位 1 后尾数位串 M = 101101000…0。',
        formula: 'e = 3 · 隐含前导 1 · M = 101101 + 17 个 0',
      },
      {
        title: '第 3 步：计算 8 位移码阶码 E = e + 127',
        text: '单精度偏置值 Bias = 127（双精度 1023）。E = 3 + 127 = 130 = (1000 0010)₂。',
        formula: 'E = 3 + 127 = 130 = 10000010₂',
      },
      {
        title: '第 4 步：拼装 32 位寄存器并转为十六进制',
        text: '按 [S | E | M] 拼接：1 | 10000010 | 10110100000000000000000，每 4 位一组转十六进制得 0xC15A0000！',
        formula: '1100 0001 0101 1010 0000 0000 0000 0000 = 0xC15A0000',
      },
    ],
  },
  {
    id: 'dma',
    title: 'DMA 周期挪用传送：预处理、总线挪用与块结束中断',
    shortTitle: 'DMA 周期挪用',
    subjectKey: 'co',
    subjectLabel: '组成原理',
    chapter: 7,
    bookRef: '《王道2027计组》7.3.3 DMA 方式 · PDF P.318',
    isNew: true,
    intro: '高速外设与主存之间建立直接数据通路，数据块传输阶段不打断 CPU 指令流，仅在需要写主存时“挪用”1 个存取周期。',
    examTip: '408 必考对比：DMA 预处理与后处理需 CPU 介入，但每传完 1 个字/块缓冲只挪用 1 个总线周期、不保护 CPU 现场，整块传完才发 1 次中断！',
    practiceKeyword: 'DMA',
    steps: [
      {
        title: '阶段 1：CPU 预处理（设置 DMA 控制器寄存器）',
        text: 'CPU 向 DMA 控制器写入主存首址 AR、传送字数计数器 WC、外设地址与读/写命令，随后启动外设，CPU 立即继续执行其他程序！',
        formula: 'CPU 写 AR / WC / 控制字 → CPU 切去干别的事',
      },
      {
        title: '阶段 2：外设数据就绪，向 DMA 发请求（DREQ）',
        text: '磁盘读出 1 个机器字到 DMA 数据缓冲寄存器 DR，向 DMA 发出请求；DMA 向 CPU 发出总线保持请求 HRQ。',
        formula: '外设 → DR 满 → DMA 发 HRQ 申请 1 个访存周期',
      },
      {
        title: '阶段 3：周期挪用（Cycle Stealing）直接写主存',
        text: 'CPU 暂停访存 1 个存取周期并回 HLDA；DMA 独占总线把 DR 写入 M[AR]，硬件自动 AR++、WC−−，立即归还总线（无现场保存！）。',
        formula: 'DR → M[AR], AR++, WC−− · 仅耗时 1 存取周期',
      },
      {
        title: '阶段 4：WC 减至 0 → 块结束中断与后处理',
        text: '整块（如 4KB 扇区）全部传完，WC 溢出向 CPU 发出 1 次“块结束中断”，CPU 执行后处理校验数据并唤醒阻塞进程。',
        formula: '整块仅中断 1 次 · CPU 开销较中断 I/O 下降数百倍',
      },
    ],
  },

  // ==================== 操作系统 (6 讲) ====================
  {
    id: 'process',
    title: '进程五态转换与调度队列：为什么不能从阻塞直接运行',
    shortTitle: '进程五态转换',
    subjectKey: 'os',
    subjectLabel: '操作系统',
    chapter: 2,
    bookRef: '《王道2027操作系统》2.1.4 进程状态与转换 · PDF P.53',
    intro: '通过有向状态机与就绪/阻塞队列联动，直观理解运行、就绪、阻塞三态切换的触发事件与不可跨越的非法边。',
    examTip: '408 高频陷阱：① 阻塞→运行绝对非法，必须先回就绪队列排队；② 运行→阻塞是进程主动行为（申请 I/O 或 P 操作失败），阻塞→就绪是被动唤醒！',
    practiceKeyword: '调度',
    steps: [
      {
        title: '创建态 → 就绪态：分配 PCB 并进入就绪队列',
        text: 'OS 为进程 P1 分配唯一 PID、PCB 和内存空间，将其插入就绪队列尾部等待 CPU 调度。',
        formula: '就绪队列：[P1, P2] · 运行：空闲 · 阻塞：[]',
      },
      {
        title: '就绪态 → 运行态：调度程序分派 CPU',
        text: 'CPU 调度程序选中队首 P1，恢复其上下文寄存器，P1 开始在处理器上执行指令。',
        formula: '调度(Dispatch)：P1 进入运行态 · 就绪：[P2]',
      },
      {
        title: '运行态 → 就绪态：时间片用完或高优先级抢占',
        text: '时钟中断发现 P1 时间片耗尽，强制剥夺 CPU，P1 回到就绪队列尾，P2 换上 CPU 运行。',
        formula: '时间片到：P1 运行→就绪 · P2 就绪→运行',
      },
      {
        title: '运行态 → 阻塞态：主动发起磁盘 read 或 P 操作受阻',
        text: 'P2 执行 read() 系统调用等待慢速磁盘 I/O，无法继续推进，主动让出 CPU 进入磁盘阻塞队列，P1 重新运行。',
        formula: '等待事件：P2 运行→阻塞 · 阻塞：[P2]',
      },
      {
        title: '阻塞态 → 就绪态：I/O 中断唤醒（不能直达运行态！）',
        text: '磁盘 DMA 完成后发出中断，OS 将 P2 从阻塞队列移入就绪队列，等待下一次调度器分派 CPU。',
        formula: '事件完成：P2 阻塞→就绪 · 绝不可阻塞→运行！',
      },
    ],
  },
  {
    id: 'pv',
    title: 'PV 信号量同步与互斥：代码行、信号量与缓冲槽联动',
    shortTitle: 'PV 信号量同步',
    subjectKey: 'os',
    subjectLabel: '操作系统',
    chapter: 2,
    bookRef: '《王道2027操作系统》2.3.4–2.3.5 信号量与生产者消费者 · PDF P.116–119',
    intro: '用 empty=3（空槽）、full=0（数据数）、mutex=1（互斥锁）同步控制容量为 3 的环形缓冲区，追踪每一步 P/V 对信号量的精确影响。',
    examTip: '408 铁律：同步 P 操作（P(empty)/P(full)）必须写在互斥 P(mutex) 之前，否则缓冲区满/空时持锁阻塞会瞬间死锁！两个 V 操作顺序可互换。',
    practiceKeyword: '信号量',
    steps: [
      {
        title: '初始化：empty = 3, full = 0, mutex = 1',
        text: '缓冲池共 3 个空槽，暂无产品。若此时消费者先来执行 P(full)，full 变为 -1，消费者将自动阻塞等待！',
        formula: 'empty=3, full=0, mutex=1 · 缓冲区 [空, 空, 空]',
      },
      {
        title: '生产者执行 P(empty) → P(mutex)：申请空槽并加锁',
        text: '先 P(empty) 使 empty: 3→2（有空位不阻塞），再 P(mutex) 使 mutex: 1→0 独占临界区，安全写入数据 A 到槽 0。',
        formula: 'empty=2, full=0, mutex=0 · 写入槽 0 [A]',
      },
      {
        title: '生产者执行 V(mutex) → V(full)：解锁并通知消费者',
        text: '释放互斥锁 mutex: 0→1，再 V(full) 使 full: 0→1（若有阻塞消费者则立刻唤醒它）。',
        formula: 'empty=2, full=1, mutex=1 · 缓冲区 [A, 空, 空]',
      },
      {
        title: '连续生产满仓（empty = 0），再来生产者阻塞！',
        text: '连续写入 B、C 后缓冲池已满（empty=0, full=3）。若新生产者执行 P(empty)，empty 变为 -1 并挂入 empty 阻塞队列（不占 mutex！）。',
        formula: 'empty=-1(1人阻塞), full=3, mutex=1 · 绝不死锁',
      },
      {
        title: '消费者 P(full) → P(mutex) 取走 A，V(empty) 唤醒生产者',
        text: '消费者安全取出槽 0 的 A，解锁后执行 V(empty) 使 empty: -1→0 并唤醒等待的生产者！',
        formula: 'empty=0(唤醒), full=2, mutex=1 · 缓冲区 [空, B, C]',
      },
    ],
  },
  {
    id: 'lru',
    title: 'LRU 页面置换：真实访问串页框矩阵与缺页追踪',
    shortTitle: 'LRU 页面置换',
    subjectKey: 'os',
    subjectLabel: '操作系统',
    chapter: 3,
    bookRef: '《王道2027操作系统》3.2.4 页面置换算法 · PDF P.229',
    intro: '分配 3 个物理页框，按访问串 [7, 0, 1, 2, 0, 3, 0, 4] 逐拍追踪内存页框与最近访问序，缺页时严格淘汰“最久未被访问”的页。',
    examTip: '408 必考：LRU 属于堆栈类算法，绝不会发生 Belady 异常；硬件常用移位寄存器或页表访问时间戳近似实现。',
    practiceKeyword: 'LRU',
    steps: [
      {
        title: '前 3 次访问 7, 0, 1：冷启动装满 3 页框',
        text: '物理页框全空，依次发生 3 次缺页装入 7、0、1。最近使用顺序（新→旧）：1 → 0 → 7。',
        formula: '页框 [7, 0, 1] · 缺页 = 3 次',
      },
      {
        title: '访问页 2：缺页！淘汰最久未用的页 7',
        text: '2 不在内存，往回看最近访问历史：1（刚用）、0（次近）、7（最久未用！），淘汰 7 装入 2。',
        formula: '页框 [2, 0, 1] · 淘汰 7 · 缺页 = 4 次',
      },
      {
        title: '访问页 0：命中（HIT）！刷新 0 为最新访问',
        text: '0 已在页框中，无需置换！但必须把 0 移到最近使用栈顶：最新序变为 0 → 2 → 1（1 变成最老）。',
        formula: 'HIT! 页框仍 [2, 0, 1] · 最新序：0, 2, 1',
      },
      {
        title: '访问页 3：缺页！淘汰最久未用的页 1',
        text: '3 不在内存；因刚才 0 刚被刷新过，当前最久未用的是 1，淘汰 1 装入 3。',
        formula: '页框 [2, 0, 3] · 淘汰 1 · 缺页 = 5 次',
      },
      {
        title: '访问页 0（命中）→ 访问页 4（淘汰 2）',
        text: '访问 0 再次命中刷新；访问 4 缺页，此时最久未用是 2，淘汰 2 装入 4。共 8 次访问缺页 6 次（缺页率 75%）。',
        formula: '最终页框 [4, 0, 3] · 缺页 6/8，置换 3 次',
      },
    ],
  },
  {
    id: 'clock',
    title: '改进型 CLOCK（时钟置换）：圆盘指针与 (A, M) 扫描',
    shortTitle: '改进 CLOCK 置换',
    subjectKey: 'os',
    subjectLabel: '操作系统',
    chapter: 3,
    bookRef: '《王道2027操作系统》3.2.4 页面置换算法（时钟） · PDF P.231',
    isNew: false,
    intro: '页框连成循环表盘，每页记录 (访问位 A, 修改位 M)。优先淘汰未访问且未修改的 (0,0) 页以节省写回磁盘 I/O 开销！',
    examTip: '408 必背四轮扫描顺序：① 找 (0,0) 不改位 → ② 找 (0,1) 且将经过页 A 置 0 → ③ 再找 (0,0) → ④ 再找 (0,1)（必成功）！',
    practiceKeyword: 'CLOCK',
    steps: [
      {
        title: '初始循环表盘：指针指向页框 0 (页A: 1,0)',
        text: '4 个页框状态：F0(A=1,M=0)、F1(A=1,M=1)、F2(A=0,M=1)、F3(A=1,M=0)。新页 X 缺页请求置换！',
        formula: '第 1 轮目标：寻找 (A=0, M=0)，不修改任何位',
      },
      {
        title: '第 1 轮扫描一整圈：未发现 (0, 0)',
        text: '指针顺时针扫过 F0(1,0) → F1(1,1) → F2(0,1) → F3(1,0) 回到 F0，没有任何页同时满足 A=0 且 M=0。',
        formula: '第 1 轮失败 → 进入第 2 轮（找 0,1 且清零 A）',
      },
      {
        title: '第 2 轮扫描：F0、F1 访问位清零，命中 F2 (0, 1)！',
        text: '第 2 轮边扫边把沿途页的 A 置 0：F0(1,0)→(0,0)、F1(1,1)→(0,1)；扫到 F2 时发现它原本就是 (0,1)，立刻选中淘汰 F2！',
        formula: '选中 F2(0,1)（需写回磁盘），指针停在下一个位置 F3',
      },
      {
        title: '装入新页 X 到 F2：置 (A=1, M=0)，指针指向 F3',
        text: '把脏页 F2 写回外存后装入新页 X(1,0)，指针前移一格指向 F3。注意前面被清零的 F0(0,0) 留作下次优先淘汰对象！',
        formula: '置换后：F0(0,0), F1(0,1), F2=X(1,0), F3(1,0) · 指针→F3',
      },
    ],
  },
  {
    id: 'paging',
    title: '二级页表 + TLB 快表：32 位虚实地址变换全通路',
    shortTitle: '二级页表与 TLB',
    subjectKey: 'os',
    subjectLabel: '操作系统',
    chapter: 3,
    bookRef: '《王道2027操作系统》3.1.3 基本分页与两级页表 · PDF P.195–198',
    isNew: true,
    intro: '按 4KB 页大小、4B 页表项拆分 32 位逻辑地址为 [页目录号 10b | 页表号 10b | 页内偏移 12b]，对比 TLB 命中与未命中的访存次数。',
    examTip: '408 高频计算：无 TLB 时二级页表每次访存需 3 次主存访问（页目录 + 二级页表 + 目标数据）；TLB 命中时只需 1 次主存访问！',
    practiceKeyword: '二级页表',
    steps: [
      {
        title: '拆分 32 位虚拟地址 VA = 0x0040_2345',
        text: '高 10 位页目录号 PD=1，中间 10 位页表号 PT=2，低 12 位页内偏移 Offset=0x345（页面 4KB = 2¹²B）。',
        formula: 'VA = [PD=1 (10b)] | [PT=2 (10b)] | [Off=0x345 (12b)]',
      },
      {
        title: '优先并行查快表 TLB（按全虚页号 0x00402）',
        text: '若 TLB 命中，直接取出物理页框号 PFN 拼上偏移 0x345，仅访存 1 次即可拿到数据！此处演示 TLB 未命中走页表通路。',
        formula: 'TLB MISS → 启动硬件 MMU 走二级页表',
      },
      {
        title: '第 1 次访存：CR3 + PD×4 查页目录，得二级页表基址',
        text: '由页目录基址寄存器 CR3 找到页目录表，取出第 1 项（有效位 V=1），指向二级页表所在物理页框 #18。',
        formula: '访存①：M[CR3 + 1×4] → 二级页表框号 #18',
      },
      {
        title: '第 2 次访存：查二级页表第 2 项，获目标页框号 #42',
        text: '在页框 #18 中查第 2 项（若 V=0 则触发缺页异常！），此处 V=1 得到物理页框号 PFN = 0x0002A，并回填 TLB！',
        formula: '访存②：M[Frame#18 + 2×4] → PFN=0x0002A → 写入 TLB',
      },
      {
        title: '第 3 次访存：拼接 PFN + Offset 得最终物理地址',
        text: '物理页框号 0x0002A 与页内偏移 0x345 零延迟直接拼接（无需加法），得 PA = 0x0002A345 并读写目标字节！',
        formula: 'PA = (PFN << 12) | Offset = 0x0002A345（共 3 次访存）',
      },
    ],
  },
  {
    id: 'banker',
    title: '银行家算法安全性检查：Need ≤ Work 逐步试分配',
    shortTitle: '银行家算法',
    subjectKey: 'os',
    subjectLabel: '操作系统',
    chapter: 2,
    bookRef: '《王道2027操作系统》2.4.3 死锁避免（银行家算法） · PDF P.165',
    isNew: true,
    intro: '系统预演分配资源后，反复寻找尚未完成且 Need ≤ Work 的进程；若所有进程都能依次运行完毕并归还已占资源，则状态安全！',
    examTip: '408 必会手算：先算 Need = Max − Allocation；每次只把满足 Need ≤ Work 的进程归还 Allocation 到 Work，安全序列通常不唯一！',
    practiceKeyword: '死锁',
    steps: [
      {
        title: '初始可用向量 Work = Available = (3, 3, 2)',
        text: '四个进程 P0~P3 的 (Allocation / Need)：P0(0,1,0 / 7,4,3)、P1(2,0,0 / 1,2,2)、P2(3,0,2 / 6,0,0)、P3(2,1,1 / 0,1,1)。',
        formula: 'Work = (3, 3, 2) · 检查谁满足 Need ≤ Work',
      },
      {
        title: '第 1 步：选中 P1（Need 1,2,2 ≤ Work 3,3,2）',
        text: 'P0(7,4,3) 超标跳过；P1 满足条件！P1 跑完后归还已占 Allocation(2,0,0)，Work 涨至 (5, 3, 2)。',
        formula: 'Work = (3,3,2) + (2,0,0) = (5, 3, 2) · 序列：[P1]',
      },
      {
        title: '第 2 步：选中 P3（Need 0,1,1 ≤ Work 5,3,2）',
        text: 'P3 需求远小于当前 Work，运行完毕归还 Allocation(2,1,1)，Work 涨至 (7, 4, 3)！',
        formula: 'Work = (5,3,2) + (2,1,1) = (7, 4, 3) · 序列：[P1, P3]',
      },
      {
        title: '第 3 步：选中 P0（Need 7,4,3 ≤ Work 7,4,3）',
        text: '刚刚还不够用的 P0 现在恰好被满足！P0 完成归还 (0,1,0)，Work 涨至 (7, 5, 3)。',
        formula: 'Work = (7,4,3) + (0,1,0) = (7, 5, 3) · 序列：[P1, P3, P0]',
      },
      {
        title: '第 4 步：选中 P2（Need 6,0,0 ≤ Work 7,5,3），系统安全！',
        text: 'P2 完成归还 (3,0,2)，全部进程 Finish=true！存在安全序列 <P1, P3, P0, P2>，因此本次请求允许分配。',
        formula: '最终 Work = (10, 5, 5) = 总资源 · 安全状态 ✓',
      },
    ],
  },

  // ==================== 计算机网络 (8 讲) ====================
  {
    id: 'csma',
    title: 'CSMA/CD 争用期 2τ 与最小帧长 / CSMA/CA 退避',
    shortTitle: 'CSMA/CD & CA',
    subjectKey: 'cn',
    subjectLabel: '计算机网络',
    chapter: 3,
    bookRef: '《2027计算机网络》3.5.2 CSMA/CD & 3.6.3 802.11 CSMA/CA · PDF P.92 / P.105',
    intro: '有线以太网必须保证“发完前能听到最远端碰撞回波”（发送时延 ≥ 2τ），无线局域网无法边发边听改用 DIFS + 随机退避 + ACK。',
    examTip: '408 必背公式：最小帧长 = 2τ × 链路带宽（10Mbps 以太网 51.2μs → 64B）；无线 802.11 遇到信道忙时冻结退避计数器，空闲后再等 DIFS 继续倒数！',
    practiceKeyword: 'CSMA',
    steps: [
      {
        title: 't = 0：A 监听信道空闲，开始向 B 发送帧',
        text: '信号以传播时延 τ 向右传播。此时远端 B 尚未收到 A 的电信号，误以为信道仍空闲。',
        formula: '单程传播时延 = τ · 争用期 = 2τ',
      },
      {
        title: 't = τ − δ：B 在收到 A 信号前瞬间发帧 → 发生碰撞！',
        text: '两股电信号在靠近 B 处猛烈叠加畸变。B 立刻检测到碰撞，但碰撞回波还需再传 τ − δ 才能回到 A！',
        formula: '最坏情况：A 在 t ≈ 2τ 时才听到碰撞回波',
      },
      {
        title: '为什么最小帧长必须 ≥ 2τ × 带宽？',
        text: '若 A 的帧太短，在 2τ 之前就已发完停止监听，碰撞发生时 A 浑然不知！因此最短帧发送时间必须 ≥ 2τ（以太网 64 字节）。',
        formula: 'L_min / R ≥ 2τ  ⇒  L_min = 2τ · R',
      },
      {
        title: '冲突后：截断二进制指数退避（第 k 次在 [0, 2^k−1] 抽槽）',
        text: 'A、B 停发并发强化干扰信号，第 k 次冲突（k≤10）从 {0, 1, …, 2^k−1} 中随机选 r，等待 r×2τ 后重传；16 次失败报错。',
        formula: 'k=1: {0,1} · k=2: {0,1,2,3} · 无线则用 DIFS+SIFS+ACK',
      },
    ],
  },
  {
    id: 'gbn',
    title: 'GBN 回退 N 帧协议：发送窗口滑动与超时回退重传',
    shortTitle: 'GBN 回退重传',
    subjectKey: 'cn',
    subjectLabel: '计算机网络',
    chapter: 3,
    bookRef: '《2027计算机网络》3.4.2 可靠传输机制（GBN） · PDF P.75',
    intro: '发送方窗口 W_T ≤ 2ⁿ−1，接收方窗口固定 W_R = 1（只认按序到达帧），采用累计确认，丢 1 帧则超时后从缺口全部重传。',
    examTip: '408 必考：用 n 位编号时，GBN 最大发送窗口为 2ⁿ − 1（若等于 2ⁿ，全部 ACK 丢失时会分不清是新帧还是旧帧重传！）。',
    practiceKeyword: 'GBN',
    steps: [
      {
        title: '初始窗口 [0, 1, 2, 3]：流水线连发 4 帧',
        text: '发送窗口大小 W_T=4（n=3 位编号最大 7），发送方无需等确认连续发出帧 0、1、2、3。',
        formula: 'base=0, nextseq=4 · W_T=4, W_R=1',
      },
      {
        title: '帧 0、1 正常到达，帧 2 在链路中丢失！',
        text: '接收方按序收到 0、1 并交付上层，返回累计确认 ACK 1（表示 0、1 均已收妥，期待下一帧 2），窗口向右滑过 0、1。',
        formula: 'base: 0 → 2 · 接收方期待 expected = 2',
      },
      {
        title: '帧 3、4 乱序到达 → 被接收方直接丢弃！',
        text: '因为 GBN 接收窗口 W_R=1 不设乱序缓存，收到 3、4 时发现 ≠ expected(2)，直接丢弃并重复回复 ACK 1！',
        formula: '丢弃帧 3、4 · 重复发 ACK 1（期待 2）',
      },
      {
        title: '帧 2 计时器超时 → 回退重传窗口内 2, 3, 4 全部帧',
        text: '发送方等待帧 2 超时，不得不把已经发过的 2、3、4 全部重传一遍，直至接收方按序收齐后返回累计确认 ACK 4！',
        formula: 'Timeout(2) → 重传 [2, 3, 4] · 信道误码高时开销大',
      },
    ],
  },
  {
    id: 'sr',
    title: 'SR 选择重传协议：双滑动窗口与乱序缓存按序交付',
    shortTitle: 'SR 选择重传',
    subjectKey: 'cn',
    subjectLabel: '计算机网络',
    chapter: 3,
    bookRef: '《2027计算机网络》3.4.2 可靠传输机制（SR） · PDF P.77',
    intro: '发送方与接收方均开大窗口（W_T = W_R ≤ 2^(n−1)），每帧独立计时与单独确认，乱序到达帧先暂存接收缓存，绝不白丢！',
    examTip: '408 必考公式：SR 必须满足 W_T + W_R ≤ 2ⁿ 且 W_R ≤ W_T，故最大窗口 W_T = W_R = 2^(n−1)（如 3 位编号最大窗口只能为 4）！',
    practiceKeyword: 'SR',
    steps: [
      {
        title: '双窗口同步对齐：发送窗 [0..3]，接收窗 [0..3]',
        text: '设 n=3 位编号（0~7），取最大合法窗口 W_T = W_R = 4。发送方发出帧 0, 1, 2, 3，每帧配备独立定时器。',
        formula: 'W_T = W_R = 2^(3-1) = 4',
      },
      {
        title: '帧 0、1 确认前移；帧 2 丢失，帧 3、4 乱序到达',
        text: '0、1 收到单独 ACK0/ACK1，双窗口同时滑至 [2, 3, 4, 5]。帧 2 丢失，但后到的 3、4 落在接收窗内，接收方将其缓存并单独发 ACK3、ACK4！',
        formula: '接收缓存暂存 [3, 4] · 单独返回 ACK3, ACK4',
      },
      {
        title: '发送方标记 3、4 已确认，仅等待帧 2 超时',
        text: '发送方收到 ACK3、ACK4 后把窗口内 3、4 标绿（但因下界 2 尚未确认，窗口暂不能滑动）。',
        formula: '发送窗 [2(待重传), 3✓, 4✓, 5(未发)]',
      },
      {
        title: '仅重传帧 2 → 补齐缺口，批量交付 2, 3, 4 并整体滑窗！',
        text: '帧 2 超时后发送方只重发帧 2！接收方收到 2 后连同缓存的 3、4 一并按序交付上层，双窗口直接跨越到 [5, 6, 7, 0]！',
        formula: '只重传 1 帧！窗口瞬间连跳 3 格至 [5..0]',
      },
    ],
  },
  {
    id: 'routing',
    title: 'CIDR 最长前缀匹配与逐跳转发：IP 不变、MAC 逐跳变',
    shortTitle: '路由表与最长前缀',
    subjectKey: 'cn',
    subjectLabel: '计算机网络',
    chapter: 4,
    bookRef: '《2027计算机网络》4.2.4 转发分组 & 4.7.3 路由表 · PDF P.158 / P.227',
    intro: '路由器将分组的目的 IP 依次与路由表每条掩码按位“与”，多条命中时选前缀最长（掩码 1 最多）的一条转发，并重封装下一跳 MAC。',
    examTip: '408 必考双铁律：① 最长前缀优先（/26 胜过 /24 胜过 /16 胜过默认路由 0.0.0.0/0）；② 跨路由器转发时源/目的 IP 不变，源/目的 MAC 每跳刷新！',
    practiceKeyword: '路由',
    steps: [
      {
        title: '收到目的 IP = 192.168.1.135 的 IP 数据报',
        text: '路由器拆开数据链路层帧头（MAC 帧校验后剥离），取出网络层目的地址 192.168.1.135（末字节 1000 0111₂）。',
        formula: '目的 IP = 192.168.1.135 (10000111₂)',
      },
      {
        title: '逐条与掩码按位“与”：找出所有命中项',
        text: '条目① 192.168.0.0/16（匹配 16 位✓）；条目② 192.168.1.0/24（匹配 24 位✓）；条目③ 192.168.1.128/25（末字节 10000000₂，匹配 25 位✓！）；条目④ 192.168.1.192/26（不匹配✗）。',
        formula: '候选命中：/16、/24、/25、默认路由 /0',
      },
      {
        title: '最长前缀匹配胜出：选中 /25（接口 E2）',
        text: '25 > 24 > 16 > 0！掩码最长的 192.168.1.128/25 网络范围最具体，因此选定下一跳 R2 与出接口 E2。',
        formula: '选中 192.168.1.128/25 → 下一跳 R2 (接口 E2)',
      },
      {
        title: 'TTL 减 1、重算首部校验和、重新封装下一跳 MAC！',
        text: '经 ARP 获取 R2 的 MAC 地址作为新目的 MAC，以本机 E2 口 MAC 作为新源 MAC 封装成新帧发出；源/目的 IP 保持不变！',
        formula: 'IP(H1→H2) 不变 · MAC 更新为 (E2_MAC → R2_MAC)',
      },
    ],
  },
  {
    id: 'tcp',
    title: 'TCP 三次握手：seq / ack 精确编号与双向状态机',
    shortTitle: 'TCP 三次握手',
    subjectKey: 'cn',
    subjectLabel: '计算机网络',
    chapter: 5,
    bookRef: '《2027计算机网络》5.3.3 TCP 连接管理 · PDF P.250',
    intro: '精确追踪每次握手的标志位（SYN/ACK）、序号 seq、确认号 ack 及两端状态变迁，彻底搞懂为何第 3 次握手才能带应用数据。',
    examTip: '408 高频考点：SYN=1 报文段不带数据但也消耗 1 个序号（所以 ack=x+1、y+1）；第三次握手的 ACK 报文段可以携带应用层数据，若不带数据则不消耗序号！',
    practiceKeyword: 'TCP',
    steps: [
      {
        title: '初始态：服务器 LISTEN，客户端准备建连',
        text: '服务器创建传输控制块 TCB 监听端口（LISTEN），客户端随机选择初始序号 seq = x（如 x = 100）。',
        formula: 'Client: CLOSED · Server: LISTEN',
      },
      {
        title: '第 1 次握手：Client → Server（SYN=1, seq=100）',
        text: '客户端发出连接请求，消耗 1 个序号（不带数据），状态转为 SYN-SENT。',
        formula: 'SYN=1, seq=100 · Client → SYN-SENT',
      },
      {
        title: '第 2 次握手：Server → Client（SYN=1, ACK=1, seq=300, ack=101）',
        text: '服务器同意建连并分配缓存资源，确认客户端序号 100+1=101，同时发送自身初始序号 y=300（也占 1 序号），进入 SYN-RCVD。',
        formula: 'SYN=1, ACK=1, seq=300, ack=101 · Server → SYN-RCVD',
      },
      {
        title: '第 3 次握手：Client → Server（ACK=1, seq=101, ack=301）',
        text: '客户端确认服务器序号 300+1=301，进入 ESTABLISHED（可顺带发送 HTTP 请求）；服务器收到后也进入 ESTABLISHED，防止已失效的历史连接请求导致资源空耗！',
        formula: 'ACK=1, seq=101, ack=301 · 双方 ESTABLISHED ✓',
      },
    ],
  },
  {
    id: 'tcp-close',
    title: 'TCP 四次挥手与 TIME-WAIT（2MSL）：半关闭机制',
    shortTitle: 'TCP 四次挥手',
    subjectKey: 'cn',
    subjectLabel: '计算机网络',
    chapter: 5,
    bookRef: '《2027计算机网络》5.3.3 TCP 连接释放 · PDF P.251',
    intro: 'TCP 是全双工连接，两端各自独立关闭发送方向；重点理解 CLOSE-WAIT 半关闭期间服务器仍可继续发数据，以及为何主动方须等 2MSL。',
    examTip: '408 必考：FIN 报文段即使不带数据也消耗 1 个序号！主动关闭方等 2MSL 的两大作用：① 确保最后一个 ACK 丢了还能重发；② 让旧连接残留报文在网中自然消逝。',
    practiceKeyword: '挥手',
    steps: [
      {
        title: '第 1 次挥手：Client → Server（FIN=1, seq=u）',
        text: '客户端数据发完，发送 FIN 请求关闭“客→服”方向，状态从 ESTABLISHED 转入 FIN-WAIT-1（FIN 消耗 1 个序号）。',
        formula: 'FIN=1, seq=u · Client → FIN-WAIT-1',
      },
      {
        title: '第 2 次挥手：Server → Client（ACK=1, seq=v, ack=u+1）',
        text: '服务器立即确认 u+1 进入 CLOSE-WAIT，客户端收到后转入 FIN-WAIT-2。此时处于【半关闭】状态，服务器仍可继续向客户端发送剩余数据！',
        formula: '半关闭：Server(CLOSE-WAIT) 仍可发数据给 Client(FIN-WAIT-2)',
      },
      {
        title: '第 3 次挥手：Server → Client（FIN=1, ACK=1, seq=w, ack=u+1）',
        text: '服务器也把剩余数据发完（序号已走到 w），发出 FIN 关闭“服→客”方向，进入 LAST-ACK 等待最后确认。',
        formula: 'FIN=1, ACK=1, seq=w, ack=u+1 · Server → LAST-ACK',
      },
      {
        title: '第 4 次挥手：Client 发 ACK(seq=u+1, ack=w+1)，进入 TIME-WAIT 等 2MSL',
        text: '客户端发完最后 ACK 后不能立刻销毁，须等待 2MSL（最长报文段寿命的 2 倍）再进 CLOSED；服务器收到 ACK 即刻 CLOSED！',
        formula: 'Client: TIME-WAIT (2MSL) → CLOSED · Server: CLOSED ✓',
      },
    ],
  },
  {
    id: 'tcp-congestion',
    title: 'TCP 拥塞控制 cwnd 演化曲线：慢开始、拥塞避免与快恢复',
    shortTitle: 'TCP 拥塞控制曲线',
    subjectKey: 'cn',
    subjectLabel: '计算机网络',
    chapter: 5,
    bookRef: '《2027计算机网络》5.3.6 TCP 拥塞控制 · PDF P.255',
    isNew: true,
    intro: '完整复现王道教材最经典的 cwnd 随传输轮次 RTT 变化折线图，区分“超时重传（慢开始重来）”与“3 个重复 ACK（快恢复减半）”的关键差异！',
    examTip: '408 每年高频计算：发送窗口 swnd = min(rwnd, cwnd)！超时 → ssthresh=cwnd/2, cwnd=1；收到 3 个冗余 ACK → ssthresh=cwnd/2, cwnd=新 ssthresh（TCP Reno）！',
    practiceKeyword: '拥塞',
    steps: [
      {
        title: '轮次 0–4：慢开始（指数增长 1 → 2 → 4 → 8 → 16）',
        text: '初始 cwnd=1 MSS，初始门限 ssthresh=16。每经过 1 个 RTT 收到全部确认，cwnd 翻倍，直到触及 ssthresh=16。',
        formula: 'cwnd: 1 → 2 → 4 → 8 → 16 (= ssthresh)',
      },
      {
        title: '轮次 4–12：拥塞避免（加法增大，每 RTT 仅 +1）',
        text: 'cwnd ≥ ssthresh 后进入拥塞避免，每经过 1 个 RTT 线性增长 +1：16 → 17 → … → 24，试探网络瓶颈。',
        formula: 'cwnd 线性爬升至 24 · 此时发生【超时】！',
      },
      {
        title: '轮次 12：发生超时！ssthresh 减半为 12，cwnd 骤降为 1',
        text: '超时意味着网络重度拥塞：立刻将门限减半 ssthresh = 24/2 = 12，并把 cwnd 打回 1，重新从慢开始爬坡！',
        formula: 'Timeout: ssthresh = 24/2 = 12, cwnd = 1',
      },
      {
        title: '轮次 12–16：慢开始至新门限 12，再拥塞避免增至 16',
        text: '指数增长 1 → 2 → 4 → 8 → 12（注意不能越过 ssthresh=12！），随后线性 +1 爬升至 16。',
        formula: '1→2→4→8→12(撞线转线性)→13→14→15→16',
      },
      {
        title: '轮次 20：收到 3 个冗余 ACK → 触发快重传 & 快恢复！',
        text: '收到 3-ACK 说明后续包还能到达、拥塞较轻：ssthresh = 16/2 = 8，【不降到 1】而是 cwnd 直接设成新 ssthresh = 8 并直接进入拥塞避免（8→9→10…）！',
        formula: '3-ACK (Reno): ssthresh=8, cwnd=8 → 直接线性 +1！',
      },
    ],
  },
  {
    id: 'dns',
    title: 'DNS 域名解析拓扑：递归 + 迭代混合查询全过程',
    shortTitle: 'DNS 层级解析',
    subjectKey: 'cn',
    subjectLabel: '计算机网络',
    chapter: 6,
    bookRef: '《2027计算机网络》6.2.3 域名解析过程 · PDF P.284',
    intro: '主机向本地域名服务器发出 1 次“递归”查询，本地 DNS 替主机依次向根、顶级域 (.com)、权威 DNS 发起“迭代”查询并缓存结果。',
    examTip: '408 必考：DNS 默认走 UDP 53 端口（响应超 512B 或区域传送改走 TCP）；记住“主机→本地 DNS 递归，本地 DNS→根/顶级/权威 迭代”，无缓存时共 8 个报文（4 问 4 答）！',
    practiceKeyword: 'DNS',
    steps: [
      {
        title: '①② 本机查缓存未果 → 向本地 DNS 发【递归】查询',
        text: '浏览器请求解析 www.kaoyan.com，先查本机 hosts 与 DNS 缓存未命中，遂用 UDP 53 向本地 DNS 发出递归请求（我只等最终 IP）。',
        formula: '① Host → Local DNS (递归查询 www.kaoyan.com)',
      },
      {
        title: '③④ 本地 DNS → 根域名服务器（第 1 次迭代）',
        text: '本地 DNS 缓存无记录，向根 DNS 查询；根 DNS 不直接给 IP，只返回 .com 顶级域服务器的 IP 地址。',
        formula: '② Local → Root · ③ Root 返回 .com TLD 地址',
      },
      {
        title: '⑤⑥ 本地 DNS → .com 顶级域服务器（第 2 次迭代）',
        text: '本地 DNS 转问 .com 顶级域服务器；顶级域服务器返回负责 kaoyan.com 的权威域名服务器地址。',
        formula: '④ Local → .com TLD · ⑤ TLD 返回权威 DNS 地址',
      },
      {
        title: '⑦⑧ 本地 DNS → 权威 DNS 拿最终 IP，缓存并返回主机',
        text: '权威服务器给出 A 记录 IP（如 203.0.113.88）；本地 DNS 按 TTL 写入缓存并回传给主机，全程本地 DNS 共发 3 次迭代查询（含主机共 4 轮 8 报文）！',
        formula: '⑥⑦ 拿到 203.0.113.88 → ⑧ 返回 Host 并缓存 ✓',
      },
    ],
  },
];
