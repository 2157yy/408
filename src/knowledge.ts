import type { FigureNote, Question } from './types';

export const figureNotes: Record<string, FigureNote> = {
  // ==================== 数据结构 (18 图) ====================
  'ds-seqlist.png': {
    title: '顺序表的顺序存储结构（图2.1 · PDF P.27）',
    caption: '逻辑相邻的元素物理地址也连续，第 i 个元素地址为 LOC(A)+(i−1)×sizeof(ElemType)。',
    plain: '顺序表本质是一块连续内存数组，因此能 O(1) 随机存取任意下标；408 算法大题高频的双指针、原地逆置、主元素、划分题全部建立在顺序表连续下标访问上。注意线性表位序从 1 起，数组下标从 0 起。',
  },
  'ds-linkedlist.png': {
    title: '单链表按位序插入与指针改接（图2.5 · PDF P.45）',
    caption: '先将新结点 s->next 指向 p->next，再将 p->next 指向 s，断链顺序绝不能颠倒。',
    plain: '链表插入删除不需要搬移元素，但必须守住“先连后断”的铁律：如果先改 p->next = s，后面的整条链就丢失了。带头结点可以统一表头和表中的操作逻辑。',
  },
  'ds-stack.png': {
    title: '顺序栈与栈顶指针 top 变化（图3.2 · PDF P.77）',
    caption: '后进先出（LIFO）：空栈、入栈、出栈与满栈时 top 指针的边界位置。',
    plain: '做栈题先看清 top 初值是 -1（先 ++top 再入栈）还是 0（先入栈再 top++）。n 个元素依次进栈，合法出栈序列总数等于卡特兰数 C(2n,n)/(n+1)；中缀转后缀和函数调用栈帧都靠栈实现。',
  },
  'ds-queue.png': {
    title: '循环队列判空与判满（图3.7 · PDF P.90）',
    caption: '队尾指针按 (rear+1)%MaxSize 循环回绕，牺牲一个单元区分队空与队满。',
    plain: '循环队列最常考三个公式：队空 front==rear；牺牲一个单元时队满 (rear+1)%MaxSize==front；队列长度 (rear−front+MaxSize)%MaxSize。链式循环队列可复用已出队结点避免频繁 malloc。',
  },
  'ds-kmp.png': {
    title: 'KMP 算法模式串右滑原理（图4.3 · PDF P.127）',
    caption: '主串指针 i 永不回溯，失配时模式串按 next[j] 直接右滑对齐最长相等前后缀。',
    plain: '朴素匹配失配后主串要倒退，KMP 利用已匹配前缀的对称信息，只让模式串指针 j 回退到 next[j]。手算记住王道下标从 1 起：next[1]=0, next[2]=1，其余看前 j−1 个字符的最长相等真前后缀长度 +1。',
  },
  'ds-tree-traversal.png': {
    title: '二叉树先序、中序、后序遍历（图5.7 · PDF P.152）',
    caption: '同一棵二叉树沿不同访问时机得到三种序列；中序配合先/后/层序可唯一重建树。',
    plain: '先序（根左右）定树根，中序（左根右）劈开左右子树，后序（左右根）也是从末端定根。只给先序+后序无法唯一确定二叉树（度为 1 的结点分不清左右），必须有中序参与！',
  },
  'ds-huffman.png': {
    title: '哈夫曼树构造与带权路径长度 WPL（图5.25 · PDF P.193）',
    caption: '每轮挑权值最小的两棵树合并为新结点，所有原始权值都落在叶结点上。',
    plain: '频率越高的字符离根越近、编码越短，总带权路径长度 WPL = Σ(叶权×深度) 最小，也等于所有非叶结点权值之和。任何字符编码都不是另一编码的前缀，因此前缀码译码毫无歧义。',
  },
  'ds-graph-adjlist.png': {
    title: '图的邻接表存储结构（图6.7 / 图6.8 · PDF P.215）',
    caption: '顶点表存各顶点信息与首边指针，边表串联所有出边，稀疏图空间 O(|V|+|E|)。',
    plain: '稠密图适合邻接矩阵 O(|V|²)（矩阵 A² 的元素正好是长度为 2 的路径数！），稀疏图适合邻接表 O(|V|+|E|)。注意同一个图的邻接矩阵唯一，但邻接表因边表插法不同而不唯一。',
  },
  'ds-mst.png': {
    title: '最小生成树 MST（图6.15 · PDF P.239）',
    caption: '连通图包含全部 n 个顶点和 n−1 条边，且边权总和最小的极小连通子图。',
    plain: 'Prim 从点出发逐轮挑跨割最小边，适合稠密图 O(|V|²)；Kruskal 按边权排序配合并查集防环，适合稀疏图 O(|E|log|E|)。若图里各边权值互不相同，则最小生成树唯一！',
  },
  'dijkstra-table.png': {
    title: 'Dijkstra 算法逐轮 dist[] 松弛表（PDF P.242）',
    caption: '最短路不是一次猜到终点，而是每轮固定当前最近的未确定顶点并松弛其邻居。',
    plain: '把起点想成水滴向外扩散。每轮从未确定集合中挑 dist 最小的顶点盖章固定，再用它的出边检查绕路有没有更短。盖过章的顶点最短路永不再变，但遇到负权边会失效！',
  },
  'dijkstra-graph.png': {
    title: '带权有向图与最短路径树（PDF P.241）',
    caption: '边权之和决定路径代价，沿 path[] 前驱数组可逆推还原完整最短路径。',
    plain: '就像规划导航路线：步数少不一定总代价低。每轮只更新还未固定的邻接点，全部顶点确定后，从终点顺着 path[] 一步步回溯即可拼出最短路径。',
  },
  'topological-sort.png': {
    title: 'AOV 网与拓扑排序删点过程（PDF P.245）',
    caption: '只有入度为 0 的顶点当前没有未完成的前置依赖，弹出后将其后继入度减 1。',
    plain: '像排课程先修顺序：先选没有先修课的课，学完后删掉它发出的依赖边。某一步若同时有多个入度为 0 的点，拓扑序就不唯一；若最后输出顶点数小于总顶点数，说明图中有环！',
  },
  'critical-path.png': {
    title: 'AOE 网关键路径与时间余量（PDF P.248）',
    caption: '正向递推事件最早时间 ve，逆向递推事件最迟时间 vl，余量 l−e=0 即关键活动。',
    plain: '最慢的完整路线决定项目总工期。前推 ve 取所有入边的最大值（全做完才能开工），后推 vl 取所有出边的最小值（绝不能拖延后继）。加速某一条关键活动不一定能缩短总工期，除非它位于全部关键路径的交集上。',
  },
  'ds-binarysearch.png': {
    title: '折半查找判定树与 ASL 计算（图7.2 · PDF P.280）',
    caption: '圆形结点是关键字（n 个），最底层方形结点是失败区间（n+1 个），判定树一定是平衡二叉树。',
    plain: '折半查找只适用于有序顺序表（需随机存取），比较次数最多不超过树高 ⌈log₂(n+1)⌉。成功查找长度看圆形结点层数，失败长度看对应方形叶结点的父结点层数！',
  },
  'ds-bst.png': {
    title: '二叉排序树 BST 查找与删除（图7.7 · PDF P.293）',
    caption: '左子树全小于根、右子树全大于根；中序遍历 BST 必然得到严格递增序列。',
    plain: '删叶子直接删；删单分支结点让子树顶上；删双分支结点用中序前驱（左子树最右）或中序后继（右子树最左）替换自身，再删替身即可保持 BST 性质不变。',
  },
  'ds-avl-rot.png': {
    title: 'AVL 平衡二叉树 LR / RL 双旋转（图7.13 / 图7.14 · PDF P.296）',
    caption: '先找离插入点最近的最小不平衡子树，LR 先左旋左孩子再右旋根，RL 先右旋右孩子再左旋根。',
    plain: '408 必考旋转：LL 右单旋、RR 左单旋；LR 和 RL 属于“折线型”，把下面拐弯的那条边先掰直成直线（一次单旋），再把整棵树转平（第二次单旋），中序序列始终保持升序！',
  },
  'ds-btree.png': {
    title: 'm 阶 B 树结点分裂过程（图7.29 · PDF P.319）',
    caption: '关键字数达到 m 时从中间位置 ⌈m/2⌉ 分裂，中间关键字上移并入父结点。',
    plain: 'B 树所有叶结点在同一层、绝对平衡：除根外每个结点至少 ⌈m/2⌉−1 个关键字、最多 m−1 个关键字。插入只会导致“向上长高”，删除不够关键字时先向兄弟借，借不到再合并。',
  },
  'ds-hash.png': {
    title: '散列表线性探测法与冲突处理（图7.34 · PDF P.332）',
    caption: '发生哈希冲突时按 (H(k)+dᵢ)%m 顺延探查空槽，容易产生同义词与非同义词堆积。',
    plain: '算查找成功 ASL 对每个已插入关键字数探测步数再求平均；算查找失败 ASL 最容易踩坑——分母是散列函数模数 p（0 到 p−1 每个起始地址走到第一个空槽的步数平均），不是表长 m！删除必须做逻辑删除标记。',
  },
  'ds-quicksort.png': {
    title: '快速排序一趟 Partition 划分（PDF P.355）',
    caption: '选定枢轴 pivot，双指针 high/low 交替填坑，一趟结束至少让枢轴落到最终排好序的位置。',
    plain: '408 识别快排趟次的秘诀：第 k 趟后至少有 k 个枢轴（理想满劈时最多 2^k−1 个）满足“左边全 ≤ 它、右边全 ≥ 它”。初始序列基本有序时快排退化到 O(n²)，且不稳定。',
  },
  'ds-heap.png': {
    title: '大根堆插入、筛选与 Top-K（图8.8 · PDF P.366）',
    caption: '完全二叉树顺序存储，父结点 ≥ 左右孩子；插入放末尾上浮，删堆顶拿末元素补位下沉。',
    plain: '建堆从最后一个非叶结点 ⌊n/2⌋ 向前逐个下沉，时间复杂度是惊人的 O(n)！海量数据找最小的 K 个数用【容量 K 的大根堆】（比堆顶小就换掉堆顶并下沉），别记反了！',
  },

  // ==================== 计算机组成原理 (12 图) ====================
  'co-alu-mul.png': {
    title: '32 位无符号数乘法运算器逻辑结构（图2.10 · PDF P.52）',
    caption: '被乘数放 X，乘数放 Y，部分积 P 初值 0；循环 32 轮按 Y 最低位决定加 X 并逻辑右移 [C,P,Y]。',
    plain: '硬件乘法器只用 1 个 32 位 ALU + 64 位移位寄存器 [P:Y] 就能算 64 位乘积！每轮看乘数 Y 的最低位：为 1 就 P+=X，然后把 C、P、Y 一起右移 1 位。无符号乘法高 32 位 P≠0 即溢出（OF=CF=1）。',
  },
  'co-alu-div.png': {
    title: '32 位除法运算器逻辑结构（图2.12 · PDF P.54）',
    caption: '除数放 Y，64 位寄存器 [R:Q] 存余数与被除数/商；循环 32 轮左移、试商加减并写回商位。',
    plain: '除法正好是乘法的逆过程：先左移 [R:Q]，再用余数 R 试减除数 Y，够减就商 1、不够就商 0 并恢复余数。408 必考：除数为 0 触发异常；补码除法只有最大负数 −2^(n−1) ÷ (−1) 才会发生商溢出！',
  },
  'co-ieee754.png': {
    title: 'IEEE 754 单/双精度浮点数格式（图2.14 · PDF P.66）',
    caption: '32 位 float 按 1 位符号 S + 8 位移码阶码 E（偏置 127）+ 23 位尾数 M（隐含前导 1）拼接。',
    plain: '规格化值 = (−1)^S × (1.M)₂ × 2^(E−127)。记住四大特殊边界：E=0 且 M=0 是 ±0；E=0 且 M≠0 是非规格化数（指数固定 −126，无隐含 1）；E=255 且 M=0 是 ±∞；E=255 且 M≠0 是 NaN。',
  },
  'co-cache-assoc.png': {
    title: '2 路组相联 Cache 地址划分与比较器（图3.21 · PDF P.125）',
    caption: '主存地址拆为 [Tag 标记 | 组号 Index | 块内偏移 Offset]，按组号定位后并行比对组内多路 Tag。',
    plain: '计算 Cache 总容量时千万别漏掉附加位：每行除了数据块，还有 1 位有效位、写回法 1 位脏位、LRU 替换位以及 Tag 标记位！二维数组按行访问利用空间局部性命中率远高于按列访问。',
  },
  'co-tlb-cache.png': {
    title: 'TLB 快表、页表与 Cache 协同访存流程（图3.29 · PDF P.144）',
    caption: '虚拟地址先查 TLB 得物理页框号，拼上页内偏移得物理地址，再查 Cache 命中与否。',
    plain: '408 必背组合表：TLB 命中一定说明该页在主存（不会缺页）；TLB 缺失查慢表后可能命中也可能缺页；Cache 命中一定意味着页已在主存（绝不会 Cache 命中却缺页）。',
  },
  'single-bus-datapath.png': {
    title: '单总线 CPU 数据通路与微操作节拍（PDF P.221）',
    caption: '同一时钟周期内总线只能传输一个数据，每个节拍写清“谁放上总线、谁接收、ALU 做什么”。',
    plain: '把内部总线想象成一条单行道：想算 R0 + R1，不能同一拍把两个数都送上总线，必须第一拍把 R0 存进暂存器 Y，第二拍再把 R1 送上总线并让 ALU 算 Y + Bus 存入 Z，第三拍写回目标寄存器。',
  },
  'single-cycle-datapath.png': {
    title: '单周期 CPU 数据通路与控制信号（PDF P.225）',
    caption: '控制器译码后发出多路选择器 Mux、寄存器写使能 RegWrite、ALUOp、MemRead/MemWrite 等信号。',
    plain: '一条指令顺着“取指 → 译码读寄存器 → ALU 计算/算有效地址 → 访存 → 写回”流过全套硬件部件。单周期 CPU 的时钟周期必须迁就最慢指令（通常是 load 指令）的完整延迟。',
  },
  'interrupt-priority.png': {
    title: '多级中断响应、屏蔽字与嵌套轨迹（PDF P.254 / P.314）',
    caption: '多个中断同时到达按硬件排队判优；服务期间用屏蔽字动态控制哪些高优先级请求可嵌套打断。',
    plain: '关中断 → 保存断点 PC（硬件中断隐指令）→ 形成入口地址 → 保存现场（软件）→ 开中断允许高优先级嵌套。屏蔽字中 1 表示屏蔽（不让它打断自己）、0 表示允许打断，自己那一位固定为 1！',
  },
  'co-pipeline.png': {
    title: '五段流水线时空图与冒险处理（图5.22 · PDF P.261）',
    caption: 'IF/ID/EX/MEM/WB 五段并行重叠，吞吐率趋近每拍 1 条指令，但受结构/数据/控制冒险制约。',
    plain: '普通 ALU→ALU 数据冒险靠旁路转发（EX→EX）实现 0 停顿；但 Load-Use（lw 后紧跟用该寄存器的算术指令）数据在 MEM 末才出来，即便有转发也必须插 1 个气泡（stall）！',
  },
  'co-bus-timing.png': {
    title: '总线异步互锁定时与突发传送（图6.3 · PDF P.297）',
    caption: '突发（Burst）事务只发送一次首地址，随后连续传输整块数据，大幅提升有效总线带宽。',
    plain: '算总线带宽看清单位：B/s = 工作频率 × (数据总线宽度/8)。在地址数据复用总线上，单次传送每字都要发地址，而突发传送发一次首地址后连续拍出多个字，非常适合 Cache 缺块填充！',
  },
  'co-dma-steal.png': {
    title: 'DMA 周期挪用（Cycle Stealing）机制（图7.10 · PDF P.319）',
    caption: 'DMA 控制器只在需要读写主存的瞬间“借用”1 个存取周期，不抢占整个程序执行权。',
    plain: '相比程序中断“每传 1 字节就打断 CPU 一次”，DMA 让外设直接和主存成块倒数据。如果此时 CPU 正好在用 Cache 或内部寄存器不访存，周期挪用甚至对 CPU 零阻塞！',
  },
  'co-dma-flow.png': {
    title: 'DMA 数据块传送完整三阶段流程（图7.12 · PDF P.320）',
    caption: '① CPU 预处理初始化 DMA 参数 → ② DMA 自主完成整块数据传送 → ③ 传完发一次后处理中断。',
    plain: '408 必考点：DMA 的预处理和后处理仍由 CPU 完成，但整块（如 4KB 扇区）数据传输期间 CPU 完全解放去跑别的进程，整个数据块只需最后向 CPU 发 1 次中断！',
  },

  // ==================== 操作系统 (11 图) ====================
  'os-syscall.png': {
    title: '异常（内中断）与外中断机制对比（图1.3 · PDF P.29）',
    caption: '系统调用属于自愿性内中断（Trap 陷阱），由硬件自动保存断点并从用户态切入内核态。',
    plain: '用户程序不能直接操作硬件，必须执行访管指令（trap/syscall）陷入内核态。记住三类异常返回地址：故障（如缺页）修复后重执【当前指令】；陷阱（系统调用）返回【下一条指令】；终止直接杀进程。',
  },
  'process-states.png': {
    title: '进程三态/五态转换与调度队列（PDF P.54）',
    caption: '就绪（等 CPU）、运行（占 CPU）、阻塞（等 I/O 或资源）三态按事件流转。',
    plain: '408 最爱考的非法转换：阻塞态绝不能直接跳到运行态！I/O 完成后必须先唤醒回就绪队列排队，再由调度程序分派进入运行态；时间片耗尽则是运行态直接退回就绪态。',
  },
  'os-pv-sync.png': {
    title: '生产者-消费者 PV 信号量标准范式（PDF P.120）',
    caption: '用 empty/full 控制同步资源，用 mutex 控制缓冲区互斥；必须先 P(资源) 再 P(mutex)。',
    plain: '写 408 PV 大题铁律：两个 P 操作绝不能颠倒！如果先 P(mutex) 拿了锁再 P(empty) 发现缓冲区满被阻塞，就会抱着锁睡死，消费者拿不到锁也进不来，立刻死锁！V 操作顺序则可以互换。',
  },
  'os-deadlock.png': {
    title: '死锁资源分配图与环路化简（图2.14 / 图2.15 · PDF P.163）',
    caption: '进程请求边（P→R）与资源分配边（R→P）构成有向图；可完全化简则无死锁。',
    plain: '有环只是死锁的必要条件而非充分条件（如果每类资源有多个实例，有环也可能不死锁）；但若每类资源只有 1 个实例，有环就是死锁的充要条件！银行家算法通过试分配+找安全序列来避免死锁。',
  },
  'os-paging-tlb.png': {
    title: '引入快表 TLB 的分页地址变换机构（图3.9 · PDF P.198）',
    caption: '逻辑地址拆为页号 P 与页内偏移 W；先并行查快表 TLB，未命中再查主存页表并回填 TLB。',
    plain: '二级页表时页号再拆成“页目录号 + 二级页号”：若 TLB 未命中且页在主存，单级页表需访存 2 次（查页表+取数据），二级页表需访存 3 次（查目录+查页表+取数据）；若 TLB 命中则只需 1 次访存！',
  },
  'LRU-trace.png': {
    title: 'LRU 页面置换轨迹（PDF P.229）',
    caption: '每次命中刷新最近使用次序；缺页且页框已满时，淘汰最久未被访问的页面。',
    plain: '就像书桌只有 3 个位置：翻到桌上的书（命中）就把它的时间戳更新到最新；桌上满了又要拿新书（缺页），就收走最久没碰过的那本。LRU 满足栈算法性质，绝不会出现 Belady 异常。',
  },
  'CLOCK-trace.png': {
    title: 'CLOCK（最近未用 NRU）时钟置换（PDF P.230）',
    caption: '循环指针扫过页框：遇到访问位 1 就清 0 给“第二次机会”，遇到访问位 0 即淘汰。',
    plain: '改进型 CLOCK 同时看（访问位 A, 修改位 M），4 轮扫描严格按：(0,0) 优先 → 找 (0,1) 同时把扫过的 A 清 0 → 再找 (0,0) → 最后找 (0,1)。优先换出没被修改的干净页以省去写回磁盘开销。',
  },
  'os-fat.png': {
    title: '文件分配表 FAT 显式链接结构（图4.12 · PDF P.275）',
    caption: '把所有盘块的下一块指针集中存入常驻内存的 FAT 表，查链定位无需逐块读磁盘。',
    plain: '隐式链接要顺着磁盘一块块读指针；FAT 把整张链表搬进内存，顺着 FAT 表项直接算到第 k 块的物理盘块号，支持随机访问！缺点是磁盘容量很大时 FAT 表本身会占较多内存。',
  },
  'os-inode.png': {
    title: 'UNIX 混合索引节点 inode 结构（图4.15 · PDF P.277）',
    caption: '直接地址项直指小文件数据块，一级/二级/三级间址逐级展开支撑超大文件寻址。',
    plain: '408 必考计算题：先算每块能放多少地址项 N = 盘块大小 / 指针大小；再区分目标逻辑块落在直接（1次读盘）、一级间址（2次读盘）、二级间址（3次读盘）还是三级间址（4次读盘）！',
  },
  'os-io-stack.png': {
    title: 'I/O 软件四层层次结构（PDF P.322）',
    caption: '用户层 I/O → 设备独立性软件 → 设备驱动程序 → 中断处理程序，逐层屏蔽硬件差异。',
    plain: '应用调 read() 经系统调用进入设备独立性层（做逻辑名映射、权限检查、缓冲管理），再交设备驱动翻译成控制器寄存器命令；硬件完成后触发中断处理程序唤醒阻塞进程。',
  },
  'os-disk-sstf.png': {
    title: 'SSTF 磁盘调度算法寻道轨迹（图5.23 · PDF P.355）',
    caption: '每次优先服务距离当前磁头最近磁道的请求，大幅减少总寻道距离但可能导致远端饥饿。',
    plain: '对比四种常见调度：FCFS 按到达顺序；SSTF 贪心找最近（可能饥饿）；SCAN 电梯双向扫到端点再折返（LOOK 到最远请求就折返）；C-SCAN 循环扫描只单向服务、返程直接回起点！',
  },

  // ==================== 计算机网络 (14 图) ====================
  'GBN-window.png': {
    title: '后退 N 帧协议（GBN）累计确认与回退重传（PDF P.77）',
    caption: '接收窗口 W_R=1 只收按序帧；发送窗口 W_T ≤ 2^n − 1，超时从最早未确认帧起全部重传。',
    plain: '收件人非常死板，缺了 2 号帧时后面到的 3、4 号全扔掉，一直重复回发 ACK1。等 2 号超时后，发送方只好退回去把 2、3、4 全部重发一遍。',
  },
  'SR-window.png': {
    title: '选择重传协议（SR）双窗口与独立确认（PDF P.78）',
    caption: '接收方缓存乱序到达帧并逐帧单独确认，发送方仅重传超时丢失的那一帧；W_T, W_R ≤ 2^(n−1)。',
    plain: '比 GBN 聪明得多：2 号丢了，后到的 3、4 先存进接收缓存并各自回 ACK3、ACK4；发送方只补发 2 号帧，收齐后把 2、3、4 一起按序交付并整体向前大滑窗！',
  },
  'CSMA-CD.png': {
    title: '以太网 CSMA/CD 争用期 2τ 与最小帧长（PDF P.102）',
    caption: '有线广播信道边发边听，最晚在 2τ（一个往返传播时延）内必能检测到碰撞。',
    plain: '最小帧长 = 2τ × 数据率（10Mbps 以太网 51.2μs → 64 字节）。如果帧太短，发完还没等到碰撞信号传回来就以为成功了！发生碰撞后执行截断二进制指数退避，重传 16 次失败则丢弃。',
  },
  'cn-wlan-rts.png': {
    title: '802.11 无线局域网 CSMA/CA 与 RTS/CTS 预约（图3.27 · PDF P.108）',
    caption: '无线信道无法边发边检测碰撞，用 DIFS + 随机退避 + RTS/CTS + NAV 虚拟载波监听解决隐蔽站问题。',
    plain: '无线局域网中 A 和 C 都听不到对方却都给 B 发数据（隐蔽站）。先发短帧 RTS 预约，B 广播 CTS 让周围所有站设置 NAV 沉默倒计时，再发长数据帧 DATA，最后隔最短间隔 SIFS 回 ACK！注意 802.11 帧有 3/4 个 MAC 地址字段。',
  },
  'cn-switch.png': {
    title: '以太网交换机自学习与转发（图3.35 · PDF P.131）',
    caption: '按收到帧的【源 MAC + 入接口】更新交换表，按【目的 MAC】精准单播转发或泛洪广播。',
    plain: '408 必考细节：交换机查的是帧头里的 MAC 地址（数据链路层），每个接口独享一个冲突域，但默认所有接口同属一个广播域（划 VLAN 才能隔广播域）；泛洪时绝不会从入接口再发回去！',
  },
  'cn-ip-header.png': {
    title: 'IPv4 数据报首部格式与分片三字段（图4.5 · PDF P.149）',
    caption: '20B 固定首部中，首部长度单位 4B、总长度单位 1B、片偏移单位 8B，MF=1 表还有后续片。',
    plain: '分片计算口诀：除最后一片外，每片数据载荷必须是 8 字节的整数倍（如 MTU=1500 时最大有效载荷 = ⌊(1500−20)/8⌋×8 = 1480B）！片偏移 = 本片首字节偏移 ÷ 8；每经过一台路由器 TTL 减 1 并重算首部校验和。',
  },
  'cn-routing-table.png': {
    title: '路由器转发与 CIDR 最长前缀匹配（图4.28 / 表4.7 · PDF P.227）',
    caption: '目的 IP 逐条与掩码按位“与”，多条命中时选前缀最长项；跨跳时 IP 不变、MAC 逐跳更新。',
    plain: '路由聚合把多条同下一跳的连续子网合并成更短前缀，查表时反过来选前缀最长的那条（最具体）。跨路由器转发时，源/目的 IP 始终是端到端主机 IP，而数据链路层源/目的 MAC 每过一跳全部改写！',
  },
  'TCP-handshake.png': {
    title: 'TCP 三次握手与序号确认（PDF P.250）',
    caption: 'SYN(seq=x) → SYN+ACK(seq=y, ack=x+1) → ACK(seq=x+1, ack=y+1)，双向确认收发能力。',
    plain: 'SYN=1 报文段虽然不带应用数据，但消耗 1 个序号，所以对方确认号要 +1！第三次握手可以顺便携带应用数据（若不带数据则不消耗序号），也能防止历史失效 SYN 滞留网中导致服务器空耗资源。',
  },
  'TCP-close.png': {
    title: 'TCP 四次挥手与 TIME-WAIT 2MSL（PDF P.251）',
    caption: '全双工连接需各自关闭发送方向：FIN → ACK（半关闭）→ FIN → ACK，主动方等待 2MSL。',
    plain: 'FIN 同样消耗 1 个序号。服务器收到第一个 FIN 回 ACK 后进入 CLOSE-WAIT 半关闭态，仍可继续发未发完的数据；主动关闭方发完最后一个 ACK 后必须等 2MSL，确保最后一个 ACK 丢失时能重发。',
  },
  'cn-tcp-congestion.png': {
    title: 'TCP 拥塞控制 cwnd 演化曲线（图5.11 · PDF P.257）',
    caption: '慢开始指数翻倍至 ssthresh，拥塞避免每 RTT 线性 +1；超时回 1，3 个重复 ACK 快恢复减半。',
    plain: '408 每年必算图：发送窗口 swnd = min(rwnd, cwnd)。一旦超时：ssthresh = cwnd/2 且 cwnd 骤降回 1；若收到 3 个冗余 ACK（快重传）：ssthresh = cwnd/2，TCP Reno 下 cwnd 直接设为新 ssthresh 并线性 +1！',
  },
  'DNS-hierarchy.png': {
    title: 'DNS 层次结构与递归/迭代解析（PDF P.284）',
    caption: '主机→本地 DNS 采用递归查询，本地 DNS→根→顶级域→权威 DNS 采用迭代查询并缓存。',
    plain: 'DNS 优先用 UDP 53 端口（无须建连开销小）。当缓存全空时，本地 DNS 替主机依次问根、问 .com 顶级域、问权威 DNS，往返共 4 轮 8 个报文；有缓存时直接命中本地 DNS 省去外网查询。',
  },
  'cn-email-smtp.png': {
    title: '电子邮件发送与读取协议体系（图6.10 · PDF P.297）',
    caption: '发信端与邮件服务器间用 SMTP（推协议，TCP 25），收件人从邮箱取信用 POP3 / IMAP（拉协议）。',
    plain: '记住“推用 SMTP，拉用 POP3/IMAP”！用户代理 → 发送方邮件服务器、发送方服务器 → 接收方服务器这两段都走 SMTP；接收方用户代理去邮箱取信才用 POP3（TCP 110）或 IMAP（TCP 143）；网页邮箱收发则经 HTTP。',
  },
};

const defaultFigure: Record<string, string> = {
  数据结构: 'ds-seqlist.png',
  计算机组成原理: 'single-cycle-datapath.png',
  操作系统: 'process-states.png',
  计算机网络: 'TCP-handshake.png',
};

const familyFigureFallback: Record<string, string> = {
  array: 'ds-seqlist.png',
  linkedlist: 'ds-linkedlist.png',
  stackqueue: 'ds-stack.png',
  kmp: 'ds-kmp.png',
  tree: 'ds-tree-traversal.png',
  bst: 'ds-bst.png',
  search: 'ds-binarysearch.png',
  hash: 'ds-hash.png',
  dijkstra: 'dijkstra-table.png',
  topological: 'topological-sort.png',
  critical: 'critical-path.png',
  mst: 'ds-mst.png',
  graph: 'ds-graph-adjlist.png',
  quicksort: 'ds-quicksort.png',
  heap: 'ds-heap.png',
  sorting: 'ds-quicksort.png',
  arithmetic: 'co-alu-mul.png',
  memory: 'co-cache-assoc.png',
  isa: 'single-cycle-datapath.png',
  datapath: 'single-cycle-datapath.png',
  pipeline: 'co-pipeline.png',
  interrupt: 'interrupt-priority.png',
  bus: 'co-bus-timing.png',
  dma: 'co-dma-steal.png',
  syscall: 'os-syscall.png',
  scheduling: 'process-states.png',
  sync: 'os-pv-sync.png',
  page: 'os-paging-tlb.png',
  filesystem: 'os-inode.png',
  io_request: 'os-io-stack.png',
  disk: 'os-disk-sstf.png',
  csma: 'CSMA-CD.png',
  window: 'GBN-window.png',
  switch: 'cn-switch.png',
  routing: 'cn-routing-table.png',
  fragment: 'cn-ip-header.png',
  dhcp: 'cn-routing-table.png',
  tcp: 'TCP-handshake.png',
  dns: 'DNS-hierarchy.png',
  application: 'cn-email-smtp.png',
};

export function figuresFor(question: Question) {
  if (question.figures.length) return question.figures.filter((f) => Boolean(figureNotes[f]));
  const key = question.family.toLowerCase();
  return [familyFigureFallback[key] ?? defaultFigure[question.subject] ?? 'ds-seqlist.png'];
}
