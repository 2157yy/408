import type { Question } from '../types';

export interface ChapterEnrichment {
  focus: string;
  pitfall: string;
  labs?: { id: string; title: string }[];
  figures?: string[];
}

/**
 * 2027 王道 408 四本教材章节考纲重点、易错点与 55 张原书图解 / 28 讲交互动画联动映射
 * 章节号与书签页码严格对应 book/ 目录下四本 2027 高清带书签 PDF
 */
export const CHAPTER_META: Record<string, ChapterEnrichment> = {
  // 数据结构 (ds)
  'ds-1': {
    focus: '逻辑结构 vs 存储结构、时间复杂度递推（主定理/循环嵌套）与空间复杂度（递归栈深度）。',
    pitfall: '区分逻辑结构（线性/树/图）与物理存储（顺序/链式/索引/散列）；原地工作指辅助空间 O(1)。',
  },
  'ds-2': {
    focus: '顺序表随机存取 O(1) 与插入删除 O(n)；单/双/循环链表指针操作与双指针快慢技巧（408 算法大题高频）。',
    pitfall: '双指针找中点/倒数第 k 个结点/原地逆置是 408 代码题最常见模板，务必注意头结点与“先连后断”指针顺序。',
    figures: ['ds-seqlist.png', 'ds-linkedlist.png'],
  },
  'ds-3': {
    focus: '卡特兰数出栈合法序列、循环队列判空/判满公式、中缀转后缀表达式求值、稀疏矩阵三元组与对称矩阵下标映射。',
    pitfall: '矩阵压缩存储务必先看“行优先还是列优先”以及“数组下标从 0 还是从 1 开始”！',
    figures: ['ds-stack.png', 'ds-queue.png'],
  },
  'ds-4': {
    focus: 'KMP 模式匹配原理、手工计算 next[] 与优化后的 nextval[] 数组及最多/最少比较次数。',
    pitfall: '注意王道教材串下标从 1 开始（next[1]=0）；求 nextval 时若 pat[j]==pat[next[j]] 须继续回溯。',
    labs: [{ id: 'kmp', title: 'KMP 模式匹配与 next[]' }],
    figures: ['ds-kmp.png'],
  },
  'ds-5': {
    focus: '二叉树性质（n0=n2+1）、先/中/后/层序遍历与非递归栈实现、线索二叉树前驱后继、树/森林与二叉树转换、哈夫曼树 WPL 与并查集路径压缩。',
    pitfall: '后序线索二叉树找后继必须借助三叉链表或父结点；哈夫曼编码前缀性只保证无歧义，WPL 唯一但树形不唯一。',
    figures: ['ds-tree-traversal.png', 'ds-huffman.png'],
  },
  'ds-6': {
    focus: '邻接矩阵/邻接表/十字链表时空复杂度、BFS/DFS 生成树、Prim/Kruskal 最小生成树、Dijkstra/Floyd 最短路、拓扑排序与 AOE 关键路径。',
    pitfall: 'Dijkstra 不适用于负权边；关键路径缩短工期必须同时缩短所有并行关键路径上的公共关键活动。',
    labs: [
      { id: 'dijkstra', title: 'Dijkstra 最短路' },
      { id: 'topological', title: '拓扑排序' },
      { id: 'critical', title: '关键路径' },
    ],
    figures: ['ds-graph-adjlist.png', 'ds-mst.png', 'dijkstra-table.png', 'dijkstra-graph.png', 'topological-sort.png', 'critical-path.png'],
  },
  'ds-7': {
    focus: '折半查找判定树与 ASL 计算、BST/AVL 平衡旋转（LL/RR/LR/RL）、红黑树五条性质、B 树/B+ 树阶数与结点关键字范围、散列表冲突解决与装填因子。',
    pitfall: '折半查找判定树左右子树高度差最多为 1；计算散列表失败 ASL 时分母是散列函数模数 p 而非表长！',
    labs: [{ id: 'avl', title: 'AVL 平衡二叉树旋转' }],
    figures: ['ds-binarysearch.png', 'ds-bst.png', 'ds-avl-rot.png', 'ds-btree.png', 'ds-hash.png'],
  },
  'ds-8': {
    focus: '八大内部排序的稳定性、时空复杂度、趟数特征（快排枢轴归位、堆调整、归并趟数、基数排序）以及外部多路平衡归并、败者树与最佳归并树。',
    pitfall: '快排一趟至少确定一个元素的最终位置；最佳归并树若初始归并段不足需补 (k-1)-(m-1)%(k-1) 个虚段。',
    labs: [
      { id: 'insertion', title: '直接插入排序' },
      { id: 'quicksort', title: '快速排序 Partition' },
      { id: 'heap', title: '大根堆建堆与筛选' },
    ],
    figures: ['ds-quicksort.png', 'ds-heap.png', 'ds-huffman.png'],
  },

  // 计算机组成原理 (co)
  'co-1': {
    focus: '冯·诺依曼结构、透明性概念、CPI / MIPS / 主频 / 基准程序执行时间换算与性能加速比（Amdahl 定律）。',
    pitfall: '区分主频（Hz）与时钟周期（s）；数据通路宽度、字长、存储字长三者定义不同不可混为一谈。',
  },
  'co-2': {
    focus: '补码加减溢出判别（双符号位/最高位进位异或）、定点数乘除法器、C 语言有/无符号转换、IEEE 754 单/双精度浮点数格式（偏置 127/1023）、对阶舍入与大小端对齐。',
    pitfall: 'IEEE 754 最小正规格化数是 2^-126；补码除法只有最大负数 −2^(n-1) 除以 −1 才会发生商溢出！',
    labs: [{ id: 'ieee754', title: 'IEEE 754 浮点数拆解' }],
    figures: ['co-alu-mul.png', 'co-alu-div.png', 'co-ieee754.png'],
  },
  'co-3': {
    focus: 'DRAM 刷新方式、低位交叉多体并行存储、Cache 直接/全相联/组相联地址划分（Tag/组号/块内偏移）与总容量计算、写回/写直达、页式虚拟存储器与 TLB 快表协同。',
    pitfall: 'Cache 总容量必须加上有效位（1b）、脏位（写回法 1b）、替换位（LRU）与 Tag 标记位，别只算数据区！',
    labs: [{ id: 'cache', title: '2 路组相联 Cache 映射' }],
    figures: ['co-cache-assoc.png', 'co-tlb-cache.png'],
  },
  'co-4': {
    focus: '定长/扩展操作码编码区间计算、各类数据寻址方式（基址/变址/相对寻址偏移计算）、x86 汇编条件跳转与函数栈帧调用过程、CISC vs RISC 特征对比。',
    pitfall: '相对寻址目标地址 = (PC) + 偏移量，注意取指后 PC 已自动加上当前指令字节长度！',
    labs: [{ id: 'cpu', title: 'CPU 取指与执行通路' }],
    figures: ['single-cycle-datapath.png', 'ds-stack.png'],
  },
  'co-5': {
    focus: '单总线/专用数据通路微操作节拍、硬布线 vs 微程序控制器、异常与中断响应流程、五段流水线结构/数据/控制冒险及转发停顿周期计算。',
    pitfall: 'Load-Use 数据冒险即使有旁路转发（Forwarding）仍需插入 1 个气泡（stall）；分支延迟槽与预测失败排空周期务必画时空图核对。',
    labs: [
      { id: 'cpu', title: '单总线 CPU 数据通路' },
      { id: 'pipeline', title: '五段流水线冒险与转发' },
      { id: 'interrupt', title: '多级中断响应与屏蔽字' },
    ],
    figures: ['single-bus-datapath.png', 'single-cycle-datapath.png', 'co-pipeline.png', 'interrupt-priority.png'],
  },
  'co-6': {
    focus: '系统总线分类、同步/异步/半同步定时协议、突发传送与总线带宽（工作频率 × 总线宽度 / 8）计算。',
    pitfall: '总线带宽按字节/秒（B/s）还是位/秒（b/s）看清单位；地址与数据复用总线在突发传输中只发一次首地址。',
    figures: ['co-bus-timing.png'],
  },
  'co-7': {
    focus: 'I/O 端口统一编址 vs 独立编址、程序查询/中断/DMA 三种控制方式 CPU 开销计算、多级中断屏蔽字设置与实际执行轨迹。',
    pitfall: 'DMA 预处理与后处理由 CPU 完成，数据块传输阶段仅周期挪用内存总线，每次挪用 1 个存取周期而非整块时间！',
    labs: [
      { id: 'dma', title: 'DMA 周期挪用与流程' },
      { id: 'interrupt', title: '中断响应过程' },
    ],
    figures: ['co-dma-steal.png', 'co-dma-flow.png', 'interrupt-priority.png'],
  },

  // 操作系统 (os)
  'os-1': {
    focus: '操作系统并发与共享核心特征、用户态/内核态切换条件（访管指令/中断/异常）、微内核 vs 宏内核、系统调用执行全过程与开机引导流程。',
    pitfall: '特权指令只能在内核态执行；系统调用本身触发自愿性内中断（trap），由硬件自动完成态切换。',
    figures: ['os-syscall.png'],
  },
  'os-2': {
    focus: '进程三态/五态转换、内核级 vs 用户级线程、CPU 调度算法（FCFS/SJF/SRTN/RR/多级反馈队列）、PV 信号量经典同步模型（生产者消费者/读者写者/哲学家）、死锁必要条件与银行家算法。',
    pitfall: 'PV 题务必先申请资源信号量、再申请互斥锁 mutex，顺序颠倒必死锁！就绪→运行只能由调度器触发，阻塞不能直接进运行。',
    labs: [
      { id: 'process', title: '进程五态转换' },
      { id: 'pv', title: 'PV 有界缓冲区' },
      { id: 'banker', title: '银行家算法安全序列' },
    ],
    figures: ['process-states.png', 'os-pv-sync.png', 'os-deadlock.png'],
  },
  'os-3': {
    focus: '动态分区首次/最佳/最坏/邻近适应算法、多级页表结构与访存次数、请求分页缺页中断处理、OPT/FIFO/LRU/CLOCK（改进型）页面置换算法与 Belady 异常、工作集与抖动。',
    pitfall: 'LRU 不会发生 Belady 异常；改进型 CLOCK 扫描四轮顺序为：(0,0) → (0,1)并将访问位清0 → (0,0) → (0,1)。',
    labs: [
      { id: 'paging', title: 'TLB 快表与二级页表' },
      { id: 'lru', title: 'LRU 页面置换' },
      { id: 'clock', title: 'CLOCK 页面置换' },
    ],
    figures: ['os-paging-tlb.png', 'LRU-trace.png', 'CLOCK-trace.png'],
  },
  'os-4': {
    focus: '索引节点 inode 与混合索引（直接/一级/二级/三级间址）最大文件长度计算、硬链接 vs 软链接（符号链接）引用计数、连续/链式（FAT）/索引物理分配、成组链接法与打开文件表结构。',
    pitfall: '系统打开文件表保存文件偏移量与打开计数；不同进程各自打开同一文件时偏移量独立，父子进程共享同一表项。',
    figures: ['os-inode.png', 'os-fat.png'],
  },
  'os-5': {
    focus: 'I/O 四层软件层次、单/双缓冲流水时间计算、SPOOLing 假脱机系统组成、磁盘读取总时间（寻道+旋转延迟+传输）与 SSTF/SCAN/C-SCAN 调度算法、SSD 磨损均衡。',
    pitfall: '双缓冲读一块最小周期 = max(T, C) + M；平均旋转延迟为半圈时间 1/(2×转速)。',
    labs: [{ id: 'dma', title: 'DMA 周期挪用与传送' }],
    figures: ['os-io-stack.png', 'os-disk-sstf.png', 'co-dma-flow.png'],
  },

  // 计算机网络 (cn)
  'cn-1': {
    focus: '电路/报文/分组交换时延对比、发送时延 vs 传播时延 vs 排队时延计算、OSI 七层与 TCP/IP 四层/五层协议栈对应关系及各层 PDU 名称。',
    pitfall: '提高链路带宽只减小发送时延，不改变电磁波在信道中的传播时延！',
  },
  'cn-2': {
    focus: '奈奎斯特定理（理想低通 2W log2 V）与香农定理（有噪 W log2(1+S/N)）极限速率计算、曼彻斯特/差分曼彻斯特编码、波特率 vs 比特率、中继器/集线器冲突域。',
    pitfall: '题目同时给出信噪比与码元离散电平数时，须分别用奈氏与香农公式计算并取较小值！',
  },
  'cn-3': {
    focus: 'CRC 循环冗余校验计算、停等/GBN/SR 滑动窗口最大窗口尺寸与信道利用率、CSMA/CD 争用期 2τ 与最小帧长、802.11 CSMA/CA 退避与 RTS/CTS、以太网交换机自学习与 VLAN 广播域隔离。',
    pitfall: 'GBN 发送窗口 ≤ 2^n − 1；SR 发送与接收窗口均 ≤ 2^(n−1)。交换机隔离冲突域但默认不隔离广播域！',
    labs: [
      { id: 'gbn', title: 'GBN 回退重传' },
      { id: 'sr', title: 'SR 选择重传' },
      { id: 'csma', title: 'CSMA/CA 退避预约' },
    ],
    figures: ['GBN-window.png', 'SR-window.png', 'CSMA-CD.png', 'cn-wlan-rts.png', 'cn-switch.png'],
  },
  'cn-4': {
    focus: 'IPv4 分片（MF/DF/片偏移 8B 单位）、CIDR 无类域间路由聚合与最长前缀匹配、子网划分、DHCP/NAT/ARP 跨网段解析过程、RIP 距离向量 vs OSPF 链路状态 vs BGP 路径向量。',
    pitfall: 'IP 分片除最后一片外，每片数据载荷长度必须是 8 字节的整数倍；跨网段转发时目的 IP 不变、目的 MAC 逐跳更新！',
    labs: [{ id: 'routing', title: '路由表最长前缀匹配' }],
    figures: ['cn-ip-header.png', 'cn-routing-table.png'],
  },
  'cn-5': {
    focus: 'TCP 报文首部序号/确认号计算、三次握手与四次挥手状态机（TIME-WAIT 2MSL）、流量控制 rwnd 与拥塞控制 cwnd（慢开始/拥塞避免/快重传/快恢复）、UDP 首部与伪首部校验。',
    pitfall: 'SYN 和 FIN 报文段即使不携带应用数据也会各消耗 1 个序号；超时的 ssthresh 减半且 cwnd 置 1，3-ACK 快恢复 cwnd 降为新 ssthresh。',
    labs: [
      { id: 'tcp', title: 'TCP 三次握手' },
      { id: 'tcp-close', title: 'TCP 四次挥手' },
      { id: 'tcp-congestion', title: 'TCP 拥塞控制曲线' },
    ],
    figures: ['TCP-handshake.png', 'TCP-close.png', 'cn-tcp-congestion.png'],
  },
  'cn-6': {
    focus: 'DNS 递归/迭代查询过程、FTP 控制/数据双连接、SMTP/POP3/IMAP 邮件协议、HTTP 非持续/持续连接（流水线）RTT 往返耗时计算。',
    pitfall: 'DNS 优先使用 UDP 53 端口，区域传送或超长报文使用 TCP；SMTP 推协议发信，POP3/IMAP 拉协议取信。',
    labs: [{ id: 'dns', title: 'DNS 域名解析' }],
    figures: ['DNS-hierarchy.png', 'cn-email-smtp.png'],
  },
};

/**
 * 将 200 道 408 真题精准映射到对应 2027 王道教材的章节号
 * 所有 200 道题均已在 bookRef 中精准标明 "第X章"
 */
export function inferQuestionChapter(q: Question): number | null {
  const m = q.bookRef?.match(/第(\d+)章/);
  if (m) return Number(m[1]);

  const text = `${q.family} ${q.familyTitle} ${q.summary}`.toLowerCase();
  if (q.subjectKey === 'ds' || q.subject === '数据结构') {
    if (/排序|sort|快排|堆|heap|归并/.test(text)) return 8;
    if (/查找|search|hash|散列|bst|avl|红黑|b树|b\+/.test(text)) return 7;
    if (/图|dijkstra|prim|kruskal|拓扑|关键路径|bfs|dfs|floyd/.test(text)) return 6;
    if (/树|tree|二叉|哈夫曼|huffman|森林|并查集/.test(text)) return 5;
    if (/kmp|串|模式匹配/.test(text)) return 4;
    if (/栈|队列|stack|queue|矩阵/.test(text)) return 3;
    if (/链表|线性表|数组|双指针|顺序表|中位数|三元组/.test(text)) return 2;
    return 1;
  }
  if (q.subjectKey === 'co' || q.subject === '计算机组成原理') {
    if (/dma|中断|i\/o/.test(text)) return 7;
    if (/总线/.test(text)) return 6;
    if (/cpu|流水线|数据通路|微程序|控制器/.test(text)) return 5;
    if (/指令|寻址|汇编|risc|cisc|过程调用/.test(text)) return 4;
    if (/cache|主存|存储|虚拟|tlb/.test(text)) return 3;
    if (/浮点|补码|ieee|定点数|乘|除/.test(text)) return 2;
    return 1;
  }
  if (q.subjectKey === 'os' || q.subject === '操作系统') {
    if (/磁盘|i\/o|缓冲|spooling/.test(text)) return 5;
    if (/文件|inode|目录|索引|fat/.test(text)) return 4;
    if (/内存|页|lru|clock|置换|分段/.test(text)) return 3;
    if (/进程|线程|调度|pv|信号量|死锁|同步|互斥/.test(text)) return 2;
    return 1;
  }
  if (q.subjectKey === 'cn' || q.subject === '计算机网络') {
    if (/dns|http|ftp|smtp|pop3|邮件|应用层/.test(text)) return 6;
    if (/tcp|udp|拥塞|握手|挥手|传输层/.test(text)) return 5;
    if (/ip|路由|cidr|arp|nat|ospf|rip|bgp|dhcp|分片|网络层/.test(text)) return 4;
    if (/帧|gbn|sr|csma|802\.11|以太网|交换机|vlan|crc|链路/.test(text)) return 3;
    if (/编码|香农|奈奎斯特|物理层/.test(text)) return 2;
    return 1;
  }
  return null;
}
