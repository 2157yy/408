# 考研纸上复习室（408 · 英语二 · 政治 · 数学）

面向考研备考的一体化全科复习工作台，采用左侧大侧边栏切换四大科目，后端基于 Cloudflare Pages Functions + Cloudflare D1 实现独立账号与跨设备无冲突云端同步，并针对手机及老款 iPad 进行极致加载与渲染优化。

## 核心模块

- **计算机 408 专业课**
  - **真题卡片（200 题）：** 四科掌握度进度条、按科目/章节/年份/题型/未掌握筛选、完整题干与 103 张本地题图、逐步解析与教材图解。
  - **王道 2027 考纲知识库：** 提取 `book/` 下四本 2027 王道高清教材的全部 26 章目录与 PDF 精准页码，串联核心考点、避坑提醒、原书图解与一键刷本章真题。
  - **动画实验室（18 讲）：** 覆盖 Dijkstra、关键路径、拓扑排序、排序/堆、LRU/CLOCK、PV、CPU 数据通路、TCP 握手/挥手、GBN/SR、CSMA/CA 与 DNS 解析。
- **考研英语（二）十年真题书架（2017–2026）**
  - **三层实木真题书架：** 10 套英语二真题按年懒加载（首屏目录仅 4 KB），450 题逐题详解、433 段逐段译文（首次隐藏、交卷解锁后默认隐藏且可自由切换）。
  - **点词即译 & 生词本：** 单击卷中任意单词即时弹出考研大纲释义/熟词僻义并收入生词本；生词本支持卡片列表与翻卡自测，内置「模糊再背 / 跳过下一个 / 彻底掌握」三态复习与键盘快捷键。
  - **长难句精析本 & AI 诊断日志：** 一键收藏任意句子自动高亮从句主干；每次提交自动生成能力雷达、错因归类与考研分数预测。
- **考研政治 & 考研数学：** 已在左侧大侧边栏预留独立学科工作区与模块规划，后续持续补充内容。
- **跨设备云端同步：** 基于 Cloudflare D1 独立账号体系（PBKDF2 密码哈希 + HttpOnly Cookie），支持单飞队列防冲突同步，手机/平板/电脑随时无缝续刷。

## 本地运行

```sh
npm install
npm run dev
```

生产构建与预览：

```sh
npm run build
npm run preview
```

## 项目结构

```text
src/
  App.tsx                        左侧大侧边栏与四科主工作台
  AccountModal.tsx               云端账号登录/注册与密码管理
  cloudSync.ts                   Cloudflare D1 同步控制器
  AnimationLab.tsx               408 算法与协议 18 讲交互动画
  ComingSoonSubject.tsx          考研政治 / 数学预留工作区
  four08/
    TextbookKnowledgeView.tsx    2027 王道四本教材 26 章考纲知识库
    chapterMeta.ts               章节考点/易错点与真题章节映射
  english/
    EnglishStudio.tsx            考研英语（二）路由与主容器
    api.ts                       按年懒加载真题引擎与单飞云同步
    aiEngine.ts                  AI 实力评估与分数预测引擎
    components/                  书架、真题卷、独立计时器、生词本、长难句本、AI 日志
functions/api/[[route]].ts       Cloudflare Pages Functions (Auth + D1 Sync API)
public/
  408/textbook-outline.json      四本 2027 王道教材 PDF 书签目录与页码
  english/data/                  4KB 书架索引 + 按年拆分真题 + 词典 + 高频词宝典
  questions.json                 408 真题元数据与解析
  question-details.json          408 完整题干与配图索引
book/                            本地 4 本 2027 王道教材 PDF（.gitignore 忽略）
sources/                         本地英语原卷 PDF 与整理源材料（.gitignore 忽略）
```

## 技术栈

React 19、TypeScript、Vite 7、Cloudflare Pages Functions、Cloudflare D1。
