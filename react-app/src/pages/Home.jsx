import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import MouseTrail from '../components/MouseTrail'
import Weather, { useWeather } from '../components/Weather'
import DragList from '../components/DragList'
import CardLayout from '../components/CardLayout'
import DailyChallenge from '../components/DailyChallenge'
import './Home.css'

const SKILLS = [
  'VibeCode', 'AgentCode', 'CodeGen', 'PromptEng',
  'CtxEng', 'RAG', 'MultiAgent', 'CLIAgent',
  'React', 'Three.js', 'Vite',
]

// 作品入口（合并原「精选作品」与「技术实践」两区块，路由去重，统一用 CardLayout 渲染）
// 每项 to 唯一；practice 为原技术实践卡的技术描述，融入 children 内容区
const ENTRIES = [
  {
    title: '飞机大战',
    techTags: ['Three.js', 'AgentCode', 'Game'],
    keywords: ['Three.js', '引擎', '碰撞', '粒子', '星空', '弹幕'],
    to: '/game',
    span: '3',
    desc: 'AI Agent 从零构建的 Three.js 3D 射击游戏，含粒子爆炸、星空穿梭、切页自动暂停修复',
    practice: '自研 900 粒星空穿梭背景 + 粒子爆炸系统，支持相机震动与场景雾效。切页自动暂停、WebGL 上下文丢失自恢复。',
    footer: { meta: ['2026-10-10', '8 min'], link: '查看演示' },
  },
  {
    title: '番茄时钟',
    techTags: ['React', 'Hooks', 'localStorage'],
    keywords: ['React', 'Hooks', '专注', '计时', '节奏', '休息'],
    to: '/pomodoro',
    span: '3',
    desc: 'Agent 生成的番茄工作法计时器，含模式自动流转与完成数持久化',
    practice: '基于结束时间戳驱动的计时器，切后台恢复仍准确。完成计数采用脏标记延迟持久化，值域 0~99999 自愈。',
    footer: null,
  },
  {
    title: '在线简历',
    techTags: ['CSS Grid', 'A4'],
    keywords: ['CSS', 'Grid', 'A4', '打印', '排版', '简历'],
    to: '/resume',
    span: '3',
    desc: 'A4 尺寸个人简历，打印适配',
    practice: null,
    footer: null,
  },
  {
    title: '南昌旅游',
    techTags: ['React', 'Gallery', 'A11y'],
    keywords: ['Nanchang', '南昌', '旅游', '攻略', '灯箱', '行程'],
    to: '/nanchang',
    span: '3',
    desc: '三日行程 + 景点速查 + 交通住宿攻略，12 张手账风攻略图支持灯箱浏览',
    practice: '图集由 GALLERY 常量驱动，图片 loading="lazy"；灯箱 role="dialog" aria-modal="true"，Esc 关闭、←/→ 切换、打开时焦点落入关闭按钮并按需锁定背景滚动。',
    footer: { meta: ['2026-10-26', '图文页'], link: '查看攻略' },
  },
  {
    title: '提示词工程文档',
    techTags: ['Markdown', 'Docs', 'Prompt'],
    keywords: ['Prompt', 'Markdown', 'Docs', '手册', 'LLM', '实战'],
    to: '/docs',
    span: '3',
    desc: 'Agent 检索网络资料后撰写并渲染的 Prompt Engineering 实战手册',
    practice: '围绕角色设定、结构化输出、上下文管理与提示链组织实战示例，每类手法配可复用的模板；文档以 Markdown 维护，经 React 19 + Vite 的 raw 导入通道渲染，与本站示例同一套构建流程。',
    footer: { meta: ['2026-10-12', '5 min'], link: '阅读全文' },
  },
  {
    title: '2048 小游戏',
    techTags: ['Canvas2D', 'React Hooks'],
    keywords: ['2048', 'puzzle', 'canvas', '滑动', '合并', '撤销'],
    to: '/2048',
    span: '3',
    desc: 'Canvas 2D + 触控/键盘双输入的轻量级 2048，含切后台自动暂停与进度恢复、3 次撤销',
    practice: '引擎与页面壳解耦（参照飞机大战架构），脏标记延迟持久化到 localStorage；切后台/失焦双路去重暂停，回前台从快照恢复棋盘。',
    footer: null,
  },
  {
    title: '俄罗斯方块',
    techTags: ['BitOps', 'Canvas2D', 'React Hooks'],
    keywords: ['Tetris', '位运算', 'bitmask', 'canvas', '消行', '踢墙'],
    to: '/tetris',
    span: '3',
    desc: '位运算驱动的经典俄罗斯方块，10bit 行棋盘 + 16bit 方块查表，含天气联动配色主题',
    practice: '碰撞检测、旋转踢墙、消行判定全部通过整数位运算完成，单帧逻辑 <1ms；7-bag 随机序列，切后台自动暂停，方块配色随 Open-Meteo 天气码切换。',
    footer: null,
  },
  {
    title: '贪吃蛇',
    techTags: ['Canvas2D', 'InputBuffer', 'React Hooks'],
    keywords: ['Snake', '贪吃蛇', 'canvas', '节拍', '缓冲队列', '街机'],
    to: '/snake',
    span: '3',
    desc: '经典贪吃蛇重制：固定节拍 + 方向输入缓冲队列，快速连按不反向自杀',
    practice: '移动节拍由结束时间戳驱动，切后台恢复不跳帧；方向输入经容量 2 缓冲队列逐拍消费，杜绝 180° 反向自杀；撞墙/撞身判定 O(蛇长)。',
    footer: null,
  },
  {
    title: '打砖块',
    techTags: ['Canvas2D', 'Physics', 'React Hooks'],
    keywords: ['Breakout', '打砖块', '物理', '弹射', '关卡', '街机'],
    to: '/breakout',
    span: '3',
    desc: '固定步长物理引擎驱动的打砖块：240Hz 定步积分防穿透，5 关布局 + 无尽挑战',
    practice: '1/240s 固定步长积分 + 单 rAF 渲染循环；切后台自动暂停并快照，7 天内可续玩；砖块配色随 Open-Meteo 天气码切换。',
    footer: null,
  },
  {
    title: '记忆翻牌',
    techTags: ['React', 'Hooks', 'A11y'],
    keywords: ['Memory', '翻牌', '配图', '无障碍', '键盘', 'aria'],
    to: '/memory',
    span: '3',
    desc: '16 张牌 8 对图标，纯键盘也能玩的记忆配对',
    practice: '引擎与页面壳解耦 + Fisher–Yates 洗牌 + 800ms 翻回锁定窗口；棋盘 role=grid + roving tabindex，方向键导航 + Enter/Space 翻牌，aria-live polite 播报配对结果。',
    footer: { meta: ['2026-10-26', '4 min'], link: '开始挑战' },
  },
  {
    title: '打地鼠',
    techTags: ['DOM', 'React Hooks', 'A11y'],
    keywords: ['Whack', '地鼠', '连击', '30秒', '点按', '街机'],
    to: '/whack',
    span: '3',
    desc: '30 秒限时打地鼠：3×3 洞位随机出鼠，金鼠 3 倍分，连击 4 次起额外加分',
    practice: '纯 DOM 实现（不用 Canvas，读屏可解释）：结束时间戳驱动倒计时，切后台冻结；棋盘 role=grid + roving tabindex，方向键导航 + Enter/Space 敲击；统计与最佳分脏标记延迟落盘。',
    footer: { meta: ['2026-10-30', '3 min'], link: '开始挑战' },
  },
  {
    title: '数字华容道',
    techTags: ['DOM', 'React Hooks', 'Puzzle'],
    keywords: ['Puzzle', '华容道', '滑块', '触控', '计时', '益智'],
    to: '/puzzle',
    span: '3',
    desc: '3×3 数字滑块拼图：点按空格相邻方块或滑动换位，排好 1~8 记录步数与用时',
    practice: '打乱从完成态随机合法移动 80 次保证可解，禁止即时反向撤回；计时首次有效移动启动、Date.now 双字段驱动，切后台冻结不跳秒；本页不写任何存储键。',
    footer: { meta: ['2026-11-01', '3 min'], link: '开始挑战' },
  },
  {
    title: '关灯挑战',
    techTags: ['DOM', 'React Hooks', 'Puzzle'],
    keywords: ['LightsOut', '关灯', '翻转', '解谜', '触控', '逻辑'],
    to: '/lightsout',
    span: '3',
    desc: '点按一格翻转它和上下左右的灯，把所有灯熄灭即过关，4×4 / 5×5 / 6×6 三档限时挑战',
    practice: '从「全灭」态施加 N 次合法翻转生成棋盘，因此必然可解；限时倒计时由页面 tick 驱动、切后台冻结；撤销回退灯态但不返还步数，每局 3 次；最佳记录与累计埋点脏标记延迟落盘。',
    footer: { meta: ['2026-11-02', '3 min'], link: '开始挑战' },
  },
  {
    title: '连连看',
    techTags: ['DOM', 'React Hooks', 'Puzzle'],
    keywords: ['LinkLink', '连连看', '配对', '连通', '触控', '消除'],
    to: '/lianliankan',
    span: '3',
    desc: '点两张相同的图案，路径不超过两次转弯即可消除，6×6 / 6×7 / 6×8 三档限时清盘',
    practice: '引擎与页面壳解耦：BFS 判定 ≤2 转弯连通（支持绕出棋盘边界）、成对生成与可解性校验、无解自动洗牌；倒计时由页面 tick 驱动、切后台冻结；最佳记录与累计埋点脏标记延迟落盘。',
    footer: { meta: ['2026-11-03', '3 min'], link: '开始挑战' },
  },
  {
    title: '四连棋',
    techTags: ['DOM', 'React Hooks', 'AI'],
    keywords: ['Connect4', '四连棋', '棋盘', 'AI', '连子', '对战'],
    to: '/connect4',
    span: '3',
    desc: '6×7 棋盘轮流落子，先连成四子一线者获胜；轻松 / 挑战 / 专家三档 AI，3 分钟限时',
    practice: '引擎与页面壳解耦：每步在 6×7 棋盘上枚举 69 个四连窗口判胜负，AI 按难度分级决策（专家档向前算 4 步），电脑落子前有思考延迟；倒计时由页面 tick 驱动、切后台冻结；最佳记录按难度分别落盘。',
    footer: { meta: ['2026-11-03', '3 min'], link: '开始挑战' },
  },
  {
    title: '推箱子',
    techTags: ['DOM', 'React Hooks', 'Puzzle'],
    keywords: ['Sokoban', '推箱子', '网格', '撤销', '滑动', '益智'],
    to: '/sokoban',
    span: '3',
    desc: '12 关网格推箱：三档限时 120 / 150 / 180 秒，把箱子推到目标点过关，支持无限撤销与重开',
    practice: '引擎与页面壳解耦：12 关均经独立 BFS 求解器验证可通关，par 即最小步数；每次有效移动入撤销栈并完整回退玩家/箱子/步数/推箱数；倒计时由页面 tick 驱动、切后台冻结；通关寄语走一言 API，超时降级本地句子池并按日缓存；最佳记录与累计埋点脏标记延迟落盘。',
    footer: { meta: ['2026-11-05', '3 min'], link: '开始挑战' },
  },
  {
    title: '黑白棋',
    techTags: ['DOM', 'React Hooks', 'Board Game'],
    keywords: ['Reversi', '黑白棋', '翻转', '夹吃', '棋盘', '对战'],
    to: '/reversi',
    span: '3',
    desc: '8×8 黑白棋：点按合法空格夹吃翻转，终局子多者胜；轻松 / 挑战 / 专家三档 AI，3 分钟限时',
    practice: '引擎与页面壳解耦：八方向夹吃扫描、对手无子自动跳过、双方无子按棋子数结算；AI 按难度分级（专家档 alpha-beta 向前算 3 步），电脑落子前有 520ms 思考延迟；150ms 落子节流；倒计时由页面 tick 驱动、切后台冻结；最佳记录按难度分别落盘。',
    footer: { meta: ['2026-11-07', '3 min'], link: '开始挑战' },
  },
  {
    title: '扫雷',
    techTags: ['DOM', 'React Hooks', 'Puzzle'],
    keywords: ['Minesweeper', '扫雷', '雷区', '插旗', '撤销', '逻辑'],
    to: '/minesweeper',
    span: '3',
    desc: '7×7 / 8×8 / 8×10 三档雷区（8~20 颗雷）：首点安全、数字提示、触屏标记插旗，撤销最多 3 次',
    practice: '引擎与页面壳解耦：首次翻开排除首点及其八邻域后才布雷，空白格洪泛展开；翻开/插旗操作入撤销栈，回退首次翻开会重置雷区与计时；倒计时由页面 tick 驱动、切后台冻结；最佳记录与累计埋点脏标记延迟落盘。',
    footer: { meta: ['2026-11-08', '3 min'], link: '开始挑战' },
  },
  {
    title: '迷宫寻路',
    techTags: ['DOM', 'React Hooks', 'Puzzle'],
    keywords: ['Maze', '迷宫', '寻路', '滑动', '步数', '随机'],
    to: '/maze',
    span: '3',
    desc: '每局随机生成 5×5 / 6×6 / 7×7 完美迷宫：单指滑动、点按相邻格或方向键移动，步数越少分越高',
    practice: '引擎与页面壳解耦：DFS 回溯生成保证全格连通的完美迷宫，BFS 最短路作为参考步数 par；四方向移动 60ms 节流，撞墙不计步；每局 3 次提示并扣分；生成中 / 无记录 / 生成失败三态完整；倒计时由页面 tick 驱动、切后台冻结；最佳记录与累计埋点脏标记延迟落盘。',
    footer: { meta: ['2026-11-09', '3 min'], link: '开始挑战' },
  },
  {
    title: '数独',
    techTags: ['DOM', 'React Hooks', 'Puzzle'],
    keywords: ['Sudoku', '数独', '逻辑', '候选数', '推理', '唯一解'],
    to: '/sudoku',
    span: '3',
    desc: '9×9 数独：三档挖空 36 / 46 / 52（已知 45 / 35 / 29），限时 300 / 480 / 600 秒，错误 3 次判负',
    practice: '引擎与页面壳解耦：回溯法生成终盘，按中心对称成对挖空并用解计数器复核唯一解；笔记候选、3 次提示与 50 步撤销栈，撤销不恢复错误计数防刷分；格子用 div[role=gridcell] + roving tabindex，全部写入收敛到 ≥40px 数字面板；切后台/失焦双路去重暂停并遮蔽盘面；通关寄语走一言 API（3s 超时），降级本地句子池并按日缓存；最佳记录与累计埋点脏标记延迟落盘。',
    footer: { meta: ['2026-11-10', '3 min'], link: '开始挑战' },
  },
  {
    title: '五子棋',
    techTags: ['DOM', 'React Hooks', 'Board Game'],
    keywords: ['Gomoku', '五子棋', '连珠', 'α-β 搜索', '启发式评估', '双人对战', '回合制计时'],
    to: '/gomoku',
    span: '3',
    desc: '15×15 五子棋：三档 AI（随机/启发式/α-β 深度 4）+ 双人本地对战，黑白各 60s/回合（剩余时间累加到下回合），AI 思考超时 3s 自动回退',
    practice: '引擎与页面壳解耦：四向成五判定 + α-β 搜索（剪枝 40 候选内）+ 启发式评估（活四×1e6/活三×8e3/阻四×1.5e5）；双人与单人 AI 共用状态机与悔棋栈（每次撤销 2 步）；回合计时双方独立、回合间时间银行累计；切后台/失焦双路去重暂停（不遮蔽棋盘，防用户抄题）；AI 3s 超时自动回退 medium 评估并闪烁 HUD；对局时长 ≥120s 自动写入番茄钟 session 数组，番茄钟统计条"今日 N 个番茄钟"口径切换为"N 个番茄钟 / 最近 24h"；最佳记录与累计埋点脏标记延迟落盘。',
    footer: { meta: ['2026-11-12', '3 min'], link: '开始挑战' },
  },
  {
    title: '接水管',
    techTags: ['DOM', 'React Hooks', 'Puzzle'],
    keywords: ['Pipe Connect', '管道', '旋转', '连通判定', 'BFS', '倒计时'],
    to: '/pipe',
    span: '3',
    desc: '接水管益智：旋转每段管子，把蓝色源点连通到橙色终点，水流点亮整条管道。三档尺寸（4×4 / 5×5 / 6×6）+ 倒计时 + 10 次撤销 + 键盘无障碍 + 番茄钟联动',
    dataKeywords: 'Pipe 管道 旋转 连通',
    footer: { meta: ['2026-11-13', '3 min'], link: '开始挑战' },
  },
  {
    title: '数织',
    techTags: ['DOM', 'React Hooks', 'Puzzle'],
    keywords: ['Nonogram', 'Picross', '数织', '推理', '行列提示', '像素画'],
    to: '/nonogram',
    span: '3',
    desc: '数织推理：根据每行每列的数字提示涂黑格子，还原隐藏图案。三档尺寸（5×5 / 10×10 / 15×15）+ 撤销 + 提示 + 进度自动保存 + 键盘无障碍',
    dataKeywords: 'Nonogram 数织 推理 像素',
    footer: { meta: ['2026-11-17', '3 min'], link: '开始挑战' },
  },
  {
    title: '跳棋',
    techTags: ['DOM', 'React Hooks', 'Board Game'],
    keywords: ['Checkers', '跳棋', '吃子', '连跳', '升王', 'AI'],
    to: '/checkers',
    span: '3',
    desc: '西洋跳棋：强制吃子 + 连跳 + 升王，三档 AI（随机 / 两层 / 四层 α-β）。每日残局按权威日期生成固定盘面，失败自动降级本地日期',
    dataKeywords: 'Checkers 跳棋 吃子 升王',
    footer: { meta: ['2026-11-17', '3 min'], link: '开始对局' },
  },
  {
    title: '一笔画',
    techTags: ['DOM', 'React Hooks', 'Puzzle'],
    keywords: ['One Stroke', '一笔画', '欧拉路径', '每日关卡', '笔不离纸'],
    to: '/one-stroke',
    span: '3',
    desc: '一笔画解谜：从起点出发、笔不离纸走完所有边，三档网格关卡 + 每日关卡（权威日期 + 失败降级）+ 撤销/重置 + 键盘无障碍',
    dataKeywords: 'OneStroke 一笔画 欧拉 每日关卡',
    footer: { meta: ['2026-11-18', '3 min'], link: '开始画线' },
  },
  {
    title: '消消乐',
    techTags: ['DOM', 'React Hooks', 'Puzzle'],
    keywords: ['Match 3', '消消乐', '三消', '连锁', '限步'],
    to: '/match3',
    span: '3',
    desc: '三消挑战：8×8 棋盘交换相邻宝石，三连消除 + 连锁下落，三档目标分与限步，中途存档 24 小时内可继续',
    dataKeywords: 'Match3 消消乐 三消 连锁',
    footer: { meta: ['2026-11-18', '3 min'], link: '开始挑战' },
  },
  {
    title: '生命游戏',
    techTags: ['Canvas', 'React Hooks', 'Simulation'],
    keywords: ['Game of Life', '生命游戏', '元胞自动机', '康威', 'RLE'],
    to: '/life-game',
    span: '3',
    desc: '康威元胞自动机：7 种经典图案 + 随机细胞 + 四档速度，可点击编辑、导入 RLE，切后台自动暂停并记录演化统计',
    dataKeywords: 'GameOfLife 生命游戏 元胞自动机 RLE',
    footer: { meta: ['2026-11-19', '3 min'], link: '观察演化' },
  },
  {
    title: '汉诺塔',
    techTags: ['DOM', 'React Hooks', 'Puzzle'],
    keywords: ['Tower of Hanoi', '汉诺塔', '递归', '最优步数', '存档'],
    to: '/hanoi-game',
    span: '3',
    desc: '经典汉诺塔：3~8 盘六档难度，点柱子拿放圆盘，键盘 1/2/3 操作；按最少步数计分，进度自动保存 24 小时',
    dataKeywords: 'Hanoi 汉诺塔 递归 最少步数',
    footer: { meta: ['2026-11-20', '3 min'], link: '挑战最优' },
  },
  {
    title: '钢琴块',
    techTags: ['DOM', 'React Hooks', 'Arcade'],
    keywords: ['Piano Tiles', '钢琴块', '别踩白块', '节奏', '反应'],
    to: '/piano-tiles',
    span: '3',
    desc: '别踩白块街机模式：4 轨道黑块连续下落且越落越快，点中黑块得分，点白块或漏点即结束；本地保存最高分与进度',
    dataKeywords: 'PianoTiles 钢琴块 别踩白块 节奏 反应',
    footer: { meta: ['2026-11-23', '2 min'], link: '开始弹奏' },
  },
  {
    title: '数回',
    to: '/slitherlink',
    keywords: ['Slitherlink', '数回', '闭合环', '逻辑谜题'],
    techTags: ['SVG', 'React Hooks', 'Puzzle'],
    desc: 'Slitherlink 数回：点阵网格逻辑谜题，按数字提示在邻边连线形成闭合环；三态标记、撤销、每日轮换关卡',
    dataKeywords: 'Slitherlink 数回 闭合环 逻辑谜题 点阵 连线',
    span: '3',
    footer: { meta: ['2026-11-24', '3 min'], link: '连接闭合环' },
  },
  {
    title: '井字棋',
    to: '/tic-tac-toe',
    keywords: ['TicTacToe', '井字棋', 'Minimax', '人机对战'],
    techTags: ['Minimax', 'React Hooks', 'Board'],
    desc: 'Tic-Tac-Toe 井字棋：3×3 / 4×4 人机对战，Minimax AI 三档难度，完整撤销栈，每日 API 种子',
    dataKeywords: 'TicTacToe 井字棋 人机对战 Minimax 三档难度',
    span: '3',
    footer: { meta: ['2026-11-25', '2 min'], link: '来一局' },
  },
  {
    title: '西蒙记忆',
    to: '/simon-says',
    keywords: ['SimonSays', '西蒙记忆', '序列记忆', '节奏'],
    techTags: ['DOM', 'WebAudio', 'Memory'],
    desc: 'Simon Says 西蒙记忆：四色按钮序列逐轮加长，3 点生命、节奏递增，键盘 1-4 与触控双操作',
    dataKeywords: 'SimonSays 西蒙记忆 序列记忆 节奏 记忆训练',
    span: '3',
    footer: { meta: ['2026-11-26', '2 min'], link: '记住序列' },
  },
  {
    title: '泡泡龙',
    to: '/bubble-shooter',
    keywords: ['BubbleShooter', '泡泡龙', '消除', '弹射', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Bubble Shooter 泡泡龙：8 列蜂窝盘面瞄准发射，同色 3 连消除、悬空气泡坠落，每 8 发顶部下压一行',
    dataKeywords: 'BubbleShooter 泡泡龙 消除 弹射 街机 蜂窝 三连',
    span: '3',
    footer: { meta: ['2026-11-27', '3 min'], link: '开始弹射' },
  },
  {
    title: '见缝插针',
    to: '/pin-circle',
    keywords: ['PinCircle', '见缝插针', '旋转圆盘', '时机', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Pin Circle 见缝插针：圆盘匀速旋转，从底部射针扎进缝隙；夹角过小即碰撞，每关插满过关并加速换向',
    dataKeywords: 'PinCircle 见缝插针 旋转圆盘 时机 街机 射针',
    span: '3',
    footer: { meta: ['2026-12-01', '3 min'], link: '开始插针' },
  },
  {
    title: '猜数字',
    to: '/bulls-cows',
    keywords: ['BullsCows', '猜数字', '推理', 'A/B 反馈', '逻辑'],
    techTags: ['React Hooks', 'Puzzle', 'A11y'],
    desc: 'Bulls & Cows 猜数字：4/5 位不重复数字，A 数字与位置全对、B 数字对位置错，限步内推理出谜底',
    dataKeywords: 'BullsCows 猜数字 推理 A/B 反馈 逻辑 限步',
    span: '3',
    footer: { meta: ['2026-12-02', '3 min'], link: '开始推理' },
  },
  {
    title: '棍子英雄',
    to: '/stick-hero',
    keywords: ['StickHero', '棍子英雄', '蓄力', '搭桥', '手感', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Stick Hero 棍子英雄：按住蓄力让木棍变长，松手搭向缺口，长度落在平台范围内才能通行，完美落点额外加分',
    dataKeywords: 'StickHero 棍子英雄 蓄力 搭桥 手感 街机 缺口',
    span: '3',
    footer: { meta: ['2026-12-03', '3 min'], link: '开始蓄力' },
  },
  {
    title: '接水果',
    to: '/fruit-catch',
    keywords: ['FruitCatch', '接水果', '篮子', '接物', '反应', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Fruit Catch 接水果：拖动篮子接住下落水果得分、躲避炸弹，连击加成与金色水果，落速随时间递增',
    dataKeywords: 'FruitCatch 接水果 篮子 接物 反应 街机 炸弹 连击',
    span: '3',
    footer: { meta: ['2026-12-04', '3 min'], link: '开始接水果' },
  },
  {
    title: '飞行躲避',
    to: '/sky-dodge',
    keywords: ['SkyDodge', '飞行躲避', '飞船', '陨石', '躲避', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Sky Dodge 飞行躲避：操控飞船左右穿梭躲开下落陨石，拾取护盾抵挡撞击，生存越久速度越快，考验反应与走位',
    dataKeywords: 'SkyDodge 飞行躲避 飞船 陨石 躲避 护盾 生存 街机',
    span: '3',
    footer: { meta: ['2026-12-06', '3 min'], link: '开始躲避' },
  },
  {
    title: '层叠塔',
    to: '/stack-tower',
    keywords: ['StackTower', '层叠塔', '堆叠', '落下', '裁切', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Stack Tower 层叠塔：方块左右摆动，点击落下堆叠，未对齐部分被裁切，越叠越高、越快，考验时机与精度',
    dataKeywords: 'StackTower 层叠塔 堆叠 落下 裁切 完美 连击 街机',
    span: '3',
    footer: { meta: ['2026-12-07', '3 min'], link: '开始堆叠' },
  },
  {
    title: '气球射击',
    to: '/balloon-pop',
    keywords: ['BalloonPop', '气球射击', '瞄准', '连击', '限时', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Balloon Pop 气球射击：限时移动准星击破上升的气球，连击加分、金色气球加时、炸弹扣分，考验瞄准与节奏',
    dataKeywords: 'BalloonPop 气球射击 瞄准 连击 金色气球 炸弹 限时 街机',
    span: '3',
    footer: { meta: ['2026-12-08', '3 min'], link: '开始射击' },
  },
  {
    title: 'Flappy 小鸟',
    to: '/flappy-bird',
    keywords: ['FlappyBird', 'Flappy', '小鸟', '飞行', '管道', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Flappy Bird 小鸟：点击扇翅穿过管道间隙，重力下落与碰撞判定，考节奏，看你能飞多远',
    dataKeywords: 'FlappyBird 小鸟 飞行 管道 扇翅 重力 街机',
    span: '3',
    footer: { meta: ['2026-12-09', '3 min'], link: '开始飞行' },
  },
  {
    title: '节奏大师',
    to: '/rhythm-tap',
    keywords: ['RhythmTap', '节奏大师', '音游', '判定', '连击', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Rhythm Tap 节奏大师：四轨音符下落，在判定线按下对应键，Perfect / Good / Miss 判定与准确率评分',
    dataKeywords: 'RhythmTap 节奏大师 音游 判定 Perfect Good Miss 连击 准确率 街机',
    span: '3',
    footer: { meta: ['2026-12-10', '3 min'], link: '开始打拍' },
  },
  {
    title: '投篮',
    to: '/basketball-shot',
    keywords: ['BasketballShot', '投篮', '抛物线', '瞄准', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Basketball Shot 投篮：拖拽瞄准抛物线出手，命中移动篮筐得分，连中加成，考验手感与预判',
    dataKeywords: 'BasketballShot 投篮 抛物线 瞄准 篮筐 连中 街机',
    span: '3',
    footer: { meta: ['2026-12-10', '3 min'], link: '开始投篮' },
  },
  {
    title: '跑酷',
    to: '/endless-runner',
    keywords: ['EndlessRunner', '跑酷', '跳跃', '躲避', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Endless Runner 跑酷：自动奔跑，点击跳跃与二段跳躲避地面尖刺和低空飞鸟，速度递增距离计分',
    dataKeywords: 'EndlessRunner 跑酷 跳跃 二段跳 障碍 距离 街机',
    span: '3',
    footer: { meta: ['2026-12-11', '3 min'], link: '开始奔跑' },
  },
  {
    title: '弹球打靶',
    to: '/pinball-target',
    keywords: ['PinballTarget', '弹球', '打靶', '挡板', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Pinball Target 弹球打靶：移动挡板接球反弹，击碎彩色靶块得分，清空过关，球速与关卡递增',
    dataKeywords: 'PinballTarget 弹球 打靶 挡板 反弹 靶块 关卡 街机',
    span: '3',
    footer: { meta: ['2026-12-12', '3 min'], link: '开始击球' },
  },
  {
    title: '躲避球',
    to: '/dodgeball',
    keywords: ['Dodgeball', '躲避球', '走位', '反击', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Dodgeball 躲避球：左右走位躲避斜飞来球，冷却就绪发射反击球击碎来球得分，逐波过关球速递增',
    dataKeywords: 'Dodgeball 躲避球 走位 反击 波次 关卡 街机',
    span: '3',
    footer: { meta: ['2026-12-13', '3 min'], link: '开始躲避' },
  },
  {
    title: '射箭',
    to: '/archery',
    keywords: ['Archery', '射箭', '瞄准', '风力', '街机'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Archery 射箭：拖动瞄准上方游走的靶面，箭矢被风力横向推偏，按落点环数计分，连击奖励限时挑战',
    dataKeywords: 'Archery 射箭 瞄准 风力 环数 连击 街机',
    span: '3',
    footer: { meta: ['2026-12-14', '3 min'], link: '开始射箭' },
  },
  {
    title: '冰壶',
    to: '/ice-curl',
    keywords: ['Ice Curl', '冰壶', '力度', '碰撞', '物理'],
    techTags: ['Canvas2D', 'React Hooks', 'Physics'],
    desc: 'Ice Curl 冰壶：拖动控制方向与力度，壶石惯性滑行并相互碰撞，按圆心距进行多回合累计计分',
    dataKeywords: 'Ice Curl 冰壶 力度 惯性 碰撞 回合 物理',
    span: '3',
    footer: { meta: ['2026-12-15', '3 min'], link: '开始投壶' },
  },
  {
    title: '拼图',
    to: '/jigsaw-puzzle',
    keywords: ['Jigsaw', '拼图', '拖拽', '还原', '益智'],
    techTags: ['DOM', 'React Hooks', 'Puzzle'],
    desc: 'Jigsaw Puzzle 拼图：拖拽或点选交换打乱的图片碎片还原完整画面，三档网格难度，统计步数与用时',
    dataKeywords: 'Jigsaw 拼图 拖拽 点选 还原 图片 步数 益智',
    span: '3',
    footer: { meta: ['2026-12-16', '3 min'], link: '开始拼图' },
  },
  {
    title: '冲浪',
    to: '/surfing',
    keywords: ['Surfing', '冲浪', '躲避', '浪门', '连击'],
    techTags: ['Canvas2D', 'React Hooks', 'Action'],
    desc: 'Surfing 冲浪：横向走位躲开礁石、穿过浪门累计连击与加速，限时挑战与生命机制',
    dataKeywords: 'Surfing 冲浪 礁石 浪门 连击 加速 限时',
    span: '3',
    footer: { meta: ['2026-12-17', '3 min'], link: '开始冲浪' },
  },
  {
    title: '叠杯子',
    to: '/cup-stack',
    keywords: ['Cup Stack', '叠杯子', '节奏', '连击', '手速'],
    techTags: ['Canvas2D', 'React Hooks', 'Rhythm'],
    desc: 'Cup Stack 叠杯子：看准节奏指针进入目标区的瞬间叠杯，4-3-2-1 金字塔逐层堆叠，连击与完美判定计分',
    dataKeywords: 'Cup Stack 叠杯子 节奏 目标区 连击 完美 金字塔',
    span: '3',
    footer: { meta: ['2026-12-19', '3 min'], link: '开始叠杯' },
  },
  {
    title: '攀岩',
    to: '/rock-climbing',
    keywords: ['Rock Climbing', '攀岩', '换手', '落点', '撤销'],
    techTags: ['DOM', 'React Hooks', 'Strategy'],
    desc: 'Rock Climbing 攀岩：在岩壁上逐行换手向上，避开松动石块与空缺，有限撤销与限时高度挑战',
    dataKeywords: 'Rock Climbing 攀岩 抓手 松动 落点 撤销 高度',
    span: '3',
    footer: { meta: ['2026-12-21', '3 min'], link: '开始攀岩' },
  },
  {
    title: '滑板',
    to: '/skateboard',
    keywords: ['Skateboard', '滑板', '蓄力', '翻板', '特技'],
    techTags: ['Canvas2D', 'React Hooks', 'Action'],
    desc: 'Skateboard 滑板：蓄力起跳跨越沟壑、躲开路障，空中翻板整圈落地判定特技并累积连击',
    dataKeywords: 'Skateboard 滑板 蓄力 跳跃 沟壑 路障 翻板 特技 连击',
    span: '3',
    footer: { meta: ['2026-12-22', '3 min'], link: '开始滑板' },
  },
  {
    title: '走钢丝',
    to: '/tightrope',
    keywords: ['Tightrope', '走钢丝', '平衡', '重心', '撤销'],
    techTags: ['Canvas2D', 'React Hooks', 'Balance'],
    desc: 'Tightrope 走钢丝：风力持续推偏重心，左右压杆修正并在稳定时按节奏迈步，掉落即结束',
    dataKeywords: 'Tightrope 走钢丝 平衡 重心 风力 迈步 撤销',
    span: '3',
    footer: { meta: ['2026-12-23', '3 min'], link: '开始走钢丝' },
  },
  {
    title: '冰球',
    to: '/ice-hockey',
    keywords: ['IceHockey', '冰球', '推射', '反弹', '守门员'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Ice Hockey 冰球：拖动球杆推射冰球，借四壁反弹突破守门员封堵，连击加成与失球上限',
    dataKeywords: 'IceHockey 冰球 推射 反弹 守门员 连击 失球',
    span: '3',
    footer: { meta: ['2026-12-24', '3 min'], link: '开始比赛' },
  },
  {
    title: '潜水',
    to: '/diving',
    keywords: ['Diving', '潜水', '氧气', '珍珠', '下潜'],
    techTags: ['Canvas2D', 'React Hooks', 'Arcade'],
    desc: 'Diving 潜水：纵向下潜避开岩石，收集珍珠连击加分、气泡补氧，氧气耗尽或抵达目标深度结束',
    dataKeywords: 'Diving 潜水 氧气 珍珠 气泡 岩石 下潜',
    span: '3',
    footer: { meta: ['2026-12-26', '3 min'], link: '开始下潜' },
  },
  {
    title: '击剑',
    to: '/fencing',
    keywords: ['Fencing', '击剑', '读招', '反制', '三局两胜'],
    techTags: ['Canvas2D', 'React Hooks', 'Reaction'],
    desc: 'Fencing 击剑：读对手起手，在窗口内选格挡/后撤/突刺反制，三局两胜，读招越快加成越高',
    dataKeywords: 'Fencing 击剑 读招 反制 格挡 后撤 突刺',
    span: '3',
    footer: { meta: ['2026-12-28', '3 min'], link: '开始比赛' },
  },
]

const PIPELINE = [
  { num: '01', title: '需求理解', desc: 'Agent 解析自然语言指令，拆解为可执行子任务' },
  { num: '02', title: '代码生成', desc: '自动创建/修改组件、样式、路由，热更新即时验证' },
  { num: '03', title: '浏览器自测', desc: 'Headless 浏览器逐页点击，截图像素级校验渲染结果' },
  { num: '04', title: '构建部署', desc: '一键打包、分包优化、Nginx 配置，产物可直接上线' },
]

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

// 站点标题：品牌名取自导航栏，后缀为站点定位
const SITE_TITLE = 'React App · 前端作品集'

/**
 * 统计条数字滚动：50% 进入视口时 800ms ease-out 从 0 滚至目标值，仅触发 1 次
 * prefers-reduced-motion 或值为 0 时直接显示终值
 */
function AnimatedNumber({ value, suffix = '' }) {
  const ref = useRef(null)
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia(REDUCED_MOTION).matches || value === 0) {
      setDisplay(value)
      return
    }
    let played = false
    let rafId = 0
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || played) return
        played = true
        observer.disconnect()
        const start = performance.now()
        const DURATION = 800
        const tick = (now) => {
          const t = Math.min((now - start) / DURATION, 1)
          const eased = 1 - Math.pow(1 - t, 3) // ease-out cubic
          setDisplay(Math.round(value * eased))
          if (t < 1) rafId = requestAnimationFrame(tick)
        }
        rafId = requestAnimationFrame(tick)
      },
      { threshold: 0.5 },
    )
    observer.observe(el)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(rafId)
    }
  }, [value])

  return (
    <span ref={ref} className="bento-stat-num">
      {display}
      {suffix}
    </span>
  )
}

/**
 * 统计条天气摘要格：与天气卡片共享同一份 useWeather 状态
 * 四态：loading "…"占位（不可点击）/ error 提示（可点击定位）/ ok 温度+图标+城市
 *       / stale 缓存温度+图标+城市+「N 分钟前」，与卡片降级态同步
 */
function WeatherStatCell({ weather }) {
  const { summary } = weather

  const handleClick = () => {
    const el = document.getElementById('weather-card')
    if (!el) return // 目标不存在时静默忽略
    el.scrollIntoView({
      behavior: window.matchMedia(REDUCED_MOTION).matches ? 'auto' : 'smooth',
      block: 'nearest',
    })
    el.focus({ preventScroll: true })
  }

  if (summary.kind === 'loading') {
    return (
      <div className="bento-stat bento-stat-weather">
        <span className="bento-stat-num bento-weather-loading" aria-hidden="true">…</span>
        <span className="bento-stat-label" aria-hidden="true">实时天气</span>
        <span className="sr-only">天气加载中</span>
      </div>
    )
  }

  if (summary.kind === 'error') {
    return (
      <div className="bento-stat bento-stat-weather">
        <button
          type="button"
          className="bento-stat-weather-btn"
          onClick={handleClick}
          aria-label="天气暂不可用，点击定位到天气卡片"
        >
          <span className="bento-stat-num" aria-hidden="true">–</span>
          <span className="bento-stat-label" aria-hidden="true">天气暂不可用</span>
        </button>
      </div>
    )
  }

  if (summary.kind === 'stale') {
    return (
      <div className="bento-stat bento-stat-weather">
        <button
          type="button"
          className="bento-stat-weather-btn"
          onClick={handleClick}
          aria-label={`缓存天气 ${summary.temp}°C ${summary.desc}，数据为 ${summary.ageMin} 分钟前，点击查看天气详情`}
        >
          <span className="bento-stat-num" aria-hidden="true">
            {summary.temp}°C {summary.icon}
          </span>
          <span className="bento-stat-label" aria-hidden="true">
            {summary.city || '实时天气'}
            <span className="bento-stat-weather-age">{summary.ageMin} 分钟前</span>
          </span>
        </button>
      </div>
    )
  }

  return (
    <div className="bento-stat bento-stat-weather">
      <button
        type="button"
        className="bento-stat-weather-btn"
        onClick={handleClick}
        aria-label={`当前天气 ${summary.temp}°C ${summary.desc}${summary.city ? ' ' + summary.city : ''}，点击查看天气详情`}
      >
        <span className="bento-stat-num" aria-hidden="true">
          {summary.temp}°C {summary.icon}
        </span>
        <span className="bento-stat-label" aria-hidden="true">
          {summary.city || '实时天气'}
        </span>
      </button>
    </div>
  )
}

function Home() {
  const weather = useWeather()

  // 首页标题（与 index.html 保持一致，返回首页时覆盖其他页面留下的 title）
  useEffect(() => {
    document.title = SITE_TITLE
  }, [])

  // 入口点击计数（约束卡①：localStorage 轻量行为统计，脏标记 + 隐藏/卸载/1s 兜底延迟写入）
  const clicksRef = useRef({})
  const dirtyRef = useRef(false)
  const writeTimerRef = useRef(null)

  const flushClicks = () => {
    if (!dirtyRef.current) return
    try {
      const raw = localStorage.getItem('home-entry-clicks')
      const base = raw ? JSON.parse(raw) : {}
      if (typeof base !== 'object' || base === null) throw new Error('bad json')
      for (const [k, v] of Object.entries(clicksRef.current)) {
        base[k] = Math.min(99999, (Number(base[k]) || 0) + v)
      }
      localStorage.setItem('home-entry-clicks', JSON.stringify(base))
    } catch {
      // localStorage 不可用或 JSON 异常：仅内存计数，不阻断主功能
    } finally {
      clicksRef.current = {}
      dirtyRef.current = false
      if (writeTimerRef.current) {
        clearTimeout(writeTimerRef.current)
        writeTimerRef.current = null
      }
    }
  }

  const trackEntryClick = (to) => {
    clicksRef.current[to] = (clicksRef.current[to] || 0) + 1
    dirtyRef.current = true
    if (writeTimerRef.current) return
    writeTimerRef.current = setTimeout(flushClicks, 1000)
  }

  useEffect(() => {
    const onVisibilityHidden = () => { if (document.hidden) flushClicks() }
    window.addEventListener('pagehide', flushClicks)
    document.addEventListener('visibilitychange', onVisibilityHidden)
    return () => {
      flushClicks()
      window.removeEventListener('pagehide', flushClicks)
      document.removeEventListener('visibilitychange', onVisibilityHidden)
    }
  }, [])

  return (
    <div className="home-page">
      <MouseTrail />

      <div className="bento-grid">
        {/* 项目定位（大卡） */}
        <section className="bento-card bento-about bento-span-8">
          <p className="bento-eyebrow">AI AGENT AUTOMATED</p>
          <h1 className="bento-name">自动化构建部署</h1>
          <p className="bento-tagline">
            这个网站本身由 AI Agent 自主完成：需求理解 → 代码生成 → 浏览器自测 → 构建打包 → 部署上线，全程零人工编码
          </p>
          <div className="bento-cta">
            <Link to="/game" className="bento-btn bento-btn-primary">
              体验 Agent 产物 →
            </Link>
            <Link to="/docs" className="bento-btn">
              技术文档
            </Link>
          </div>
        </section>

        {/* 右列：技术栈 + 本地天气 */}
        <div className="bento-span-4 bento-side-col">
          <section className="bento-card bento-skills">
            <h2 className="bento-card-title">
              <span className="bento-card-num">AI</span> 技术栈
            </h2>
            <DragList className="bento-skill-list">
              {SKILLS.map((s) => (
                <div key={s} className="bento-skill">{s}</div>
              ))}
            </DragList>
          </section>

          <Weather weather={weather} />
        </div>

        {/* Agent 工作流 */}
        <h2 className="bento-section-title bento-span-12">
          <span className="bento-card-num">01</span> Agent 工作流
        </h2>

        {PIPELINE.map((p) => (
          <div
            key={p.num}
            className="bento-card bento-pipeline bento-span-3"
            tabIndex={0}
            role="group"
            aria-label={`Agent 工作流第 ${p.num} 步：${p.title}`}
          >
            <span className="bento-pipeline-num">{p.num}</span>
            <h3 className="bento-pipeline-title">{p.title}</h3>
            <p className="bento-pipeline-desc">{p.desc}</p>
          </div>
        ))}

        {/* 作品入口标题（原「精选作品」+「技术实践」两区块合并，路由去重，统一用 CardLayout） */}
        <h2 className="bento-section-title bento-span-12">
          <span className="bento-card-num">02</span> Agent 生成的作品
        </h2>

        {/* 作品入口卡片（data-keywords 供 MouseTrail hover/聚焦时切换粒子主题词；
            footer Link 点击计数写入 home-entry-clicks，约束卡①） */}
        {ENTRIES.map((c) => (
          <CardLayout
            key={c.title}
            title={c.title}
            techTags={c.techTags}
            span={c.span}
            data-keywords={c.keywords.join(',')}
            footer={
              c.footer ? (
                <>
                  <div className="cl-foot-meta">
                    {c.footer.meta.join(' · ')}
                  </div>
                  <Link
                    to={c.to}
                    className="cl-link"
                    onClick={() => trackEntryClick(c.to)}
                  >
                    {c.footer.link} →
                  </Link>
                </>
              ) : c.to && (
                <Link
                  to={c.to}
                  className="cl-link"
                  onClick={() => trackEntryClick(c.to)}
                >
                  查看详情 →
                </Link>
              )
            }
          >
            {c.desc && <p>{c.desc}</p>}
            {c.practice && <p className="cl-practice">{c.practice}</p>}
            {c.content}
          </CardLayout>
        ))}

        {/* 今日游戏挑战：按日期确定性从已有小游戏轮换一款 + 一言今日一句 */}
        <h2 className="bento-section-title bento-span-12">
          <span className="bento-card-num">03</span> 今日游戏挑战
        </h2>
        <DailyChallenge />

        {/* 统计条 */}
        <footer className="bento-card bento-stats bento-span-12">
          <div className="bento-stat">
            <AnimatedNumber value={100} suffix="%" />
            <span className="bento-stat-label">AI 生成代码</span>
          </div>
          <div className="bento-stat-divider" />
          <div className="bento-stat">
            <AnimatedNumber value={0} />
            <span className="bento-stat-label">行人工编码</span>
          </div>
          <div className="bento-stat-divider" />
          <div className="bento-stat">
            <AnimatedNumber value={ENTRIES.length} />
            <span className="bento-stat-label">个功能模块</span>
          </div>
          <div className="bento-stat-divider" />
          <WeatherStatCell weather={weather} />
          <div className="bento-stat-divider" />
          <div className="bento-stat bento-stat-contact">
            <a href="mailto:hello@example.com" className="bento-stat-mail">
              由 AI Agent 构建并部署 →
            </a>
          </div>
        </footer>
      </div>
    </div>
  )
}

export default Home
