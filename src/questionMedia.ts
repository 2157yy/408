import type { AnimationKind } from './four08/animationData';
import type { Question } from './types';

const labTitles: Record<AnimationKind, string> = {
  // 数据结构 (8)
  dijkstra: 'Dijkstra 单源最短路',
  topological: '拓扑排序（Kahn 队列法）',
  critical: 'AOE 网关键路径',
  insertion: '直接插入排序',
  heap: '大根堆建堆与筛选',
  quicksort: '快速排序 Partition 双指针',
  kmp: 'KMP 模式匹配与 next[]',
  avl: 'AVL 平衡二叉树旋转',
  // 计算机组成原理 (6)
  cpu: '单总线 CPU 取指执行',
  interrupt: '多级中断响应与屏蔽字',
  cache: '2 路组相联 Cache 地址拆分',
  pipeline: '五段流水线时空图与转发',
  ieee754: 'IEEE 754 浮点数编码拆解',
  dma: 'DMA 周期挪用与整块传送',
  // 操作系统 (6)
  process: '进程五态转换状态机',
  pv: 'PV 信号量生产者-消费者',
  lru: 'LRU 页面置换轨迹',
  clock: 'CLOCK 时钟置换扫描',
  paging: 'TLB 快表与二级页表变换',
  banker: '银行家算法安全序列',
  // 计算机网络 (8)
  csma: '802.11 CSMA/CA 退避与预约',
  gbn: 'GBN 后退 N 帧重传',
  sr: 'SR 选择重传双窗口',
  routing: 'CIDR 最长前缀匹配',
  tcp: 'TCP 三次握手',
  'tcp-close': 'TCP 四次挥手',
  'tcp-congestion': 'TCP 拥塞控制 cwnd 曲线',
  dns: 'DNS 递归 + 迭代解析',
};

export function relatedLab(question: Question): { id: AnimationKind; title: string } | null {
  const family = question.family.toLowerCase();
  const text = `${question.summary} ${question.familyTitle}`;
  let id: AnimationKind | undefined;

  // 数据结构
  if (family === 'dijkstra') id = 'dijkstra';
  else if (family === 'topological') id = 'topological';
  else if (family === 'critical') id = 'critical';
  else if (family === 'quicksort') id = 'quicksort';
  else if (family === 'heap') id = 'heap';
  else if (family === 'kmp') id = 'kmp';
  else if (family === 'bst') id = 'avl';
  else if (family === 'sorting') {
    id = /堆|置换-选择/.test(text) ? 'heap' : /快排|快速/.test(text) ? 'quicksort' : 'insertion';
  }
  // 计算机组成原理
  else if (family === 'datapath' || family === 'isa') id = 'cpu';
  else if (family === 'pipeline') id = 'pipeline';
  else if (family === 'interrupt') id = 'interrupt';
  else if (family === 'dma') id = 'dma';
  else if (family === 'arithmetic') id = 'ieee754';
  else if (family === 'memory') {
    if (/LRU/i.test(text) && /TLB/i.test(text)) id = 'lru';
    else if (/TLB|虚存|缺页/.test(text) && !/Cache/i.test(text)) id = 'paging';
    else id = 'cache';
  }
  // 操作系统
  else if (family === 'scheduling' || family === 'syscall') id = 'process';
  else if (family === 'sync') {
    id = /死锁|哲学家/.test(text) ? 'banker' : 'pv';
  } else if (family === 'page') {
    if (/clock/i.test(text)) id = 'clock';
    else if (/二级页表|页目录|分页|mmap|虚拟地址|TLB/.test(text)) id = 'paging';
    else id = 'lru';
  } else if (family === 'io_request' && /DMA/i.test(text)) {
    id = 'dma';
  }
  // 计算机网络
  else if (family === 'csma') id = 'csma';
  else if (family === 'window') id = /\bsr\b|选择重传/i.test(text) ? 'sr' : 'gbn';
  else if (family === 'routing' || family === 'fragment' || family === 'dhcp') id = 'routing';
  else if (family === 'tcp') {
    if (/拥塞|快重传|快速重传|cwnd/i.test(text)) id = 'tcp-congestion';
    else if (/释放|挥手|关闭/.test(text)) id = 'tcp-close';
    else id = 'tcp';
  } else if (family === 'dns') id = 'dns';

  return id ? { id, title: labTitles[id] } : null;
}
