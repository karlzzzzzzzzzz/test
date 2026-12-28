// 技术文档注册表
// 新增文档：把 .md 放入 src/docs/，用 Vite 的 ?raw 导入，然后在此登记一条
import promptEngineering from './prompt-engineering.md?raw'
import projectFeatures from './project-features.md?raw'
import memoryGame from './memory-game.md?raw'
import lightsoutGame from './lightsout-game.md?raw'
import connect4Game from './connect4-game.md?raw'
import lianliankanGame from './lianliankan-game.md?raw'
import sokobanGame from './sokoban-game.md?raw'
import reversiGame from './reversi-game.md?raw'
import minesweeperGame from './minesweeper-game.md?raw'
import mazeGame from './maze-game.md?raw'
import dailyChallenge from './daily-challenge.md?raw'
import weatherRobustness from './weather-robustness.md?raw'
import sudokuGame from './sudoku-game.md?raw'
import gomokuGame from './gomoku-game.md?raw'
import nonogramGame from './nonogram-game.md?raw'
import checkersGame from './checkers-game.md?raw'
import oneStrokeGame from './one-stroke-game.md?raw'
import match3Game from './match3-game.md?raw'
import lifeGame from './life-game.md?raw'
import hanoiGame from './hanoi-game.md?raw'
import pianoTiles from './piano-tiles.md?raw'
import slitherlink from './slitherlink.md?raw'
import ticTacToe from './tic-tac-toe.md?raw'
import simonSays from './simon-says.md?raw'
import bubbleShooter from './bubble-shooter.md?raw'
import pinCircle from './pin-circle.md?raw'
import bullsCows from './bulls-cows.md?raw'
import stickHero from './stick-hero.md?raw'
import fruitCatch from './fruit-catch.md?raw'
import skyDodge from './sky-dodge.md?raw'
import stackTower from './stack-tower.md?raw'
import balloonPop from './balloon-pop.md?raw'
import flappyBird from './flappy-bird.md?raw'
import rhythmTap from './rhythm-tap.md?raw'
import basketballShot from './basketball-shot.md?raw'
import endlessRunner from './endless-runner.md?raw'
import pinballTarget from './pinball-target.md?raw'
import dodgeball from './dodgeball.md?raw'
import archery from './archery.md?raw'
import iceCurl from './ice-curl.md?raw'
import jigsawPuzzle from './jigsaw-puzzle.md?raw'
import surfing from './surfing.md?raw'
import cupStack from './cup-stack.md?raw'
import rockClimbing from './rock-climbing.md?raw'
import skateboard from './skateboard.md?raw'
import tightrope from './tightrope.md?raw'
import iceHockey from './ice-hockey.md?raw'
import diving from './diving.md?raw'
import fencing from './fencing.md?raw'

export const docs = [
  {
    slug: 'project-features',
    title: '项目功能详细说明（基线文档）',
    summary:
      '当前项目已实现功能的基线描述：技术栈、路由、全部页面与组件的功能明细、数据存储、已知不一致点，用于后续需求文档生成时做增量对比。',
    date: '2026-10',
    tags: ['基线', '需求', '全项目'],
    readTime: '约 12 分钟',
    content: projectFeatures,
  },
  {
    slug: 'prompt-engineering',
    title: '提示词工程（Prompt Engineering）学习与使用文档',
    summary:
      '面向互联网从业者的大模型提示词工程实战指南：ICIO/RTF 等框架、思维链/ReAct/思维树、上下文工程、提示词安全，以及产品、运营、开发等 7 个岗位实战模板。',
    date: '2026-09',
    tags: ['AI', 'Prompt', 'LLM'],
    readTime: '约 25 分钟',
    content: promptEngineering,
  },
  {
    slug: 'memory-game',
    title: '记忆翻牌：可访问性小游戏实现笔记',
    summary:
      '为纯键盘用户与读屏用户设计的记忆配对小游戏实现要点：玩法与计分公式、role=grid + roving tabindex + aria-live polite 的无障碍方案、localStorage 存储结构与降级行为。',
    date: '2026-10',
    tags: ['Game', 'A11y', 'React'],
    readTime: '约 6 分钟',
    content: memoryGame,
  },
  {
    slug: 'lightsout-game',
    title: '关灯挑战（Lights Out）需求文档与实现说明',
    summary:
      '第 8 款小游戏的需求文档：玩法规则、点按翻转与可解性打乱、三档难度与倒计时计分、页面结构与交互、移动端适配与键盘无障碍要求、验收标准，以及最佳记录与埋点的存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Puzzle'],
    readTime: '约 8 分钟',
    content: lightsoutGame,
  },
  {
    slug: 'connect4-game',
    title: '四连棋（Connect Four）需求文档与实现说明',
    summary:
      '第 9 款小游戏的需求文档：6×7 棋盘与落子重力、四方向成四判定、三档 AI（随机/1 层评估/alpha-beta 搜索）、限时 180 秒的计分规则、页面结构与交互、移动端适配与键盘无障碍要求、验收标准，以及最佳记录与埋点的存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Board Game'],
    readTime: '约 9 分钟',
    content: connect4Game,
  },
  {
    slug: 'lianliankan-game',
    title: '连连看（Link-Link）需求文档与实现说明',
    summary:
      '第 10 款小游戏的需求文档：≤2 转弯连通判定（支持绕出棋盘边界）、成对牌面生成与可解性校验、提示/洗牌次数、三档难度与限时计分、页面结构与交互、移动端适配与键盘无障碍要求、验收标准，以及最佳记录与埋点的存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Puzzle'],
    readTime: '约 8 分钟',
    content: lianliankanGame,
  },
  {
    slug: 'sokoban-game',
    title: '推箱子（Sokoban）需求文档与实现说明',
    summary:
      '第 11 款小游戏的需求文档：12 个手工关卡与三档限时、网格推箱与目标点判定、无限撤销与重开、计分公式、四态页面与双路暂停、触控/键盘无障碍、一言通关寄语降级，以及三个 localStorage 键的存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Puzzle'],
    readTime: '约 9 分钟',
    content: sokobanGame,
  },
  {
    slug: 'reversi-game',
    title: '黑白棋（Reversi）需求文档与实现说明',
    summary:
      '第 12 款小游戏的需求文档：8×8 棋盘夹吃翻转、合法位提示、对手无子自动跳过、终局计子、三档 AI（随机/贪心/alpha-beta 深度 3）、180 秒限时与计分公式、四态页面与双路暂停、键盘与 aria 无障碍，以及两个 localStorage 键的存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Board Game'],
    readTime: '约 9 分钟',
    content: reversiGame,
  },
  {
    slug: 'minesweeper-game',
    title: '扫雷（Minesweeper）需求文档与实现说明',
    summary:
      '第 13 款小游戏的需求文档：7×7 / 8×8 / 8×10 三档雷区、首点安全布雷、数字提示与空白格洪泛展开、触屏标记插旗、撤销最多 3 次、180 秒限时与计分公式、四态页面与双路暂停、键盘与 aria 无障碍，以及两个 localStorage 键的存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Puzzle'],
    readTime: '约 9 分钟',
    content: minesweeperGame,
  },
  {
    slug: 'maze-game',
    title: '迷宫寻路（Maze）需求文档与实现说明',
    summary:
      '第 14 款小游戏的需求文档：DFS 回溯生成保证全连通的完美迷宫、BFS 最短路作参考步数、四方向移动与 60ms 节流、3 次提示与扣分、三档尺寸与限时计分、加载/空/错误三态、四态页面与双路暂停、触控滑动与键盘无障碍，以及两个 localStorage 键的存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Puzzle'],
    readTime: '约 9 分钟',
    content: mazeGame,
  },
  {
    slug: 'daily-challenge',
    title: '首页「今日游戏挑战」需求文档与实现说明',
    summary:
      '首页新增每日挑战区块的需求文档：按日期确定性从 11 款小游戏轮换一款（连续两天不重复）、一言 API 今日一句（10s 超时 + 本地降级池）、加载/成功/降级三态、切后台暂停换日检查、键盘与 aria 无障碍，以及两个 localStorage 键的存储设计。',
    date: '2026-11',
    tags: ['首页', 'Daily', 'A11y'],
    readTime: '约 8 分钟',
    content: dailyChallenge,
  },
  {
    slug: 'weather-robustness',
    title: '首页本地天气卡片 请求链路健壮性与失败回退 需求文档',
    summary:
      '天气卡片健壮性需求文档：AbortController 10s 超时与并发去重、最多 2 次退避重试、上次成功快照的 stale 降级态（60 分钟有效）、1 级回退与重试按钮 5s 冻结、自动刷新 20/40/60 分钟指数退避、切后台双路暂停、首页统计条 stale 摘要格与 MouseTrail 天气词库联动，以及两个 localStorage 键的存储设计。',
    date: '2026-11',
    tags: ['首页', '天气', '健壮性'],
    readTime: '约 9 分钟',
    content: weatherRobustness,
  },
  {
    slug: 'sudoku-game',
    title: '数独（Sudoku）需求文档',
    summary:
      '第 15 款小游戏的需求文档：9×9 回溯生成与唯一解复核、三档挖空与限时判负、错误 3 次判负与提示/撤销/笔记、数字面板主输入与 320px 热区策略、六屏状态机与双路暂停盘面遮蔽、一言通关寄语降级、每日挑战轮换池 11→16 款联动修正，以及三个 localStorage 键的存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Puzzle'],
    readTime: '约 9 分钟',
    content: sudokuGame,
  },
  {
    slug: 'gomoku-game',
    title: '五子棋（Gomoku）需求文档',
    summary:
      '第 16 款小游戏的需求文档：15×15 棋盘、横/竖/两斜线四向成五判定、单人 AI（随机/启发式/α-β 深度 4）+ 双人本地对战、回合计时与悔棋栈、六屏状态机、番茄钟「今日」统计口径修正联动（新增 pomodoro-sessions-v1 session 数组）、AI 超时回退与 3 个 localStorage 键的存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Board Game'],
    readTime: '约 10 分钟',
    content: gomokuGame,
  },
  {
    slug: 'nonogram-game',
    title: '数织（Nonogram）需求文档',
    summary:
      '第 18 款小游戏的需求文档：行列提示推理、填格/叉格循环标记、三档难度（5×5 / 10×10 / 15×15）、每局 3 次提示与撤销栈、行列提示匹配式胜利判定（支持多解）、进度自动保存与 24h 恢复、键盘无障碍与切后台自动暂停、3 个 localStorage 键的容量策略。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Puzzle'],
    readTime: '约 11 分钟',
    content: nonogramGame,
  },
  {
    slug: 'checkers-game',
    title: '跳棋（Checkers）需求文档',
    summary:
      '第 19 款小游戏的需求文档：8×8 西洋跳棋、强制吃子与连跳、底线升王、无子/无着法判负与长局面判和、三档 AI（随机/两层/四层 α-β）、每日残局（权威日期 + 失败降级本地）、落子 300ms 与刷新 30s 节流、键盘无障碍与双路暂停、2 个 localStorage 键的存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Board Game'],
    readTime: '约 10 分钟',
    content: checkersGame,
  },
  {
    slug: 'one-stroke-game',
    title: '一笔画（One Stroke）需求文档',
    summary:
      '第 20 款小游戏的需求文档：网格欧拉路径、每条边恰好走一次、三档手工关卡与关卡可解性校验、每日关卡（权威日期 + 失败降级）、加载/空/错误三态、撤销与重置、键盘无障碍，以及 3 个 localStorage 键的存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Puzzle'],
    readTime: '约 9 分钟',
    content: oneStrokeGame,
  },
  {
    slug: 'match3-game',
    title: '消消乐（Match 3）需求文档',
    summary:
      '第 21 款小游戏的需求文档：8×8 三消判定、连锁下落与倍增计分、三档限步目标分、无解自动重排、局中存档（≤4KB / 24h TTL / 即时清理）、埋点脏标记 + 1s 防抖 + pagehide 落盘、键盘无障碍，以及 3 个 localStorage 键的存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Puzzle'],
    readTime: '约 9 分钟',
    content: match3Game,
  },
  {
    slug: 'life-game',
    title: '生命游戏（Game of Life）需求文档',
    summary:
      '第 22 款小游戏的需求文档：40×24 网格 B3/S23 演化、环绕/固定边界、7 种内置图案与 RLE 导入（加载/空/错误/成功四态）、四档速度与画布编辑、切后台双路自动暂停、埋点脏标记 + 1s 防抖 + pagehide 落盘，以及统计存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Simulation'],
    readTime: '约 9 分钟',
    content: lifeGame,
  },
  {
    slug: 'hanoi-game',
    title: '汉诺塔（Tower of Hanoi）需求文档',
    summary:
      '第 23 款小游戏的需求文档：3~8 盘六档难度、三柱点选 / 键盘操作、2^n-1 最优步数计分、撤销与失误统计、24h 本地进度存档（≤4096 字符、坏档清理）、移动端整柱触控与窄屏适配，以及统计存储设计。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Puzzle'],
    readTime: '约 9 分钟',
    content: hanoiGame,
  },
  {
    slug: 'piano-tiles',
    title: '钢琴块（Piano Tiles）需求文档',
    summary:
      '第 24 款小游戏的需求文档：4 轨道黑块连续下落、底部判定线点中得分、点白 / 漏点结束、速度随得分递增、双路自动暂停与恢复不跳帧、24h 本地进度存档（≤4096 字符、坏档清理）、埋点脏标记 + 1s 防抖 + pagehide 落盘，以及统计与番茄钟联动。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: pianoTiles,
  },
  {
    slug: 'slitherlink',
    title: '数回（Slitherlink）需求文档',
    summary:
      '第 25 款小游戏的需求文档：点阵网格逻辑谜题，每格 clue 为 0-3 的边数约束，所有画边必须形成单一闭合环；三态边标记、撤销、提示、每日关卡轮换（timeapi.io + 降级池）、双路自动暂停、24h 本地进度存档、埋点防抖与番茄钟联动。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Puzzle'],
    readTime: '约 10 分钟',
    content: slitherlink,
  },
  {
    slug: 'tic-tac-toe',
    title: '井字棋（Tic-Tac-Toe）需求文档',
    summary:
      '第 26 款小游戏的需求文档：3×3 / 4×4 人机对战，Minimax AI 三档难度（easy 随机/normal Minimax + 10% 随机/hard Minimax 全胜率）；完整撤销栈、双路自动暂停、24h 本地进度存档、分档最佳记录、每日 API 种子、番茄钟联动。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Board'],
    readTime: '约 8 分钟',
    content: ticTacToe,
  },
  {
    slug: 'simon-says',
    title: '西蒙记忆（Simon Says）需求文档',
    summary:
      '第 27 款小游戏的需求文档：四色按钮序列逐轮加长，rAF 驱动回放时钟，3 点生命与节奏加速曲线；键盘 1-4 与触控双操作、aria-live 无障碍播报、双路自动暂停、24h 进度存档、埋点统计与番茄钟联动。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Memory'],
    readTime: '约 8 分钟',
    content: simonSays,
  },
  {
    slug: 'bubble-shooter',
    title: '泡泡龙（Bubble Shooter）需求文档',
    summary:
      '第 28 款小游戏的需求文档：8 列蜂窝盘面角度发射、同色 3 连消除与悬空气泡坠落、每 8 发顶部下压一行；Canvas 2D 按需重绘、瞄准 40ms 节流、双路自动暂停、24h 进度存档、埋点统计与番茄钟联动。',
    date: '2026-11',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: bubbleShooter,
  },
  {
    slug: 'pin-circle',
    title: '见缝插针（Pin Circle）需求文档',
    summary:
      '第 29 款小游戏的需求文档：旋转圆盘底部射针，落点与已有针夹角小于 1/28 圆周即判负；每关插满目标根数过关并加速换向，盘面针永久累积；Canvas 2D 逐帧旋转、双路自动暂停、24h 进度存档、埋点统计与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: pinCircle,
  },
  {
    slug: 'bulls-cows',
    title: '猜数字（Bulls & Cows）需求文档',
    summary:
      '第 30 款小游戏的需求文档：4 位不重复数字推理、A 数字与位置全对 / B 数字对位置错、三档难度与限步判负、猜测历史与重复校验、键盘与 aria 无障碍、双路自动暂停、24h 进度存档、分档最佳记录与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Puzzle'],
    readTime: '约 8 分钟',
    content: bullsCows,
  },
  {
    slug: 'stick-hero',
    title: '棍子英雄（Stick Hero）需求文档',
    summary:
      '第 31 款小游戏的需求文档：按住蓄力让木棍生长、松手搭桥跨过缺口，尖端落在下一块平台范围内才能通行；三档难度与随得分递增的缺口曲线、完美落点 +2 分、坠落动画、双路自动暂停、24h 进度存档、分档最佳记录与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: stickHero,
  },
  {
    slug: 'fruit-catch',
    title: '接水果（Fruit Catch）需求文档',
    summary:
      '第 32 款小游戏的需求文档：控制底部篮子左右移动接住下落水果、避开炸弹，落速与生成频率随时间递增；三档难度、连击倍率与金色水果、一言寄语外部 API 失败降级、双路自动暂停、24h 进度存档、分档最佳记录与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: fruitCatch,
  },
  {
    slug: 'sky-dodge',
    title: '飞行躲避（Sky Dodge）需求文档',
    summary:
      '第 33 款小游戏的需求文档：操控底部飞船左右穿梭躲避下落陨石，拾取护盾抵挡一次撞击并进入无敌帧；生存计分与随时间递增的陨石速度/密度、三档难度、一言寄语外部 API 失败降级、双路自动暂停、24h 进度存档、分档最佳记录与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: skyDodge,
  },
  {
    slug: 'stack-tower',
    title: '层叠塔（Stack Tower）需求文档',
    summary:
      '第 34 款小游戏的需求文档：方块在塔顶左右摆动，点击落下后与下方重叠部分保留、悬空部分裁切；完美对齐加分与连击、随层数递增的摆动速度、镜头跟随塔身、一言寄语失败降级、双路自动暂停、24h 进度存档、分档最佳记录与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: stackTower,
  },
  {
    slug: 'balloon-pop',
    title: '气球射击（Balloon Pop）需求文档',
    summary:
      '第 35 款小游戏的需求文档：限时移动准星击破上升气球，普通气球按连击加分、金色气球高分加时、炸弹扣分并中断连击；2.5s 连击衰减、三档限时与生成速度、键盘准星可访问性、一言寄语失败降级、双路自动暂停、24h 进度存档、分档最佳记录与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: balloonPop,
  },
  {
    slug: 'flappy-bird',
    title: 'Flappy 小鸟（Flappy Bird）需求文档',
    summary:
      '第 36 款小游戏的需求文档：点击扇翅让小鸟穿过管道间隙，重力下落与圆形-矩形碰撞判定；三档难度（重力/扇翅/管道速度/间隙宽度）、通过计分、触地/触顶处理、一言寄语失败降级、双路自动暂停、24h 进度存档、分档最佳记录与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: flappyBird,
  },
  {
    slug: 'rhythm-tap',
    title: '节奏大师（Rhythm Tap）需求文档',
    summary:
      '第 37 款小游戏的需求文档：四轨音符下落，在判定线按下对应轨道键，按时间差分档 Perfect / Good / Miss；连击与准确率评分、三档 BPM 与判定窗口、键盘与四轨触控按钮双输入、一言寄语失败降级、双路自动暂停、24h 进度存档、分档最佳记录与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: rhythmTap,
  },
  {
    slug: 'basketball-shot',
    title: '投篮（Basketball Shot）需求文档',
    summary:
      '第 38 款小游戏的需求文档：拖拽或键盘设定角度力度投篮，篮球按抛物线飞行，自上而下穿过筐线得分，连中递增加成；筐沿打铁反弹、球出界回位重投、移动篮筐、一言寄语失败降级、双路自动暂停、24h 进度存档、分档最佳记录与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: basketballShot,
  },
  {
    slug: 'endless-runner',
    title: '跑酷（Endless Runner）需求文档',
    summary:
      '第 39 款小游戏的需求文档：自动奔跑 + 点击跳跃 / 二段跳，躲开地面尖刺与低空飞鸟，速度递增、距离计分；三档初速与加速度、AABB 碰撞、越过障碍统计、一言寄语失败降级、双路自动暂停、24h 进度存档、分档最佳记录与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: endlessRunner,
  },
  {
    slug: 'pinball-target',
    title: '弹球打靶（Pinball Target）需求文档',
    summary:
      '第 40 款小游戏的需求文档：移动挡板接球反弹，击碎彩色靶块得分，清空全部靶块进入下一关；挡板击球点决定反弹角度、球速与关卡递增、三命与限时双结算、一言寄语失败降级、双路自动暂停、24h 进度存档、分档最佳记录与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: pinballTarget,
  },
  {
    slug: 'dodgeball',
    title: '躲避球（Dodgeball）需求文档',
    summary:
      '第 41 款小游戏的需求文档：底部左右走位躲避顶部斜飞来球，冷却就绪时发射反击球击碎来球得分；波次清空过关、球速与生成密度递增、被击中扣命配 0.8s 无敌帧、三命与限时双结算、一言寄语失败降级、双路自动暂停、24h 进度存档、分档最佳记录与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: dodgeball,
  },
  {
    slug: 'archery',
    title: '射箭（Archery）需求文档',
    summary:
      '第 43 款小游戏的需求文档：底部弓位瞄准上方游走靶面，箭矢沿直线飞出并被横向风力推偏，越远偏移越大；按落点环数计 10/8/6/4/2 分、连续命中每满 3 次额外 +5、每箭结算后靶点重定位、三档难度（限时/靶面/风力不同）、一言寄语失败降级、双路自动暂停、24h 进度存档、分档最佳记录与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: archery,
  },
  {
    slug: 'ice-curl',
    title: '冰壶（Ice Curl）需求文档',
    summary:
      '第 44 款小游戏的需求文档：拖动瞄准点控制投壶方向与力度，壶石受冰面摩擦减速并产生随机弧线，支持等质量碰撞与边墙反弹；每回合停稳后按圆心距计 5/4/3/2/1 分，多回合累计，三档难度、双路自动暂停、24h 进度存档、分档最佳记录、一言寄语降级与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Physics'],
    readTime: '约 9 分钟',
    content: iceCurl,
  },
  {
    slug: 'jigsaw-puzzle',
    title: '拼图（Jigsaw Puzzle）需求文档',
    summary:
      '第 45 款小游戏的需求文档：图片被切成 size×size 碎片并打乱，玩家通过点选两块交换或拖拽一块到另一块还原原图；按步数与用时结算得分，三档难度（3×3/4×4/5×5）、三张内置程序化图片、原图预览、双路自动暂停、24h 进度存档、分档最佳记录、一言寄语降级与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Puzzle'],
    readTime: '约 9 分钟',
    content: jigsawPuzzle,
  },
  {
    slug: 'surfing',
    title: '冲浪（Surfing）需求文档',
    summary:
      '第 46 款小游戏的需求文档：浪道自上而下滚动，玩家横向走位避开礁石、从开口穿过浪门；穿门累计连击并持续加速，撞礁石扣生命并打断连击，限时耗尽或生命归零结束并结算。含三档难度、指针即时定位与键盘转向双输入、撞后无敌帧、双路自动暂停、24h 进度存档、分档最佳记录、一言寄语降级与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Action'],
    readTime: '约 9 分钟',
    content: surfing,
  },
  {
    slug: 'cup-stack',
    title: '叠杯子（Cup Stack）需求文档',
    summary:
      '第 47 款小游戏的需求文档：节奏指针在条上来回扫动，玩家在指针进入随机目标区的瞬间叠杯，按 4-3-2-1 金字塔逐层堆叠；命中累加连击与得分、完美判定额外奖励、失误扣时并中断连击、每 10 杯完成一层加速并补时。含三档难度、0.35s 冷却防连点、双路自动暂停、24h 进度存档、分档最佳记录、一言寄语降级与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Rhythm'],
    readTime: '约 9 分钟',
    content: cupStack,
  },
  {
    slug: 'rock-climbing',
    title: '攀岩（Rock Climbing）需求文档',
    summary:
      '第 48 款小游戏的需求文档：岩壁抽象成行×列网格，每行只有少数稳固抓手，玩家在下一行 ±1 列内向上换手；踩到松动石块或空缺会滑坠掉命并扣时，限时内登顶或按最高高度结算。含程序化生成 + BFS 可解性校验、三档难度、有限次数撤销、双路自动暂停、24h 进度存档、分档最佳记录、一言寄语降级与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Strategy'],
    readTime: '约 9 分钟',
    content: rockClimbing,
  },
  {
    slug: 'skateboard',
    title: '滑板（Skateboard）需求文档',
    summary:
      '第 49 款小游戏的需求文档：滑道持续左移，玩家横向走位躲开路障、蓄力起跳跨越沟壑；空中按翻板键累计旋转，落地角度为整圈时判定特技成功并按连击倍率加分，否则摔倒掉命。含三档难度、蓄力跳物理、金币收集、撞后无敌帧、掉沟即结束、双路自动暂停、24h 进度存档、分档最佳记录、一言寄语降级与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Action'],
    readTime: '约 9 分钟',
    content: skateboard,
  },
  {
    slug: 'tightrope',
    title: '走钢丝（Tightrope）需求文档',
    summary:
      '第 50 款小游戏的需求文档：重心平衡被抽象成 [-1,1] 区间，风力持续推偏并带正反馈失衡，玩家左右压杆修正，在重心稳定时按节奏迈步前进，到达目标步数完成全程。含三档难度、0.35s 迈步节流、有限次数撤销、掉落即结束、双路自动暂停、24h 进度存档、分档最佳记录、一言寄语降级与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Balance'],
    readTime: '约 9 分钟',
    content: tightrope,
  },
  {
    slug: 'ice-hockey',
    title: '冰球（Ice Hockey）需求文档',
    summary:
      '第 51 款小游戏的需求文档：玩家在左半场推射冰球，冰球撞四壁弹性反射，右侧守门员按难度动态封堵球门口。含三档难度、进球连击加成与失球扣分、限时与目标球数双结束条件、扑救/推射埋点、双路自动暂停、24h 进度存档、分档最佳记录、一言寄语降级与番茄钟联动。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: iceHockey,
  },
  {
    slug: 'diving',
    title: '潜水（Diving）需求文档',
    summary:
      '第 52 款小游戏的需求文档：潜水员持续下潜，岩石、珍珠与气泡从下方迎面升起。含三档难度、随深度递增的速度与耗氧、珍珠连击加成、岩石扣氧与无敌帧、气泡补氧、氧气耗尽与抵达目标深度双结束条件、完整埋点、双路自动暂停、24h 进度存档、分档最佳记录与一言寄语降级。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Arcade'],
    readTime: '约 9 分钟',
    content: diving,
  },
  {
    slug: 'fencing',
    title: '击剑（Fencing）需求文档',
    summary:
      '第 53 款小游戏的需求文档：读招—反制心智博弈。对手起手分直刺/重刺/假动作，分别对应格挡/后撤/突刺；读招窗口内反制成功得分，读招越快速度加成越高。含三档难度、三局两胜赛制、连击与奖励分、完整埋点、双路自动暂停、24h 进度存档、分档最佳记录与一言寄语降级。',
    date: '2026-12',
    tags: ['Game', 'PRD', 'Reaction'],
    readTime: '约 9 分钟',
    content: fencing,
  },
]

export const getDoc = (slug) => docs.find((d) => d.slug === slug)
