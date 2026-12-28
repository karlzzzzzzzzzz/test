import { lazy, Suspense } from 'react'
import { HashRouter, Routes, Route } from 'react-router-dom'
import Navbar from './components/Navbar'
import Home from './pages/Home'
import About from './pages/About'
import Resume from './pages/Resume'
import Pomodoro from './pages/Pomodoro'
import NotFound from './pages/NotFound'
import './App.css'

// 游戏页含 three.js，体积较大，按需加载以减小首屏体积
const Game = lazy(() => import('./pages/Game'))
// 2048 小游戏，按需加载（与飞机大战引擎解耦，避免互相影响）
const Game2048 = lazy(() => import('./pages/Game2048'))
// 俄罗斯方块（位运算引擎 + Canvas 2D），按需加载
const Tetris = lazy(() => import('./pages/Tetris'))
// 贪吃蛇（输入缓冲引擎 + Canvas 2D），按需加载（独立分包）
const Snake = lazy(() => import('./pages/Snake'))
// 打砖块（固定步长物理引擎 + Canvas 2D），按需加载（独立分包）
const Breakout = lazy(() => import('./pages/Breakout'))
// 记忆翻牌（纯 DOM + 无障碍 + 触控），按需加载（独立分包）
const Memory = lazy(() => import('./pages/Memory'))
// 打地鼠（纯 DOM + 键盘无障碍 + 触控），按需加载（独立分包）
const Whack = lazy(() => import('./pages/Whack'))
// 数字华容道（纯 DOM + 触控滑动 + 时间戳计时），按需加载（独立分包）
const Puzzle = lazy(() => import('./pages/Puzzle'))
// 关灯挑战（纯 DOM + 触控点按 + 可解性打乱），按需加载（独立分包）
const LightsOut = lazy(() => import('./pages/LightsOut'))
// 四连棋（纯 DOM + 触控点按 + 三档 AI），按需加载（独立分包）
const Connect4 = lazy(() => import('./pages/Connect4'))
// 连连看（纯 DOM + 触控点按 + 连通判定），按需加载（独立分包）
const Lianliankan = lazy(() => import('./pages/Lianliankan'))
// 推箱子（纯 DOM + 触控滑动/方向键 + 撤销栈），按需加载（独立分包）
const Sokoban = lazy(() => import('./pages/Sokoban'))
// 黑白棋（纯 DOM + 触控点按 + 夹吃翻转 + 三档 AI），按需加载（独立分包）
const Reversi = lazy(() => import('./pages/Reversi'))
// 扫雷（纯 DOM + 触控点按/标记模式 + 首点安全 + 撤销栈），按需加载（独立分包）
const Minesweeper = lazy(() => import('./pages/Minesweeper'))
// 迷宫寻路（纯 DOM + 触控滑动/点按 + 方向键 + 随机生成），按需加载（独立分包）
const Maze = lazy(() => import('./pages/Maze'))
// 数独（纯 DOM + 数字面板写入 + 唯一解校验 + 撤销栈），按需加载（独立分包）
const Sudoku = lazy(() => import('./pages/Sudoku'))
const Gomoku = lazy(() => import('./pages/Gomoku'))
const Pipe = lazy(() => import('./pages/Pipe'))
const Nonogram = lazy(() => import('./pages/Nonogram'))
// 跳棋（纯 DOM + 强制吃子 + 连跳/升王 + 三档 AI），按需加载（独立分包）
const Checkers = lazy(() => import('./pages/Checkers'))
// 一笔画（纯 DOM + 欧拉路径 + 每日关卡），按需加载（独立分包）
const OneStroke = lazy(() => import('./pages/OneStroke'))
// 消消乐（纯 DOM + 三消/连锁 + 限步达标），按需加载（独立分包）
const Match3 = lazy(() => import('./pages/Match3'))
// 生命游戏（Canvas 2D + 元胞自动机 + RLE 导入），按需加载（独立分包）
const Life = lazy(() => import('./pages/Life'))
// 汉诺塔（纯 DOM + 递归最优步数 + 本地进度存档），按需加载（独立分包）
const Hanoi = lazy(() => import('./pages/Hanoi'))
// 钢琴块（纯 DOM + 传送带下落 + 本地进度存档），按需加载（独立分包）
const PianoTiles = lazy(() => import('./pages/PianoTiles'))
// 数回（SVG 点阵网格 + 闭合环约束 + 本地进度存档），按需加载（独立分包）
const Slitherlink = lazy(() => import('./pages/Slitherlink'))
// 井字棋（Minimax AI + 三档难度 + 撤销 + 本地进度存档），按需加载（独立分包）
const TicTacToe = lazy(() => import('./pages/TicTacToe'))
// 西蒙记忆（四色序列记忆 + rAF 回放时钟 + 本地进度存档），按需加载（独立分包）
const SimonSays = lazy(() => import('./pages/SimonSays'))
// 泡泡龙（Canvas 2D 蜂窝盘面 + 瞄准弹射 + 同色消除），按需加载（独立分包）
const BubbleShooter = lazy(() => import('./pages/BubbleShooter'))
// 见缝插针（Canvas 2D 旋转圆盘 + 底部射针 + 夹角碰撞），按需加载（独立分包）
const PinCircle = lazy(() => import('./pages/PinCircle'))
// 猜数字（A/B 反馈 + 限步推理 + 本地进度存档），按需加载（独立分包）
const BullsCows = lazy(() => import('./pages/BullsCows'))
// 棍子英雄（按住蓄力 + 松手搭桥 + Canvas 2D），按需加载（独立分包）
const StickHero = lazy(() => import('./pages/StickHero'))
const FruitCatch = lazy(() => import('./pages/FruitCatch'))
// 飞行躲避（Canvas 2D 陨石下落 + 护盾拾取 + 生存计分），按需加载（独立分包）
const SkyDodge = lazy(() => import('./pages/SkyDodge'))
// 层叠塔（Canvas 2D 摆动方块 + 点击落下 + 裁切堆叠），按需加载（独立分包）
const StackTower = lazy(() => import('./pages/StackTower'))
// 气球射击（Canvas 2D 限时瞄准 + 连击 + 特殊气球），按需加载（独立分包）
const BalloonPop = lazy(() => import('./pages/BalloonPop'))
// Flappy 小鸟（Canvas 2D 重力物理 + 管道 + 单键扇翅），按需加载（独立分包）
const FlappyBird = lazy(() => import('./pages/FlappyBird'))
// 节奏大师（Canvas 2D 四轨下落 + 判定线 + 准确率评分），按需加载（独立分包）
const RhythmTap = lazy(() => import('./pages/RhythmTap'))
// 投篮（Canvas 2D 拖拽瞄准 + 抛物线物理 + 移动篮筐），按需加载（独立分包）
const BasketballShot = lazy(() => import('./pages/BasketballShot'))
// 跑酷（Canvas 2D 自动奔跑 + 二段跳 + 障碍碰撞），按需加载（独立分包）
const EndlessRunner = lazy(() => import('./pages/EndlessRunner'))
// 弹球打靶（Canvas 2D 挡板反弹 + 靶块消除 + 关卡递进），按需加载（独立分包）
const PinballTarget = lazy(() => import('./pages/PinballTarget'))
// 躲避球（Canvas 2D 走位躲避 + 反击球 + 波次过关），按需加载（独立分包）
const Dodgeball = lazy(() => import('./pages/Dodgeball'))
// 射箭（Canvas 2D 瞄准射箭 + 风力偏移 + 环数计分），按需加载（独立分包）
const Archery = lazy(() => import('./pages/Archery'))
// 冰壶（Canvas 2D 力度瞄准 + 惯性碰撞 + 多回合计分），按需加载（独立分包）
const IceCurl = lazy(() => import('./pages/IceCurl'))
// 拼图（DOM 网格 + 拖拽/点选交换 + 步数用时计分），按需加载（独立分包）
const JigsawPuzzle = lazy(() => import('./pages/JigsawPuzzle'))
// 冲浪（Canvas 2D 横向走位 + 礁石/浪门 + 连击加速），按需加载（独立分包）
const Surfing = lazy(() => import('./pages/Surfing'))
// 叠杯子（Canvas 2D 节奏判定 + 4-3-2-1 金字塔叠层），按需加载（独立分包）
const CupStack = lazy(() => import('./pages/CupStack'))
// 攀岩（DOM 网格换手 + 可解性校验 + 撤销），按需加载（独立分包）
const RockClimbing = lazy(() => import('./pages/RockClimbing'))
// 滑板（Canvas 2D 蓄力跳 + 沟壑/路障 + 空中翻板特技），按需加载（独立分包）
const Skateboard = lazy(() => import('./pages/Skateboard'))
// 走钢丝（Canvas 2D 重心物理 + 迈步节流 + 撤销），按需加载（独立分包）
const Tightrope = lazy(() => import('./pages/Tightrope'))
// 冰球（Canvas 2D 推射反弹 + 守门员扑救），按需加载（独立分包）
const IceHockey = lazy(() => import('./pages/IceHockey'))
// 潜水（Canvas 2D 纵向下潜 + 氧气管理 + 障碍规避），按需加载（独立分包）
const Diving = lazy(() => import('./pages/Diving'))
// 击剑（读招—反制博弈 + 三局两胜），按需加载（独立分包）
const Fencing = lazy(() => import('./pages/Fencing'))
// 南昌旅游介绍页（图文静态页 + 图集灯箱），按需加载
const Nanchang = lazy(() => import('./pages/Nanchang'))
// 文档页依赖 marked 解析 markdown，按需加载
const Docs = lazy(() => import('./pages/Docs'))
const DocView = lazy(() => import('./pages/DocView'))

const pageLoading = <div className="game-loading">加载中…</div>

function App() {
  return (
    <HashRouter>
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/resume" element={<Resume />} />
        <Route path="/pomodoro" element={<Pomodoro />} />
        <Route
          path="/game"
          element={
            <Suspense fallback={pageLoading}>
              <Game />
            </Suspense>
          }
        />
        <Route
          path="/2048"
          element={
            <Suspense fallback={pageLoading}>
              <Game2048 />
            </Suspense>
          }
        />
        <Route
          path="/tetris"
          element={
            <Suspense fallback={pageLoading}>
              <Tetris />
            </Suspense>
          }
        />
        <Route
          path="/snake"
          element={
            <Suspense fallback={pageLoading}>
              <Snake />
            </Suspense>
          }
        />
        <Route
          path="/breakout"
          element={
            <Suspense fallback={pageLoading}>
              <Breakout />
            </Suspense>
          }
        />
        <Route
          path="/memory"
          element={
            <Suspense fallback={pageLoading}>
              <Memory />
            </Suspense>
          }
        />
        <Route
          path="/whack"
          element={
            <Suspense fallback={pageLoading}>
              <Whack />
            </Suspense>
          }
        />
        <Route
          path="/puzzle"
          element={
            <Suspense fallback={pageLoading}>
              <Puzzle />
            </Suspense>
          }
        />
        <Route
          path="/lightsout"
          element={
            <Suspense fallback={pageLoading}>
              <LightsOut />
            </Suspense>
          }
        />
        <Route
          path="/connect4"
          element={
            <Suspense fallback={pageLoading}>
              <Connect4 />
            </Suspense>
          }
        />
        <Route
          path="/lianliankan"
          element={
            <Suspense fallback={pageLoading}>
              <Lianliankan />
            </Suspense>
          }
        />
        <Route
          path="/sokoban"
          element={
            <Suspense fallback={pageLoading}>
              <Sokoban />
            </Suspense>
          }
        />
        <Route
          path="/reversi"
          element={
            <Suspense fallback={pageLoading}>
              <Reversi />
            </Suspense>
          }
        />
        <Route
          path="/minesweeper"
          element={
            <Suspense fallback={pageLoading}>
              <Minesweeper />
            </Suspense>
          }
        />
        <Route
          path="/maze"
          element={
            <Suspense fallback={pageLoading}>
              <Maze />
            </Suspense>
          }
        />
        <Route
          path="/sudoku"
          element={
            <Suspense fallback={pageLoading}>
              <Sudoku />
            </Suspense>
          }
        />
        <Route
          path="/gomoku"
          element={
            <Suspense fallback={pageLoading}>
              <Gomoku />
            </Suspense>
          }
        />
        <Route
          path="/pipe"
          element={
            <Suspense fallback={pageLoading}>
              <Pipe />
            </Suspense>
          }
        />
        <Route
          path="/nonogram"
          element={
            <Suspense fallback={pageLoading}>
              <Nonogram />
            </Suspense>
          }
        />
        <Route
          path="/checkers"
          element={
            <Suspense fallback={pageLoading}>
              <Checkers />
            </Suspense>
          }
        />
        <Route
          path="/one-stroke"
          element={
            <Suspense fallback={pageLoading}>
              <OneStroke />
            </Suspense>
          }
        />
        <Route
          path="/match3"
          element={
            <Suspense fallback={pageLoading}>
              <Match3 />
            </Suspense>
          }
        />
        <Route
          path="/life-game"
          element={
            <Suspense fallback={pageLoading}>
              <Life />
            </Suspense>
          }
        />
        <Route
          path="/hanoi-game"
          element={
            <Suspense fallback={pageLoading}>
              <Hanoi />
            </Suspense>
          }
        />
        <Route
          path="/piano-tiles"
          element={
            <Suspense fallback={pageLoading}>
              <PianoTiles />
            </Suspense>
          }
        />
        <Route
          path="/slitherlink"
          element={
            <Suspense fallback={pageLoading}>
              <Slitherlink />
            </Suspense>
          }
        />
        <Route
          path="/tic-tac-toe"
          element={
            <Suspense fallback={pageLoading}>
              <TicTacToe />
            </Suspense>
          }
        />
        <Route
          path="/simon-says"
          element={
            <Suspense fallback={pageLoading}>
              <SimonSays />
            </Suspense>
          }
        />
        <Route
          path="/bubble-shooter"
          element={
            <Suspense fallback={pageLoading}>
              <BubbleShooter />
            </Suspense>
          }
        />
        <Route
          path="/pin-circle"
          element={
            <Suspense fallback={pageLoading}>
              <PinCircle />
            </Suspense>
          }
        />
        <Route
          path="/bulls-cows"
          element={
            <Suspense fallback={pageLoading}>
              <BullsCows />
            </Suspense>
          }
        />
        <Route
          path="/stick-hero"
          element={
            <Suspense fallback={pageLoading}>
              <StickHero />
            </Suspense>
          }
        />
        <Route
          path="/fruit-catch"
          element={
            <Suspense fallback={pageLoading}>
              <FruitCatch />
            </Suspense>
          }
        />
        <Route
          path="/sky-dodge"
          element={
            <Suspense fallback={pageLoading}>
              <SkyDodge />
            </Suspense>
          }
        />
        <Route
          path="/stack-tower"
          element={
            <Suspense fallback={pageLoading}>
              <StackTower />
            </Suspense>
          }
        />
        <Route
          path="/balloon-pop"
          element={
            <Suspense fallback={pageLoading}>
              <BalloonPop />
            </Suspense>
          }
        />
        <Route
          path="/flappy-bird"
          element={
            <Suspense fallback={pageLoading}>
              <FlappyBird />
            </Suspense>
          }
        />
        <Route
          path="/rhythm-tap"
          element={
            <Suspense fallback={pageLoading}>
              <RhythmTap />
            </Suspense>
          }
        />
        <Route
          path="/basketball-shot"
          element={
            <Suspense fallback={pageLoading}>
              <BasketballShot />
            </Suspense>
          }
        />
        <Route
          path="/endless-runner"
          element={
            <Suspense fallback={pageLoading}>
              <EndlessRunner />
            </Suspense>
          }
        />
        <Route
          path="/pinball-target"
          element={
            <Suspense fallback={pageLoading}>
              <PinballTarget />
            </Suspense>
          }
        />
        <Route
          path="/dodgeball"
          element={
            <Suspense fallback={pageLoading}>
              <Dodgeball />
            </Suspense>
          }
        />
        <Route
          path="/archery"
          element={
            <Suspense fallback={pageLoading}>
              <Archery />
            </Suspense>
          }
        />
        <Route
          path="/ice-curl"
          element={
            <Suspense fallback={pageLoading}>
              <IceCurl />
            </Suspense>
          }
        />
        <Route
          path="/jigsaw-puzzle"
          element={
            <Suspense fallback={pageLoading}>
              <JigsawPuzzle />
            </Suspense>
          }
        />
        <Route
          path="/surfing"
          element={
            <Suspense fallback={pageLoading}>
              <Surfing />
            </Suspense>
          }
        />
        <Route
          path="/cup-stack"
          element={
            <Suspense fallback={pageLoading}>
              <CupStack />
            </Suspense>
          }
        />
        <Route
          path="/rock-climbing"
          element={
            <Suspense fallback={pageLoading}>
              <RockClimbing />
            </Suspense>
          }
        />
        <Route
          path="/skateboard"
          element={
            <Suspense fallback={pageLoading}>
              <Skateboard />
            </Suspense>
          }
        />
        <Route
          path="/tightrope"
          element={
            <Suspense fallback={pageLoading}>
              <Tightrope />
            </Suspense>
          }
        />
        <Route
          path="/ice-hockey"
          element={
            <Suspense fallback={pageLoading}>
              <IceHockey />
            </Suspense>
          }
        />
        <Route
          path="/diving"
          element={
            <Suspense fallback={pageLoading}>
              <Diving />
            </Suspense>
          }
        />
        <Route
          path="/fencing"
          element={
            <Suspense fallback={pageLoading}>
              <Fencing />
            </Suspense>
          }
        />
        <Route
          path="/nanchang"
          element={
            <Suspense fallback={pageLoading}>
              <Nanchang />
            </Suspense>
          }
        />
        <Route
          path="/docs"
          element={
            <Suspense fallback={pageLoading}>
              <Docs />
            </Suspense>
          }
        />
        <Route
          path="/docs/:slug"
          element={
            <Suspense fallback={pageLoading}>
              <DocView />
            </Suspense>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </HashRouter>
  )
}

export default App
