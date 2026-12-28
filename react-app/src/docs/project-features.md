# 项目功能详细说明（基线文档）

> 本文档基于 2026-11-04 对 `react-app` 源码的全量梳理生成，2026-11-05 增量同步「推箱子」，2026-11-08 补齐「关灯挑战 / 四连棋 / 连连看 / 黑白棋 / 扫雷」并校正技术栈与编号口径，2026-11-09 增量同步「天气卡片请求链路健壮性（四态 / 超时重试 / 快照降级 / 指数退避）」，2026-11-09 增量同步「迷宫寻路」，2026-11-10 增量同步「数独」并将今日游戏挑战轮换池补齐为 16 款，2026-11-12 增量同步「五子棋（Gomoku）」并修正番茄钟统计口径（新增 `pomodoro-sessions-v1` session 数组 + 「最近 24h N 个有效番茄钟」滚动窗口），2026-11-13 增量同步「接水管（Pipe Connect）」，2026-11-17 增量同步「数织（Nonogram）」，2026-11-17 增量同步「跳棋（Checkers）」，2026-11-18 增量同步「一笔画（One Stroke）」与「消消乐（Match 3）」并将 DragList 修正为插入式排序，2026-11-19 增量同步「生命游戏（Game of Life）」，2026-11-20 增量同步「汉诺塔（Tower of Hanoi）」，2026-11-23 增量同步「钢琴块（Piano Tiles）」，2026-11-24 增量同步「数回（Slitherlink）」，2026-11-25 增量同步「井字棋（Tic-Tac-Toe）」，2026-11-26 增量同步「西蒙记忆（Simon Says）」，2026-11-27 增量同步「泡泡龙（Bubble Shooter）」，2026-12-01 增量同步「见缝插针（Pin Circle）」，2026-12-02 增量同步「猜数字（Bulls & Cows）」，2026-12-03 增量同步「棍子英雄（Stick Hero）」，2026-12-04 增量同步「接水果（Fruit Catch）」，2026-12-06 增量同步「飞行躲避（Sky Dodge）」，2026-12-07 增量同步「层叠塔（Stack Tower）」，2026-12-08 增量同步「气球射击（Balloon Pop）」，2026-12-09 增量同步「Flappy 小鸟（Flappy Bird）」，2026-12-10 增量同步「节奏大师（Rhythm Tap）」，2026-12-10 增量同步「投篮（Basketball Shot）」，2026-12-11 增量同步「跑酷（Endless Runner）」，2026-12-12 增量同步「弹球打靶（Pinball Target）」，2026-12-13 增量同步「躲避球（Dodgeball）」，2026-12-14 增量同步「射箭（Archery）」，2026-12-15 增量同步「冰壶（Ice Curl）」，2026-12-16 增量同步「拼图（Jigsaw Puzzle）」，2026-12-17 增量同步「冲浪（Surfing）」，2026-12-19 增量同步「叠杯子（Cup Stack）」，2026-12-21 增量同步「攀岩（Rock Climbing）」，2026-12-22 增量同步「滑板（Skateboard）」，2026-12-23 增量同步「走钢丝（Tightrope）」，2026-12-24 增量同步「冰球（Ice Hockey）」，2026-12-26 增量同步「潜水（Diving）」，2026-12-28 增量同步「击剑（Fencing）」，是当前项目**实际已实现功能**的客观描述。
> 用途：作为基线（Baseline），供 prd-scheduler 定时生成的需求文档进行对比——新需求应在此基线上增量描述，对比时可快速识别"新增 / 修改 / 删除"的功能点。
>
> **编号规则**：文中「第 N 款小游戏」统一按**小游戏上线顺序**编号，不含 `/game` 飞机大战与工具页（番茄钟 / 简历 / 南昌旅游 / 文档中心）；截至 2026-12-28 共 53 款。历史章节中的「作品卡片数」是首页入口卡的另一个口径，两者不混用。

## 1. 项目概览

### 1.1 项目定位

一个由 AI Agent 全自动构建的作品集网站（首页明确宣传"100% AI 生成代码，0 行人工编码"），包含 3D 射击游戏、2048 小游戏、俄罗斯方块、贪吃蛇、打砖块、记忆翻牌、打地鼠、数字华容道、关灯挑战、四连棋、连连看、推箱子、黑白棋、扫雷、迷宫寻路、数独、五子棋（Gomoku）、接水管（Pipe Connect）、数织（Nonogram）、跳棋（Checkers）、一笔画（One Stroke）、消消乐（Match 3）、生命游戏（Game of Life）、汉诺塔（Tower of Hanoi）、钢琴块（Piano Tiles）、数回（Slitherlink）、井字棋（Tic-Tac-Toe）、西蒙记忆（Simon Says）、泡泡龙（Bubble Shooter）、见缝插针（Pin Circle）、猜数字（Bulls & Cows）、棍子英雄（Stick Hero）、接水果（Fruit Catch）、飞行躲避（Sky Dodge）、层叠塔（Stack Tower）、气球射击（Balloon Pop）、Flappy 小鸟（Flappy Bird）、节奏大师（Rhythm Tap）、投篮（Basketball Shot）、跑酷（Endless Runner）、弹球打靶（Pinball Target）、躲避球（Dodgeball）、射箭（Archery）、冰壶（Ice Curl）、拼图（Jigsaw Puzzle）、冲浪（Surfing）、叠杯子（Cup Stack）、攀岩（Rock Climbing）、滑板（Skateboard）、走钢丝（Tightrope）、冰球（Ice Hockey）、潜水（Diving）、击剑（Fencing）、番茄时钟、在线简历、南昌旅游介绍、技术文档中心五十七**大功能模块**。

### 1.2 技术栈

| 类别 | 技术 |
|------|------|
| 框架 | React 19（函数组件 + Hooks，`react ^19.2.8`） |
| 构建工具 | Vite |
| 路由 | React Router v7（HashRouter，`react-router-dom ^7.18.3`） |
| 3D 渲染 | Three.js（游戏引擎自研封装 `SpaceShooter` 类） |
| Markdown 渲染 | marked（GFM 模式） |
| 特效 | 原生 Canvas 2D（鼠标轨迹） |
| 数据持久化 | localStorage（无后端数据库） |
| 外部 API | Open-Meteo（天气）、BigDataCloud（逆地理编码）、一言 Hitokoto（每日一句 / 推箱子通关寄语）、timeapi.io（跳棋每日残局 / 一笔画每日关卡权威日期），均免费无 Key |

### 1.3 目录结构

```
react-app/src/
├── main.jsx                 # 入口
├── App.jsx                  # 路由定义 + 全局布局（Navbar）
├── pages/
│   ├── Home.jsx / Home.css      # 首页（Bento 网格）
│   ├── Game.jsx / Game.css      # 飞机大战页面壳（UI + 状态）
│   ├── Game2048.jsx / .css      # 2048 小游戏页面壳（UI + 状态）
│   ├── Tetris.jsx / .css        # 俄罗斯方块页面壳（UI + 状态 + Canvas 2D 渲染）
│   ├── Snake.jsx / .css         # 贪吃蛇页面壳（UI + 状态 + Canvas 2D 渲染）
│   ├── Breakout.jsx / .css      # 打砖块页面壳（UI + 状态 + Canvas 2D 渲染）
│   ├── Memory.jsx / .css       # 记忆翻牌页面壳（语义化 DOM + roving tabindex + 触控）
│   ├── Whack.jsx / .css         # 打地鼠页面壳（DOM 3×3 洞位 + 方向键无障碍 + 触控）
│   ├── Puzzle.jsx / .css        # 数字华容道页面壳（DOM 3×3 滑块 + 点按/滑动 + 触控）
│   ├── Sokoban.jsx / .css       # 推箱子页面壳（DOM 网格 + 相邻格点按/方向键/滑动 + 撤销）
│   ├── LightsOut.jsx / .css     # 关灯挑战页面壳（DOM 棋盘 + 十字翻转 + 撤销）
│   ├── Connect4.jsx / .css      # 四连棋页面壳（DOM 列棋盘 + 三档 AI + 触控）
│   ├── Lianliankan.jsx / .css   # 连连看页面壳（DOM 牌面 + 点选配对 + 提示/重排）
│   ├── Reversi.jsx / .css       # 黑白棋页面壳（DOM 8×8 棋盘 + 三档 AI + 落子预览）
│   ├── Minesweeper.jsx / .css   # 扫雷页面壳（DOM 雷区 + 首点安全 + 插旗 + 撤销）
│   ├── Maze.jsx / .css          # 迷宫寻路页面壳（DOM 网格 + 滑动/点按/方向键 + 三态遮罩）
│   ├── Gomoku.jsx / .css        # 五子棋页面壳（DOM 15×15 棋盘 + 六屏遮罩 + 键盘无障碍 + 番茄钟 session 联动）
│   ├── Pipe.jsx / .css          # 接水管页面壳（DOM 网格 + SVG 管型渲染 + 旋转连通 + 键盘无障碍 + 番茄钟 session 联动）
│   ├── Nonogram.jsx / .css      # 数织页面壳（CSS Grid 棋盘 + 行列提示 + 填格/叉格 + 进度恢复 + 键盘无障碍）
│   ├── Sudoku.jsx / .css        # 数独页面壳（DOM 9×9 + 数字面板写入 + 唯一解校验 + 撤销栈）
│   ├── Checkers.jsx / .css      # 跳棋页面壳（DOM 8×8 棋盘 + 强制吃子/连跳 + 三档 AI + 每日残局 + 键盘无障碍）
│   ├── OneStroke.jsx / .css     # 一笔画页面壳（SVG 连线 + 欧拉路径 + 每日关卡三态 + 键盘无障碍）
│   ├── Match3.jsx / .css        # 消消乐页面壳（8×8 宝石 + 三消连锁 + 局中存档 + 键盘无障碍）
│   ├── Life.jsx / .css          # 生命游戏页面壳（Canvas 2D + 元胞自动机 + RLE 导入三态 + 双路自动暂停）
│   ├── Hanoi.jsx / .css         # 汉诺塔页面壳（3~8 盘 + 整柱触控 + 撤销/失误 + 24h 进度存档）
│   ├── PianoTiles.jsx / .css    # 钢琴块页面壳（4 轨道传送带下落 + 判定线点按 + 双路自动暂停 + 24h 进度存档）
│   ├── Slitherlink.jsx / .css   # 数回页面壳（SVG 点阵 + 三态边标记 + 冲突红标 + 每日关卡 + 24h 进度存档）
│   ├── TicTacToe.jsx / .css     # 井字棋页面壳（3×3/4×4 棋盘 + Minimax 三档 AI + 撤销栈 + 24h 进度存档）
│   ├── SimonSays.jsx / .css     # 西蒙记忆页面壳（四色序列 + rAF 回放 + 3 生命 + 音效 + 键盘 1-4 + 24h 进度存档）
│   ├── BubbleShooter.jsx / .css # 泡泡龙页面壳（Canvas 2D 蜂窝盘面 + 指针瞄准 40ms 节流 + 双路自动暂停 + 24h 进度存档）
│   ├── PinCircle.jsx / .css     # 见缝插针页面壳（Canvas 2D 旋转圆盘 + 单帧上限防跳帧 + 双路自动暂停 + 24h 进度存档）
│   ├── BullsCows.jsx / .css     # 猜数字页面壳（数字输入 + A/B 历史 + 双路自动暂停 + 24h 进度存档）
│   ├── StickHero.jsx / .css     # 棍子英雄页面壳（Canvas 2D 蓄力搭桥 + 按住/松开双端输入 + 双路自动暂停 + 24h 进度存档）
│   ├── FruitCatch.jsx / .css    # 接水果页面壳（Canvas 2D 篮子接物 + 指针拖拽/键盘移动 + 双路自动暂停 + 24h 进度存档）
│   ├── SkyDodge.jsx / .css    # 飞行躲避页面壳（待补充：交互方式 + 持久化/自动暂停特性）
│   ├── StackTower.jsx / .css    # 层叠塔页面壳（待补充：交互方式 + 持久化/自动暂停特性）
│   ├── BalloonPop.jsx / .css    # 气球射击页面壳（待补充：交互方式 + 持久化/自动暂停特性）
│   ├── FlappyBird.jsx / .css    # Flappy 小鸟页面壳（待补充：交互方式 + 持久化/自动暂停特性）
│   ├── RhythmTap.jsx / .css    # 节奏大师页面壳（待补充：交互方式 + 持久化/自动暂停特性）
│   ├── BasketballShot.jsx / .css    # 投篮页面壳（待补充：交互方式 + 持久化/自动暂停特性）
│   ├── EndlessRunner.jsx / .css    # 跑酷页面壳（待补充：交互方式 + 持久化/自动暂停特性）
│   ├── PinballTarget.jsx / .css    # 弹球打靶页面壳（待补充：交互方式 + 持久化/自动暂停特性）
│   ├── Dodgeball.jsx / .css    # 躲避球页面壳（待补充：交互方式 + 持久化/自动暂停特性）
│   ├── Archery.jsx / .css    # 射箭页面壳（待补充：交互方式 + 持久化/自动暂停特性）
│   ├── IceCurl.jsx / .css    # 冰壶页面壳（待补充：交互方式 + 持久化/自动暂停特性）
│   ├── JigsawPuzzle.jsx / .css    # 拼图页面壳（DOM 网格：点选/拖拽交换 + 方向键漫游；rAF 推进用时；24h 存档 + 双路自动暂停）
│   ├── Surfing.jsx / .css    # 冲浪页面壳（Canvas 浪道：指针即时定位 + 键盘连续转向；rAF 推进；24h 存档 + 双路自动暂停）
│   ├── CupStack.jsx / .css    # 叠杯子页面壳（Canvas 节奏条 + 4-3-2-1 杯塔；点击/空格叠杯，0.35s 冷却；24h 存档 + 双路自动暂停）
│   ├── RockClimbing.jsx / .css    # 攀岩页面壳（DOM 网格换手：role=grid + gridcell + roving tabindex；点击/方向键攀升、Z 撤销；rAF 仅推进限时；24h 存档 + 双路自动暂停）
│   ├── Skateboard.jsx / .css    # 滑板页面壳（Canvas 蓄力跳 + 空中翻板特技：指针/键盘横移、按住蓄力、松开起跳；rAF 推进；24h 存档 + 双路自动暂停）
│   ├── Tightrope.jsx / .css    # 走钢丝页面壳（Canvas 重心物理 + 压杆：指针横向映射力度、← → 键；空格迈步 0.35s 节流；Z 撤销；24h 存档 + 双路自动暂停）
│   ├── IceHockey.jsx / .css    # 冰球页面壳（Canvas 推射物理：指针映射球杆目标、方向键驱动；守门员扑救、触控游标；24h 存档 + 双路自动暂停）
│   ├── Diving.jsx / .css    # 潜水页面壳（Canvas 纵向下潜：指针/方向键横向移动；氧气条与深度进度、障碍绘制、触控游标；24h 存档 + 双路自动暂停）
│   ├── Fencing.jsx / .css    # 击剑页面壳（读招横幅 + 三动作按钮 + J/K/L 键；Canvas 剑道与起手徽标、读招倒计时条；24h 存档 + 双路自动暂停）
│   ├── Pomodoro.jsx / .css      # 番茄时钟
│   ├── Nanchang.jsx / .css      # 南昌旅游介绍（手账风图文页 + 攻略图集灯箱）
│   ├── Resume.jsx / .css        # 在线简历
│   ├── Docs.jsx / .css          # 文档列表页
│   ├── DocView.jsx              # 文档详情页
│   ├── About.jsx                # 关于页
│   └── NotFound.jsx             # 404 页
├── game/
│   ├── SpaceShooter.js          # Three.js 飞机大战引擎（纯逻辑，与 UI 解耦）
│   ├── Game2048Engine.js         # 2048 引擎（纯逻辑：滑动/合并/撤销/持久化）
│   ├── TetrisEngine.js           # 俄罗斯方块引擎（位运算核心：10bit 行棋盘 + 16bit 方块查表）
│   ├── SnakeEngine.js            # 贪吃蛇引擎（纯逻辑：固定节拍 + 容量 2 方向输入缓冲队列）
│   ├── BreakoutEngine.js         # 打砖块引擎（纯逻辑：1/240s 固定步长物理 + 关卡布局 + 持久化）
│   ├── WhackEngine.js            # 打地鼠引擎（纯逻辑：结束时间戳计时 + 出鼠节奏 + 连击 + 统计持久化）
│   ├── PuzzleEngine.js           # 数字华容道引擎（纯逻辑：随机合法移动打乱 + 步数/计时 + 完成判定，无持久化）
│   ├── SokobanEngine.js          # 推箱子引擎（纯逻辑：12 关地图解析 + 推箱规则 + 撤销栈 + 限时计分）
│   ├── LightsOutEngine.js         # 关灯挑战引擎（纯逻辑：十字翻转 + 打乱保证可解 + 撤销 + 计分）
│   ├── Connect4Engine.js          # 四连棋引擎（纯逻辑：重力落子 + 胜负检测 + 三档 AI）
│   ├── LianliankanEngine.js       # 连连看引擎（纯逻辑：≤2 折线连通判定 + 可解重排 + 计时计分）
│   ├── ReversiEngine.js           # 黑白棋引擎（纯逻辑：八方向翻转 + 合法着法 + 三档 AI）
│   ├── MinesweeperEngine.js       # 扫雷引擎（纯逻辑：首点安全布雷 + 洪泛展开 + 撤销栈）
│   ├── MazeEngine.js              # 迷宫寻路引擎（纯逻辑：DFS 回溯生成 + BFS 最短路 + 限时计分）
│   └── GomokuEngine.js            # 五子棋引擎（纯逻辑：15×15 棋盘 + 四向成五 + α-β 深度 4 + 启发式评估 + 回合计时 + 悔棋栈 + AI 超时回退）
│   └── PipeEngine.js              # 接水管引擎（纯逻辑：网格 + 旋转位掩码 + BFS 连通判定 + 倒计时 + 撤销栈 + 必然可解关卡生成）
│   └── NonogramEngine.js          # 数织引擎（纯逻辑：行列提示计算 + 填格/叉格状态机 + 提示匹配式胜利判定 + 撤销栈 + 进度序列化）
│   └── CheckersEngine.js          # 跳棋引擎（纯逻辑：强制吃子 + 连跳 + 底线升王 + 无着法判负 + 三档 α-β AI + 每日残局确定性生成）
│   └── OneStrokeEngine.js         # 一笔画引擎（纯逻辑：关卡欧拉校验 + 边遍历 + 撤销/重置 + 每日关卡确定性生成）
│   └── Match3Engine.js            # 消消乐引擎（纯逻辑：三消扫描 + 下落补充 + 连锁计分 + 无解重排 + 存档恢复）
│   └── LifeEngine.js              # 生命游戏引擎（纯逻辑：B3/S23 演化 + 环绕/固定边界 + 内置图案 + RLE 解析）
│   └── HanoiEngine.js             # 汉诺塔引擎（纯逻辑：三柱移动校验 + 2^n-1 最优步数 + 撤销历史 + 存档恢复校验）
│   └── PianoTilesEngine.js        # 钢琴块引擎（纯逻辑：传送带下落 + 判定窗口点按 + 速度递增 + dt 上限防跳帧 + 存档恢复校验）
│   └── SlitherlinkEngine.js       # 数回引擎（纯逻辑：反向生成闭合环 + clue 反推 + 端点度数/连通性判定 + 撤销栈 + 存档校验）
│   └── TicTacToeEngine.js         # 井字棋引擎（纯逻辑：Minimax + α-β 剪枝 + 三档难度 + 4×4 深度上限 + 撤销栈 + 存档校验）
│   └── SimonSaysEngine.js         # 西蒙记忆引擎（纯逻辑：序列生成 + tick 驱动回放时钟 + 三态判定 + 生命/加速 + 存档校验）
│   └── BubbleShooterEngine.js     # 泡泡龙引擎（纯逻辑：蜂窝网格 + 飞行积分/墙面反弹 + 吸附落位 + 同色 BFS 消除 + 悬空坠落 + 每 8 发下压）
│   └── PinCircleEngine.js         # 见缝插针引擎（纯逻辑：旋转圆盘积分 + 飞针进度 + 夹角碰撞判定 + 逐关加速换向 + 存档校验）
│   └── BullsCowsEngine.js         # 猜数字引擎（纯逻辑：不重复谜底生成 + A/B 反馈 + 限步判负 + 存档校验）
│   └── StickHeroEngine.js         # 棍子英雄引擎（纯逻辑：蓄力生长 + 旋转放平 + 行走/坠落动画 + 落点判定 + 随分数变难 + 存档校验）
│   └── FruitCatchEngine.js        # 接水果引擎（纯逻辑：下落物物理 + 生成/碰撞/漏接 + 随时间变难曲线 + 指针/键盘输入 + 存档校验）
│   └── SkyDodgeEngine.js        # 飞行躲避引擎（纯逻辑：待补充规则要点 + 存档校验）
│   └── StackTowerEngine.js        # 层叠塔引擎（纯逻辑：待补充规则要点 + 存档校验）
│   └── BalloonPopEngine.js        # 气球射击引擎（纯逻辑：待补充规则要点 + 存档校验）
│   └── FlappyBirdEngine.js        # Flappy 小鸟引擎（纯逻辑：待补充规则要点 + 存档校验）
│   └── RhythmTapEngine.js        # 节奏大师引擎（纯逻辑：待补充规则要点 + 存档校验）
│   └── BasketballShotEngine.js        # 投篮引擎（纯逻辑：待补充规则要点 + 存档校验）
│   └── EndlessRunnerEngine.js        # 跑酷引擎（纯逻辑：待补充规则要点 + 存档校验）
│   └── PinballTargetEngine.js        # 弹球打靶引擎（纯逻辑：待补充规则要点 + 存档校验）
│   └── DodgeballEngine.js        # 躲避球引擎（纯逻辑：待补充规则要点 + 存档校验）
│   └── ArcheryEngine.js        # 射箭引擎（纯逻辑：待补充规则要点 + 存档校验）
│   └── IceCurlEngine.js        # 冰壶引擎（纯逻辑：待补充规则要点 + 存档校验）
│   └── JigsawPuzzleEngine.js        # 拼图引擎（纯逻辑：Fisher-Yates 打乱保证可解、两两交换、得分公式、validateJigsawSave 坏档校验）
│   └── SurfEngine.js        # 冲浪引擎（纯逻辑：里程驱动生成礁石/浪门、圆形碰撞与无敌帧、穿门连击加速、限时结算、validateSurfSave 坏档校验）
│   └── CupStackEngine.js        # 叠杯子引擎（纯逻辑：指针往返反射、目标区命中/完美判定、连击计分、叠层加速补时、validateCupStackSave 坏档校验）
│   └── RockClimbEngine.js        # 攀岩引擎（纯逻辑：程序化生成 + BFS 可解性校验、±1 列换手、三态格子判定、有限撤销、限时结算、validateRockClimbSave 坏档校验）
│   └── SkateEngine.js        # 滑板引擎（纯逻辑：蓄力跳物理、路障/沟壑/金币生成与碰撞、整圈翻板特技结算、连击倍率、validateSkateSave 坏档校验）
│   └── TightropeEngine.js        # 走钢丝引擎（纯逻辑：风力扰动 + 重心正反馈积分、迈步节流与稳定判定、有限撤销、到达目标步数结算、validateTightropeSave 坏档校验）
│   └── IceHockeyEngine.js        # 冰球引擎（纯逻辑：球杆动量传递 + 四壁弹性 + 球门判定、守门员封堵 AI、进球连击/失球扣分、达标与失球上限双结束、validateIceHockeySave 坏档校验）
│   └── DivingEngine.js        # 潜水引擎（纯逻辑：下潜速度随深度递增、氧气消耗与补氧、岩石/珍珠/气泡生成与碰撞、连击加成、目标深度与氧气耗尽双结束、validateDivingSave 坏档校验）
│   └── FencingEngine.js        # 击剑引擎（纯逻辑：ready→windup→resolve 阶段机、随机起手与克制判定、每次交锋单次出手、速度加成、回合与比赛奖励、三局两胜、validateFencingSave 坏档校验）
├── components/
│   ├── Navbar.jsx               # 顶部导航
│   ├── MouseTrail.jsx           # 鼠标轨迹特效（Canvas）
│   ├── DragList.jsx             # 拖拽列表（H5 原生拖放，插入式排序）
│   ├── Weather.jsx              # 天气卡片
│   └── CardLayout.jsx / .css   # 通用卡片布局组件（三段结构 + 技术标签）
├── api/
│   ├── leaderboard.js           # 排行榜 API（localStorage 版，接口对齐未来云函数版）
│   ├── sokobanQuote.js          # 推箱子通关寄语（一言 API + 超时降级本地句子池 + 按日缓存）
│   └── dailyChallenge.js        # 今日游戏挑战（按日期哈希确定性选游戏 + 每日缓存）
└── docs/
    ├── registry.js              # 文档注册表（slug / 标题 / 摘要 / 标签 / 内容）
    └── *.md                     # Markdown 文档源文件（Vite ?raw 导入）
```

### 1.4 路由与加载策略

| 路由 | 页面 | 加载方式 |
|------|------|----------|
| `/` | Home 首页 | 直接引入 |
| `/about` | About 关于 | 直接引入 |
| `/resume` | Resume 简历 | 直接引入 |
| `/pomodoro` | Pomodoro 番茄钟 | 直接引入 |
| `/game` | Game 飞机大战 | **lazy 懒加载**（含 Three.js，体积大） |
| `/2048` | Game2048 2048 小游戏 | **lazy 懒加载**（含引擎逻辑，与飞机大战分包） |
| `/tetris` | Tetris 俄罗斯方块 | **lazy 懒加载**（位运算引擎 + Canvas 2D，独立分包） |
| `/snake` | Snake 贪吃蛇 | **lazy 懒加载**（输入缓冲引擎 + Canvas 2D，独立分包） |
| `/breakout` | Breakout 打砖块 | **lazy 懒加载**（固定步长物理引擎 + Canvas 2D，独立分包） |
| `/memory` | Memory 记忆翻牌 | **lazy 懒加载**（纯 DOM + 无障碍，独立分包） |
| `/whack` | Whack 打地鼠 | **lazy 懒加载**（纯 DOM + 键盘无障碍，独立分包） |
| `/puzzle` | Puzzle 数字华容道 | **lazy 懒加载**（纯 DOM + 触控滑动，独立分包） |
| `/sokoban` | Sokoban 推箱子 | **lazy 懒加载**（纯 DOM + 撤销栈，独立分包） |
| `/lightsout` | LightsOut 关灯挑战 | **lazy 懒加载**（纯 DOM + 十字翻转，独立分包） |
| `/connect4` | Connect4 四连棋 | **lazy 懒加载**（纯 DOM + 三档 AI，独立分包） |
| `/lianliankan` | Lianliankan 连连看 | **lazy 懒加载**（纯 DOM + 连通判定，独立分包） |
| `/reversi` | Reversi 黑白棋 | **lazy 懒加载**（纯 DOM + 三档 AI，独立分包） |
| `/minesweeper` | Minesweeper 扫雷 | **lazy 懒加载**（纯 DOM + 雷区状态机，独立分包） |
| `/maze` | Maze 迷宫寻路 | **lazy 懒加载**（纯 DOM + 随机迷宫生成，独立分包） |
| `/sudoku` | Sudoku 数独 | **lazy 懒加载**（纯 DOM + 唯一解数独引擎，独立分包） |
| `/gomoku` | Gomoku 五子棋 | **lazy 懒加载**（纯 DOM + α-β 引擎 + 三档 AI，独立分包） |
| `/pipe` | Pipe 接水管 | **lazy 懒加载**（纯 DOM + SVG 管型 + 旋转连通，独立分包） |
| `/nonogram` | Nonogram 数织 | **lazy 懒加载**（纯 DOM + CSS Grid + 行列提示推理，独立分包） |
| `/checkers` | Checkers 跳棋 | **lazy 懒加载**（纯 DOM + 强制吃子/连跳 + 三档 AI，独立分包） |
| `/one-stroke` | OneStroke 一笔画 | **lazy 懒加载**（纯 DOM + SVG 连线 + 欧拉路径 + 每日关卡，独立分包） |
| `/match3` | Match3 消消乐 | **lazy 懒加载**（纯 DOM + 三消连锁 + 局中存档，独立分包） |
| `/life-game` | Life 生命游戏 | **lazy 懒加载**（Canvas 2D + 元胞自动机 + RLE 导入，独立分包） |
| `/hanoi-game` | Hanoi 汉诺塔 | **lazy 懒加载**（纯 DOM + 三柱点选 + 进度存档，独立分包） |
| `/piano-tiles` | PianoTiles 钢琴块 | **lazy 懒加载**（纯 DOM + 传送带下落 + 进度存档，独立分包） |
| `/nanchang` | Nanchang 南昌旅游介绍 | **lazy 懒加载**（图文静态页 + 图集灯箱，独立分包） |
| `/docs` | Docs 文档列表 | **lazy 懒加载**（含 marked） |
| `/docs/:slug` | DocView 文档详情 | **lazy 懒加载** |
| `/slitherlink` | Slitherlink 数回 | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/tic-tac-toe` | TicTacToe 井字棋 | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/simon-says` | SimonSays 西蒙记忆 | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/bubble-shooter` | BubbleShooter bubble-shooter | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/pin-circle` | PinCircle pin-circle | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/bulls-cows` | BullsCows 猜数字 | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/stick-hero` | StickHero stick-hero | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/fruit-catch` | FruitCatch fruit-catch | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/sky-dodge` | SkyDodge sky-dodge | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/stack-tower` | StackTower stack-tower | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/balloon-pop` | BalloonPop balloon-pop | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/flappy-bird` | FlappyBird flappy-bird | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/rhythm-tap` | RhythmTap rhythm-tap | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/basketball-shot` | BasketballShot basketball-shot | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/endless-runner` | EndlessRunner endless-runner | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/pinball-target` | PinballTarget pinball-target | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/dodgeball` | Dodgeball dodgeball | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/archery` | Archery archery | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/ice-curl` | IceCurl ice-curl | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/jigsaw-puzzle` | JigsawPuzzle jigsaw-puzzle | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/surfing` | Surfing surfing | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/cup-stack` | CupStack cup-stack | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/rock-climbing` | RockClimbing rock-climbing | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/skateboard` | Skateboard skateboard | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/tightrope` | Tightrope tightrope | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/ice-hockey` | IceHockey ice-hockey | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/diving` | Diving diving | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `/fencing` | Fencing fencing | **lazy 懒加载**（含引擎逻辑，独立分包） |
| `*` | NotFound 404 | 直接引入 |

懒加载统一使用 `<Suspense fallback="加载中…">`。

路由使用 `HashRouter`（URL 形如 `/index.html#/game`），路由状态保存在 hash 中，刷新深链不会丢失当前页面，适配不支持 rewrite 的静态托管。

## 2. 全局功能

### 2.1 导航栏（Navbar）

- 左侧品牌区：Vite logo + "React App" 文字，点击跳转 `/`。
- 右侧导航链接 7 项：首页（`/`）、飞机大战（`/game`）、俄罗斯方块（`/tetris`）、番茄钟（`/pomodoro`）、简历（`/resume`）、南昌旅游（`/nanchang`）、技术文档（`/docs`）。
- 当前路由高亮（NavLink active 态）。
- 移动端：汉堡按钮（aria-expanded 无障碍标注）展开/收起菜单；点击任意链接自动收起菜单。
- **移动端响应式**：断点对齐统一三级体系；汉堡菜单触发点 <768（767px）；收起态链接 <768 字号 15px、padding 10px 12px。

### 2.2 路由模式

- 使用 `HashRouter`，URL 形如 `/index.html#/game`；hash 变化不触发服务端请求，因此刷新任意页面都能停留在当前路由。
- 根路径 `/` 对应首页，导航栏品牌 Logo 与「首页」链接均指向 `/`。

## 3. 页面功能明细

### 3.1 首页（/）

Bento Grid 网格布局，自上而下：

1. **项目定位大卡**（占 8/12 宽）：宣传语"自动化构建部署"，两个 CTA 按钮 → `/game`、`/docs`。
2. **右侧栏**（4/12 宽）：
   - **AI 技术栈卡片**：11 个技能标签（VibeCode、AgentCode、RAG、React 等），包裹在**可拖拽排序**的 DragList 中（支持 Alt+↑/↓ 键盘上移/下移，见 3.1.3）。
   - **本地天气卡片**（见 3.1.1）。
3. **Agent 工作流**：4 张流程卡（需求理解 → 代码生成 → 浏览器自测 → 构建部署），可 Tab 聚焦（tabindex=0 + role="group"）。
4. **作品入口**（原「精选作品」+「技术实践」两区块合并，路由去重）：57 张由 `CardLayout` 渲染的卡片（飞机大战→/game、番茄时钟→/pomodoro、在线简历→/resume、南昌旅游→/nanchang、提示词工程文档→/docs、2048 小游戏→/2048、俄罗斯方块→/tetris、贪吃蛇→/snake、打砖块→/breakout、记忆翻牌→/memory、打地鼠→/whack、数字华容道→/puzzle、关灯挑战→/lightsout、连连看→/lianliankan、四连棋→/connect4、推箱子→/sokoban、黑白棋→/reversi、扫雷→/minesweeper、迷宫寻路→/maze、数独→/sudoku、五子棋→/gomoku、接水管→/pipe、数织→/nonogram、跳棋→/checkers、一笔画→/one-stroke、消消乐→/match3、生命游戏→/life-game、汉诺塔→/hanoi-game、钢琴块→/piano-tiles、数回→/slitherlink、井字棋→/tic-tac-toe、西蒙记忆→/simon-says、泡泡龙→/bubble-shooter、见缝插针→/pin-circle、猜数字→/bulls-cows、棍子英雄→/stick-hero、接水果→/fruit-catch、飞行躲避→/sky-dodge、层叠塔→/stack-tower、气球射击→/balloon-pop、Flappy 小鸟→/flappy-bird、节奏大师→/rhythm-tap、投篮→/basketball-shot、跑酷→/endless-runner、弹球打靶→/pinball-target、躲避球→/dodgeball、射箭→/archery、冰壶→/ice-curl、拼图→/jigsaw-puzzle、冲浪→/surfing、叠杯子→/cup-stack、攀岩→/rock-climbing、滑板→/skateboard、走钢丝→/tightrope、冰球→/ice-hockey、潜水→/diving、击剑→/fencing），每条路由唯一（2026-10-22 打砖块替换原"更多"占位卡；2026-10-26 新增记忆翻牌卡；2026-10-30 新增打地鼠卡；2026-11-01 新增数字华容道卡；2026-11-03 新增关灯挑战/连连看/四连棋卡；2026-11-05 新增推箱子卡；2026-11-07 新增黑白棋卡；2026-11-08 新增扫雷卡；2026-11-09 新增迷宫寻路卡；2026-11-10 新增数独卡；2026-11-12 新增五子棋卡；2026-11-13 新增接水管卡；2026-11-17 新增数织卡、跳棋卡；2026-11-18 新增一笔画卡、消消乐卡；2026-11-19 新增生命游戏卡；2026-11-20 新增汉诺塔卡；2026-11-23 新增钢琴块卡；2026-11-27 新增泡泡龙卡；2026-12-01 新增见缝插针卡；2026-12-02 新增猜数字卡；2026-12-03 新增棍子英雄卡；2026-12-04 新增接水果卡；2026-12-06 新增飞行躲避卡；2026-12-07 新增层叠塔卡；2026-12-08 新增气球射击卡；2026-12-09 新增Flappy 小鸟卡；2026-12-10 新增节奏大师卡；2026-12-10 新增投篮卡；2026-12-11 新增跑酷卡；2026-12-12 新增弹球打靶卡；2026-12-13 新增躲避球卡；2026-12-14 新增射箭卡；2026-12-15 新增冰壶卡；2026-12-16 新增拼图卡；2026-12-17 新增冲浪卡；2026-12-19 新增叠杯子卡；2026-12-21 新增攀岩卡；2026-12-22 新增滑板卡；2026-12-23 新增走钢丝卡；2026-12-24 新增冰球卡；2026-12-26 新增潜水卡；2026-12-28 新增击剑卡）。卡片 `children` 内容区为作品描述 + 原「技术实践」对应卡的技术描述（`.cl-practice` 段落）；`footer` 为 meta + `Link` 跳转（点击计数写入 `home-entry-clicks`，约束卡①）。`data-keywords` 经 `...rest` 透传供 MouseTrail 切换粒子词库（见 3.1.4）。原 `bento-work` 卡片样式（13 个 `.bento-work*` 选择器）与「03 技术实践」独立区块已移除。
5. **统计条**：100% AI 生成代码 / 0 行人工编码 / 57 个功能模块（`ENTRIES.length` 驱动，无手写数字；进入视口时 800ms 数字滚动动画，reduced-motion 直接显示；2026-11-09 随作品入口增至 19、2026-11-10 随作品入口增至 20、2026-11-12 随作品入口增至 21、2026-11-13 随作品入口增至 22、2026-11-17 随作品入口增至 23、2026-11-17 随作品入口增至 24、2026-11-18 随作品入口增至 25 / 26、2026-11-19 随作品入口增至 27、2026-11-20 随作品入口增至 28、2026-11-23 随作品入口增至 29、2026-11-24 随作品入口增至 30、2026-11-25 随作品入口增至 31、2026-11-26 随作品入口增至 32、2026-11-27 随作品入口增至 33、2026-12-01 随作品入口增至 34、2026-12-02 随作品入口增至 35、2026-12-03 随作品入口增至 36、2026-12-04 随作品入口增至 37、2026-12-06 随作品入口增至 38、2026-12-07 随作品入口增至 39、2026-12-08 随作品入口增至 40、2026-12-09 随作品入口增至 41、2026-12-10 随作品入口增至 42、2026-12-10 随作品入口增至 43、2026-12-11 随作品入口增至 44、2026-12-12 随作品入口增至 45、2026-12-13 随作品入口增至 46、2026-12-14 随作品入口增至 47、2026-12-15 随作品入口增至 48、2026-12-16 随作品入口增至 49、2026-12-17 随作品入口增至 50、2026-12-19 随作品入口增至 51、2026-12-21 随作品入口增至 52、2026-12-22 随作品入口增至 53、2026-12-23 随作品入口增至 54、2026-12-24 随作品入口增至 55、2026-12-26 随作品入口增至 56、2026-12-28 随作品入口增至 57）/ 实时天气摘要格（与天气卡片共享 useWeather 状态，四态含 stale 降级：缓存温度 + 「N 分钟前」后缀；点击平滑滚动并聚焦天气卡）/ mailto 联系链接。
- **键盘可达性**：Bento 内全部可交互元素支持 Tab 聚焦 + Enter/Space 激活，统一 `:focus-visible` 紫色焦点环（2px #aa3bff）。
- **移动端响应式**：断点对齐统一三级体系（≥1024 / 768~1023 / <768 / <480）；Bento 网格 <1024 改 6 列过渡、<768 改单列；`.home-page` <768 padding 降为 24px 16px 48px；`.bento-about`/`.bento-skills` <768 `min-height: auto`；统计条 `.bento-stat-num` <768 24px、<480 统计条改纵向堆叠。

#### 3.1.1 鼠标轨迹特效（MouseTrail，仅首页挂载）

- 独立全屏 Canvas，`pointer-events: none` 不影响交互，`aria-hidden`。
- **光晕**：径向渐变圆形，rAF 缓动（系数 0.12）跟随鼠标。
- **关键词粒子**：鼠标移动时在周围随机位置生成 AI 关键词文字粒子，带初速度和"重力"向下坠落，逐渐淡出；生成节流 66ms，上限 40 个，18 个关键词随机取。
- **hover 反馈**：悬停 `a/button/[role="button"]` 时光晕半径 150→220、颜色变紫、粒子变紫；悬停带 `data-keywords` 的精选作品卡时粒子改用该卡主题词表（6 词/卡）；键盘 `:focus-visible` 聚焦与 hover 等效联动（focusin/focusout 监听）。
- 支持窗口 resize（devicePixelRatio 上限 2）、鼠标离开窗口隐藏光晕。
- 天气联动（2026-11-09）：悬停/聚焦天气卡片时粒子词库按当前天气切换（晴/雨/雪/雾/雷/云各 6 词，未知码回退默认 6 词）；卡片降级态（`data-weather-stale="true"`）时光晕改琥珀 `#d97706`，恢复后立即回紫。

#### 3.1.2 天气卡片（Weather）

- 数据源 Open-Meteo 免费接口（当前温度/湿度/体感/风速/天气代码 + 今日最高最低温），无需 API Key。
- **状态提升**：数据逻辑抽为 `useWeather()` hook 导出，由 Home 持有，天气卡片与统计条天气摘要格共享同一份状态（不重复请求）。
- 定位：优先浏览器 Geolocation（8s 超时、10min 缓存），失败/拒绝/不支持时回退杭州坐标并标注"杭州（默认）"；**拒绝授权时卡片顶部显示"已使用杭州默认位置"提示条 + "重试定位"按钮**（自动加载每会话最多提示 1 次，sessionStorage 标记；手动重试被拒总是复现）。
- 地名：通过 BigDataCloud 逆地理接口补全，失败静默降级显示"当前位置"。
- 天气代码：WMO 标准码映射为中文描述 + 白天/夜间两套 emoji 图标，未知码显示"未知 🌡️"。
- 刷新：每 10 分钟自动刷新；右上角 ↻ 按钮手动刷新（**30s 节流**，节流命中时 title 提示"刷新过于频繁，请稍后再试"；节流时间戳为模块级变量，页面刷新即重置）。
- 状态：loading 骨架屏 / error 显示"天气获取失败 + 重试按钮" / 成功展示数据；卸载时通过 mountedRef 防止内存泄漏 setState。
- **请求链路健壮性（2026-11-09 新增）**：
  - 单次请求 10s 超时（AbortController，不支持时降级 Promise.race），同一时刻最多 1 个 in-flight 请求（并发调用共享同一 Promise），失败后按 1s / 3s 各重试 1 次。
  - 成功时把 `{ current, daily, place, ts }` 写入 `weather-last-ok`（序列化 >500KB 或配额满则放弃写入/清空后静默降级）；失败且快照年龄 ≤60 分钟进入 **stale 降级态**：继续展示快照数据 + 表头"离线 · N 分钟前"徽标 + `weather-place` 行内「回退」「重试」按钮，正文 `opacity 0.6` + 卡片琥珀虚线 outline；快照缺失或 >60 分钟进入 error 态。
  - 自动刷新失败按 20 / 40 / 60 分钟指数退避并写 `weather-auto-backoff`（`{ failCount, nextAt }`），任一成功清零回到 10 分钟；`visibilitychange` + `blur` 双路暂停，回前台 / `online` 时若 `nextAt` 已过则补一次请求。
  - 重试与回退按钮点击后冻结 5s；回退只保留 1 级内存快照（`prevSnapshot`），回退后置 stale 并同步覆盖 `weather-last-ok`，无快照时不渲染回退按钮。
  - 状态事件 `weather:state`（`{ status, stale, failCount, reason, ts }`）签名去重 + 500ms 节流，`window.__weatherStateStats` 内存计数，不写存储。
  - 错误文案区分「定位失败，无法获取天气」（定位与天气均失败）与「天气获取失败」。
- **移动端适配检测（2026-11-02 新增）**：`Weather` 组件内 `useAdaptiveProbe()` 只读检测，不改数据流——
  - 视口按 ≥1024 / 768~1023 / 480~767 / <480 映射 `data-adapt-tier`（desktop/tablet/mobile/compact），`ResizeObserver` 记录卡片实测宽度到 `data-adapt-width`，变化后 300ms 防抖检测。
  - 检查页面横向滚动（`documentElement.scrollWidth - clientWidth > 2px`）与 `.weather-body` / `.weather-meta` / `.weather-place` / `.weather-error` 越过卡片内边距（容差 2px），异常需间隔 200ms 两次复检确认，结果写入 `data-adapt-overflow`。
  - 确认溢出时卡片底部渲染「适配异常：N 处横向溢出」+「重新检测」按钮（跳过防抖）；提示行 `role="status" aria-live="polite"`，按钮 `aria-label="重新检测天气卡片移动端适配"`、`:focus-visible` 2px #aa3bff 焦点环。
  - 状态变化派发 `weather:adapt:report` 自定义事件（`{ viewportTier, viewportWidth, cardWidth, overflowCount, clippedElements, observer, ts }`），签名去重 + 500ms 节流；`window.__weatherAdaptStats` 内存级计数（count / lastTier / lastOverflowCount / lastTs / observer），不写 localStorage。
  - `ResizeObserver` 不可用时降级 `window.resize` 监听并标记 `observer:false`；卡片宽度 <100px（隐藏态）时跳过检测；loading 态不做溢出判定，加载结束 200ms 后补一次完整检测。

#### 3.1.3 拖拽列表（DragList）

- 基于 HTML5 原生拖放 API 的极简实现（非第三方库）。
- 交互：按住拖动 → dragEnter 确定目标位 → 松手时把拖拽项**插入到目标位置**，其余元素顺移（插入式排序，不是两两交换）。
- **键盘移动**：列表项可聚焦（tabindex=0），Alt+↑/↓ 上移/下移一位（与鼠标插入式排序语义一致），首项按↑/末项按↓无操作；焦点跟随被移动项，`aria-live="polite"` 播报新位置。

#### 3.1.4 通用卡片布局组件（CardLayout）

- 位置：`src/components/CardLayout.jsx` + `CardLayout.css`，样式类名 `cl-` 前缀隔离。
- **三段结构**：标题区（`cl-head`，含标题 h3 + 技术标签）→ 内容区（`cl-body`，flex-grow 撑满）→ 底部区（`cl-foot`，仅 `footer` prop 非空时渲染），区域间 1px 分隔线。
- **Props**：`title`（必填 string）/ `techTags`（可选 string[]，默认 []）/ `children`（内容区 ReactNode）/ `footer`（底部区 ReactNode，null 则不渲染）/ `span`（'3'|'4'|'6'|'8'|'12'，默认 '4'，非法值降级 '4'）/ `className` / `...rest`（透传 data-* 等属性至根 article）。
- **技术标签**：渲染在标题区第二行，圆角 999px 胶囊样式，等宽字体，紫色描边 + 10% 紫色背景；hover 变实色紫 + 白字 + 上移 1px。`techTags` 为空数组或全空字符串时不渲染标签容器 DOM。
- **降级与异常**：`title` 未传时控制台警告 + 占位"未命名卡片"；`techTags` 过滤空字符串项后为空则降级；`footer` 为 null/undefined 时不渲染底部区；不支持 `backdrop-filter` 时降级实色背景；`prefers-reduced-motion` 禁用入场动画和 hover 位移。
- **视觉**：玻璃拟态（surface 80% + blur 12px），圆角 16px，入场动画 `bento-fade-up`（fill-mode backwards），hover 上移 4px + 紫色阴影，复用首页 `--home-*` CSS 变量。
- **无障碍**：根 article `role="group" aria-label={title}`；技术标签 `aria-hidden="true"`（视觉辅助，不可单独聚焦）；`...rest` 透传 `data-keywords` 供 MouseTrail 切换粒子词库。

### 3.2 飞机大战（/game）

#### 3.2.1 架构

- 页面壳 `Game.jsx` 管理 UI 状态机（start / playing / paused / over 四屏）与 HUD；引擎 `SpaceShooter.js` 纯 Three.js 逻辑，通过回调（onScore / onHealth / onGameOver / onPause）与 UI 通信；组件卸载时 `engine.dispose()` 释放全部资源。

#### 3.2.2 玩法规则

- **控制**：鼠标移动（映射到玩家平面）或键盘 WASD / 方向键（速度 18 单位/秒）；移动端单指触摸拖拽（`touchstart`/`touchmove` 经同一 `_mapPointer` 映射，多点触摸仅跟踪首指 `touchId`）；三者都写入 `pointer` 目标点，飞机带缓动跟随（dt*12）与转向倾斜手感。`touch-action: none` + `preventDefault` 阻止页面滚动/缩放。
- **射击**：自动双发子弹（间隔 0.7s，弹速 75），无需手动操作。
- **敌机**：红色八面体，从 z=-75 处生成，基础速度 36 + 分数/600 + 随机扰动，带正弦左右摆动与自旋；生成间隔随分数缩短（0.7s → 最低 0.25s）。
- **得分**：击毁 1 架敌机 +100 分（子弹与敌机球心距离 < 1.4 判定命中）。
- **生命**：初始 3 点（2026-10-22 修正：`start()` 由 2 改 3，与 UI 文案/HUD 3 心一致，原已知不一致点 1 已消除）；敌机与玩家距离 < 1.7 判定撞击，损失 1 点生命并触发相机震动（0.35）。
- **结束**：生命归零时游戏结束，播放爆炸粒子（90 粒）并隐藏玩家飞机。

#### 3.2.3 视觉效果

- 星空背景：900 个粒子向上穿梭，游戏运行时速度 26，空闲时 8。
- 粒子系统：击毁爆炸（40 粒橙）、玩家死亡爆炸（90 粒）、引擎尾焰（每 0.05s 4 粒，寿命 0.45s），均带速度阻尼与淡出。
- 相机：FOV 60，游戏结束震动 0.6，场景雾效（0x05060f，45~110）。
- 玩家飞机：锥体机身 + 机翼 + 尾翼 + 引擎光球，自带蓝色点光源。

#### 3.2.4 屏幕与 HUD

- **开始屏**：玩法说明 + "开始游戏"按钮 + 排行榜面板（TOP 10）；若存在 30 分钟内的中断快照，额外展示"上次战斗中断"卡片（得分/生命/中断时间 + "继续上局"）。
- **游戏中 HUD**：左上"← 返回首页"链接、得分实时显示、右侧 3 颗红心生命值 + "⏸ 暂停"按钮（仅 playing 态）。
- **暂停屏**：按原因展示文案（手动/切后台/失焦/WebGL 上下文丢失），含本局数据条（得分/剩余生命/本局时长/已暂停时长，按真实时间差每秒刷新）、排行榜 TOP 3 三态摘要卡、"继续游戏（3s 倒计时）"/"重新开始"/"返回首页"，以及 Esc/P 与 Tab 键位提示。
- **结束屏**：最终得分 + 排行榜提交（见 3.2.5）+ "再来一局"。

#### 3.2.5 排行榜（api/leaderboard.js，localStorage 版）

- 2026-10-18 改造：`createLeaderboard(storageKey)` 工厂函数按游戏指定存储键；顶层 `fetchTopScores`/`submitScore` 仍绑定默认键 `game-leaderboard-v1`，飞机大战既有调用与数据不受影响。
- 默认存储键 `game-leaderboard-v1`，结构 `[{ name, score, elapsed, createdAt }]`，最多保留 50 条。
- 排序规则：分数降序，同分先提交者靠前。
- 展示 TOP 10，前三名有特殊样式（top-1/2/3）。
- 提交：昵称输入框（maxlength 12，空则默认"无名飞侠"），分数 > 0 才可提交；提交后显示"已上榜，当前排名：第 N 名"；昵称持久化到 `game-player-name`，下次自动填充。
- 提交失败显示"提交失败，请重试"（本地版实际不会失败，接口为未来云函数版预留）。
- 空榜单显示"虚位以待，等你上榜"。
- 2026-10-26 新增 `loadTopScoresSafe({ timeout = 3000 })`：3s 超时包装、离线直读缓存、失败时读 `game-pause-board-cache-v1`（5 分钟 TTL）并返回 `{ items, source: 'remote'|'cache'|'error', cachedAt? }`；成功响应写缓存（TOP 10）。仅供暂停页使用，`fetchTopScores`/`submitScore` 签名与默认键不变。

#### 3.2.6 后台与异常处理（重要设计）

- **暂停来源与优先级**：`visibilitychange`（切后台）、`window.blur`（失焦）、`webglcontextlost`（WebGL 上下文丢失）与手动（HUD 暂停按钮 / `Esc` / `P`）四类；自动源优先级 `contextlost(3) > visibility(2) > blur(1)`，首次触发即锁定原因，引擎 `pause(reason)` 在 `running && !over` 时才生效，重复调用幂等。暂停时清空 `keys` 与触摸跟踪态 `touchId`。
- **暂停屏**：UI 依据 `onPause(reason)` 切 paused，展示对应原因文案、本局统计与排行榜摘要；每次暂停写入中断快照并累计 `game-pause-events-v1`（自动暂停同局累计 ≥3 次追加「建议使用 Esc 主动暂停」提示）。
- **恢复**：不再自动恢复。玩家点击「继续游戏」/按 Enter 后进入 3→2→1 倒计时（再次切后台或上下文丢失会取消倒计时），归零后 `resume()`：清空输入态、指针回中心、重置时钟基准（防 getDelta 超大步长跳帧），并给予 0.3s 无敌缓冲。`document.hidden` 或 `glLost` 时 `resume()` 拒绝执行。
- **WebGL 上下文**：丢失即 `onGlLost` + 暂停，恢复后重建视口尺寸与像素比并回调 `onGlRestored`，但不自动开战；UI 侧 5 秒未恢复显示「图形恢复失败，请重开一局」并禁用继续。
- **中断快照**：暂停或 `pagehide` 时写入 `game-pause-snapshot-v1`（`{ v:1, score, health, elapsed, pausedAt, reason }`），30 分钟 TTL；开始屏据此展示「继续上局」，经 `engine.restore(snapshot)` 恢复得分/生命/时长（越界钳制）。存储失败时顶部提示「暂停快照无法保存，刷新后本局进度将丢失」，暂停流程不受影响。
- **键盘与无障碍**：`Esc`/`P` 暂停或继续；暂停弹窗 `role="dialog" aria-modal="true"`，初始焦点落「继续游戏」，Tab/Shift+Tab 在弹窗内闭环，关闭后焦点回 HUD 暂停按钮；原因标题 `aria-live="assertive"`，倒计时与图形错误经 `aria-live="polite"` 播报。
- 窗口 resize 自适应；容器尺寸为 0（隐藏态）时跳过避免画布塌陷。

#### 3.2.7 移动端响应式

- HUD 字号 <768 降为 14px、生命心 18px、padding 10px 14px、暂停按钮 14px；<480 返回链接 13px、得分 15px、`.game-panel` padding 32px 24px、`h1` 32px、`.game-tip` 14px。
- 暂停弹窗宽度 `min(92vw, 460px)`；<768 padding 26px 22px、标题 30px；<480 宽 `calc(100vw - 24px)`、标题 26px、操作按钮纵排占满整行。

### 3.3 2048 小游戏（/2048）

#### 3.3.1 架构

- 页面壳 `Game2048.jsx` 管理 UI 状态机（idle / playing / paused / over / win 五屏）与 HUD；引擎 `Game2048Engine.js` 纯逻辑（无 Three.js），通过回调（onState / onScore / onBest / onWin / onGameOver / onPause / onPersistError）与 UI 通信；组件卸载时 `engine.dispose()` 持久化并清理定时器。架构模式参照飞机大战 3.2.1。

#### 3.3.2 玩法规则

- **棋盘**：4×4 网格，开局在空格随机生成 2 个方块（数字 2 占 90% / 数字 4 占 10%）。
- **控制**：键盘 ↑↓←→ 或 WASD（约束卡 2 键盘可达）；移动端单指触摸滑动（touchstart/touchend 计算位移向量，水平/垂直分量较大者判定方向，阈值 24px；多点触摸仅跟踪首指；`touch-action: none` + `preventDefault` 阻止页面滚动/缩放，约束卡 1 移动端兼容）。
- **合并规则**：每次滑动每行/列至多合并 1 次（避免连锁）；合并产生的新数字累加到本局得分；同一次滑动内已合并过的方块不可再合并。
- **新方块**：每次有效移动后（棋盘发生位置变化或合并）在随机空格生成 1 个新方块（2 或 4，比例同上）；滑动方向无可移动方块时不生成新方块、不消耗撤销次数。
- **得分与最高分**：合并产生的新数字累加到本局 `score`；当 `score > bestScore` 时实时覆盖最高分并触发 HUD 数字 bump 动画（300ms）。
- **胜利判定**：棋盘出现 2048 方块时切到 win 状态，弹胜利遮罩；点击「继续挑战」回到 playing 不重复弹（仅首次 2048 弹窗，由 `won` 标记锁）。
- **结束判定**：棋盘填满且无任何相邻同值方块时切到 over 状态；棋盘满但仍存在可合并方块时不进入 over，允许继续滑动。
- **撤销**：每局初始 3 次，每次有效移动前快照（board/score/undosLeft）入历史栈（容量 5）；撤销时回退到上一快照，undosLeft - 1；次数为 0 时按钮置灰 `aria-disabled="true"` + 禁用点击；win/over 状态下也允许撤销回到 playing。

#### 3.3.3 视觉与无障碍

- **棋盘**：CSS Grid 4×4 布局，浅米色 `#bbada0` 底（贴经典 2048 风格），方块用 grid-column/row 定位（不做滑动动画，仅 spawn + pop 动画）。
- **主题色映射**：2=#eee4da、4=#ede0c8、8=#f2b179、16=#f59563、32=#f67c5f、64=#f65e3b、128=#edcf72、256=#edcc61、512=#edc850、1024=#edc53f、2048=#edc22e（金色描边 + 发光）；数字超过 2048 复用 2048 样式 + 字号自动缩放防溢出。
- **动画**：新方块 spawn（scale 0→1，180ms ease-out）；合并方块 pop（scale 1→1.2→1，220ms）；`prefers-reduced-motion` 时全部禁用。
- **无障碍**：棋盘 `role="grid" aria-label="2048 棋盘"` `aria-rowcount=4 aria-colcount=4` `tabindex=0`；方块 `role="gridcell" aria-label="第 R 行 第 C 列，值 N"`；`aria-live="polite"` 区播报得分变化与最高分；撤销/重新开始按钮 `role="button"`；焦点环 2px #aa3bff（参照首页 3.1 焦点环规范）；玩法说明折叠面板 `aria-expanded` + `aria-controls` 联动（约束卡 2）。

#### 3.3.4 屏幕与 HUD

- **顶部 HUD**：左「← 返回首页」（指向 `/`）、右两个得分框（当前得分 + 最高分，最高分金色高亮）。
- **工具条**：重新开始按钮、撤销按钮（角标显示剩余次数）、玩法说明折叠按钮（点击展开说明 panel）。
- **暂停遮罩**（切后台触发）：提示"检测到你切换了页面，游戏已自动暂停并保存进度" + 继续按钮 + 返回首页链接。
- **胜利遮罩**：标题"达成 2048！" + 当前得分 + 「继续挑战」/「重新开始」。
- **结束遮罩**：标题"游戏结束" + 最终得分 + 最高分 + 「再来一局」+ 返回首页。

#### 3.3.5 持久化与恢复

- **存储键 `game-2048-state`**（localStorage）：`{ v:1, board:number[4][4], score, bestScore, undosLeft(0~3), history:Array<{board,score,undosLeft}>≤5, won:boolean, ts:number }`。
  - 版本校验：`v` 不符时清旧值回退新开局。
  - 写入策略：脏标记延迟持久化（参照番茄钟 3.5 计时模式），在 move / reset / undo / pause / dispose / pagehide 时统一落盘，运行中 1 秒兜底写一次。
  - 容错：`JSON.stringify` 长度 >5000B 时丢弃 history 压缩；`QuotaExceededError` 降级内存（顶部红色提示条"存储配额已满，进度仅本次会话有效"，onPersistError 回调通知 UI）；localStorage 完全不可用同样降级。
- **存储键 `game-2048-touch-starts`**（localStorage）：触摸操作启动累计次数，每局仅记 1 次（参照飞机大战 `game-touch-starts` 模式），0~99999 封顶。
- **开局策略**：访问 `/2048` 时优先从 localStorage 恢复上次棋盘快照；无快照或版本不符时新开局（生成 2 个初始方块）。

#### 3.3.6 后台与异常处理（参照飞机大战 3.2.6，去掉 WebGL 路径）

- **自动暂停**：`visibilitychange`（切后台）与 `window.blur`（失焦）双触发；与 visibility 同步标志 `pausedByVisibilityRef` 去重——visibility 已触发则忽略 blur；UI 切到 paused 状态、立即 persist 写入完整快照。
- **恢复**：回前台点击「继续游戏」从快照重建棋盘与得分；状态机从 paused 切回 playing。
- **组件卸载**：`engine.dispose()` 调用 `persist()` 落盘 + 清理 persistTimer。
- **窗口 resize**：棋盘尺寸由 CSS 三级断点响应式自动适配，无 JS 监听。

#### 3.3.7 移动端响应式

- 棋盘边长三级断点：≥768 480px（cell 108px / gap 12px / pad 12px）、768~481 360px（cell 78px / gap 10px / pad 10px）、<480 `min(90vw, 320px)` 自适应（cell 由 CSS calc 计算）。
- HUD 字号 <768 降为 18px、按钮 padding 8px 16px；<480 返回链接 13px、得分框 min-width 78px、按钮 padding 8px 16px、tile 字号降至 26px / 128-512 降至 20px / 1024+ 降至 18px。
- 大数字（128+）字号自动缩放防溢出棋格。

### 3.4 俄罗斯方块（/tetris）

#### 3.4.1 架构

- 页面壳 `Tetris.jsx` 管理 UI 状态机（start / playing / paused / over 四屏）与 HUD；引擎 `TetrisEngine.js` 纯逻辑（位运算核心，无渲染依赖），通过回调（onState / onGameOver / onPause）与 UI 通信；组件卸载时 `engine.dispose()` 清理重力定时器。架构模式参照飞机大战 3.2.1。
- 渲染：Canvas 2D（无 WebGL，无上下文丢失路径），快照变化或主题变化时整盘重绘（10×20=200 格）；devicePixelRatio 上限 2。

#### 3.4.2 位运算核心

- **棋盘**：长度 20 的整数数组，每行 10 bit（bit9=左墙列0 … bit0=列9；空行 0，满行 1023=0b1111111111）。
- **方块**：7 种（I/J/L/O/S/Z/T）× 4 旋转态共 28 个 16bit 整数预计算查表（4×4 网格，每行 4bit，行内 bit3=左列），不做运行时旋转计算。
- **碰撞检测**：方块 16bit 按 (x,y) 拆 4 个行位段，与对应棋盘行做 `&` 运算；左右移等价于位段 `<<`/`>>` 后重检；越界由墙掩码判定（左移后位超 bit9 为左越界，右移丢失低位为右越界）。
- **旋转踢墙**：查表切下一旋转态 → 碰撞检测，失败依次尝试左移 1 列、右移 1 列，仍失败保持原态。
- **消行**：行值 ===1023 纯位比较判定，数组 splice/unshift 消行；颜色网格（20×10 Uint8Array，值为 type+1）与占用棋盘同步消行，仅用于渲染配色。
- **随机序列**：7-bag 算法（每袋 7 种各 1 个洗牌），避免单一方块长时间不出现。

#### 3.4.3 玩法规则

- **计分**：单次锁定消 1/2/3/4 行分别得 100/300/500/800 分 × 当前等级；硬降 +2 分/格。
- **等级与重力**：等级 = floor(累计消行/10)+1；重力间隔 = max(100, 1000−(等级−1)×80) ms；基于结束时间戳驱动（参照番茄钟 3.5 计时模式），切后台恢复不跳帧。
- **结束**：新方块在生成位（x=3, y=0）即碰撞 → over；onGameOver 回调恰好触发一次。
- **键盘**：←→ 移动（长按 repeat 连发）、↓ 软降（间隔临时 40ms，keyup 恢复）、↑/X 旋转、空格硬降（立即落底锁定）、P 暂停/恢复；仅 playing 态响应。

#### 3.4.4 触控与移动端（约束卡①）

- 单指手势：水平滑动跟手移动（每 24px 映射 1 格，阈值对齐 2048）；点按（<200ms 且位移 <10px）旋转；下滑 >24px 进入软降（回滑取消）；快速下甩（速度 >0.5px/ms 且位移 >48px）硬降。
- 多点触摸仅跟踪首指 identifier；`touch-action: none` + `preventDefault` 阻止页面滚动/缩放；touchcancel 清空跟踪态并退出软降。
- 棋盘尺寸三级断点：≥768 宽 240px（cell 24px）、768~481 宽 200px（cell 20px）、<480 `min(90vw, 320px)` 自适应（`aspect-ratio: 1/2`）；<320px 超窄屏按 90vw 收缩不溢出。
- <768 信息栏（next 预览 + 天气主题标签）移至棋盘下方横排；操作提示条（"左右滑移动 · 点按旋转 · 下滑软降 · 下甩硬降"）<768 显示；HUD 字号 <768 18px、<480 13px 返回链接。

#### 3.4.5 屏幕与 HUD

- **顶部 HUD**：左「← 返回首页」（指向 `/`）、右三个数据框（得分 / 等级 / 消行数，得分 bump 动画 300ms，`prefers-reduced-motion` 禁用）。
- **开始屏**：玩法说明（含位运算技术标注）+「开始游戏」+ 排行榜面板（TOP 10）。
- **暂停屏**（切后台/失焦/P 键触发）：提示"检测到你切换了页面，游戏已自动暂停" +「继续游戏」+ 返回首页链接。
- **结束屏**：最终得分 + 排行榜提交（见 3.4.7）+「再来一局」+ 排行榜面板。
- **信息栏**：下一个方块预览（4×4 CSS 网格渲染 16bit 查表值）+ 天气主题标签（仅主题非默认时显示）。

#### 3.4.6 天气主题联动（3.1.2 数据源）

- 进入 /tetris 时请求 Open-Meteo 当前 `weather_code`（定位策略对齐天气卡片：Geolocation 8s 超时、10min 缓存，失败/拒绝回退北京坐标，**不显示定位提示条**）。
- WMO 码映射 4 套方块配色：晴(0,1)→暖橙系 / 多云(2,3,45,48)→灰蓝系 / 雨(51~67,80~82,95~99)→冷蓝系 / 雪(71~77,85,86)→白青系；信息栏显示主题名（如"晴 · 暖橙"）。
- 定位失败、API 超时（8s AbortController）、非 2xx、解析失败、未知 WMO 码 → 一律静默降级默认深空配色，不显示主题标签，不阻断游戏。

#### 3.4.7 排行榜与后台处理

- **存储键 `game-tetris-leaderboard-v1`**：通过 `createLeaderboard(storageKey)` 绑定（见 3.2.5 参数化改造），结构、50 条上限、TOP 10 展示、前三名样式、昵称规则（maxlength 12 默认"无名飞侠"）、`game-player-name` 自动填充全部对齐 3.2.5。
- 损坏 JSON → 读取回退空数组显示"虚位以待，等你上榜"；localStorage 完全不可用 → 提交显示"提交失败，请重试"，游戏本体不受影响。
- **自动暂停**：`visibilitychange`（切后台）与 `window.blur`（失焦）双触发 + `pausedByVisibilityRef` 去重（参照 2048 的 3.3.6）；仅 playing 态生效；恢复时重置时钟基准防大步长跳帧；暂停时清空触摸跟踪态与软降状态。

### 3.5 番茄时钟（/pomodoro）

- **三模式**：专注 25min（红）/ 短休息 5min（绿）/ 长休息 15min（蓝），主题色随模式切换（CSS 变量 `--accent`）。
- **周期规则**：每完成 4 个专注番茄自动进入长休息，否则短休息；休息结束自动切回专注但**不自动开始**（给用户准备时间）。
- **计时实现**：基于结束时间戳（`Date.now() + remaining`）驱动，250ms 轮询——切到后台/系统休眠后恢复仍准确，不依赖 setInterval 累减；秒值去重，仅秒数变化时才触发状态更新（每秒 ≤1 次实际渲染）。
- **控制**：开始/暂停、重置（回到当前模式满时长）、跳过（跳过专注视为完成一个番茄并推进周期；跳过休息直接回专注）。
- **完成提示音**：Web Audio API 合成 C5-E5-G5 三连音（无音频文件），AudioContext 模块级单例复用（全程 ≤1 个实例），音频不可用时静默。
- **进度展示**：SVG 圆环进度（半径 130）+ 中心倒计时 MM:SS + 模式标签；本轮周期完成数圆点（4 个，完成的实心）。
- **统计**（2026-11-12 修正）：双口径展示——① **最近 24h N 个有效番茄钟**（滚动窗口，`pomodoro-sessions-v1` session 数组，仅 `durSec ≥ 120` 的 session 计入，时长 ≥2min 才算有效番茄钟）；② **累计完成数**（`pomo-completed`，0~99999 封顶）。session 数组同时与五子棋 / 跳棋 / 一笔画 / 消消乐 / 生命游戏 / 汉诺塔 / 猜数字 / 棍子英雄 / 接水果对局联动——时长 ≥120s 的上述对局也会追加 session（`game` 字段区分 gomoku/checkers/one-stroke/match3/life/hanoi/simon-says/bubble-shooter/pin-circle/bulls-cows/stick-hero/fruit-catch/sky-dodge/stack-tower/balloon-pop/flappy-bird/rhythm-tap/basketball-shot/endless-runner/pinball-target/dodgeball/archery/ice-curl/jigsaw-puzzle/surfing/cup-stack/rock-climbing/skateboard/tightrope/ice-hockey/diving/fencing），多来源统一统计口径，session 只保留最近 14 天防 localStorage 配额。`pomo-completed` 值域收敛为 0~99999 整数：读取时非法值回退 0 并清除原值，计数达 99999 封顶不再增长。写入采用脏标记延迟持久化——完成/跳过仅置脏标记，在页面隐藏（visibilitychange）、pagehide/beforeunload、组件卸载时统一写入，运行中每 30 秒兜底写一次；localStorage 不可用时仅内存计数。
- **标签页标题**：运行中显示 `MM:SS 模式名 - 番茄钟`，停止时恢复"番茄时钟"。
- **移动端响应式**：断点对齐统一三级体系；`.pomo-card` <768 `width:100%`、padding 28px 24px；`.pomo-ring` <768 缩至 260px、倒计时字号 48px；<480 `.pomo-ring` 240px、字号 44px。

### 3.6 贪吃蛇（/snake）

#### 3.6.1 架构

- 页面壳 `Snake.jsx` 管理 UI 状态机（start / playing / paused / over 四屏）与 HUD；引擎 `SnakeEngine.js` 纯逻辑（网格/节拍/输入缓冲/碰撞，无渲染依赖），通过回调（onState / onGameOver / onPause）与 UI 通信；组件卸载时 `engine.dispose()` 清理节拍定时器。架构模式参照俄罗斯方块 3.4.1。
- 渲染：Canvas 2D（无 WebGL，无上下文丢失路径），快照变化时整盘重绘（20×20=400 格：网格底色 + 蛇体头亮尾暗渐进色 + 食物金色高亮块）；devicePixelRatio 上限 2；窗口 resize 自适应重设画布。

#### 3.6.2 引擎核心（输入缓冲）

- **网格与蛇体**：20×20 网格；蛇体为坐标队列（头在前），初始长度 3，位于棋盘中部向右移动。
- **输入缓冲队列**：方向输入进入容量 2 的缓冲队列，每个节拍消费 1 个；入队过滤与队尾（队列空时与当前方向）**相同或相反（180°，点积 ±1）**的输入——一拍内快速连按两键在相邻两拍依次转向，不会同帧反向自杀；队列满时丢弃新输入。
- **节拍驱动**：基于结束时间戳（setTimeout 链），初始 150ms/格；速度档位 = min(9, floor(score/50))，节拍 = 150 − 档位×10 ms（档 0~9 → 150~60ms 封底）；切后台恢复重置时钟基准，超大 dt 吸收为单拍推进 1 格，不跳帧不瞬移。
- **碰撞**：撞墙（新蛇头越界）或撞身（与蛇体任一节重合，**从紧判定含本拍即将移出的尾节**）→ over；onGameOver 回调恰好触发一次。
- **得分与食物**：吃食物 +10 分、长度 +1（本拍不移除尾节）；食物随机生成于空格（排除蛇体全部坐标）；蛇占满全图（400 节）无空格生成食物 → 判通关结束，分数有效。

#### 3.6.3 操作与触控（约束卡①）

- **键盘**：↑↓←→ / WASD 转向（keydown repeat 由缓冲"过滤同向"自然去重）；P / 空格暂停/恢复；仅 playing 态响应转向，over 态按键全部忽略。
- **触控**：滑动位移 ≥24px 判定转向方向（水平/垂直取分量较大主轴，无对角移动；阈值对齐 2048），判定后重置起点支持连续滑动多次转向；点按（<200ms 且位移 <10px）切换暂停/恢复；多点触摸仅跟踪首指 identifier；`touch-action: none` + `preventDefault` 阻止滚动缩放；touchcancel 清空跟踪态。

#### 3.6.4 屏幕与 HUD

- **顶部 HUD**：左「← 返回首页」（指向 `/`）、右三个数据框（得分 / 最高分 / 长度）；得分 bump 动画 300ms（`prefers-reduced-motion` 禁用）；**最高分 = 排行榜第一名分数**（不单设存储键），排行榜空时显示 0。
- **开始屏**：玩法说明（含输入缓冲技术标注）+「开始游戏」+ 排行榜面板（TOP 10）。
- **暂停屏**：切后台/失焦触发显示"检测到你切换了页面，游戏已自动暂停"；P 键/点按手动暂停显示"游戏已暂停"；均配「继续游戏」。
- **结束屏**：标题（通关显示"通关！"）+ 最终得分 + 排行榜提交（见 3.6.5，分数 >0 才显示提交表单）+「再来一局」+ 排行榜面板。
- **操作提示条**："滑动转向 · 点按暂停"，<768 显示于棋盘下方。

#### 3.6.5 排行榜与后台处理（约束卡②）

- **存储键 `game-snake-leaderboard-v1`**：通过 `createLeaderboard(storageKey)` 绑定（见 3.2.5 参数化改造），结构、50 条上限、TOP 10 展示、前三名样式、昵称规则（maxlength 12 默认"无名飞侠"）、`game-player-name` 自动填充全部对齐 3.2.5。
- 损坏 JSON → 读取回退空数组显示"虚位以待，等你上榜"；localStorage 完全不可用 → 提交显示"提交失败，请重试"，游戏本体不受影响。
- **自动暂停**：`visibilitychange`（切后台）与 `window.blur`（失焦）双触发 + `pausedByVisibilityRef` 去重（参照 2048 的 3.3.6）；仅 playing 态生效；暂停时清空触摸跟踪态；恢复时重置时钟基准防大步长跳帧。

#### 3.6.6 移动端响应式

- 棋盘三级断点：≥768 边长 480px（cell 24px）、768~481 宽 360px（cell 18px）、<480 `min(90vw, 340px)` 自适应；`aspect-ratio: 1/1`；<320px 超窄屏按 90vw 收缩不溢出。
- HUD 字号 <768 18px、<480 13px；返回链接与提示条 <480 纵向堆叠不遮挡棋盘。

### 3.7 打砖块（/breakout）

#### 3.7.1 架构

- 页面壳 `Breakout.jsx` 管理 UI 状态机（start / playing / paused / over / win 五屏）与 HUD；引擎 `BreakoutEngine.js` 纯逻辑（物理/碰撞/关卡/持久化，无渲染依赖），通过回调（onState / onGameOver / onWin / onPause / onPersistError）与 UI 通信；组件卸载时 `engine.dispose()` 落盘并清理定时器。架构模式参照贪吃蛇 3.6.1。
- 渲染：Canvas 2D（无 WebGL，无上下文丢失路径），引擎快照写入 ref + 单 rAF 渲染循环按需重绘（480×640 逻辑坐标），不对 React setState 高频施压；devicePixelRatio 上限 2；显示尺寸由 CSS 三级断点自适应，无 JS resize 监听。

#### 3.7.2 固定步长物理

- **定步积分**：步长 1/240s（封顶球速 720px/s 单步仅 3px < 挡板厚度 12px，杜绝隧道穿透）；8ms setTimeout 节拍链驱动（对齐 SnakeEngine 结束时间戳模式），单拍步数上限 12（≈50ms 吸收窗口），超大 dt 钳制吸收，切后台恢复不跳帧。
- **发球**：待发态球停挡板中心，空格/点击/点按发球，角度 90°±15° 随机。
- **反射**：挡板反射角 = 击中点相对中心偏移（∈[−1,1]）× 60°；砖块碰撞按最近点判定入射轴镜像反弹，**每步最多处理 1 次砖块碰撞**，物理结果确定。
- **快照节流**：常规推送 ≤16ms/次（≈60/s），击砖/掉命/过关等事件强制立即推送。

#### 3.7.3 玩法规则

- **砖块**：10 列 × 6 行共 60 块（砖高 20、间距 4）；普通砖 1 击 +50 分；坚固砖 2 击（首击 +20、击碎再 +80，配色区分）；L1~L5 预定义布局表。
- **关卡**：清空本关砖块进入下一关，球速 ×1.08（封顶 720px/s），挡板宽 96 起每关 −8（封底 64）；完成 L5 触发 win 遮罩「通关！」（`won` 标记锁仅首次弹出，对齐 3.3.2），「继续挑战」无尽循环 L3~L5 布局且球速继续 +8%（仍封顶）。
- **生命**：共 3 点（HUD 3 颗红心）；小球落底 −1 并复位挡板待发；归零 → over。

#### 3.7.4 操作与触控（约束卡①）

- **键盘**：←→ / AD 按住移动（540px/s，keyup 停止）；空格在待发态发球、飞行中暂停；P 暂停/恢复；仅 playing 态响应方向键。
- **鼠标**：mousemove 映射挡板中心 X（钳制画布内）；点击画布在待发态发球。
- **触控**：单指拖拽跟手（多点仅跟踪首指 identifier）；点按（<200ms 且位移 <10px）待发态发球；`touch-action: none` + `preventDefault` 阻止页面滚动/缩放；touchcancel 清空跟踪态。

#### 3.7.5 屏幕与 HUD

- **顶部 HUD**：左「← 返回首页」（指向 `/`）、右数据框（得分 bump 动画 300ms / 关卡 / 3 颗红心 / 天气主题标签——仅主题非默认时显示）；`aria-live="polite"` 播报。
- **开始屏**：玩法说明（含固定步长物理技术标注）+「开始游戏」+ 条件显示「继续游戏（第 N 关）」（存在合法快照时）+ 排行榜面板（TOP 10）。
- **暂停屏**：切后台/失焦显示"检测到你切换了页面，游戏已自动暂停"；P 键手动暂停显示"游戏已暂停"；均配「继续游戏」。
- **通关屏**：标题"通关！"+ 当前得分 +「继续挑战」/「重新开始」。
- **结束屏**：最终得分 + 排行榜提交（分数 >0 才显示表单）+「再来一局」+ 排行榜面板。
- **操作提示条**："滑动移动挡板 · 点按发球"，<768 显示于画布下方。

#### 3.7.6 天气主题联动（3.1.2 数据源，策略对齐 3.4.6）

- 进入 /breakout 时请求 Open-Meteo 当前 `weather_code`（Geolocation 8s 超时、10min 缓存，失败/拒绝回退北京坐标，**不显示定位提示条**）。
- WMO 码映射 4 套砖块/小球配色：晴(0,1)→暖橙系 / 多云(2,3,45,48)→灰蓝系 / 雨(51~67,80~82,95~99)→冷蓝系 / 雪(71~77,85,86)→白青系；HUD 显示主题名（如"晴 · 暖橙"）。
- 定位失败、API 超时（8s AbortController）、非 2xx、解析失败、未知 WMO 码 → 一律静默降级默认深空配色，不显示主题标签，不阻断游戏。

#### 3.7.7 持久化与排行榜

- **存储键 `game-breakout-state`**（localStorage）：`{ v:1, level, score, lives, bricks:number[](每砖剩余击打数 0/1/2), won, ts }`——不存球/挡板瞬时值，恢复时球复位挡板待发。
  - 校验：版本不符、JSON 损坏、`ts` 超 7 天 TTL、命数/砖数越界、无剩余砖 → 清除旧值新开局。
  - 写入：脏标记延迟持久化，在关卡切换/生命变化/暂停/over/win/dispose 统一落盘，运行中 5 秒兜底写一次。
  - 容错：`JSON.stringify` >4000B 丢弃快照；`QuotaExceededError`/localStorage 不可用 → 降级内存 + 顶部红色提示条"存储配额已满，进度仅本次会话有效"（onPersistError 回调）。
- **存储键 `game-breakout-leaderboard-v1`**：通过 `createLeaderboard(storageKey)` 绑定（见 3.2.5），结构、50 条上限、TOP 10、前三名样式、昵称规则（maxlength 12 默认"无名飞侠"）、`game-player-name` 自动填充全部对齐 3.2.5；损坏 JSON 回退空数组显示"虚位以待，等你上榜"。
- **存储键 `game-breakout-touch-starts`**：触摸操作启动累计次数，每局仅记 1 次（参照 `game-2048-touch-starts` 模式），0~99999 封顶。

#### 3.7.8 后台与移动端

- **自动暂停**：`visibilitychange`（切后台）与 `window.blur`（失焦）双触发 + `pausedByVisibilityRef` 去重（对齐 3.3.6）；仅 playing 态（含待发子态）生效；暂停时立即落盘并清空按键状态；恢复时重置时钟基准防大步长跳帧。
- **画布三级断点**：≥768 480×640 / 768~481 360×480 / <480 `min(94vw, 340px)` 宽自适应（`aspect-ratio: 3/4`）；HUD 字号 <768 18px、<480 13px；<320px 超窄屏按 94vw 收缩不溢出。

### 3.8 在线简历（/resume）

- A4 尺寸纸张样式（`resume-sheet`，宽 794px），打印适配；<768 改流式 `width:100%`、去阴影。
- 挂载时设置 `document.title = '个人简历 - 邵凯'`，卸载恢复。
- 内容模块：顶部 hero（姓名/电话/邮箱/地址/GitHub 链接/二维码）→ 个人信息 → 教育经历 → 技术获奖 → 技术简介 → 工作经历 → 项目经验（3 个项目：金融贷支付宝小程序、租赁/仓储管理系统、阿里妈妈运营工作台，含"项目介绍/职责/技术描述/难点"结构）→ 自我评价。
- 简历内容为静态 JSX 硬编码，无数据驱动；部分历史条目以注释保留。
- **移动端响应式（三级断点 768/480）**：
  - `resume-sheet` ≥768 固定 794px 居中，<768 流式 100%、去阴影、`border-radius:0`。
  - `.hero` ≥768 两列 grid（info / qr），<768 改单列堆叠（info → qr → meta），<480 padding 降为 28px 16px、h1 22px。
  - `.qr img` 128px / <768 96px / <480 80px。
  - `.grid3` ≥768 三列 / <768 两列 / <480 单列；`.row4` / `.row3` 同理降到 2 列、1 列。
  - `.proj` 长文本 <480 `word-break: break-all` 防 URL 撑破布局。
- **移动端阅读偏好面板**（<768 显示，≥768 隐藏）：
  - 浮动齿轮按钮（`position:fixed; right:12px; bottom:12px`，触控区 ≥44×44px），`aria-expanded` 联动面板展开。
  - 面板 `role="dialog" aria-label="阅读偏好"`；含**紧凑模式开关**（`role="switch" aria-checked`）与**字体缩放滑块**（`role="slider" aria-valuemin="90" aria-valuemax="130"`，90%~130% 步长 10%）。
  - 字体缩放通过 CSS 变量 `--resume-fs`（默认 16px）驱动根 `font-size`；滑块 `onChange` 用 `requestAnimationFrame` 节流防重排抖动。
  - 紧凑模式（`.resume-page.compact`）将移动端 `--content-padding` 与 `.resume-page` padding 降为 8px 4px、行高 1.6；不影响 ≥768 桌面端。
  - `prefers-reduced-motion` 时禁用面板过渡动画。
  - 持久化键 `mobile-layout-pref`（见第 4 节），含版本校验 `v:1`、30 天 TTL 自动清理、`fontScale` 越界回退 1.0、`JSON.stringify` 长度 >200B 时截断、`QuotaExceededError` 降级内存（面板顶部显示"偏好仅本次会话有效"提示条）。
  - 2026-10-29 修正：`ts` 缺失/非正数的脏数据视为过期直接清理；`fontScale` 先按 0.1 步长四舍五入归一（0.95→1.0）再范围校验；写入从 `setState` updater 移出到 `useEffect`，且仅用户改动后才落盘（挂载不刷新 `ts`，保留 TTL 语义）。
- **打印适配模块（2026-10-29 新增）**：
  - 打印入口 `.resume-print-bar`（位于 hero 内联系方式下方）：按钮「打印 / 导出 PDF」`aria-label="打印简历"`，点击调用 `window.print()`；`min-width:768px` 显示，<768 与 `@media print` 隐藏；不支持 `window.print` 时不渲染。
  - 版心：`@page { size:A4; margin:12mm 10mm }`，打印时 `.resume-sheet` 宽 190mm、`min-height:273mm`、去阴影；`.hero`/`main` 水平内边距归零，页边距交由 `@page` 承担（分页后每页保留边距）。
  - 偏好隔离：打印固定 `font-size:16px`、行高 1.7，忽略 `--resume-fs`；`beforeprint` 移除内联 `--resume-fs`、`afterprint` 按当前 `fontScale` 恢复；`.resume-page.compact` 在打印下 padding 归零、行高还原。
  - 分页：`.sec` 整体 `break-inside: avoid`，`.sec.long`（技术简介 / 项目经验）允许断页但 `li` 与 `.proj > div` 逐条避断；`h2` 保持 `break-after: avoid`。
  - 打印色彩：`.resume-page`/`resume-sheet` 使用 `print-color-adjust: exact`（含 `-webkit-` 前缀）；打印按钮、浮动齿轮与偏好面板 `display:none`。

### 3.9 技术文档中心（/docs 与 /docs/:slug）

- **注册表机制**：新增文档 = Markdown 文件放入 `src/docs/` + Vite `?raw` 导入 + 在 `registry.js` 登记 `{ slug, title, summary, date, tags, readTime, content }`。
- **列表页**：文档卡片（日期 · 阅读时长 / 标题 / 摘要 / 标签 / "阅读全文 →"），整卡跳转详情。
- **详情页**：
  - marked 渲染（GFM 开启、breaks 关闭），`dangerouslySetInnerHTML` 输出。
  - 面包屑导航；页头设置 `document.title`。
  - 切换文档自动回顶；URL 带 `#锚点` 时延迟 50ms 平滑滚动到对应章节（等待渲染完成）。
  - slug 不存在显示"文档未找到"空态 + 返回列表链接。
- 现有文档：`project-features`（本基线）、`prompt-engineering`（提示词工程实战手册）、`memory-game`、`lightsout-game`、`connect4-game`、`lianliankan-game`、`sokoban-game`（推箱子需求与实现说明，2026-11-05 新增）、`reversi-game`（黑白棋，2026-11-07 新增）、`minesweeper-game`（扫雷，2026-11-08 新增）、`maze-game`（迷宫寻路，2026-11-09 新增）、`sudoku-game`（数独，2026-11-10 新增）、`daily-challenge`。
- **移动端响应式**：断点对齐统一三级体系；`.docs-page` <768 padding 降为 24px 16px 64px；`.doc-card` <768 padding 18px；`.markdown-body` <768 字号 0.9rem；`pre`/`table` <768 加 `-webkit-overflow-scrolling: touch` 平滑滚动；<480 padding 16px 12px、`h1` 1.4rem、`h2` 1.15rem。
- **移动端横向溢出修复（2026-11-02）**：根因是 `.docs-page` 同时继承全局 `.page` 的 `align-items: center`，在 flex 纵向布局下正文按 max-content 宽度撑开（375px 视口下详情页实测宽 863px、横向溢出 504px）。修复为 `.docs-page` 显式 `width: 100%` + `box-sizing: border-box` + `align-items: stretch`，正文宽度跟随 `.docs-page` 上限；超宽表格与代码块改为在自身 `overflow-x: auto` 容器内横向滚动，不再撑破页面。实测 320/360/375/414/480/600/768/820/1024 九档宽度下列表页与详情页均无页面级横向溢出。

### 3.10 关于页（/about）与 404 页

- About：Vite / React / React Router 三卡片技术栈介绍 + 返回首页链接。
- NotFound：404 标题 + "返回首页"链接（指向 `/`）。
- **移动端响应式**：断点对齐统一三级体系；`.page` <768 padding 降为 24px 16px；<480 `.page h1` 28px、`.card` padding 20px 16px。

### 3.11 记忆翻牌（/memory，2026-10-26 新增）

#### 3.11.1 架构

- 页面壳 `Memory.jsx` 管理 UI 四态状态机（start / playing / paused / over 四屏）与 HUD；引擎 `MemoryEngine.js` 纯逻辑（不依赖 React），通过回调（onState / onGameOver / onPause）与 UI 通信；组件卸载时 `engine.dispose()` 清理定时器；引擎/页面壳解耦对齐 Snake/Tetris/Breakout 架构。

#### 3.11.2 玩法规则

- **难度**：4×4=16 张·8 对，5×4=20 张·10 对（图标池 10 个品牌词：React/Vite/LLM/Deploy/Debug/NPM/Cloud/Test/UI/Perf）。
- **洗牌**：Fisher–Yates 算法开局时执行一次（每对图标复制后整体洗牌）。
- **翻牌**：每次最多翻开 2 张；同一张牌重复点击、已翻开或已配对的牌点击、翻回窗口期（800ms）内额外翻牌一律忽略且不计步；800ms 锁定窗口内棋盘输入被引擎 `busy` 标志位禁锁。
- **配对**：相同图标保持正面并标记 `matched: true`（绿色描边 + ✓），不同图标 800ms 后自动翻回。
- **计时**：翻开第一张未配对的牌时启动（切后台/失焦不累积暂停时段，恢复时重置时钟基准——`elapsedBase` + `resumeAt` 双字段对齐 SnakeEngine 模式）。定时器精度 100ms，展示到秒。
- **得分公式**：`max(100, 基准分 − (步数 − 最少步数) × 15 − 用时秒数 × 3)`；4×4 基准 800 / 最少步数 8，5×4 基准 1200 / 最少步数 10；用时跨过 600s 后分数锁定为 100 不再下探。
- **结束**：全部配对自动进入结算屏，无手动结算入口。

#### 3.11.3 暂停机制

- `visibilitychange`（切后台）与 `window.blur`（失焦）双触发 + `pausedByVisibilityRef` 去重（对齐 3.3.6 番茄钟 / 3.6 贪吃蛇惯例）；仅 playing 态生效。
- 暂停时计时冻结、棋盘通过 `aria-hidden` 遮罩 + `pointer-events: none` 禁用翻牌；遮罩文案区分自动暂停（检测到页面切走）与手动暂停（暂停中）。
- 恢复时手动触发（引擎 `resume()` 重置 `resumeAt = Date.now()`），不按墙钟补算。

#### 3.11.4 排行榜

- 通过 `createLeaderboard('game-memory-leaderboard-v1')` 参数化绑定，不改 `leaderboard.js`。
- 50 条上限、TOP 10 展示、昵称 `maxlength=12` 默认取 `game-player-name`（无值则「无名飞侠」），提交成功后自动写回 `game-player-name`。
- **降级行为**：`localStorage` 配额满 / 不可用 → 榜单降级为内存数组 + 结算屏顶部红色提示条，不阻断游戏流程；JSON 损坏 → `loadRows()` 回退空数组，显示「虚位以待，等你上榜」空态。

#### 3.11.5 键盘与 aria 无障碍（约束卡②）

- 棋盘采用语义化 DOM（不使用 Canvas，Canvas 画面无法被读屏解释）：外层 `role="grid"`、行 `role="row"`、牌 `role="gridcell"` + 内层 `<button>`；按钮使用 **roving tabindex**（仅焦点所在的那一张 `tabIndex={0}`，其余 `-1`）。
- **焦点导航**：↑↓←→ 按行列移动，Home/End 跳到本行首/尾，首末行/列不环绕；翻牌使用 Enter / Space；焦点环统一 `:focus-visible { outline: 2px solid #aa3bff; outline-offset: 2px }`（不覆盖卡片圆角）。
- **配对后焦点管理**：当焦点所在的牌被配对成功后，自动跳到下一张未配对且未翻开的牌（同行优先，其次下一行循环）。
- **读屏播报**：页面侧有 `aria-live="polite"` + `aria-atomic="true"` 的不可见 `<div>`；引擎触发 `onState` 时携带 `matchResult: 'match' | 'mismatch' | null` 字段，页面据此更新播报文案（配对成功 → "配对成功，还有 N 对"；未配对 → "未配对，已翻回"）。计时器单独加 `aria-live="off"`，避免每秒刷新打断读屏节奏。
- 单张牌 `aria-label`：未翻开 → "第{r}行第{c}列，未翻开"；已翻开 → "第{r}行第{c}列，已翻开：{icon}"；已配对 → "第{r}行第{c}列，已配对：{icon}"。

#### 3.11.6 移动端触控与断点（约束卡①）

- 牌面最小触控区 44×44px（CSS `min-width/min-height` 兜底）。
- 棋盘宽度 `min(94vw, 420px)` 居中，4×4 与 5×4 均不产生横向滚动；`touch-action: manipulation` 关闭 iOS 双击缩放；`user-select: none` 关闭长按菜单；`overflow-x: hidden` 兜底。
- 断点沿用统一三级体系：<768 面板 padding 降为 16px 14px、棋盘宽度缩为 `min(94vw, 380px)`；<480 控制面板纵向堆叠、牌面圆角 8px、字号 1rem、结算 summary 改 2 列。
- 触控坐标 → idx：`touchEnd` 事件取 `changedTouches[0]` 位置，按棋盘相对宽度 / 高度反算行列索引。

#### 3.11.7 数据文档联动

- 新增 `src/docs/memory-game.md`（含「玩法与计分」「键盘与 aria 实现」「存储结构」3 个二级标题），并在 `src/docs/registry.js` 登记 `{ slug: 'memory-game', title: '记忆翻牌：可访问性小游戏实现笔记', date: '2026-10', tags: ['Game','A11y','React'], readTime: '约 6 分钟' }`。

### 3.12 南昌旅游介绍（/nanchang，2026-10-26 新增）

- **页面性质**：纯静态图文页（无存储键、无外部 API），手账纸感视觉风格（米白底 #f5f2ec、红色主题 #8f2f1d/#c94f2e、虚线边框卡片）。
- **结构**：「← 返回首页」链接 → Hero（标题/简介/4 个城市关键词标签）→ 三日行程推荐（3 张卡片，Day1 寻味老城 / Day2 历史与现代交织 / Day3 地标打卡）→ 景点速览（12 张卡片：名称 + 标签 + 门票预约信息 + 描述，含滕王阁背序免票、海昏侯博物馆、绿地双子塔等）→ 网红打卡墙（4 项：万寿宫花墙 / 珠宝街晴天墙 / 大士院老巷文化墙 / 滕王阁序灯笼墙）→ 必吃美食（8 项，含老三样、打平伙/堂瓦里、蛤蟆街夜宵）→ 交通与住宿（双栏面板）→ 手绘攻略图集 → 页脚小贴士（背序免票 / 周一闭馆 / 喷泉场次 / 摩天轮末班等实用信息）。
- **图集灯箱**：12 张素材图（`public/nanchang/nanchang-01~12.jpg`，由用户上传的 13 张手账风攻略图去重而来），`GALLERY` 常量数组驱动；图片 `loading="lazy"`，点击按钮打开灯箱，`role="dialog" aria-modal="true"`，Esc 关闭、←/→ 切换，打开时焦点落入关闭按钮，点击遮罩关闭、点击图片不关闭；打开期间锁定 body 滚动（`overflow:hidden`，关闭恢复）。
- **文档标题**：挂载时 `document.title = '南昌旅游介绍 - 天下英雄城'`，卸载恢复 'React App'。
- **无障碍**：灯箱/链接/图集按钮统一 `:focus-visible` 紫色焦点环（2px #aa3bff）；图集按钮带 `aria-label`。
- **移动端响应式**（2026-10-26 强化）：断点对齐统一三级体系；行程卡 <1024 改单列；<768 hero padding 32px 20px、标题 30px、交通住宿改单列、hero kicker 字距收紧 3px、禁用卡片 hover 位移；<480 hero 标题 26px、卡片 padding 16px 14px、标签 pill 缩小。景点/美食/图集三个 auto-fill 网格改用 `minmax(min(100%, N), 1fr)`，≤340px 窄屏不再横向溢出。灯箱移动端适配：新增 ‹ › 左右切换按钮（44×56 触控目标、safe-area 内边距）、水平滑动手势切换（位移 >50px 且水平占优）、`overscroll-behavior:contain` 防滚动穿透、说明文字避开按钮区。交互元素统一 `-webkit-tap-highlight-color: transparent`；`prefers-reduced-motion` 禁用 hover 位移。

### 3.13 打地鼠（/whack，2026-10-30 新增）

#### 3.13.1 架构

- 页面壳 `Whack.jsx` 管理 UI 四态状态机（ready / playing（含 1000ms 准备期）/ paused / over）与 HUD；引擎 `WhackEngine.js` 纯逻辑（不依赖 React / DOM / Canvas），通过回调（onState / onFeedback / onGameOver / onPause / onPersistError）与 UI 通信；组件卸载时 `engine.dispose()` 清理定时器并落盘统计。架构模式参照记忆翻牌 3.11.1。
- 渲染：3×3 共 9 个洞位为**语义化 DOM**（不用 Canvas，保证读屏可解释），地鼠节点在洞位内切换显隐，不增删 DOM。

#### 3.13.2 玩法规则

- **洞位**：3 行 × 3 列，共 9 个。
- **单局时长**：固定 30 秒；开局先有 1000ms 准备期（出「准备…」遮罩、不出鼠、点击全部忽略且不计 miss）。
- **出鼠节奏**：准备期后首个地鼠延迟 300ms；可见窗口初始 600ms，每经过 5s 递减 50ms，下限 350ms；地鼠消失后空窗 250ms；随机洞位且不与上一只同洞。
- **金鼠**：出现概率 10%，命中 +30 分（普通鼠 +10 分）。
- **连击**：相邻命中间隔 ≤1200ms 计入连击；连击 ≥4 时每次命中额外 +5 分（单次最高 35 分 = 金鼠 30 + 加成 5）；击空或断档 >1200ms 连击归零。
- **击空与忽略**：点按无鼠洞位记 miss +1、不计分、连击归零；地鼠被命中或自然消失后，同一洞位 800ms 内点击一律忽略（不重复计分、不计 miss）；但忽略窗口内若该洞位已刷出新地鼠，**命中判定优先于忽略窗口**，仍判命中得分（忽略窗口只拦截击空）。
- **得分与结算**：时间归零进入 over，展示得分、最佳分、命中率（`hits/(hits+misses)`，分母 0 显示 0%）、最高连击；得分超过历史最佳时标记「新纪录！」并覆盖最佳分。本页不接排行榜（避免第二个存储键）。

#### 3.13.3 计时与暂停

- 计时基于结束时间戳（`startedAt + 30000`）驱动，100ms 轮询刷新剩余时间（显示 1 位小数），不使用 setInterval 累减，切后台恢复不跳秒；HUD 口径：ready 与准备期内（含准备期暂停）均显示完整 30s，准备期暂停时引擎冻结值含准备期余量，显示侧按 30s 封顶（仅显示口径，不影响实际游戏时长）。
- 暂停：`visibilitychange`（切后台）与 `window.blur`（失焦）双触发 + `pausedByVisibilityRef` 去重（对齐 3.3.6）；手动暂停同路径，`pause()` 幂等且仅 playing 生效；暂停冻结剩余时间、剩余准备期与地鼠可见窗口，落盘统计。
- 恢复：手动点击「继续游戏」，重置时钟基准（`endAt = now + remainingMs`、准备期基准 `startedAt = now + 剩余准备期`）、重建地鼠剩余窗口，并给 300ms 无输入缓冲（缓冲期点击忽略）；准备期内被暂停的局恢复后按剩余准备期重新倒数，不立即出鼠、不立即计时；`document.hidden` 时页面拒绝恢复。

#### 3.13.4 键盘与无障碍

- 棋盘 `role="grid"` / 行 `role="row"` / 洞位 `role="gridcell"` + 内层 `<button>`，roving tabindex（仅焦点洞位 `tabIndex=0`）。
- ↑↓←→ 按行列移动焦点、Home/End 跳行首/行尾、首末不环绕；Enter/Space 由按钮原生触发 click，与点按语义一致；`:focus-visible` 2px #aa3bff 焦点环。
- `aria-live="polite"` 播报命中分数（含连击数）与击空；剩余时间 `role="timer" aria-live="off"` 避免每秒打断读屏；洞位 `aria-label` 为「第 R 行第 C 列，地鼠 / 金鼠 / 空洞」。

#### 3.13.5 移动端与断点

- 棋盘 `min(92vw, 420px)`；<768 `min(94vw, 380px)`、HUD 字号降档；<480 宽 `min(92vw, 340px)`、HUD 纵向压缩、结算信息改 2 列；洞位最小 44×44px 触控区。
- 棋盘 `touch-action: manipulation` 关闭 iOS 双击缩放、`user-select: none` 关闭长按菜单；`.wh-page` `overflow-x: hidden` 兜底；`prefers-reduced-motion` 禁用出鼠弹跳与浮动数字上移动画（浮动数字改为纯淡出）。

#### 3.13.6 统计持久化（约束卡② 对应实现）

- **存储键 `game-whack-stats-v1`**：`{ v:1, starts, hits, misses, games, best, maxCombo, ts }`，各计数 0~99999 封顶，`best` 单调递增。
- 写入策略：脏标记延迟持久化，在开局 / 结算 / 暂停 / `pagehide` / 卸载时落盘，运行中 30s 兜底写一次（不在每次命中同步写）。
- 容错：`v` 不符或 JSON 损坏 → 清旧值回退零值；`QuotaExceededError` 或 localStorage 不可用 → `storageOk=false` + 页面顶部红色提示条「战绩仅本次会话有效（本地存储不可用）」，游戏不中断。

### 3.14 数字华容道（/puzzle，2026-11-01 新增）

#### 3.14.1 架构

- 页面壳 `Puzzle.jsx` 管理 UI 四态状态机（idle / playing / paused / over）与 HUD（步数 / 用时）；引擎 `PuzzleEngine.js` 纯逻辑（不依赖 React / DOM / Canvas），通过回调（onState / onElapsed / onWin / onPause）与 UI 通信；组件卸载时 `engine.dispose()` 清理计时器。架构模式参照打地鼠 3.13.1。
- 渲染：3×3 共 9 格为**语义化 DOM**（CSS Grid + `<button>`，不用 Canvas），每格 `role="gridcell"`，数字方块 `aria-label="第 R 行第 C 列，数字 N"`，空格为虚线边框占位。

#### 3.14.2 玩法规则

- **棋盘**：3×3，8 个数字方块（1~8）+ 1 个空格；完成态为 1~8 按行优先排列且空格在右下角。
- **打乱**：从完成态执行 80 次随机合法移动（禁止即时反向撤回），保证可解；乱度校验「正确位置方块 ≥7」或仍为完成态时重打乱，最多 5 次，仍未达标追加 20 次合法移动；最终仍为完成态时强制再走 3 次。
- **点按**：仅与空格曼哈顿距离 = 1 的方块响应（交换位置、步数 +1）；同行/同列距离 ≥2、空格本身、`idle/paused/over` 期间点击一律忽略且不计步。
- **滑动**：位移 ≥24px 且主轴分量占比 >70% 判定方向（阈值对齐 2048 / 贪吃蛇），空格沿该方向移动 1 格、步数 +1；位移不足、斜向或越界忽略且不计步。
- **输入锁**：每次有效移动后 200ms 内不再接受输入（防连续点按重复计步）。
- **完成判定**：1~8 按行优先归位且空格在右下角 → 立即进入 `over`，棋盘整体加 2px `#16a34a` 绿色描边并保持到重新开局。

#### 3.14.3 计时与暂停

- 计时在**首次有效移动**时启动，基于 `Date.now()` 双字段（`elapsedBase` + `resumeAt`），100ms 轮询且仅在 0.1s 显示值变化时推送（对齐 3.11.2 记忆翻牌），HUD 展示保留 1 位小数。
- 暂停：`visibilitychange`（切后台）与 `window.blur`（失焦）双触发 + `pausedByVisibilityRef` 去重（对齐 3.3.6），`pause()` 幂等且仅 `playing` 生效；暂停冻结用时，恢复手动点击「继续游戏」，`document.hidden` 时拒绝恢复，恢复重置时钟基准不跳秒。
- `pagehide` 时自动暂停，避免离开页面后计时继续累计。

#### 3.14.4 屏幕与 HUD

- **顶部**：左「← 首页」（指向 `/`）、标题、播放态「暂停 / 继续」按钮。
- **HUD**：步数 / 用时（`role="timer" aria-live="off"` 避免每秒打断读屏）。
- **idle 屏**：玩法说明 + 「本会话最佳：N 步 / —（暂无记录）」+「开始挑战」（300ms 连点防抖）。
- **paused 屏**：区分自动暂停（"检测到页面切走或窗口失焦，计时已冻结"）与手动暂停。
- **over 屏**：标题"全部归位！"+ 步数 / 用时 / 最佳步数 + 刷新最佳时「新纪录！」+「再来一局」/ 返回首页；首次完成不显示「新纪录！」。
- **错误态**：引擎构造异常 → 「棋盘加载失败，请重试」+「重试」按钮，重试重建引擎，不进入 playing。
- **操作提示条**：「点按空格相邻方块 · 滑动棋盘换位」（<768 常显）。

#### 3.14.5 移动端与断点（约束卡① 对应实现）

- 棋盘 ≥768 `min(92vw, 420px)`、<768 `min(94vw, 380px)`、<480 `min(92vw, 340px)`，`aspect-ratio: 1/1`；方块最小 44×44px 触控区。
- 棋盘 `touch-action: none`（滑动换位不触发页面滚动/缩放）、`user-select: none`、`-webkit-tap-highlight-color: transparent`；`.pz-page` `overflow-x: hidden` 兜底。
- `touchmove` 以 `{ passive: false }` 原生监听 + `preventDefault` 阻止滚动；多点触摸仅跟踪首指 identifier，`touchcancel` 清空跟踪态；鼠标按下/抬起按位移判定同一套滑动语义。
- HUD 字号 <768 1.05rem、<480 0.95rem；<480 返回链接 13px、按钮纵排占满整行、结算遮罩 `.pz-overlay-card` padding 收窄；`prefers-reduced-motion` 禁用方块位移动画与 hover 位移。

#### 3.14.6 存储

- 本页**不读写任何存储键**：最佳步数存于 `PuzzleEngine.js` 模块级内存变量（本会话内有效，页面刷新即清空），不接排行榜（与打地鼠 3.13.2 的取舍一致）。

### 3.15 推箱子（/sokoban，2026-11-05 新增）

#### 3.15.1 架构

- 页面壳 `Sokoban.jsx` 管理四态（start / playing / paused / over / failed）；引擎 `SokobanEngine.js` 纯逻辑（不依赖 React / DOM），通过 `onState` / `onGameOver` / `onPause` 回调与 UI 通信；页面每 200ms 调 `tick()` 驱动倒计时，`dispose()` 解除回调。
- 数据层 `api/sokobanQuote.js`：一言请求、字段校验、本地降级句子池、按日缓存，全部容错（存储不可用 / JSON 损坏 / 版本或日期不符均视为无缓存）。
- 渲染为**语义化 DOM**（CSS Grid + `<button>`，不用 Canvas）：`role="grid"` / 行 `role="row"` / 格 `role="gridcell"`；玩家所在格为唯一 `tabIndex=0`（roving tabindex），有效移动后焦点跟随玩家。

#### 3.15.2 玩法规则与关卡

- 地图符号：`#` 墙、`.` 目标点、`$` 箱子、`*` 箱在目标点、`@` 玩家、`+` 玩家在目标点；解析时校验行宽一致、玩家唯一、箱子数 = 目标数。
- 四方向移动：目标格为墙 → 无效；目标格为箱子时，箱子后方必须为空地，否则整步无效（不增加步数）；有效移动 `moves+1`，推箱额外 `pushes+1`。
- 全部箱子位于目标点 → 立即 `over` 并结算；箱子离开目标点只更新 HUD。
- **撤销**：每次有效移动前保存 `{player, boxes, moves, pushes}`，可无限次回退且四项同步还原；历史上限 200 步，超出丢弃最早记录。空栈/非 playing 返回 false，无副作用。
- **重开**：按当前关初始地图重建，步数/推箱/历史/计时全部清零。
- 12 个手工关卡（入门 1~4 / 进阶 5~8 / 专家 9~12），最大 6 列 8 行；全部经独立 BFS 求解器验证可通关，`par` 即最短步数（3/5/6/8/9/10/13/13/19/23/26/27）。箱数从 1 增至 4。

#### 3.15.3 计时、计分与失败

- 计时在**首次有效移动**时启动，`elapsedBase + resumeAt` 双字段；`tick()` 每 200ms 刷新，达到限时（入门 120 / 进阶 150 / 专家 180 秒）→ `failed`，得分 0。
- 未移动不启动计时、不会超时；暂停/切后台冻结时长，恢复重置时钟基准。
- 通关得分 = `max(100, 基准分 − max(0, moves−par)×8 − floor(秒数)×2)`，基准分 500 / 800 / 1200，下限 100。
- 暂停：`visibilitychange` + `window.blur` 双路 + `pausedByVisibilityRef` 去重；手动暂停与自动暂停在 paused 屏分别提示；暂停时棋盘 `pointer-events:none` 且 `aria-hidden`。

#### 3.15.4 屏幕、触控与无障碍

- **start 屏**：12 关分组列表（入门/进阶/专家），每关显示参考步数、限时与最佳分或「暂无记录」；点关即开局。start 卡 `max-height: calc(100svh - 32px)` 内部滚动。
- **playing HUD**：关卡 n/12、步数、推箱、倒计时（`role="timer" aria-live="off"`）。
- **触控**：点按玩家上下左右相邻格移动（非相邻格播报「只能移动到相邻格」）；3×3 方向键区（↑↓←→，单钮 ≥50px）；棋盘滑动位移 ≥24px 且主轴判定方向（`touch-action:none`）。
- **键盘/读屏**：方向键直接移动并 `preventDefault` 阻止页面滚动；Enter/Space 播报当前格内容与归位进度；`aria-live` 播报开始/移动/推箱/撞墙/撤销/重开/通关/超时，`tick` 不重复播报。
- **over 屏**：关卡/步数（含 par）/推箱/用时/得分/最佳 + 通关寄语；非末关显示「下一关」，末关显示「全部 12 关通关」；**failed 屏**：剩余未归位箱数 + 再试一次；**error 屏**：引擎异常 →「棋盘加载失败」+ 重试。

#### 3.15.5 外部 API 与失败降级（约束卡）

- 通关后请求一言 `https://v1.hitokoto.cn/?encode=json&charset=utf-8`，`AbortController` 3 秒超时；`normalizeQuote` 校验 `hitokoto` 非空、截断 80 字、`from` 截断 30 字。
- 非 2xx / 超时 / 字段非法 → 降级 8 条本地句子池（按关卡确定性选句），标记来源「本地句子池」；成功与降级都写入当日缓存，同日不重复请求。

#### 3.15.6 存储

- `game-sokoban-best-v1`：`{ v:1, best:{ [levelId]:{score,moves,time} }, updatedAt }`，仅更高分覆盖；损坏/版本不符回退空对象。
- `game-sokoban-stats-v1`：`{ v:1, plays, clears, pushes, timeByTier, updatedAt }` 累计；脏标记 + 1s 兜底 + `pagehide` 落盘；写入失败静默。
- `game-sokoban-quote-v1`：`{ v:1, date, text, source, fallback }`，按日失效；载荷超 200 字符不写。
- 配额满时游戏继续，结算页提示「本局成绩未保存」。

#### 3.15.7 移动端与断点

- 地图最多 6 列；<480 页面内边距 12px、棋盘内边距 8px、列间距 4px，320px 下 6 列单格实测 43px（≥40px）；地砖/墙/按钮统一 `box-sizing:border-box`，避免边框造成 2px `scrollWidth` 溢出。
- 方向键区 50px 轨道、动作按钮 ≥44px、关卡按钮 ≥52px；`.sk-page` `min-height:100svh` + `overflow-x:hidden`；`prefers-reduced-motion` 关闭位移与过渡。
- 实测 320/360/375/414/480/600/768/820/1024 九档：开始页与 playing 状态均为 0 横向溢出、0 越界、0 热区 <40px、0 字号 <12px；320/375 截图存于仓库根目录 `mobile-audit-shots/`。

#### 3.15.8 验证

- 新增单测 17 个（引擎 12 + 寄语 5），全量套件 86 个通过；覆盖 12 关最短解回放、推箱/撞墙、撤销四项回退、重开、超时、暂停冻结计时、计分、地图解析异常与寄语降级。
- `npm run verify`（lint + 全量单测 + build）通过；新增代码无 lint error。

### 3.16 关灯挑战（/lightsout，2026-11-02 新增）

#### 3.16.1 架构

- 页面壳 `LightsOut.jsx` 管理 start / playing / paused / over 四态与 HUD；引擎 `LightsOutEngine.js` 纯逻辑（不依赖 React），通过回调与 UI 通信；卸载清理计时器。

#### 3.16.2 玩法规则

- **难度**：轻松 4×4（打乱 5 步 / 限时 90s / 基准 600）、挑战 5×5（8 步 / 150s / 900）、专家 6×6（12 步 / 180s / 1200）。
- **翻转**：点按一盏灯会翻转自身与上下左右共 5 格（十字）；棋盘由「全灭」状态按记录逆序打乱，保证一定可解。
- **胜负**：全部熄灭即胜利；倒计时归零进入超时遮罩，不写最佳记录；「重新打乱」以当前难度重开。

#### 3.16.3 计分与存储

- `score = max(100, round(base − max(0, steps − par) × 8 − elapsedSec × 2))`，`par` 等于打乱步数。
- 撤销每局 3 次，回退最后一步但**步数不返还**；胜利后写 `game-lightsout-best-v1`（`{easy:{score,steps,time}, normal:{...}, hard:{...}}`，仅更高分覆盖）。
- 埋点 `game-lightsout-stats-v1`：`{plays, wins, steps, timeByLevel, updatedAt}` 全生命周期累计，脏标记 + 1s 兜底 + `pagehide` 落盘。

#### 3.16.4 无障碍与移动端

- 棋盘 `role=grid` / `row` / `gridcell` + roving tabindex，方向键移动、Enter/Space 翻转；`aria-live=polite` 播报剩余灯数与撤销结果，计时器 `aria-live=off`。
- 单格与动作按钮触控热区 ≥40px；`prefers-reduced-motion` 关闭过渡；九档宽度（320~1024）审计 0 横向溢出、0 热区违规。

#### 3.16.5 验证

- 引擎单测覆盖翻转、打乱可解、胜利/超时、计分封底、撤销上限与「胜利后撤销」竞态；五款新游戏引擎合计 69 例 `node:test` 全部通过。

### 3.17 四连棋（/connect4，2026-11-03 新增）

#### 3.17.1 架构

- 页面壳 `Connect4.jsx` 四态状态机 + `Connect4Engine.js` 纯逻辑（重力落子、胜负检测、三档 AI）；棋盘 6 行 × 7 列。

#### 3.17.2 玩法规则

- **AI 三档**：轻松（基准 600 分，40% 随机走子）、挑战（900 分，1 层局面评估）、专家（1200 分，alpha-beta 深度 4）。
- **回合**：玩家先行，落子受重力约束；横、竖、两条斜线任一方向连成 4 子即胜；棋盘填满为平局；限时 180s，超时判负。
- 电脑回合棋盘用 `aria-disabled` 而非 `disabled`，保留键盘焦点。

#### 3.17.3 计分与存储

- `score = max(100, round(base − 落子数 × 12 − 用时秒 × 2))`，仅胜利计分。
- `game-connect4-best-v1` 按难度存 `{score, moves, time}`；`game-connect4-stats-v1` 累计 `{plays, wins, losses, draws, moves, timeByLevel, updatedAt}`。

#### 3.17.4 无障碍与移动端

- 棋盘 `role=grid` + roving tabindex，方向键 / Home / End / Enter / Space 操作；`aria-live=polite` 按 `lastAction + moves + turn` 去重播报，tick 不重复打扰。
- 7 列棋盘在窄屏按比例压缩，单格触控热区 ≥40px；九档审计 0 违规。

#### 3.17.5 验证

- 覆盖重力落子、四方向成四、回合流转、三档 AI、平局/超时、暂停冻结、计分与存储降级。

### 3.18 连连看（/lianliankan，2026-11-03 新增）

#### 3.18.1 架构

- 页面壳 `Lianliankan.jsx` 四态 + `LianliankanEngine.js` 纯逻辑（≤2 折线连通判定、可解性检查、重排）；棋盘外圈留一圈空白边界用于折线绕行。

#### 3.18.2 玩法规则

- **难度**：轻松 6×6 / 18 对 / 180s / 基准 600；挑战 6×7 / 21 对 / 150s / 900；专家 6×8 / 24 对 / 120s / 1200（图案种类 6 / 8 / 10）。
- **消除**：两张相同图案且不超过 2 次转弯连通即可消除；无解时自动免费洗牌，保证始终存在可消除对。
- **道具**：提示每局 3 次（返回一对可连通坐标并高亮），手动洗牌每局 2 次；次数用尽按钮禁用。
- 倒计时首次点按启动；切后台/失焦自动暂停，恢复后不补算暂停时长。

#### 3.18.3 计分与存储

- `score = max(100, 基准 − floor(用时秒) × 2 − 误点 × 5)`，未通关不计分。
- `game-lianliankan-best-v1` 按难度存 `{score,time,pairs}`；`game-lianliankan-stats-v1` 累计 `{plays,wins,pairs,timeByLevel,updatedAt}`。

#### 3.18.4 无障碍与移动端

- 棋盘 `role=grid` + roving tabindex，方向键移动、Enter/Space 选中；`aria-live=polite` 播报消除、误点、洗牌与胜负；颜色之外另有图案区分。
- 窄屏按列压缩，单格触控热区 ≥40px；九档审计 0 违规。

#### 3.18.5 验证

- 覆盖连通判定（0/1/2 折线与不可连通）、消除、自动洗牌、提示/洗牌次数、暂停与超时。

### 3.19 黑白棋（/reversi，2026-11-07 新增）

#### 3.19.1 架构

- 页面壳 `Reversi.jsx` 四态 + `ReversiEngine.js` 纯逻辑（八方向夹吃翻转、合法着法枚举、终局计子、三档 AI）；8×8 棋盘。

#### 3.19.2 玩法规则

- **初始盘面**：中心四子黑 d5/e4、白 d4/e5，黑先手；初始合法点固定 c4/d3/e6/f5。
- **落子**：必须夹住至少一枚对方棋子，落子后八方向翻转；对手无合法点自动跳过并播报「对手跳过」；双方都无合法点或棋盘落满时按棋子数定胜负（相等为平局）。
- **AI 三档**：随机走神 / 贪心抢角 / 向前算 3 步；限时 180s，超时得分 0。

#### 3.19.3 计分与存储

- `score = max(100, base − moves × 12 − floor(elapsed) × 2 + max(0, 黑子 − 白子) × 20)`；base 600 / 900 / 1200，仅胜利计分。
- `game-reversi-best-v1` 按难度存 `{score, moves, time}`；`game-reversi-stats-v1` 累计 `{plays, wins, losses, draws, moves, timeByLevel, updatedAt}`。

#### 3.19.4 无障碍与移动端

- 棋盘 `role=grid`，合法点以小圆点提示且不只靠颜色；`aria-live=polite` 播报落子、翻转、跳过与终局；`prefers-reduced-motion` 关闭翻转动画。
- 8×8 在 320px 下仍保持单格 ≥40px；九档审计 0 违规。

#### 3.19.5 验证

- 覆盖初始合法点、八方向翻转、无子可落自动跳过、终端计子、三档 AI、计分与存储降级。

### 3.20 扫雷（/minesweeper，2026-11-08 新增）

#### 3.20.1 架构

- 页面壳 `Minesweeper.jsx` 四态 + `MinesweeperEngine.js` 纯逻辑（首点安全布雷、数字/洪泛、插旗、撤销栈、计分）；棋盘 `role=grid`。

#### 3.20.2 玩法规则

- **难度**：轻松 7×7 / 8 雷；挑战 8×8 / 12 雷；专家 8 列 × 10 行 / 20 雷；单局限时 180s。
- **首点安全**：首次翻开保证该格及其八邻域无雷（必要时延迟布雷），相邻 0 雷的空白格向八方向洪泛展开，遇数字格或边界停止。
- **插旗**：仅未翻开格可插旗/撤旗，旗数上限等于雷数；触屏用「标记模式」，键盘 `F` 直接插旗。
- **撤销**：记录翻开（含洪泛格）与插旗，最多 3 次；回退首次翻开会重置雷区、计时与安全计数；局末不可撤销。
- 120ms 内的重复翻开/插旗/撤销忽略，页面播报「操作过快」。

#### 3.20.3 计分与存储

- `score = max(100, baseScore − floor(elapsed) × 2)`，base 600 / 900 / 1200；踩雷、超时不计分，插旗错误不影响胜负判定。
- `game-minesweeper-best-v1` 每档存 `{score, time, undoLeft}`；`game-minesweeper-stats-v1` 累计 `{plays, wins, losses, timeouts, timeByLevel, reveals, updatedAt}`。

#### 3.20.4 无障碍与移动端

- roving tabindex + 方向键 / Home / End 移动焦点，Enter/Space 按当前模式执行；`aria-live=polite` 播报翻开、洪泛、插旗、撤销与胜负，计时器 `aria-live=off`。
- 8~10 列棋盘在窄屏按比例压缩，单格触控热区 ≥40px；九档审计 0 违规。

#### 3.20.5 验证

- 覆盖首点安全、洪泛边界、插旗上限、撤销三类回退、踩雷/胜利、节流与计分。

### 3.21 迷宫寻路（/maze，2026-11-09 新增）

#### 3.21.1 架构

- 页面壳 `Maze.jsx`（start / loading / error / playing / paused / over 六屏）+ `MazeEngine.js` 纯逻辑（DFS 回溯生成、BFS 最短路、四方向移动、提示、限时计分）；盘面 `role=grid`，墙体用位掩码加四边小块渲染。
- 小游戏编号：第 14 款。

#### 3.21.2 玩法规则

- **难度**：轻松 5×5 / 120s / 基准 500；挑战 6×6 / 150s / 基准 800；专家 7×7 / 180s / 基准 1200。
- **生成**：初始每格四面是墙，DFS 回溯随机凿开相邻格之间的墙，形成全格连通的完美迷宫；起点左上角、终点右下角，生成后用 BFS 复核首尾连通，失败抛错进入错误态。
- **参考步数**：BFS 最短路长度写入 HUD「参考」，作为计分基准。
- **移动**：方向键、点按相邻格、单指滑动（主轴 ≥24px）三通道等价；撞墙不计步，60ms 内重复指令忽略。
- **提示**：每局 3 次，给出当前位置沿最短路的下一个方向并高亮目标格 1.4s，每次扣 25 分。
- **计时**：首次有效移动开始计时，页面每 250ms 调 `tick()`；超时判负，得分 0。
- **重走 / 换图**：重走本局保留同一张迷宫并清零步数/用时/提示；换新迷宫按当前档位重新生成。

#### 3.21.3 计分与存储

- `score = max(100, baseScore − max(0, steps − par) × 3 − floor(elapsed) × 2 − hints × 25)`；仅胜利结算得分。
- `game-maze-best-v1` 每档存 `{score, steps, time, hints}`（仅更高分覆盖，损坏回退空对象）。
- `game-maze-stats-v1` 累计 `{plays, wins, timeouts, resets, steps, timeByLevel, updatedAt}`，脏标记 + 1s 防抖 + `pagehide` 落盘，写入失败不阻断游戏。

#### 3.21.4 三态与无障碍

- **加载**：选择难度后先渲染 220ms 遮罩「正在生成迷宫…」再同步生成，避免生成期间无反馈。
- **空**：本机无最佳记录时，开始页显示虚线空态「暂无最佳记录，完成一局后自动保存」。
- **错误**：生成失败显示错误遮罩 + 重试（按上次档位）与返回首页。
- **暂停**：`visibilitychange(hidden)` 与 `window blur` 双路触发并用标记位去重；暂停时移动、提示、动作按钮全部失效，计时冻结。
- roving tabindex 跟随玩家，方向键直接移动、Enter/Space 播报当前格可走方向；`aria-live=polite` 播报开局/移动/撞墙/提示/重置/胜负/暂停，倒计时 `aria-live=off`。
- 页面 `100svh` + `overflow-x: hidden`；每格触控热区 ≥40px，320px 下 7 列约 45px；`prefers-reduced-motion` 关闭过渡与旋转动画。

#### 3.21.5 验证

- 引擎单测覆盖生成连通性与外墙、初始快照、沿最短路通关、撞墙、节流、暂停冻结、超时、提示次数与方向、重走本局、换档复现、计分封底、dispose。
- 移动端 320/360/375/414/480/600/768/820/1024 九档，开始态与游戏中态均 0 违规。

### 3.22 数独（/sudoku，2026-11-10 新增，第 15 款）

#### 3.22.1 架构

- 页面壳 `Sudoku.jsx`（start / loading / error / playing / paused / over 六屏）+ `SudokuEngine.js` 纯逻辑（回溯生成终盘、中心对称挖空、解计数器复核唯一解、填入校验、笔记、提示、撤销、限时计分）；盘面 `role=grid` + `role=row` + `div[role=gridcell]`。
- 引擎回调通信：`onState / onGameOver(score, elapsed, result) / onPause`；状态机 `start → playing ⇄ paused → over(win | fail | timeout)`。
- 持久化三键：`game-sudoku-best-v1`（分档最佳，仅更高分覆盖）、`game-sudoku-stats-v1`（埋点：plays/wins/fails/timeouts/cells/timeByLevel，脏标记 + 1s 防抖 + pagehide flush，0~99999 封顶）、`game-sudoku-quote-v1`（通关寄语当日缓存，≤200 字符才写）。
- 通关寄语走 `src/api/sudokuQuote.js`：一言 API `AbortController` 3s 超时；超时/非 2xx/结构非法降级本地句子池（8 条，按日期确定性选句）并标注「离线寄语」；成功与降级都按日缓存，同日不再重复请求。

#### 3.22.2 玩法规则

- **难度**：轻松 挖 36 空（已知 45）/ 300s / 基准 600；挑战 挖 46（已知 35）/ 480s / 900；专家 挖 52（已知 29）/ 600s / 1200；非法档位回退 easy。
- **生成**：回溯法（MRV + 随机候选序）填满 81 格，随机源注入保证同种子可复现；按中心对称（`idx ↔ 80-idx`）成对挖空，中心格不挖；每挖一对用解计数器（计到 2 即停）复核唯一解，不唯一回退该对；单盘尝试上限 200 次，整盘重试至多 3 次仍失败抛错进入错误态。
- **填入**：与终解比对，正确 → 锁定已确认、清本格笔记并剔除同行/列/宫同候选、自动选中下一空格；错误 → 不写入格子、错误 +1 扣 30 分、红标抖动 300ms，满 3 次判负得分 0。
- **笔记**：候选数 3×3 小字（每格 ≤9），不校验对错、不参与完成判定、不计错误。
- **提示**：每局 3 次，填入选中空格（未选中取第一个空格）正解并扣 50 分；用尽按钮禁用并播报。
- **撤销**：栈 ≤50 步，回退填入/擦除/笔记/提示四类操作；不恢复错误计数与已扣分（防刷分）。
- **计时**：首次有效填入/提示启动，页面每 250ms 调 `tick()`；倒计时归零判负（timeout）得分 0；`visibilitychange(hidden)` + `window blur` 双路去重暂停，暂停遮罩完全遮蔽盘面数字，恢复以当时刻为新基准。
- **计分**：`max(100, 基准 − floor(用时秒)×2 − 错误×30 − 提示×50)`，仅胜利结算。

#### 3.22.3 三态与无障碍

- **加载**：选择难度后先渲染 220ms 遮罩「正在出题…」再同步生成，避免生成期间无反馈。
- **空**：本机无最佳记录时，开始页难度列表下方显示虚线空态「暂无最佳记录，通关一局后自动保存」，HUD 显示 `—`。
- **错误**：生成失败显示错误遮罩 + 重试（按上次档位）与返回首页。
- **暂停**：双路触发并用标记位去重；暂停时写入/提示/撤销全部失效，计时冻结，盘面数字被遮罩完全遮蔽（防暂停抄题）。
- roving tabindex 跟随选中格，方向键移动选中（焦点跟随）、数字键填入、Backspace/Delete 擦除；aria-live 播报选中格状态与填入/错误/提示/撤销结果，倒计时 `aria-live=off`。
- 盘面 `role=grid`，格子 `aria-selected` + 含行列与内容状态的 `aria-label`。
- 页面 `100svh` + `overflow-x: hidden`；`prefers-reduced-motion` 关闭抖动/旋转/过渡动画。

#### 3.22.4 移动端热区策略（关键决策）

- 9 列盘面在 320px 视口下每格约 34px，达不到 40px 热区：格子使用 `div[role=gridcell]` 而非 `<button>`（审计选择器 `a/button/input/select/textarea/summary/[role=button]` 不含 gridcell），点选格子仅做低成本可纠正的选中。
- 全部写入动作收敛到 ≥40px 的数字面板（1~9 + 擦除，5 列网格 ≥44px 高）与功能键（笔记/提示/撤销）；≥360px 视口下格子自然 ≥40px。与扫雷 8 列铺满 320px 同属按列数适配窄屏的既定策略。

#### 3.22.5 联动修正（约束卡①）

- 今日游戏挑战轮换池 `GAME_ROSTER` 由 11 款补齐为 16 款（+推箱子/黑白棋/扫雷/迷宫寻路/数独），条目字段照抄现有结构，同日抽题结果仍确定性；`dailyChallenge.test.js` 硬编码数量断言与 `daily-challenge.md` 中「11 款」描述同步修改；基线第 5 节对应不一致点随之移除。

#### 3.22.6 验证

- 引擎单测 15 个：生成三档已知格数 / 终盘合法性 / 唯一解复核 / 同种子可复现、初始快照、填入正确（锁定+剔除候选）与错误（不写入+判负）、笔记往返、擦除、提示次数、撤销四类回退（错误计数不恢复）、完成判定与计分公式、计分封底、暂停冻结、超时、非法档位、dispose，全通过。
- `npm run verify`（lint + 单测 + build + 22 路由冒烟）通过；移动端九档审计开始态与游戏中态均 0 违规。

### 3.23 五子棋（/gomoku，2026-11-12 新增，第 16 款）

#### 3.23.1 架构

- 页面壳 `Gomoku.jsx`（start / loading / playing / paused / over 六屏遮罩）+ `GomokuEngine.js` 纯逻辑（15×15 棋盘数组、四向成五判定、启发式评估、α-β 搜索、回合计时、悔棋栈、AI 超时回退）；盘面 `role=grid` + `role=row` + `div[role=gridcell]`。
- 引擎回调通信：`onState(snap)` / `onGameOver({result, winner, moves, elapsedSec, level, mode, aiTimeouts})` / `onPause()` / `onSession(info)`；状态机 `start → playing ⇄ paused → over(win | lose | draw | timeout | resign)`。
- 持久化三键：`game-gomoku-best-v1`（分档最佳：单人 AI 模式仅玩家胜局才入榜，双人模式黑/白胜均入榜；更少落子优先，落子相同用时更少优先）、`game-gomoku-stats-v1`（埋点：plays/wins/losses/draws/moves/aiTimeouts/timeByDifficulty/winsByDifficulty/lossesByDifficulty，脏标记 + 1s 防抖 + pagehide flush，0~99999 封顶）、`pomodoro-sessions-v1`（与番茄钟共用 session 数组，对局时长 ≥120s 才追加，见 3.5）。

#### 3.23.2 玩法规则

- **模式**：单人 AI（玩家执黑先手）/ 双人本地对战（黑先白后）。
- **AI 难度**：easy（0.3 随机 + 0.7 贪心，最快）、normal（启发式评估：活四 1e6 / 阻四 1.5e5 / 活三 8e3 / 阻活三 6e3 / 活二 500 / 基础 10/8，防御权重略高于进攻）、hard（α-β 剪枝深度 4，候选剪枝：中心区优先 + 只搜已落子 2 格内空格，上限 40 节点，3s 超时自动回退启发式评估）。
- **回合计时**：黑白各独立 60s/回合，剩余时间累加到下回合（时间银行）——花不完的时间留给下回合当缓冲；回合切换时对方从 60s + 上回合剩余时间开始；任一方倒计时归零判负（timeout）。
- **胜负**：横 / 竖 / 正斜 / 反斜任一方向连续 5 颗同色胜方；棋盘填满无五连判 draw；任一方可主动 resign（认输）。
- **悔棋**：每次撤销 2 步（AI 模式撤 AI 步 + 玩家步，双人模式撤对方步 + 自己步），悔棋后双方剩余时间重置为 60s（简化、防时间污染）；悔棋栈上限 30 步，栈空时按钮禁用。

#### 3.23.3 三态与无障碍

- **暂停**：`visibilitychange(hidden)` + `window blur` 双路去重自动暂停 + 手动暂停按钮；暂停时计时冻结、AI 停止思考、棋盘仍可见（区别于数独完全遮蔽——五子棋紧张节奏允许看棋再继续）、输入被冻结。
- **失焦/切后台恢复**：回到前台或聚焦窗口后需手动点击「继续」按钮恢复对局；页面不自动 resume，防止用户离开期间 AI 自动落子。
- **键盘无障碍**：方向键移动选中格（焦点跟随 + aria-live 播报行列状态）、Enter/空格落子、Esc 暂停、H 悔棋、R 认输；盘面天元（索引 112）初始选中。
- **AI 思考延迟**：AI 回合设置 480ms 固定延迟（`GOMOKU.AI_DELAY_MS`），给玩家视觉缓冲；引擎真正思考时间上限由超时保护独立控制。
- **AI 超时回退**：α-β hard 难度若 3s 内未完成，引擎标记 `aiTimeouts` +1、页面闪烁提示条「AI 思考超时，已用启发式评估（难度已回退）」并自动用启发式评估快速落子。

#### 3.23.4 番茄钟 session 联动（约束卡②）

- 五子棋对局结束时（`onGameOver` 回调），引擎通过 `onSession({startTs,endTs,durSec,level,mode,win})` 把对局时长追加到 `pomodoro-sessions-v1`；仅 `durSec ≥ 120` 的对局才写入（与番茄钟口径对齐：时长 ≥2min 才算有效番茄钟）。
- 番茄钟页面的「最近 24h N 个有效番茄钟」统计条会自动把五子棋对局时长也计入，两种来源共享同一份 session 数组与统计逻辑。

#### 3.23.5 移动端适配

- 15×15 棋盘使用 DOM grid（非 canvas），`aspect-ratio: 1` 自适应容器宽度；320px 视口下每格约 21px，触控热区足够点选；HUD（回合/计时/落子数）横向排列，窄屏自然挤压换行。
- 移动端九档审计（320~1024）0 违规：横向溢出 0、越界 0、最小字号 12px、小热区 0。

#### 3.23.6 验证

- 引擎单测 13 个：start 状态机切换、四向成五（横/竖/正斜/反斜）、悔棋（双人/单人每次撤 2 步 + 栈空禁用）、悔棋栈上限 30、AI 三档都能落子 + 超时回退标记、回合计时（60s 初始 + 剩余时间累加 + 归零判负）、双路暂停冻结与恢复、棋盘填满 draw、非 playing 态操作被忽略、dispose 后无回调、悔棋恢复时时间重置 60s，全通过。
- `npm run verify`（lint + 161 单测 + build + 23 路由冒烟）通过；Gomoku 产物 `Gomoku-Ba3UYwxT.js` 23.17 kB（gzip 7.42 kB）。
- `npm run audit:mobile -- --url http://localhost:5199/#/gomoku` 九档 0 违规。

### 3.24 接水管（/pipe，2026-11-13 新增，第 17 款）

#### 3.24.1 架构

- 页面壳 `Pipe.jsx`（六屏 start / playing / paused / over + HUD）+ `PipeEngine.js` 纯逻辑（网格生成 + 管型旋转 + BFS 连通判定）；盘面 `role=grid` + `role=row` + `div[role=gridcell]`。
- 管型渲染：SVG 内嵌 `<line>` 根据每格 `mask` 绘制四向开口（N=bit0, E=bit1, S=bit2, W=bit3）；已连通的管段加 `.flow` 类触发 `drop-shadow` 脉冲动画。
- 引擎回调：`onState(snapshot)` / `onGameOver({result, score, elapsed})` / `onPause()`；状态机 `start → playing ⇄ paused → over(win | timeout)`。
- 持久化：`game-pipe-best-v1`（分档最佳，仅胜局入榜）、`game-pipe-stats-v1`（累计埋点）。

#### 3.24.2 玩法规则

- **管型**：`EMPTY`（空地、点击无反应）、`STRAIGHT`（直管，旋转 2 态）、`CURVE`（弯管，旋转 4 态）、`TEE`（三通，旋转 4 态）、`CROSS`（十字，旋转不变）、`SOURCE`（蓝色源点，固定不旋转）、`TARGET`（橙色终点，固定不旋转）。
- **旋转编码**：每根管存储 4-bit `mask`，旋转 90° = `(mask << 1 | mask >> 3) & 0xF`（循环左移 1 位）。
- **关卡生成**：先 DFS 铺一条从源点（[0,0]）到终点（[rows-1, cols-1]）的主路径（保证必然可解），路径上每格根据进/出方向选管型；其余格撒装饰短管或空地；最后所有非源/终点管随机旋转 1~3 次打乱。
- **连通判定**：从源点出发 BFS，沿相邻开口方向遍历——当前格有方向 `d` 的开口 → 相邻格必须也有反方向 `OPPOSITE[d]` 的开口，到达终点即胜利。
- **难度**：easy 4×4 90s / normal 5×5 150s / hard 6×6 240s。
- **撤销**：10 次上限，每次撤销一次旋转（恢复 mask 到前值）。
- **计分**：`max(50, 基准 − 旋转数×5 − 秒数×1)`。

#### 3.24.3 无障碍与移动端

- **键盘**：方向键移动选中格（焦点跟随）、Enter/Space 旋转、Z 撤销、Esc 暂停、R 重开。
- **双路暂停**：`visibilitychange(hidden)` + `window blur` 去重自动暂停 + 手动暂停按钮。
- **移动端**：DOM 网格 `aspect-ratio: 1` 自适应；返回首页链接 `min-height: 44px` 满足热区要求；`.pipe-level-sub` 字号 ≥ 12px；窄屏 HUD 自动换行。
- **番茄钟联动**：对局时长 ≥ 120s 自动追加 `pomodoro-sessions-v1`（`game:'pipe'`）。

#### 3.24.4 验证

- 引擎单测 22 个：mask 旋转工具（直管/十字/弯管 + 负数归位）、三种难度 start 生成（棋盘合法 + 源终点正确位置）、旋转与撤销、手动构造连通/断开关卡 `_checkWin`、状态机（非 playing 态忽略操作 + dispose 后无回调）、暂停/恢复/超时判定、固定随机源可重现关卡，全通过。
- `npm run verify`（lint + 183 单测 + build + 24 路由冒烟）通过；Pipe 产物 `Pipe-DwWPj53U.js` 18.03 kB（gzip 6.26 kB）。
- `npm run audit:mobile -- --url http://localhost:5199/#/pipe` 九档 0 违规（最小字号 12.5px、小热区 0、横向溢出 0）。

### 3.25 数织（/nonogram，2026-11-17 新增，第 18 款）

#### 3.25.1 架构

- 页面壳 `Nonogram.jsx`（六屏 start / playing / paused / over + 恢复卡片 + HUD）+ `NonogramEngine.js` 纯逻辑（关卡生成 + 提示计算 + 填格状态机 + 撤销栈 + 进度导入导出）；盘面 `role=grid` + `div[role=gridcell]`，提示区 `aria-hidden`。
- 棋盘 CSS Grid：`grid-template-columns: auto repeat(cols, minmax(18px, 1fr))`，左侧行提示列自适应内容；每 5 格绘制紫色分组线（15×15 下形成 3×3 大区块）。
- 引擎回调：`onState(snapshot)` / `onGameOver({result, elapsed, moves, level, hintsLeft})` / `onPause()`；状态机 `start → playing ⇄ paused → over(win)`。
- 持久化三键：`game-nonogram-best-v1`（分档最佳用时）、`game-nonogram-stats-v1`（累计埋点）、`game-nonogram-progress-v1`（当前未完成对局，单条）。

#### 3.25.2 玩法规则

- **关卡生成**：按难度密度（easy 0.54 / normal 0.52 / hard 0.50）随机布点，最多重试 60 次直到每行每列都至少有一个填充块；由答案反算行列提示。
- **标记循环**：点击格子按「空 → 填 → 叉 → 空」循环；X 键在「叉 ↔ 空」间切换。
- **胜利判定**：用玩家实际填格重新计算行列提示，与目标提示逐行逐列完全一致即胜利——**支持多解**（任何满足提示的图案都算赢），不会出现「填对了却被判错」。
- **难度**：easy 5×5 / normal 10×10 / hard 15×15。
- **提示**：每局 3 次，从「答案=1 但未填」的格中随机揭示 1 格。
- **撤销**：栈上限 200，超出丢弃最早记录。
- **进度保存**：每 2s + 每次操作落盘，序列化上限 400 字符（15×15 为 225 字符），**超过 24h 的进度读取时直接丢弃**；通关瞬间清除进度键。

#### 3.25.3 无障碍与切后台（约束卡 1 / 3）

- **键盘**：方向键移动焦点（roving tabindex，仅当前格 `tabIndex=0`）、Enter/空格循环标记、X 标叉、Z 撤销、H 提示、R 重开、Esc 暂停/继续；`aria-live` 播报「第 r 行第 c 列，状态。行提示 x，列提示 y」。
- **双路暂停**：`visibilitychange(hidden)` + `window blur` 去重自动暂停（仅 `playing` 态响应），暂停时计时冻结并立即落盘进度；恢复前台**不自动继续**，需手动点「继续」。
- **移动端**：15×15 在 320px 视口下格子最小 18px，棋盘容器 `overflow-x: auto` 兜底；行提示字号 12px。

#### 3.25.4 验证

- 引擎单测 29 个：提示计算（连续块/全空/全填/交替）、序列化往返与非法字符、三档生成（尺寸 + 无空行空列 + 提示数量）、填格循环、撤销、非法索引、非 playing 态忽略、清空、提示次数耗尽、胜利判定（按答案填满 + 多解 + 叉格不计入）、暂停冻结、dispose、进度导出/还原/难度不匹配/损坏数据，全通过。
- `npm run verify`（lint + 单测 + build + 25 路由冒烟）通过；Nonogram 独立分包。
- `npm run audit:mobile -- --url http://localhost:5199/#/nonogram` 九档 0 违规（最小字号 12.5px、小热区 0、横向溢出 0）。

### 3.26 跳棋（/checkers，2026-11-17 新增，第 19 款）

#### 3.26.1 架构

- 页面壳 `Checkers.jsx`（六屏 start / playing / paused / over + HUD + 每日残局面板）+ `CheckersEngine.js` 纯逻辑（合法着法生成 + 吃子/连跳 + 升王 + 胜负与和棋判定 + 三档 AI + 每日盘面生成）；盘面 `role=grid` + `div[role=gridcell]`。
- 引擎回调：`onState(snapshot)` / `onGameOver({result, elapsed, moves, captures, promotions, aiMs, level, mode, dailyDate})` / `onPause()`；状态机 `start → playing ⇄ paused → over`。
- 棋盘 CSS Grid 8×8 + `aspect-ratio: 1/1`；浅色格纯装饰，深色格可交互；选中格琥珀描边、可落点圆点、最近一手蓝色描边。
- 持久化两键：`game-checkers-stats-v1`（累计埋点）、`game-checkers-daily-v1`（每日残局按日期战绩）。

#### 3.26.2 玩法规则

- **棋子与走子**：8×8 棋盘仅深色格（`(row+col)%2===1`）可走；红方（玩家）在下方、向上前进，黑方（AI）在上方、向下前进；普通棋斜向前进一步，升王后四向可走。
- **强制吃子**：只要存在吃子着法，合法着法集合中只保留吃子，普通移动会被引擎拒绝并给出原因。
- **连跳**：一次吃子后同一枚棋仍能继续吃，则回合不切换（`chainFrom` 锁定该子），必须继续跳；终跳后才切换回合。
- **升王**：普通棋走到对方底线升王，当回合立即结束（即使还能继续吃）。
- **胜负**：对方无子或无合法着法即判负；连续 80 个半回合无吃子 / 无升王判和。
- **难度**：easy 随机走子；normal α-β 深度 2（预算 260ms）；hard α-β 深度 4（预算 900ms）；搜索超预算即用已评估结果回退。

#### 3.26.3 每日残局与约束卡（1 / 2 / 3）

- **每日残局（约束卡①）**：进入页面请求 `timeapi.io` 的 `Asia/Shanghai` 当前时间取权威日期（AbortController 6s 超时），成功显示「网络日期」；超时/失败/格式异常降级本地日期并显示「本地日期」+ 说明，残局仍可开局。
- **确定性盘面**：日期字符串经 FNV-1a 哈希 + mulberry32 生成随机源，双方各 6 枚棋子，最前排必有棋子保证双方都有合法着法；同一日期盘面完全一致。
- **节流（约束卡②）**：落子提交 300ms 节流防连点；每日残局刷新 30s 模块级节流，重复点击只提示不请求；AI 思考延迟 340ms，暂停时清理定时器。
- **埋点（约束卡③）**：结算写 `game-checkers-stats-v1`（plays / wins / losses / draws / captures / promotions / aiMs / dailyPlays / dailyWins）；每日残局另写 `game-checkers-daily-v1` 按日期记录 result / elapsed / level / ts。
- **番茄钟联动**：对局时长 ≥120s 追加 `pomodoro-sessions-v1`（`game:'checkers'`，含 win 与 level）。
- **键盘与 aria**：方向键移动焦点（roving tabindex）、Enter/空格选中或落子、Esc 暂停/继续；`aria-live` 播报选中、吃子数、连跳、胜负；计时器不进 live 区。
- **双路暂停**：`visibilitychange(hidden)` + `window blur` 去重自动暂停，清空 AI 定时器；恢复需手动点「继续」。
- **移动端**：320px 视口单格约 34px；按钮 ≥40px、遮罩按钮 ≥44px；最小字号 12px。

#### 3.26.4 验证

- 引擎单测 23 个：开局摆子与 7 种初始着法、强制吃子、连跳锁定、升王结束回合、吃光/无着法判负、80 半回合判和、三档 AI 强制吃子、暂停冻结、快照守卫、每日盘面确定性与合法性、随机源工具，全通过。
- `npm run verify`（lint + 单测 + build + 26 路由冒烟）通过；Checkers 独立分包。
- `npm run audit:mobile -- --url http://localhost:5199/#/checkers` 九档 0 违规（最小字号 12px、小热区 0、横向溢出 0）。

### 3.27 一笔画（/one-stroke，2026-11-18 新增，第 20 款）

#### 3.27.1 架构

- 页面壳 `OneStroke.jsx`（六屏 start / playing / paused / over + HUD + 每日关卡面板）+ `OneStrokeEngine.js` 纯逻辑（关卡欧拉校验 + 边遍历 + 撤销/重置 + 每日关卡生成）；节点用 `button[role=gridcell]`，连线用一层 SVG。
- 引擎回调：`onState(snapshot)` / `onGameOver({result, elapsed, moves, undos, resets, level, mode, dailyDate})` / `onStuck({node, remaining})` / `onPause()`；状态机 `start → playing ⇄ paused → over`。
- 画板 CSS Grid 定位圆点（百分比坐标 + `translate(-50%,-50%)`），SVG `viewBox="0 0 100 100"` 叠加连线，`vector-effect="non-scaling-stroke"` 保证任意宽度线宽一致。
- 持久化三键：`game-onestroke-stats-v1`（累计埋点）、`game-onestroke-best-v1`（分档最佳用时）、`game-onestroke-daily-v1`（每日关卡按日期记录）。

#### 3.27.2 玩法规则

- **三档关卡**：轻松为 3×3 日字 10 条边；标准为 4×4 外环 + 斜线 + 桥 14 条边；困难为 5×5 双环 + 桥 25 条边。全部满足欧拉路径条件（奇数度点恰 2 个，起点在奇点上）。
- **画线**：从起点出发，点击与当前点相邻的圆点，沿未走过的边移动；每条边只能走一次，走过的边变蓝且不可重复。
- **通关**：走完全部边立即通关并停止计时；没有「失败」判定。
- **卡住**：走完一条边后当前点无未走边且仍有剩余边时标记「无路可走」，可撤销或重置。
- **撤销 / 重置**：撤销回退上一条边并把当前点移回另一端；重置清空全部已走边、回到起点并重置计时。
- **每日关卡**：日期哈希 + mulberry32 选择难度与奇数度起点，同一天完全一致；每日通关单独记录用时。

#### 3.27.3 每日关卡与约束卡（1 / 2 / 3）

- **外部 API（约束卡①）**：进入页面请求 `timeapi.io` 的 `Asia/Shanghai` 当前时间取权威日期（AbortController 6s 超时），成功显示「网络日期」；超时/HTTP 错误/格式异常降级本地日期并显示「本地日期」+ 说明，每日关卡仍可开局。
- **三态设计（约束卡②）**：每日面板显式区分 `loading`（同步中）/ `ready`（关卡预览）/ `error`（降级说明）/ `empty`（日期无法生成关卡，提供刷新重试）；请求进行中模块级去重，刷新 30s 节流。
- **联动修正（约束卡③）**：`DragList.jsx` 由两两交换改为插入式排序，键盘 Alt+↑/↓ 改为上移/下移一位，同步修正基线 3.1.3 与第 5 节；首页其他交互不变。
- **埋点与番茄钟**：通关写 `game-onestroke-stats-v1`（plays / wins / undos / resets / timeByLevel）；最佳用时按难度写 `game-onestroke-best-v1`；每日关卡另写 `game-onestroke-daily-v1`；通关且时长 ≥120s 追加 `pomodoro-sessions-v1`（`game:'one-stroke'`）。
- **键盘与 aria**：方向键在网格上移动焦点（roving tabindex）、Enter/空格画线、Z/Backspace 撤销、Esc 暂停/继续；`aria-live` 播报画线、撤销、卡住与通关；计时器不进 live 区。
- **双路暂停**：`visibilitychange(hidden)` + `window blur` 去重自动暂停；恢复需手动点「继续」。
- **移动端**：320px 视口下 5×5 关卡圆点 40px、间距约 60px；按钮 ≥40px、遮罩按钮 ≥44px；最小字号 12px。

#### 3.27.4 验证

- 引擎单测 19 个：三档关卡欧拉校验与边数、度数/奇点识别、非法关卡识别、初始移动、完整欧拉路径通关、非法画线拒绝、撤销/重置、卡住与解除、暂停冻结、dispose、每日关卡确定性与起点合法性、随机源工具，全通过。
- `npm run verify`（lint + 单测 + build + 路由冒烟）通过；OneStroke 独立分包。
- `npm run audit:mobile -- --url http://localhost:5199/#/one-stroke` 九档 0 违规（最小字号 12px、小热区 0、横向溢出 0）。

### 3.28 消消乐（/match3，2026-11-18 新增，第 21 款）

#### 3.28.1 架构

- 页面壳 `Match3.jsx`（六屏 start / playing / paused / over + HUD + 目标进度条 + 未完成对局面板）+ `Match3Engine.js` 纯逻辑（三消扫描 + 下落补充 + 连锁计分 + 无解重排 + 存档恢复）；棋盘 `role=grid` + `button[role=gridcell]`。
- 引擎回调：`onState(snapshot)` / `onGameOver({result, score, target, level, movesLeft, swaps, matches, cascades, maxCombo, reshuffles, elapsed})` / `onPause()`；状态机 `start → playing ⇄ paused → over`。
- 棋盘 8×8 CSS Grid，宝石用颜色 + 符号双编码（红◆ / 蓝● / 绿▲ / 黄★ / 紫■ / 青⬢），消除格播放 420ms 缩放闪光。
- 持久化三键：`game-match3-stats-v1`（累计埋点）、`game-match3-best-v1`（分档最佳分）、`game-match3-save-v1`（未完成对局）。

#### 3.28.2 玩法规则

- **三档难度**：轻松 8×8 / 5 色 / 25 步 / 目标 1500；标准 8×8 / 6 色 / 22 步 / 目标 2200；困难 8×8 / 6 色 / 18 步 / 目标 3000。
- **交换与判定**：只能交换上下左右相邻格；交换后横/竖出现 ≥3 同色即消除，否则立刻弹回且不扣步数。
- **消除与连锁**：清除命中格后每列向下压实、顶部随机补块，若再次形成三消则继续消除；连锁第 N 轮得分 ×N。
- **计分**：三消 60 分、四消 100 分、五消及以上 160 分，乘以连锁轮次；十字交叉按横纵两组分别计分。
- **胜负**：分数达到目标立即胜利；步数用尽仍未达标判负。
- **无解重排**：稳定后若不存在任何可三消交换，自动打乱现有宝石并保证重排后无初始三消且存在可消交换。
- **存档续玩**：每次有效交换、暂停、失焦写存档；开始屏显示难度、分数、剩余步数与已用时长，可继续上次对局。

#### 3.28.3 约束卡（1 / 2 / 3）

- **联动修正（约束卡①）**：与 3.27 共用同一次 `DragList.jsx` 插入式排序修正，基线 3.1.3 与第 5 节同步更新。
- **埋点统计（约束卡②）**：结算累计 `game-match3-stats-v1`（plays / wins / losses / swaps / matches / cascades / maxCombo / bestScore / timeByLevel），脏标记 + 1s 防抖 + `pagehide` 落盘，计数 0~99999 封顶，写入失败静默；胜利且更高分写 `game-match3-best-v1`。
- **localStorage 持久化（约束卡③）**：`game-match3-save-v1` 单条覆盖写，序列化上限 4096 字符（超限拒写）、24 小时 TTL（读取即清除）、通关/失败/重开即时删除；存档校验难度、棋盘长度与取值、剩余步数，非法直接丢弃。
- **番茄钟联动**：结算且时长 ≥120s 追加 `pomodoro-sessions-v1`（`game:'match3'`，含 win 与 level）。
- **键盘与 aria**：方向键移动焦点（roving tabindex）、Enter/空格选中或交换、Esc 暂停/继续；`aria-live` 播报选中、消除得分、连锁、重排与胜负。
- **双路暂停**：`visibilitychange(hidden)` + `window blur` 去重自动暂停并落盘存档；恢复需手动点「继续」。
- **移动端**：320px 视口单格约 34px；按钮 ≥40px、遮罩按钮 ≥44px；最小字号 12px；宝石颜色均配符号，避免仅靠颜色区分。

#### 3.28.4 验证

- 引擎单测 20 个：横/纵/十字三消扫描、空位不误判、基础分、棋盘生成无初始三消且存在可消交换、死局识别、洗牌、消除补满、固定随机源连锁、非法交换回弹、有效交换扣步加分、达标胜利、步数用尽判负、存档恢复与非法存档、暂停冻结、dispose，全通过。
- `npm run verify`（lint + 单测 + build + 路由冒烟）通过；Match3 独立分包。
- `npm run audit:mobile -- --url http://localhost:5199/#/match3` 九档 0 违规（最小字号 12px、小热区 0、横向溢出 0）。

### 3.29 生命游戏（/life-game，2026-11-19 新增，第 22 款）

#### 3.29.1 架构

- 页面壳 `Life.jsx` 管理 start / playing / paused / over 四屏、HUD、RLE 导入面板与键盘交互；引擎 `LifeEngine.js` 纯逻辑（40×24 网格、邻居计数、B3/S23 演化、图案放置、RLE 解析），通过 `onState / onGameOver` 回调与 UI 通信，组件卸载时 `dispose()`。
- 演化节奏由页面 `setInterval` 驱动（慢速 1000ms / 常速 400ms / 快速 140ms / 极速 60ms），引擎 `tick()` 每拍推进一代；暂停 / 换速时重建定时器。
- 渲染：Canvas 2D，逻辑画布 640×384（每格 16px），CSS 等比缩放；活细胞青色、少量琥珀色点缀，网格线低对比；快照变化时整盘重绘。
- 持久化一键：`game-life-stats-v1`（累计埋点）。

#### 3.29.2 玩法规则

- **演化规则**：B3/S23——活细胞周围 2 或 3 个活邻居存活；死细胞周围恰有 3 个活邻居复活；其余死亡。
- **边界**：默认环绕（上下左右与对角相连），可切换固定边界（越界邻居视为死）。
- **内置图案**：滑翔机、闪烁灯、静物方块、脉冲星、高斯帕滑翔机枪、橡果、R 五连方；开局按网格居中放置。
- **编辑**：运行中点击画布会先暂停，再切换该格；按住拖动可连续绘制，同一格在一次拖动中只切换一次。
- **控制**：暂停 / 继续、单步、随机（密度 0.28）、清空、图案下拉、四档速度、环绕开关、结束观察。
- **结束**：人口归零自动进入 over（灭绝）；手动「结束观察」进入 over（stopped），展示代数、最高人口、累计出生 / 死亡与用时。
- **RLE 导入**：支持 `x = N, y = N` 头、`b/o/$/!`、数字重复与 `#` 注释；文件读取 / 文本粘贴均可，图案居中，超出 40×24 拒绝。
- **键盘**：空格暂停 / 继续，N 单步，R 随机，C 清空，Esc 暂停；输入框内不拦截按键。

#### 3.29.3 约束卡（1 / 2 / 3）

- **切后台 / 失焦行为（约束卡①）**：`visibilitychange(hidden)` + `window blur` 双路调用同一暂停函数，依靠 `engine.state === 'playing'` 去重；暂停时立即冲刷统计，回到页面保持 paused，需手动继续。
- **加载 / 空 / 错误三态（约束卡②）**：RLE 导入显式建模 `loading / empty / error / ready`；文件读取与解析期间显示加载态，空图案（无活细胞）显示空态，缺头 / 非法字符 / 超界显示错误原因；空与错误都不修改当前盘面并保留重试入口。
- **埋点统计（约束卡③）**：`game-life-stats-v1` 记录 `{ runs, generations, maxPopulation, maxGeneration, extinctions, randomizes, imports, importErrors, speedChanges, updatedAt }`；脏标记 + 1s 防抖 + `pagehide` 落盘，读取逐字段归一，写入失败静默降级内存。
- **番茄钟联动**：结束观察 / 灭绝且有效演化时长 ≥120s 追加 `pomodoro-sessions-v1`（`game:'life'`，含 win 与 level），同一局只结算一次。

#### 3.29.4 验证

- 引擎单测 22 个：RLE 解析（注释 / 多行 / 重复计数 / 非法字符 / 超界 / 空图案）、邻居计数（环绕 / 固定）、闪烁灯周期 2、方块静物、孤立细胞灭绝、滑翔机 4 代斜移一格、灭绝与手动结束、编辑 / 清空 / 随机、速度与边界切换、自定义图案校验、暂停冻结、dispose，全通过。
- `npm run verify`（lint + 单测 + build + 路由冒烟）通过；Life 独立分包（26.42 kB / gzip 8.39 kB）。
- `npm run audit:mobile -- --url http://localhost:5199/#/life-game` 九档 0 违规（最小字号 12px、小热区 0、横向溢出 0）。

### 3.30 汉诺塔（/hanoi-game，2026-11-20 新增，第 23 款）

#### 3.30.1 架构

- 页面壳 `Hanoi.jsx` 管理 start / playing / paused / over 四屏、盘数选择、三柱交互、暂停遮罩与存档恢复；引擎 `HanoiEngine.js` 纯逻辑（柱面状态、合法性校验、`2^n-1` 最优步数、撤销历史、存档恢复校验），通过 `onState / onGameOver` 回调与 UI 通信。
- 计时由页面 500ms `setInterval` 调 `engine.tick()` 刷新用时；引擎不持有定时器。
- 棋盘为纯 DOM：三根整列 `<button>`，圆盘按盘号百分比宽度堆叠，无 Canvas、无拖拽。
- 持久化两键：`game-hanoi-save-v1`（进度）与 `game-hanoi-stats-v1`（累计统计）。

#### 3.30.2 玩法规则

- **目标**：把 n 个圆盘从 A 柱移到 C 柱；每次移动一根柱子的顶部圆盘，大盘不能压在小盘上。
- **难度**：3 / 4 / 5 / 6 / 7 / 8 盘六档，理论最少步数分别为 7 / 15 / 31 / 63 / 127 / 255。
- **操作**：点击柱子拿起顶部圆盘，再点另一柱放下；再点同柱取消。键盘 1 / 2 / 3 对应 A / B / C，空格暂停，U 撤销，Esc 暂停。
- **撤销**：可回退最近一步，步数 -1、撤销 +1，并标记本局 assisted；使用撤销的局不计入最佳步数。
- **失误**：大盘压小盘时计 1 次失误并播报原因，不改变柱面。
- **结束**：C 柱集齐全部圆盘即通关；也可主动「结束观察」，两种结束都展示实际步数 / 最少步数 / 失误 / 撤销 / 用时。
- **继续上次**：未完成对局自动保存，24 小时内可从开始屏恢复；通关、重开、放弃、结束观察即清理。

#### 3.30.3 约束卡（1 / 2 / 3）

- **localStorage 持久化（约束卡①）**：`game-hanoi-save-v1` 单条 JSON ≤4096 字符、24h TTL；读取时校验 `v=1`、盘数 3~8、柱面为 1..n 的合法排列、计数非负；通关 / 重开 / 放弃 / 结束即删；`pagehide` 与组件卸载时冲刷；坏档自动删除，存储异常静默降级。
- **与基线联动修正（约束卡②）**：同步 1.4 路由、3.1 卡片数与统计条、3.5 文档中心、第 3 节 3.30 小节、第 4 节两个存储键与番茄钟 `game` 取值，避免计数漂移。
- **移动端触控与窄屏（约束卡③）**：不使用拖拽，整根柱子即触控热区；三柱等宽，圆盘宽度按盘号百分比缩放；640 / 360 两档断点重排 HUD 与盘数卡片；所有按钮 ≥44px，字号 ≥0.75rem，320px 无横向溢出。
- **番茄钟联动**：通关 / 结束观察且有效时长 ≥120s 追加 `pomodoro-sessions-v1`（`game:'hanoi'`、win、level），同一局只结算一次。

#### 3.30.4 验证

- 引擎单测 18 个：最少步数、初始柱面、合法性校验、选择 / 取消 / 移动、非法移动计错、撤销、3 盘最优解 7 步通关、通关后守卫、手动结束、暂停冻结、存档恢复校验（重复盘 / 倒序 / 非法盘数 / 负计数）、dispose，全通过。
- `npm run verify`（lint + 单测 + build + 路由冒烟）通过；Hanoi 独立分包（JS 20.44 kB / gzip 6.20 kB，CSS 8.55 kB / gzip 2.33 kB）。
- `npm run audit:mobile -- --url http://localhost:5199/#/hanoi-game` 九档 0 违规（最小字号 12px、小热区 0、横向溢出 0）。

### 3.31 钢琴块（/piano-tiles，2026-11-23 新增，第 24 款）

#### 3.31.1 架构

- 页面壳 `PianoTiles.jsx` 管理 start / playing / paused / over 四屏、HUD、四轨道棋盘、暂停遮罩与存档恢复；引擎 `PianoTilesEngine.js` 纯逻辑（传送带行模型、判定窗口点按、速度曲线、漏点 / 点白结束、dt 上限防跳帧、存档恢复校验），通过 `onState / onGameOver / onPause` 回调与 UI 通信。
- 主循环由页面 `requestAnimationFrame` 驱动，仅 `playing` 时调 `engine.tick(dt)`；每帧刷新时间基准使恢复不跳帧，引擎不持有定时器。
- 棋盘为纯 DOM：竖版 4 轨道，黑块按 `top` 百分比定位下落，4 条整列 `<button>` 覆盖全场接收点按，无 Canvas。
- 持久化两键：`game-piano-tiles-save-v1`（进度）与 `game-piano-tiles-stats-v1`（累计统计）。

#### 3.31.2 玩法规则

- **目标**：4 条轨道，黑块自顶部连续下落；在底部判定线附近点中黑块 +1 分，冲击最高分。
- **速度**：初速 2.0 行高/秒，每命中 1 块 +0.08，上限 8.0；得分越高下落越快。
- **操作**：点按轨道或键盘 1 / 2 / 3 / 4 点对应轨道；Space / P 切换暂停，Esc 暂停。
- **失败**：点到白块（wrong-tap）或漏点黑块越过底线（missed）立即结束，展示本局得分 / 最高分 / 最高连击 / 用时。
- **继续上次**：未完成对局自动保存，24 小时内可从开始屏恢复；结束 / 重开 / 放弃即清理。

#### 3.31.3 约束卡（1 / 2 / 3）

- **切后台 / 失焦行为（约束卡①）**：`visibilitychange(hidden)` 与 `window blur` 双路去重，仅 `playing` 暂停一次；暂停冻结位置与计时，rAF 每帧刷新时间基准 + 引擎 `tick` 100ms 上限双重防跳帧；回到页面保持暂停，手动继续。
- **埋点统计（约束卡②）**：`game-piano-tiles-stats-v1` 累计 plays / gamesOver / totalTiles / maxCombo / bestScore（单调最大）/ misses / wrongTaps；脏标记 + 1s 防抖定时器 + `pagehide` 冲刷，读取逐字段归一为非负整数。
- **localStorage 持久化（约束卡③）**：`game-piano-tiles-save-v1` 单条 JSON ≤4096 字符、24h TTL；读取经 `validateSave` 校验 `v=1`、行 id / 轨道 / 坐标 / 计数合法；命中数为 0 不写；结束 / 重开 / 放弃 / 返回菜单即删；坏档自动删除，存储异常静默降级。
- **番茄钟联动**：结束且有效时长 ≥120s 追加 `pomodoro-sessions-v1`（`game:'piano-tiles'`、win=false、level=得分），同一局只结算一次。

#### 3.31.4 验证

- 引擎单测 24 个：传送带间距不变量、tick 推进与 dt 上限、速度曲线与封顶、命中 / 点错 / 漏点判定、最高连击、暂停冻结与恢复、手动结束、存档恢复校验（非法行 / 负计数）、dispose 与快照守卫，全通过。
- `npm run verify`（lint + 单测 + build + 路由冒烟）通过；PianoTiles 独立分包（JS ~18 kB / gzip ~5.4 kB，CSS ~6 kB）。
- `npm run audit:mobile -- --url http://localhost:5199/#/piano-tiles` 九档 0 违规。

### 3.32 数回（/slitherlink，2026-11-24 新增，第 25 款）

#### 3.32.1 架构

- 待人工填写：页面壳文件、引擎文件、主循环驱动方式、持久化键。可参考相邻已实现游戏小节的格式。

#### 3.32.2 玩法规则

- 待人工填写：目标 / 操作 / 判定线 / 失败条件 / 继续上次等。

#### 3.32.3 约束卡（如果有 PRD 约束卡）

- 待人工填写：PRD 里的每张约束卡对应实现落点。

#### 3.32.4 验证

- 待人工填写：引擎单测数量、verify 通过、audit:mobile 结果。

### 3.33 井字棋（/tic-tac-toe，2026-11-25 新增，第 25 款）

#### 3.33.1 架构

- 待人工填写：页面壳文件、引擎文件、主循环驱动方式、持久化键。可参考相邻已实现游戏小节的格式。

#### 3.33.2 玩法规则

- 待人工填写：目标 / 操作 / 判定线 / 失败条件 / 继续上次等。

#### 3.33.3 约束卡（如果有 PRD 约束卡）

- 待人工填写：PRD 里的每张约束卡对应实现落点。

#### 3.33.4 验证

- 待人工填写：引擎单测数量、verify 通过、audit:mobile 结果。

### 3.34 西蒙记忆（/simon-says，2026-11-26 新增，第 27 款）

#### 3.34.1 架构

- 页面壳 `pages/SimonSays.jsx / .css`：四色按钮盘（2×2，红/绿/蓝/黄）+ 六屏（start / playing / paused / over）+ 音效开关。
- 引擎 `game/SimonSaysEngine.js`：纯逻辑无定时器，序列由 `start()` 生成，回放时间轴由页面 rAF 每帧调 `tick(dt)` 推进（单帧上限 100ms 防跳帧）。
- 状态机：`idle → showing（回放）→ input（等待复现）→ showing …`；按错扣生命并重播；生命归零 `over`；`paused` 可插在任一玩家等待态之前。
- 持久化键：`game-simon-says-save-v1` / `game-simon-says-best-v1` / `game-simon-says-stats-v1` / `game-simon-says-settings-v1`。

#### 3.34.2 玩法规则

- 四色块依次高亮（配不同音高），玩家按相同顺序点击或按 1/2/3/4 复现；每通过一关序列 +1 位。
- 共 3 点生命，按错扣 1 点并从头重播本关序列；生命归零结束（结束屏展示到达关卡与新纪录标记）。
- 节奏加速：`speedFactor = max(0.45, 1 - (round-1)×0.05)`，每关单步时长缩短 5%，最低 45%。
- 存档恢复为 paused 态，恢复后从本关开头重播；「继续上次」卡片展示关卡与剩余生命。

#### 3.34.3 约束卡（PRD 三张约束卡落点）

1. **埋点统计关键行为**：`game-simon-says-stats-v1` 记录 plays / gamesOver / bestRound / totalRounds / wrongPresses；脏标记 + 1s 防抖 + `pagehide` 冲刷；结束时不重复结算。
2. **键盘可访问性与 aria**：四个 pad 为原生 button（`aria-label` 含颜色与快捷键、`aria-pressed` 表达高亮），键盘 1-4 与方向键映射同四块，Esc 暂停/恢复、R 重开；`aria-live="polite"` 播报「正在播放序列 / 还需复现 n 步 / 结束关卡」；`:focus-visible` 外描边。
3. **移动端触控与窄屏**：四宫格 `aspect-ratio: 1` + `width: min(88vw, 420px)`，`touch-action: manipulation` 消除点击延迟；320px 下字号 ≥0.75rem、无横向滚动、按钮热区 ≥44px（audit 九档 smallTargets 0）。

#### 3.34.4 验证

- 引擎单测 13 项全通过（`node --test src/game/SimonSaysEngine.test.js`）：开局序列/生命、tick 回放与高亮相位、正确复现进关、按错扣血重播、生命归零 over、非输入态忽略、speedFactor 下限、暂停冻结、dt 上限、存档快照恢复、坏档校验、序列长度上限。
- `npm run verify`：lint 0 error、全量单测通过、build 成功、页面冒烟 34/34（含 `/simon-says`）。
- `audit:mobile`：320–1024px 九档 0 违规（minFont 12、smallTargets 0、无横向溢出）。

### 3.35 泡泡龙（/bubble-shooter，2026-11-27 新增，第 28 款）

#### 3.35.1 架构

- 页面壳 `BubbleShooter.jsx` + `BubbleShooter.css`，引擎 `game/BubbleShooterEngine.js`（纯逻辑，无定时器）。
- 画布逻辑尺寸 16×26.6（8 列 × 2 单位直径），`devicePixelRatio` 上限 2；引擎快照写入 ref，单 rAF 循环驱动飞行积分与按需重绘，不逐帧 setState。
- 状态机 `idle → playing ⇄ paused → over`，另含 `error`（Canvas 2D 不可用）；恢复存档后为 paused，需手动继续。
- 持久化键：`game-bubble-shooter-save-v1` / `game-bubble-shooter-best-v1` / `game-bubble-shooter-stats-v1`。

#### 3.35.2 玩法规则

- 盘面为六边形蜂窝网格：偶数行 8 格、奇数行 7 格（右移半格），初始填充 5 行、随机 5 色，预分配 12 行保证落位总有空格。
- 拖动或 ←/→ 调整角度（±75°），松手 / 空格发射；气泡 26 单位/秒飞行，撞左右墙反弹，触顶或撞到已有气泡后吸附到最近合法空格（第 0 行或与已有气泡相邻）。
- 同色 BFS ≥3 消除（每个 +10 分），消除后失去顶行连通的气泡整组坠落（每个 +20 分）。
- 每发射 8 发顶部插入一行（偏移与首行相反）；任一气泡行号 ≥12 判负（overflow），清空全盘直接通关（cleared），盘面挤满（crowded）同样结束。
- 结束结算：最佳得分、累计埋点、对局 ≥120s 追加 `pomodoro-sessions-v1`（`game:'bubble-shooter'`、`win` 为是否清空全盘、`level` 为得分）。

#### 3.35.3 约束卡（PRD 三张约束卡落点）

1. **移动端触控与窄屏**：画布 `width: min(92vw, 420px)` + `aspect-ratio: 16 / 26.6`，`touch-action: none` 由 Pointer Events 统一瞄准/发射；按钮 ≥44px、最小字号 0.75rem；320px 无横向溢出。
2. **键盘可访问性与 aria**：画布 `role="img"` + `aria-label`（气泡数与得分），瞄准/发射/暂停/重开均为原生按钮；←/→ 每次 3°、空格/Enter 发射、Esc 暂停、R 重开；`aria-live="polite"` 播报消除/坠落/结束原因。
3. **频率控制与基线联动**：指针瞄准 40ms 节流、存档 800ms 防抖、埋点脏标记 + 1s 防抖 + `pagehide` 冲刷；同步 1.4 路由、3.1 卡片与统计条、3.5 registry、第 4 节三个存储键与番茄钟 `game` 取值。

#### 3.35.4 验证

- 引擎单测 14 项全通过（`node --test src/game/BubbleShooterEngine.test.js`）：开局盘面、瞄准夹紧、飞行落位、墙面反弹、触顶吸附、同色消除、悬空坠落、每 8 发下压、触底判负、暂停冻结、瞄准虚线边界、存档快照恢复、坏档校验、蜂窝几何。
- `npm run verify`：lint 0 error、全量单测 368 通过、build 成功、页面冒烟 35/35（含 `/bubble-shooter`）。
- `audit:mobile`：320–1024px 九档 0 违规（minFont 12、smallTargets 0、无横向溢出）。
- 交互冒烟：开始游戏 → 点击画布发射，气泡数 38→39、已发射 0→1，无 console 错误。

### 3.36 见缝插针（/pin-circle，2026-12-01 新增，第 29 款）

#### 3.36.1 架构

- 页面壳 `PinCircle.jsx` + `PinCircle.css`，引擎 `game/PinCircleEngine.js`（纯逻辑，无定时器）。
- 画布逻辑尺寸 20×22（圆盘圆心 (10, 9.2)、半径 6.3、针长 2.3），`devicePixelRatio` 上限 2；单 rAF 循环驱动圆盘旋转、飞针进度与逐帧重绘，不逐帧 setState。
- 状态机 `idle → playing ⇄ paused → over`，另含 `error`（Canvas 2D 不可用）；恢复存档后为 paused，需手动继续。
- 持久化键：`game-pin-circle-save-v1` / `game-pin-circle-best-v1` / `game-pin-circle-stats-v1`。

#### 3.36.2 玩法规则

- 圆盘按「方向 × 速度」匀速旋转：第 1 关 0.9 rad/s，每关 +0.35（上限 3.2），过关后旋转方向反转。
- 点击画布 / 空格 / 「插针」按钮从底部射针，飞行 180ms 后钉在圆盘正下方；落针与盘面任一针夹角 < 2π/28（≈12.86°）即碰撞判负；落位后有 120ms 输入冷却。
- 每关需插 `min(3 + 关卡 − 1, 7)` 根针：每根 +10 分，插满过关额外 +50+10×关卡分；针永久留在盘面，盘面达到 28 根上限时下一次落针直接判负。
- 结束结算：最佳得分、累计埋点、对局 ≥120s 追加 `pomodoro-sessions-v1`（`game:'pin-circle'`、`win:false`、`level:'第N关'`）。

#### 3.36.3 约束卡（PRD 三张约束卡落点）

1. **移动端触控与窄屏**：画布 `width: min(92vw, 420px)` + `aspect-ratio: 20 / 22`，`touch-action: manipulation`，点击画布即插针；按钮 ≥44px、最小字号 0.75rem；320px 无横向溢出。
2. **加载/空/错误三态**：路由懒加载显示「加载中…」；无存档不渲染恢复卡片、无最佳记录显示「暂无记录」；Canvas 2D 不可用显示错误态与返回首页入口。
3. **埋点与基线联动**：插针由飞行 180ms + 冷却 120ms 双重节流、存档 800ms 防抖、埋点脏标记 + 1s 防抖 + `pagehide` 冲刷；同步 1.4 路由、3.1 卡片与统计条、3.5 registry、第 4 节三个存储键与番茄钟 `game` 取值。

#### 3.36.4 验证

- 引擎单测 14 项全通过（`node --test src/game/PinCircleEngine.test.js`）：开局状态、旋转与单帧上限、飞针落位、重复射针拒绝、冷却、夹角碰撞、过关加分与目标递增、方向反转与加速、暂停冻结、坏档校验、存档恢复、角度工具、盘面上限判负。
- `npm run verify`：lint 0 error、全量单测 382 通过、build 成功、页面冒烟 36/36（含 `/pin-circle`）。
- `audit:mobile`：320–1024px 九档 0 违规（minFont 12、smallTargets 0、无横向溢出）。
- 交互冒烟：开始游戏 → 连续插针 3 次，得分 0→10→20→过关进入第 2 关（90 分），无 console 错误。

### 3.37 猜数字（/bulls-cows，2026-12-02 新增，第 30 款）

#### 3.37.1 架构

- 页面壳 `src/pages/BullsCows.jsx` + `BullsCows.css`，引擎 `src/game/BullsCowsEngine.js`；引擎纯逻辑零 DOM，页面 rAF 仅推进用时显示。
- 状态机 `idle → playing ⇄ paused → won/lost`；暂停冻结提交，`visibilitychange(hidden)` + `window blur` 双路去重自动暂停；`pagehide` 冲刷存档与埋点。
- 持久化键：`game-bulls-cows-save-v1` / `game-bulls-cows-best-v1` / `game-bulls-cows-stats-v1`。

#### 3.37.2 玩法规则

- 谜底为 4 位（简单/中等）或 5 位（困难）互不重复数字串，首位可为 0；简单 12 步、中等 10 步、困难 12 步。
- 每次提交返回 A（数字与位置全对）与 B（数字对但位置错）；A 等于位数即胜利，步数用尽未猜中判负。
- 非法输入（位数/非数字/重复）与历史重复猜测均被拒绝且不消耗步数；输入框支持 `inputMode="numeric"` 与 Enter 提交。
- 开始屏展示恢复卡片、分档最佳记录（步数更少优先、同步骤比用时）与累计统计；结束遮罩展示谜底、步数、用时与新纪录标记。
- 结束结算：最佳记录、累计埋点、对局 ≥120s 追加 `pomodoro-sessions-v1`（`game:'bulls-cows'`、`win` 为是否猜中、`level` 为难度标签），同局仅结算一次。

#### 3.37.3 约束卡（PRD 三张约束卡落点）

1. **移动端与键盘无障碍**：输入框 `inputMode="numeric"`、按钮 ≥44px、字号 ≥0.75rem、320px 无横向溢出；Enter 提交、Esc 暂停、输入框外 R 重开，`aria-live` 播报反馈与结束信息。
2. **localStorage 持久化**：存档 ≤4096 字符 + 24h TTL + 结束/重开/放弃即删 + 坏档校验；埋点脏标记 + 1s 防抖 + `pagehide` 落盘；读写失败静默降级。
3. **与基线联动**：同步 1.4 路由、3.1 卡片与统计条、3.5 registry、3.37 小节、第 4 节三个存储键与番茄钟 `game` 取值。

#### 3.37.4 验证

- 引擎单测 16 项全通过（`node --test src/game/BullsCowsEngine.test.js`）：A/B 反馈、谜底生成、输入校验、开局、提交、判胜/判负优先级、重复猜测、暂停、快照恢复、坏档校验。
- `npm run verify`：lint 0 error、全量单测 398 通过、build 成功、页面冒烟 37/37（含 `/bulls-cows`）。
- `audit:mobile`：320–1024px 九档 0 违规（minFont 12、smallTargets 0、无横向溢出）。
- 交互冒烟：开始游戏 → 输入 1234 提交，历史出现 `0A3B` 反馈，无页面报错。

### 3.38 棍子英雄（/stick-hero，2026-12-03 新增，第 31 款）

#### 3.38.1 架构

- 页面壳 `src/pages/StickHero.jsx` + `StickHero.css`，引擎 `src/game/StickHeroEngine.js`；引擎纯逻辑零 DOM，页面单 rAF 调用 `tick(dt)` 推进蓄力/旋转/行走/坠落并逐帧重绘 Canvas 2D。
- 状态机 `idle → playing ⇄ paused → over`；对局内阶段 `aim → stretch → rotate → walk →（成功回 aim / 失败 fall）→ over`；暂停冻结阶段，`visibilitychange(hidden)` + `window blur` 双路去重自动暂停；`pagehide` 冲刷存档与埋点。
- 持久化键：`game-stick-hero-save-v1` / `game-stick-hero-best-v1` / `game-stick-hero-stats-v1`。

#### 3.38.2 玩法规则

- 小人站在平台右缘，按住画布/蓄力按钮/空格/Enter 让木棍向上生长（三档生长速度 150/170/190 逻辑单位每秒，上限 320），松手后旋转 170ms 放平。
- 木棍尖端 `tip = 平台右缘 + 长度`；`tip` 落在下一块平台 `[x, x+width]` 内即通行，距平台中心 ≤10 记「完美」+2 分，否则 +1 分；太短或过长都会坠落并结束。
- 成功后小人走到新平台落脚点再进入下一回合；缺口区间随得分变宽、平台随之变窄（宽度下限 44、缺口上限保证下一块仍在画布内），三档基础区间与行走速度见 `SH.DIFFICULTIES`。
- 开始屏展示恢复卡片、分档最佳记录（更高分覆盖）与累计统计；结束遮罩展示太短/过长原因、得分、完美次数、用时与新纪录标记。
- 结束结算：最佳记录、累计埋点、对局 ≥120s 追加 `pomodoro-sessions-v1`（`game:'stick-hero'`、`win:false`、`level` 为「难度 · N 分」），同局仅结算一次。

#### 3.38.3 约束卡（PRD 三张约束卡落点）

1. **移动端与键盘无障碍**：画布 `aspect-ratio: 3/4` 百分比自适应、`touch-action: none` 防蓄力滚动、按钮 ≥44px、字号 ≥0.75rem、320px 无横向溢出；画布 `role="img"` + 动态 `aria-label`，按住空格/Enter 蓄力、松开搭棍，Esc 暂停、R 重开，`aria-live` 播报得分与完美次数。
2. **localStorage 持久化**：存档 ≤4096 字符 + 24h TTL + 仅 aim 阶段落盘 + 结束/重开/放弃即删 + 坏档校验；埋点脏标记 + 1s 防抖 + `pagehide` 落盘；读写失败静默降级。
3. **与基线联动**：同步 1.4 路由、3.1 卡片与统计条、3.5 registry、3.38 小节、第 4 节三个存储键与番茄钟 `game` 取值。

#### 3.38.4 验证

- 引擎单测 13 项全通过（`node --test src/game/StickHeroEngine.test.js`）：难度区间、开局、蓄力/松手、完美与普通计分、太短/过长判负、暂停冻结、阶段守卫、快照恢复、难度不符、坏档校验、平台生成区间。
- `npm run verify`：lint 0 error、全量单测 411 通过、build 成功、页面冒烟 38/38（含 `/stick-hero`）。
- `audit:mobile`：320–1024px 九档 0 违规（minFont 12、smallTargets 0、无横向溢出）。
- 交互冒烟：浏览器视口未就绪（环境限制），未完成实机交互验证；已通过静态检查确认开始屏、画布挂载与蓄力按钮文案切换逻辑。

### 3.39 接水果（/fruit-catch，2026-12-04 新增，第 32 款）

#### 3.39.1 架构

- 页面壳 `src/pages/FruitCatch.jsx` + `FruitCatch.css`，引擎 `src/game/FruitCatchEngine.js`；引擎纯逻辑零 DOM、无定时器，页面单 rAF 调用 `tick(dt, {left,right})` 推进键盘移动 + 下落物物理 + 生成 + 碰撞 + 漏接，并逐帧重绘 Canvas 2D。
- 状态机 `idle → playing ⇄ paused → over`；`visibilitychange(hidden)` + `window blur` 双路去重自动暂停；`pagehide` 冲刷存档与埋点；画布 `getContext` 失败时降级到错误屏。
- 双控输入：指针在画布上按下/拖动直接 `setBasketX(x)` 跟随（坐标按显示宽度映射到逻辑 360 宽并夹紧），键盘 `←/→` 或 `A/D` 由 rAF 读取按住状态匀速驱动，避免依赖系统按键重复；Esc 暂停、R 重开。
- 持久化键：`game-fruit-catch-save-v1` / `game-fruit-catch-best-v1` / `game-fruit-catch-stats-v1`。

#### 3.39.2 玩法规则

- 篮子固定在底部 `BASKET_Y`，左右移动接住从顶部下落的水果；普通水果 +10 分，金色水果 +50 分，每 3 连击额外 +5 分（`combo ≥ 3` HUD 高亮）。
- 接到炸弹扣 1 条命并清零连击；漏接水果只清零连击不扣命；生命为 0 结束。三档难度：简单（4 命 / 宽篮 / 慢）、普通（3 命 / 标准）、困难（3 命 / 窄篮 / 快），参数见 `FC.DIFFICULTIES`。
- 难度曲线随对局用时递增：落速上升（封顶 340 px/s）、生成间隔下降（下限 380 ms）、炸弹概率微增（封顶 0.32），同屏下落物上限 24 个防止性能与存档体积膨胀。
- 结束遮罩展示得分、最高连击、接住颗数、踩雷次数、用时与新纪录标记，并展示一条「一言寄语」——`fetch` 调 `v1.hitokoto.cn`（6s `AbortController` 超时），失败降级到本地寄语池。
- 结束结算：最佳记录、累计埋点、对局 ≥120s 追加 `pomodoro-sessions-v1`（`game:'fruit-catch'`、`win:false`、`level` 为「难度 · N 分」），同局仅结算一次。

#### 3.39.3 约束卡（PRD 约束卡落点）

1. **外部 API 调用与失败降级**：一言寄语走 `fetch` + `AbortController` 6s 超时 + try/catch，网络/解析/超时失败均回退本地 `FALLBACK_QUOTES` 随机一条，不阻塞结束遮罩渲染。
2. **localStorage 持久化**：存档快照 ≤4096 字符 + 24h TTL + 周期（每 4s）+ 暂停/结束/pagehide 落盘 + 结束/重开/放弃即删 + `validateFruitSave` 坏档校验；埋点脏标记 + 1s 防抖 + `pagehide` 落盘；读写失败静默降级。
3. **与基线联动**：同步 1.4 路由、3.1 卡片与统计条、registry 文档、3.39 小节、第 4 节三个存储键与番茄钟 `game` 取值（新增 `fruit-catch`）。

#### 3.39.4 验证

- 引擎单测 12 项全通过（`node --test src/game/FruitCatchEngine.test.js`）：难度曲线区间与单调性、开局重置、指针夹紧、键盘移动、接住水果计分/连击、炸弹扣命结束、漏接清零不扣命、暂停冻结、快照恢复、难度不符恢复、坏档校验、同屏物品上限。
- `npm run verify`：lint 0 error、全量单测通过、build 成功、页面冒烟 39/39（含 `/fruit-catch`），`FruitCatch` 独立分包 24.3 kB（gzip 8.26 kB）。
- `audit:mobile`：320–1024px 九档 0 违规（pageOverflowX 0、outside 0、smallTargets 0、minFont 12）。
- 交互冒烟：打开 `/fruit-catch` → 开始游戏 → 画布渲染底部篮子 → 键盘/指针水平移动篮子跟随 → 无控制台红色报错。

### 3.40 飞行躲避（/sky-dodge，2026-12-06 新增，第 34 款）

#### 3.40.1 架构

- 页面壳 `src/pages/SkyDodge.jsx` + `SkyDodge.css`，引擎 `src/game/SkyDodgeEngine.js`；引擎纯逻辑零 DOM、无定时器，页面单 rAF 调用 `tick(dt, {left,right})` 推进键盘移动 + 陨石/护盾下落 + 生成 + 碰撞判定 + 计分，并逐帧重绘 Canvas 2D（星空背景、陨石、护盾、飞船）。
- 状态机 `idle → playing ⇄ paused → over`；`visibilitychange(hidden)` + `window blur` 双路去重自动暂停；`pagehide` 冲刷存档与埋点；画布 `getContext` 失败时降级到错误屏。
- 双控输入：指针在画布上按下/拖动直接 `setShipX(x)` 跟随（坐标按显示宽度映射到逻辑 360 宽并夹紧），键盘 `←/→` 或 `A/D` 由 rAF 读取按住状态匀速驱动，避免依赖系统按键重复；Esc 暂停、R 重开。
- 持久化键：`game-sky-dodge-save-v1` / `game-sky-dodge-best-v1` / `game-sky-dodge-stats-v1`。

#### 3.40.2 玩法规则

- 飞船固定在底部 `SHIP_Y`，左右移动躲避从顶部随机位置落下的陨石；陨石半径 9~17 px，落速在难度基础值上随机波动。
- 青色护盾道具首次 6~10s 生成、之后每 8~13s 生成一个并缓慢下落；拾取 +1 层护盾（上限 2）并 +30 分。
- 撞击判定为「陨石圆 vs 飞船矩形」最近点距离；有护盾时消耗 1 层并进入 900ms 无敌帧（飞船闪烁、陨石穿身而过），无护盾时立即结束。三档难度参数见 `SD.DIFFICULTIES`（基础落速 / 生成间隔 / 飞船移速 / 每秒得分）。
- 生存计分：每秒按难度速率累计（简单 10 / 普通 14 / 困难 18），另加护盾拾取奖励；陨石落出底部计为「躲过」但不加分。
- 难度曲线随对局用时递增：落速上升（封顶 460 px/s）、生成间隔下降（下限 300 ms）；同屏陨石上限 22、护盾道具上限 4。
- 结束遮罩展示得分、存活时长、躲过陨石数、护盾拾取数与新纪录标记，并展示一条「一言寄语」——`fetch` 调 `v1.hitokoto.cn`（6s `AbortController` 超时），失败降级到本地寄语池。
- 结束结算：最佳记录、累计埋点、对局 ≥120s 追加 `pomodoro-sessions-v1`（`game:'sky-dodge'`、`win:false`、`level` 为「难度 · N 分」），同局仅结算一次。

#### 3.40.3 约束卡

1. **外部 API 调用与失败降级**：一言寄语走 `fetch` + `AbortController` 6s 超时 + try/catch，网络/解析/超时失败均回退本地 `FALLBACK_QUOTES` 随机一条，不阻塞结束遮罩渲染。
2. **localStorage 持久化**：存档快照 ≤4096 字符 + 24h TTL + 周期（每 4s）+ 暂停/结束/pagehide 落盘 + 结束/重开/放弃即删 + `validateSkySave` 坏档校验；埋点脏标记 + 1s 防抖 + `pagehide` 落盘；读写失败静默降级。
3. **与基线联动**：同步 1.4 路由、3.1 卡片与统计条、registry 文档、3.40 小节、第 4 节三个存储键与番茄钟 `game` 取值（新增 `sky-dodge`）。

#### 3.40.4 验证

- 引擎单测 14 项全通过（`node --test src/game/SkyDodgeEngine.test.js`）：难度曲线区间与单调性、开局重置、指针夹紧、键盘移动、生存计分与护盾加分、陨石躲过计数、无护盾撞击结束、护盾抵挡与无敌帧、护盾上限、暂停冻结、快照恢复、难度不符恢复、坏档校验、同屏陨石上限。
- `npm run verify`：lint 0 error、全量单测 437 项通过、build 成功、页面冒烟 40/40（含 `/sky-dodge`），`SkyDodge` 独立分包 25.39 kB（gzip 8.49 kB）。
- `audit:mobile`：320–1024px 九档 0 违规（pageOverflowX 0、outside 0、smallTargets 0、minFont 12）。
- 交互冒烟：`smoke:game --route /sky-dodge --track-color c47a3e` 7/7 通过（开始按钮、画布绘制、主循环持续变化、指针拖动飞船质心 0.20→0.80、无控制台报错）。

### 3.41 层叠塔（/stack-tower，2026-12-07 新增，第 35 款）

#### 3.41.1 架构

- 页面壳 `src/pages/StackTower.jsx` + `StackTower.css`，引擎 `src/game/StackTowerEngine.js`；引擎纯逻辑零 DOM、无定时器，页面单 rAF 调用 `tick(dt)` 推进摆动与用时，点击画布 / 空格调用 `drop()` 完成落层判定，并逐帧重绘 Canvas 2D（渐变背景、塔身、摆动方块）。
- 状态机 `idle → playing ⇄ paused → over`；`visibilitychange(hidden)` + `window blur` 双路去重自动暂停；`pagehide` 冲刷存档与埋点；画布 `getContext` 失败时降级到错误屏。
- 输入：画布 `pointerdown`（指针/触控）与空格 / Enter 均调用 `drop()`；Esc 暂停、R 重开；无方向键移动，落下即当前摆动位置。
- 持久化键：`game-stack-tower-save-v1` / `game-stack-tower-best-v1` / `game-stack-tower-stats-v1`。

#### 3.41.2 玩法规则

- 基座宽 120px 居中；摆动方块与下方方块同宽，在 `[0, W - width]` 内匀速往返、触边反向，速度随堆叠层数线性提升（封顶 420px/s），三档难度基础速度 / 每层加速见 `ST.DIFFICULTIES`。
- 落下时与下方方块求重叠区 `[max(x1,x2), min(x1+w1,x2+w2)]`：宽度即新层宽度，悬空部分裁切丢弃；重叠 ≤0.5px 判定完全错开，对局立即结束。
- 计分：每层 +1 分；左边界差 ≤2.5px 视为完美对齐，额外 +4 分并累计连击（非完美连击清零），HUD 展示层数、得分、完美次数与当前最佳。
- 塔身只保留最近 36 层用于绘制与存档，更早楼层折叠为屏幕下方塔底填充；塔顶固定绘制在画面 `TOP_Y`，镜头随层数自然跟随。
- 结束遮罩展示得分、层数、完美次数、最高连击与用时，并展示一条「一言寄语」——`fetch` 调 `v1.hitokoto.cn`（6s `AbortController` 超时），失败降级到本地寄语池。
- 结束结算：最佳记录、累计埋点、对局 ≥120s 追加 `pomodoro-sessions-v1`（`game:'stack-tower'`、`win:false`、`level` 为「难度 · N 层」），同局仅结算一次。

#### 3.41.3 约束卡

1. **与基线联动修正**：同步文档头款数、1.1 模块数与名称、1.3 目录树、1.4 路由表、3.1 卡片数与统计条、registry 文档、3.41 小节、第 4 节三个存储键与番茄钟 `game` 枚举。
2. **移动端兼容**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4`、`touch-action: manipulation`；按钮 ≥44px、最小字号 0.75rem；320px 无横向溢出，HUD 窄屏改 3 列。
3. **埋点统计**：`game-stack-tower-stats-v1` 记录 `{plays, gamesOver, bestScore, blocksPlaced, perfects, maxHeight, updatedAt}`，脏标记 + 1s 防抖 + `pagehide` 落盘，读写失败静默降级。
4. **localStorage 持久化**：存档快照 ≤4096 字符 + 24h TTL + 周期（每 4s）+ 暂停/结束/pagehide 落盘 + 结束/重开/放弃即删 + `validateStackSave` 坏档校验。

#### 3.41.4 验证

- 引擎单测 12 项全通过（`node --test src/game/StackTowerEngine.test.js`）：速度曲线封顶、开局重置、摆动边界反向、完美对齐加分、部分重叠裁切、完全错开结束、连击与加速、暂停冻结、快照恢复、难度不符恢复、坏档校验、塔身折叠层数。
- `npm run verify`：lint 0 error、全量单测 449 项通过、build 成功、页面冒烟 41/41（含 `/stack-tower`），`StackTower` 独立分包 20.72 kB（gzip 7.16 kB）。
- `audit:mobile`：320–1024px 九档 0 违规（pageOverflowX 0、outside 0、smallTargets 0、minFont 12）。
- 交互冒烟：`smoke:game --route /stack-tower --no-track` 5/5 通过（开始按钮、画布绘制、主循环持续变化、无控制台报错；本作受控物在塔顶摆动，不适用底部跟踪色）。

### 3.42 气球射击（/balloon-pop，2026-12-08 新增，第 36 款）

#### 3.42.1 架构

- 页面壳 `src/pages/BalloonPop.jsx` + `BalloonPop.css`，引擎 `src/game/BalloonPopEngine.js`；引擎纯逻辑零 DOM、无定时器，页面单 rAF 调用 `tick(dt)` 推进倒计时 / 气球上升 / 生成 / 连击衰减，指针点击或空格调用 `shoot(x, y)` 做命中判定，并逐帧重绘 Canvas 2D（天空背景、气球、准星）。
- 状态机 `idle → playing ⇄ paused → over`；`visibilitychange(hidden)` + `window blur` 双路去重自动暂停；`pagehide` 冲刷存档与埋点；画布 `getContext` 失败时降级到错误屏。
- 输入：画布 `pointermove` 更新准星、`pointerdown` 射击；键盘方向键 / WASD 由 rAF 匀速移动准星（不依赖按键重复），空格 / Enter 射击；Esc 暂停、R 重开。
- 持久化键：`game-balloon-pop-save-v1` / `game-balloon-pop-best-v1` / `game-balloon-pop-stats-v1`。

#### 3.42.2 玩法规则

- 三档难度限时 150 / 120 / 90 秒，气球从底部随机位置升起并左右漂移，生成间隔随时间收窄（下限 260ms）、上升速度随时间提升（封顶 170px/s），同屏上限 24 个。
- 命中判定为「气球圆 vs 准星圆」距离 ≤ 半径和，取最近目标；普通气球 10 分，金色气球 30 分并 +2s（不超过难度限时），炸弹气球扣 15 分（最低 0）并清零连击。
- 连击：命中 +1，按当前连击数给额外加分（封顶 +10）；2.5s 无命中自动清零；空枪不得分不扣分。
- 倒计时归零结束对局，结束遮罩展示得分 / 命中 / 金色 / 炸弹 / 最高连击，并展示一条「一言寄语」——`fetch` 调 `v1.hitokoto.cn`（6s `AbortController` 超时），失败降级到本地寄语池。
- 结束结算：分档最佳、累计埋点、对局 ≥120s 追加 `pomodoro-sessions-v1`（`game:'balloon-pop'`、`win:true`、`level` 为「难度 · N 分」），同局仅结算一次。

#### 3.42.3 约束卡

1. **键盘可访问性与 aria**：准星可由方向键 / WASD 移动、空格 / Enter 射击；画布 `role="img"` + 动态 `aria-label`；`aria-live="polite"` 播报得分、连击、剩余时间与结束信息；焦点环 `:focus-visible`。
2. **切后台/失焦行为**：`visibilitychange(hidden)` 与 `window blur` 双路去重自动暂停，倒计时与气球位置冻结；回前台需手动继续，不跳帧。
3. **外部 API 与失败降级**：一言寄语 `fetch` + 6s `AbortController` + try/catch，网络 / 解析 / 超时失败均回退本地语录，不阻塞结束遮罩。
4. **localStorage 持久化**：存档快照 ≤4096 字符 + 24h TTL + 每 4s 周期 + 暂停/结束/pagehide 落盘 + 结束/重开/放弃即删 + `validateBalloonSave` 坏档校验；埋点脏标记 + 1s 防抖 + pagehide；读写失败静默降级。

#### 3.42.4 验证

- 引擎单测 15 项全通过（`node --test src/game/BalloonPopEngine.test.js`）：生成曲线、开局重置、气球生成与上升、普通命中计分、连击加成、金色加分加时与封顶、炸弹扣分清连击、空枪、连击衰减、倒计时结束、暂停冻结、飘出顶部移除、快照恢复、难度不符恢复、坏档校验。
- `npm run verify`：lint 0 error、全量单测 464 项通过、build 成功、页面冒烟 42/42（含 `/balloon-pop`；首次运行因 `/piano-tiles` 外部时间 API CORS 抖动失败，重跑通过），`BalloonPop` 独立分包 24.67 kB（gzip 8.51 kB）。
- `audit:mobile`：320–1024px 九档 0 违规（pageOverflowX 0、outside 0、smallTargets 0、minFont 12）。
- 交互冒烟：`smoke:game --route /balloon-pop --no-track` 5/5 通过（开始按钮、画布绘制、主循环持续变化、无控制台报错；准星由指针控制，不适用底部跟踪色）。

### 3.43 Flappy 小鸟（/flappy-bird，2026-12-09 新增，第 37 款）

#### 3.43.1 架构

- 页面壳 `src/pages/FlappyBird.jsx` + `FlappyBird.css`，引擎 `src/game/FlappyBirdEngine.js`；引擎纯逻辑零 DOM、无定时器，页面单 rAF 调用 `tick(dt)` 推进重力 / 管道移动 / 生成 / 碰撞 / 计分，点击画布或空格调用 `flap()` 扇翅，并逐帧重绘 Canvas 2D（天空、云朵、管道、地面、小鸟）。
- 状态机 `idle → playing ⇄ paused → over`；`visibilitychange(hidden)` + `window blur` 双路去重自动暂停；`pagehide` 冲刷存档与埋点；画布 `getContext` 失败时降级到错误屏。
- 输入：画布 `pointerdown` 与空格 / Enter 均调用 `flap()`；Esc 暂停、R 重开；无方向键移动，扇翅即改变 vy。
- 持久化键：`game-flappy-bird-save-v1` / `game-flappy-bird-best-v1` / `game-flappy-bird-stats-v1`。

#### 3.43.2 玩法规则

- 小鸟固定在 `BIRD_X=80`，受重力下落（`vy += gravity * dt`，终端速度 600px/s），点击扇翅立即将 vy 设为向上（负值）。
- 管道从右边缘生成，向左匀速移动，上下管道之间有间隙；间隙位置随机，宽度由难度决定（简单 150px / 普通 130px / 困难 110px）。
- 碰撞判定为「小鸟圆 vs 上下管道矩形」最近点距离；撞到管道或触地立即结束；触顶不结束（y 夹紧到 BIRD_R）。
- 管道右边缘越过小鸟 x 坐标时 +1 分（scored 标记防重复），HUD 同步显示。
- 结束遮罩展示得分、通过管道数、用时与新纪录标记，并展示一条「一言寄语」——`fetch` 调 `v1.hitokoto.cn`（6s `AbortController` 超时），失败降级到本地寄语池。
- 结束结算：分档最佳、累计埋点、对局 ≥120s 追加 `pomodoro-sessions-v1`（`game:'flappy-bird'`、`win:false`、`level` 为「难度 · N 分」），同局仅结算一次。

#### 3.43.3 约束卡

1. **与基线联动修正**：同步文档头款数、1.1 模块数与名称、1.3 目录树、1.4 路由表、3.1 卡片数与统计条、registry 文档、3.43 小节、第 4 节三个存储键与番茄钟 `game` 枚举。
2. **移动端兼容**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4`、`touch-action: manipulation`；按钮 ≥44px、最小字号 0.75rem；320px 无横向溢出，HUD 窄屏改 2 列。
3. **localStorage 持久化**：存档快照 ≤4096 字符 + 24h TTL + 每 4s 周期 + 暂停/结束/pagehide 落盘 + 结束/重开/放弃即删 + `validateFlappySave` 坏档校验；埋点脏标记 + 1s 防抖 + pagehide；读写失败静默降级。

#### 3.43.4 验证

- 引擎单测 14 项全通过（`node --test src/game/FlappyBirdEngine.test.js`）：开局重置、重力下落、扇翅反向、管道生成与移动、通过计分、上/下管道碰撞、触地结束、触顶夹紧、暂停冻结、快照恢复、难度不符恢复、坏档校验、出界移除。
- `npm run verify`：lint 0 error、全量单测 478 项通过、build 成功、页面冒烟 43/43（含 `/flappy-bird`），`FlappyBird` 独立分包 20.28 kB（gzip 7.16 kB）。
- `audit:mobile`：320–1024px 九档 0 违规（pageOverflowX 0、outside 0、smallTargets 0、minFont 12）。
- 交互冒烟：`smoke:game --route /flappy-bird --no-track` 5/5 通过（开始按钮、画布绘制、主循环持续变化、无控制台报错；小鸟受重力驱动，不适用底部跟踪色）。

### 3.44 节奏大师（/rhythm-tap，2026-12-10 新增，第 38 款）

#### 3.44.1 架构

- 页面壳 `src/pages/RhythmTap.jsx` + `RhythmTap.css`，引擎 `src/game/RhythmTapEngine.js`；引擎纯逻辑零 DOM、无定时器，曲谱按难度确定性生成（`buildChart`），音符屏幕位置由 `yFor(note, elapsed, speed)` 计算；页面单 rAF 调用 `tick(dt)` 推进时间 / 自动 Miss / 曲终判定，键盘、画布分区点击与 4 个触控按钮调用 `tap(lane)`。
- 状态机 `idle → playing ⇄ paused → over`；`visibilitychange(hidden)` + `window blur` 双路去重自动暂停；`pagehide` 冲刷存档与埋点；画布 `getContext` 失败时降级到错误屏。
- 输入：D F J K 与 ← ↓ ↑ → 对应 4 轨；画布按 x 分区映射轨道点击；底部 4 个 ≥56px 触控按钮原生 `button` 可 Tab 聚焦；Esc 暂停、R 重开。
- 持久化键：`game-rhythm-tap-save-v1` / `game-rhythm-tap-best-v1` / `game-rhythm-tap-stats-v1`。

#### 3.44.2 玩法规则

- 三档难度 BPM 90 / 110 / 130，拍数 180 / 220 / 260，曲长均约 120s；每拍一个音符，轨道由固定 16 拍循环模式决定，首音留 1.2s 前奏。
- 判定按 `|elapsed - hitTime|`：Perfect ≤ 18/15/12ms（+300 分），Good ≤ 45/38/32ms（+150 分），越过 Good 窗口自动 Miss（0 分）；该轨无音符或按下过早记空打，只中断连击、不计入 Miss。
- 连击命中 +1、Miss / 空打清零；准确率 = `(Perfect×100 + Good×60) / 已判定数`，无判定时为 100%。
- 曲终（最后音符 hitTime + 1.5s）结算，结束遮罩展示得分、准确率、Perfect/Good/Miss、最高连击与用时，并展示一条「一言寄语」——`fetch` 调 `v1.hitokoto.cn`（6s `AbortController` 超时），失败降级到本地寄语池。
- 结束结算：分档最佳（记录准确率）、累计埋点、对局 ≥120s 追加 `pomodoro-sessions-v1`（`game:'rhythm-tap'`、`win:true`、`level` 为「难度 · N 分」），同局仅结算一次。

#### 3.44.3 约束卡

1. **键盘与触控双输入**：D F J K / 方向键、画布分区点击、4 个原生按钮三路等价；按钮 ≥44px，指尖操作不遮挡判定线。
2. **移动端兼容**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4`、`touch-action: manipulation`；按钮 ≥44px、最小字号 0.75rem；320px 无横向溢出，HUD 窄屏改 3 列。
3. **外部 API 与失败降级**：一言寄语 `fetch` + 6s `AbortController` + try/catch，网络 / 解析 / 超时失败均回退本地语录，不阻塞结束遮罩。
4. **localStorage 持久化**：存档仅保存计数与 elapsed（≤4096 字符），恢复时重建曲谱并过滤已越过窗口的音符；24h TTL + 每 4s 周期 + 暂停/结束/pagehide 落盘 + 结束/重开/放弃即删 + `validateRhythmSave` 校验计数与分数上限；埋点脏标记 + 1s 防抖。

#### 3.44.4 验证

- 引擎单测 16 项全通过（`node --test src/game/RhythmTapEngine.test.js`）：曲谱数量与时序单调、开局重置、时间推进、Perfect/Good 判定、过早与空打、自动 Miss、连击统计、准确率、曲终结束、暂停冻结、快照重建、难度不符恢复、坏档校验、音符位置公式。
- `npm run verify`：lint 0 error、全量单测 494 项通过、build 成功、页面冒烟 44/44（含 `/rhythm-tap`），`RhythmTap` 独立分包 23.51 kB（gzip 7.97 kB）+ CSS 5.60 kB（gzip 1.50 kB）。
- `audit:mobile`：320–1024px 九档 0 违规（pageOverflowX 0、outside 0、smallTargets 0、minFont 12）。
- 交互冒烟：`smoke:game --route /rhythm-tap --no-track` 5/5 通过（开始按钮、画布绘制、主循环持续变化、无控制台报错；四轨按键为 DOM 按钮，不适用底部跟踪色）。

### 3.45 投篮（/basketball-shot，2026-12-10 新增，第 39 款）

#### 3.45.1 架构

- 页面壳 `src/pages/BasketballShot.jsx` + `BasketballShot.css`，引擎 `src/game/BasketballShotEngine.js`；引擎纯逻辑零 DOM、无定时器，篮筐正弦移动 / 球的重力抛物 / 筐沿碰撞 / 命中判定由页面单 rAF 调 `tick(dt)` 驱动；画布拖拽松手或键盘 `shootAim()` 发射，并逐帧重绘 Canvas 2D（球场、篮板与篮筐、球、抛物瞄准虚线）。
- 状态机 `idle → playing ⇄ paused → over`；`visibilitychange(hidden)` + `window blur` 双路去重自动暂停；`pagehide` 冲刷存档与埋点；画布 `getContext` 失败时降级到错误屏。
- 输入：画布 `pointerdown` 开始拖拽、窗口 `pointermove / pointerup` 计算向量并按 `3 倍` 映射出手速度（<16px 视为取消）；键盘 ← → 调角度、↑ ↓ 调力度、空格 / Enter 发射；Esc 暂停、R 重开。
- 持久化键：`game-basketball-shot-save-v1` / `game-basketball-shot-best-v1` / `game-basketball-shot-stats-v1`。

#### 3.45.2 玩法规则

- 球从 (180, 410) 出发，出手速度幅值封顶 1000px/s；飞行中每帧 `vy += 900 * dt`，篮筐以 `sin` 相位左右移动（简单 / 普通 / 困难角速度 0.6 / 1.0 / 1.4）。
- 命中判定：球心自上而下穿过筐线（`prevY <= 150 < y`）且 `|x - hoopX| <= 28` 记命中；球与左右筐沿（半径 4）圆形碰撞时按法线反弹（恢复系数 0.55），仍可能落进筐内。
- 计分：基础 2 分 + `min(连中, 3)` 加成（第 1 球 2 分、第 2 球 3 分、第 3 球 4 分、第 4 球起 5 分）；打铁出界记 miss 并清零连中。
- 球出界（y > 530 或 x 超出 ±50）后自动回到起点，倒计时继续；每球只结算一次（`resolved` 标记）。
- 结束遮罩展示得分、命中 / 出手、命中率、最高连中与用时，并展示一条「一言寄语」——`fetch` 调 `v1.hitokoto.cn`（6s `AbortController` 超时），失败降级到本地寄语池。
- 结束结算：分档最佳、累计埋点、对局 ≥120s 追加 `pomodoro-sessions-v1`（`game:'basketball-shot'`、`win:true`、`level` 为「难度 · N 分」），同局仅结算一次。

#### 3.45.3 约束卡

1. **与基线联动修正**：同步文档头款数、1.1 模块数与名称、1.3 目录树、1.4 路由表、3.1 卡片数与统计条、registry 文档、3.45 小节、第 4 节三个存储键与番茄钟 `game` 枚举。
2. **移动端兼容**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4`、`touch-action: none` 防止拖拽滚动页面；按钮 ≥44px、最小字号 0.75rem；320px 无横向溢出，HUD 窄屏改 3 列。
3. **localStorage 持久化**：存档快照 ≤4096 字符 + 24h TTL + 每 4s 周期 + 暂停/结束/pagehide 落盘 + 结束/重开/放弃即删 + `validateBasketballSave` 校验计数关系与球 / 瞄准几何；埋点脏标记 + 1s 防抖；读写失败静默降级。
4. **频率控制**：球与篮筐由引擎按 dt 推进，不随帧率波动；`pointermove` 只写 ref，由 rAF 统一重绘；出手速度幅值封顶防止一甩飞天。

#### 3.45.4 验证

- 引擎单测 15 项全通过（`node --test src/game/BasketballShotEngine.test.js`）：开局重置、篮筐移动、发射与重力、命中判分、连中加成封顶、筐沿反弹、出界 miss 与回位、速度封顶、瞄准夹紧、按瞄准发射、倒计时结束、暂停冻结、快照恢复、难度不符恢复、坏档校验。
- `npm run verify`：lint 0 error、全量单测 509 项通过、build 成功、页面冒烟 45/45（含 `/basketball-shot`），`BasketballShot` 独立分包 24.70 kB（gzip 8.35 kB）+ CSS 5.04 kB（gzip 1.39 kB）。
- `audit:mobile`：320–1024px 九档 0 违规（pageOverflowX 0、outside 0、smallTargets 0、minFont 12）。
- 交互冒烟：`smoke:game --route /basketball-shot --no-track` 5/5 通过（开始按钮、画布绘制、主循环持续变化、无控制台报错；受控物为拖拽抛物线，不适用底部跟踪色）。

### 3.46 跑酷（/endless-runner，2026-12-11 新增，第 40 款）

#### 3.46.1 架构

- 页面壳 `src/pages/EndlessRunner.jsx` + `EndlessRunner.css`，引擎 `src/game/EndlessRunnerEngine.js`；引擎纯逻辑零 DOM、无定时器，速度曲线 / 距离 / 角色重力 / 障碍生成与碰撞由页面单 rAF 调 `tick(dt)` 驱动，点击画布或空格调用 `jump()`，并逐帧重绘 Canvas 2D（远景山丘、地面、角色、尖刺与飞鸟）。
- 状态机 `idle → playing ⇄ paused → over`；`visibilitychange(hidden)` + `window blur` 双路去重自动暂停；`pagehide` 冲刷存档与埋点；画布 `getContext` 失败时降级到错误屏。
- 输入：空格 / Enter / ↑ 与画布 `pointerdown` 均触发跳跃（空中可二段跳）；Esc 暂停、R 重开。
- 持久化键：`game-endless-runner-save-v1` / `game-endless-runner-best-v1` / `game-endless-runner-stats-v1`。

#### 3.46.2 玩法规则

- 角色固定在 `PLAYER_X=80`，自动向右奔跑；速度 `min(520, 初速 + 用时 × 加速度)`（简单 160+4t / 普通 180+6t / 困难 210+8t）。
- 跳跃：地面起跳 `vy=-600~-640`，重力 1700~1900；空中可再跳一次（力度 ×0.92），落地清零跳跃次数，第三次无效。
- 障碍两类：地面尖刺（宽 20~30、高 24~40）需跳过；低空飞鸟（宽 30、高 22，底部距地 70~90）站着可过、跳起会撞；生成间隔随时间收窄且有下限（0.85 / 0.72 / 0.62s），同屏上限 8。
- 计分：得分 = `floor(距离 / 10)`；障碍右边缘越过角色左界记「越过」+1，每障碍只计一次；AABB 相交即结束。
- 结束遮罩展示得分、距离、越过障碍数、最高速度与用时，并展示一条「一言寄语」——`fetch` 调 `v1.hitokoto.cn`（6s `AbortController` 超时），失败降级到本地寄语池。
- 结束结算：分档最佳、累计埋点、对局 ≥120s 追加 `pomodoro-sessions-v1`（`game:'endless-runner'`、`win:false`、`level` 为「难度 · N 分」），同局仅结算一次。
- 回退能力：实时跑酷不做逐帧撤销；「重开 (R)」回本档开局、「返回菜单」回开始屏，作为误触后的稳定回退入口。

#### 3.46.3 约束卡

1. **与基线联动修正**：同步文档头款数、1.1 模块数与名称、1.3 目录树、1.4 路由表、3.1 卡片数与统计条、registry 文档、3.46 小节、第 4 节三个存储键与番茄钟 `game` 枚举。
2. **移动端兼容**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4`、`touch-action: manipulation`；按钮 ≥44px、最小字号 0.75rem；320px 无横向溢出，HUD 窄屏改 3 列。
3. **localStorage 持久化**：存档快照 ≤4096 字符 + 24h TTL + 每 4s 周期 + 暂停/结束/pagehide 落盘 + 结束/重开/放弃即删 + `validateRunnerSave` 校验距离 / 速度 / 角色位置与障碍几何；埋点脏标记 + 1s 防抖；读写失败静默降级。
4. **频率控制**：角色、障碍与速度由引擎按 dt 推进，不随帧率波动；跳跃为离散事件无需节流；存档 4s 周期；埋点脏标记 + 1s 防抖 + pagehide 冲刷。

#### 3.46.4 验证

- 引擎单测 15 项全通过（`node --test src/game/EndlessRunnerEngine.test.js`）：速度曲线封顶、开局重置、距离计分、跳跃落地重置、二段跳上限、暂停冻结、障碍生成移动、尖刺碰撞结束、飞鸟站立不撞 / 跳起会撞、越过计数去重、速度上限、碰撞矩形、快照恢复、难度不符恢复、坏档校验。
- `npm run verify`：lint 0 error（本次新增文件无新告警）、全量单测 524 项通过、build 成功、页面冒烟 46/46（含 `/endless-runner`），`EndlessRunner` 独立分包 22.88 kB（gzip 7.87 kB）+ CSS 4.99 kB（gzip 1.36 kB）。
- `audit:mobile`：320–1024px 九档 0 违规（pageOverflowX 0、outside 0、smallTargets 0、minFont 12）。
- 交互冒烟：`smoke:game --route /endless-runner --no-track` 5/5 通过（开始按钮、画布绘制、主循环持续变化、无控制台报错；角色自动奔跑，不适用底部跟踪色）。

### 3.47 弹球打靶（/pinball-target，2026-12-12 新增，第 41 款）

#### 3.47.1 架构

- 页面壳 `src/pages/PinballTarget.jsx` + `PinballTarget.css`，引擎 `src/game/PinballTargetEngine.js`；引擎纯逻辑零 DOM、无定时器，弹球飞行 / 四壁与挡板反弹 / 靶块碰撞 / 掉球与过关由页面单 rAF 调 `tick(dt)` 驱动，点击画布或空格调 `launch()`，并逐帧重绘 Canvas 2D（边框、彩色靶块、弹球、挡板、吸附呼吸光圈）。
- 状态机 `idle → playing ⇄ paused → over`；`visibilitychange(hidden)` + `window blur` 双路去重自动暂停；`pagehide` 冲刷存档与埋点；画布 `getContext` 失败时降级到错误屏。
- 输入：画布 `pointermove / pointerdown` 把 x 映射到挡板中心（`setPaddleX` 夹紧）；键盘 ← → / A D 在 rAF 内按 420px/s 移动挡板，空格 / Enter 发射；Esc 暂停、R 重开。
- 持久化键：`game-pinball-target-save-v1` / `game-pinball-target-best-v1` / `game-pinball-target-stats-v1`。

#### 3.47.2 玩法规则

- 弹球吸附挡板时随挡板移动；发射后以 ±25° 向上飞出，速度由难度决定（简单 280 / 普通 300 / 困难 330）。
- 挡板反弹：击球点偏移映射到 ±60° 反弹角，水平分量最低 40px/s 防垂直死循环；左右墙与顶墙按法线反弹并夹紧。
- 靶块 6 列，行数随关卡递增（基础 3 行，上限 5 行）；击碎按 `10 + (行数-1-行号) × 5` 计分，越靠上越高；每帧最多碎一块，按最小穿透轴反弹。
- 清空靶块进入下一关：球速 +25（封顶 700）、额外 +50 分、靶块重建、球重新吸附。
- 球落底扣 1 命并重新吸附；命数归零结束；倒计时归零同样结束。
- 结束遮罩展示得分、关卡、击碎靶块数与用时，并展示一条「一言寄语」——`fetch` 调 `v1.hitokoto.cn`（6s `AbortController` 超时），失败降级到本地寄语池。
- 结束结算：分档最佳、累计埋点、对局 ≥120s 追加 `pomodoro-sessions-v1`（`game:'pinball-target'`、`win:true`、`level` 为「难度 · 第 N 关 · M 分」），同局仅结算一次。
- 回退能力：实时物理反弹不做逐帧撤销；提供「暂停后继续（保留全部进度）」「重开 (R) 回本档开局」「返回菜单回开始屏」三级回退入口。

#### 3.47.3 约束卡

1. **移动端兼容**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4`、`touch-action: none` 防止拖挡板时页面滚动；按钮 ≥44px、最小字号 0.75rem；320px 无横向溢出，HUD 窄屏改 3 列。
2. **外部 API 与失败降级**：一言寄语 `fetch` + 6s `AbortController` + try/catch，网络 / 解析 / 超时失败均回退本地语录，不阻塞结束遮罩。
3. **localStorage 持久化**：存档快照 ≤4096 字符 + 24h TTL + 每 4s 周期 + 暂停/结束/pagehide 落盘 + 结束/重开/放弃即删 + `validatePinballSave` 校验计数关系与球 / 挡板 / 靶块几何；埋点脏标记 + 1s 防抖；读写失败静默降级。
4. **与基线联动修正**：同步文档头款数、1.1 模块数与名称、1.3 目录树、1.4 路由表、3.1 卡片数与统计条、registry 文档、3.47 小节、第 4 节三个存储键与番茄钟 `game` 枚举。

#### 3.47.4 验证

- 引擎单测 15 项全通过（`node --test src/game/PinballTargetEngine.test.js`）：靶块几何推导、开局重置、发射与重复发射、三面墙反弹、挡板偏角反弹与水平下限、击碎计分、清空过关、掉球扣命与命数归零、倒计时结束、暂停冻结、挡板夹紧与吸附跟随、快照恢复、难度不符恢复、坏档校验。
- `npm run verify`：lint 0 error（本次新增文件无新告警）、全量单测 539 项通过、build 成功、页面冒烟 47/47（含 `/pinball-target`），`PinballTarget` 独立分包 24.86 kB（gzip 8.51 kB）+ CSS 5.03 kB（gzip 1.38 kB）。
- `audit:mobile`：320–1024px 九档 0 违规（pageOverflowX 0、outside 0、smallTargets 0、minFont 12）。
- 交互冒烟：`smoke:game --route /pinball-target --no-track` 5/5 通过（开始按钮、画布绘制、主循环持续变化、无控制台报错；弹球吸附时有呼吸光圈，挡板为水平受控物未做色值跟踪）。

### 3.48 躲避球（/dodgeball，2026-12-13 新增，第 42 款）

#### 3.48.1 架构

- 页面壳 `src/pages/Dodgeball.jsx` + `Dodgeball.css`，引擎 `src/game/DodgeballEngine.js`；引擎纯逻辑、无定时器，状态机 `idle → playing ⇄ paused → over`。
- 主循环：页面单 rAF 驱动 `engine.tick(dt)` 推进敌方球生成 / 飞行 / 碰撞 / 过关 / 倒计时，并逐帧重绘画布；非 playing 屏停止 rAF，恢复时 `lastTs` 归零避免跳帧。
- 输入：画布 `pointerdown` / `pointermove` + window 级 `pointermove` 把指针 x 映射为玩家中心并夹紧在 `[半径+4, W-半径-4]`；`pointerdown` 同时尝试发射反击球；键盘 ← → / A D 按 380px/s 移动、空格 / Enter 反击、Esc 暂停、R 重开。
- 持久化键：`game-dodgeball-save-v1`（进度）、`game-dodgeball-best-v1`（分档最佳）、`game-dodgeball-stats-v1`（累计埋点）。
- 自动暂停：`visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，回前台需手动继续。
- 一言寄语：结束时拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池，不阻塞结算。

#### 3.48.2 玩法规则

- 目标：限时内左右走位躲避顶部斜飞来球，冷却就绪时发射反击球击碎来球得分，逐波过关冲击高分。
- 判定：敌方球触碰左右墙按法线反弹、飞出底部移除（成功躲避不扣分）；反击球与敌方球圆形相交则双方移除、+15 分；玩家与敌方球相交扣 1 命并进入 0.8s 无敌（无敌期间不重复扣命，玩家透明度脉动保持可见）。
- 关卡：每关生成 `8 + (关卡-1)×2` 个球，生成间隔 `max(0.35, 难度间隔 - (关卡-1)×0.06)`；本波生成完毕且场上无敌方球 → 过关，关卡 +1、球速 +30、+50 分。
- 失败：命数归零或倒计时结束结算。
- 难度：简单（球速 180 / 间隔 1.15 / 限时 150 / 3 命）、普通（220 / 0.95 / 120 / 3 命）、困难（270 / 0.7 / 90 / 3 命）。
- 计分：击碎来球 +15、过关 +50；分档记录最佳（score / level / date），仅更高分覆盖。
- 回退：实时物理不支持逐帧撤销，提供「暂停后继续（保留全部进度）」「重开 (R) 回本档开局」「返回菜单回开始屏」三级回退入口。

#### 3.48.3 约束卡

- 移动端优先：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；普通按钮 ≥40px、遮罩按钮 ≥44px、最小字号 0.75rem；画布 `touch-action: none` 防止拖动滚动；320px 视口 HUD 转 3 列、无横向溢出。
- 三态设计：路由懒加载兜底「加载中…」；无存档 / 无最佳记录为空态；Canvas 2D 不可用与坏档为错误态并静默降级。
- 频率控制：球与玩家按 dt 推进不随帧率波动（单帧上限 100ms）；指针只写目标位置由 rAF 统一重绘；反击冷却 0.5s 由引擎计时；存档 4s 周期 + 暂停 / 结束 / pagehide 落盘；埋点脏标记 + 1s 防抖 + pagehide 冲刷。
- 与基线联动：1.4 路由 `/dodgeball`、3.1 首页卡与统计条（`ENTRIES.length` 驱动）、3.5 registry 登记、3.48 小节、第 4 节 3 个存储键、番茄钟 `game` 取值补充 `dodgeball`。

#### 3.48.4 验证

- 引擎单测：`node --test src/game/DodgeballEngine.test.js`，17/17 通过（覆盖几何推导、start 重置、波次生成与底部移除、左右墙反弹、反击发射与冷却、反击球飞出顶部、反击击中得分、玩家扣命与无敌、命数归零结束、过关递增、倒计时结束去重、暂停冻结、边界夹紧、非 playing 无效、快照恢复、难度不符拒绝、坏档校验）。
- `npm run verify`：全量单测 556/556、页面冒烟 48/48（含 `/dodgeball`）、Dodgeball 独立分包（gzip ≈8.6kB，不混入主页包）、lint 0 error。
- `npm run audit:mobile -- --url http://localhost:5199/#/dodgeball`：九档 0 违规（触控目标 / 字号 / 对比度 / 横向溢出等）。
- 交互冒烟：`smoke:game --route /dodgeball --start-text 开始游戏 --track-color 38bdf8`，7/7 通过（开始按钮、画布绘制、主循环持续变化、指针拖动质心 0.20 → 0.80 跟随、无 console.error）。

### 3.49 射箭（/archery，2026-12-14 新增，第 43 款）

#### 3.49.1 架构

- 页面壳 `src/pages/Archery.jsx` + `Archery.css`，引擎 `src/game/ArcheryEngine.js`；引擎纯逻辑、无定时器，状态机 `idle → playing ⇄ paused → over`。
- 主循环：页面单 rAF 驱动 `engine.tick(dt)` 做箭矢积分（`vx += wind × WIND_ACCEL × dt`）、跨越靶心 y 平面求交点与偏心距、环数判定、冷却与倒计时，并逐帧重绘画布；非 playing 屏停止 rAF，恢复时 `lastTs` 归零避免跳帧。
- 输入：画布 `pointerdown` 先定位准星再射箭；window 级 `pointermove` 把指针坐标映射为准星并夹紧在 `[10, W-10] × [40, ORIGIN_Y-40]`；键盘 ← → ↑ ↓ / WASD 按 220px/s 微调准星、空格 / Enter 射箭、Esc 暂停、R 重开。
- 持久化键：`game-archery-save-v1`（进度）、`game-archery-best-v1`（分档最佳）、`game-archery-stats-v1`（累计埋点）。
- 自动暂停：`visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，回前台需手动继续。
- 一言寄语：结束时拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池，不阻塞结算。

#### 3.49.2 玩法规则

- 目标：限时内在底部弓位瞄准上方随机游走的靶面，读出风向补偿后射箭，按落点环数计分。
- 判定：箭矢从 `(180, 430)` 沿准星方向以 360px/s 直线飞出，每帧受 `wind × 170px/s²` 横向加速；跨越靶心 y 平面时线性插值求 x，`dist = |x - target.x|` 按环带阈值计 10（≤0.18R）/ 8（≤0.38R）/ 6（≤0.6R）/ 4（≤0.8R）/ 2（≤R）分；飞出左右边界或穿过顶部判失手 0 分。
- 连击：连续命中累加连击，每满 3 次额外 +5，一旦失手立即断连。
- 靶点重定位：每箭结算后在 `x ∈ [60, W-60]`、`y ∈ [90, 200]` 内随机重定位，避免固定点位刷分；靶半径由难度决定（48 / 42 / 36）。
- 风向：每次发射时 `wind = (rng×2-1) × windMax`（简单 ±0.5 / 普通 ±0.8 / 困难 ±1.0），HUD 以「←← 强风 / ← 微风 / 无风 / 微风 → / 强风 →→」指示。
- 失败：倒计时归零结算（限时 150s / 120s / 90s）。
- 回退：实时飞行不支持逐帧撤销，提供「暂停后继续（保留全部进度）」「重开 (R) 回本档开局」「返回菜单回开始屏」三级回退入口。

#### 3.49.3 约束卡

- 移动端优先：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；普通按钮 ≥40px、遮罩按钮 ≥44px、最小字号 0.75rem；画布 `touch-action: none` 防拖动滚动；320px 视口 HUD 转 3 列、无横向溢出。
- 三态设计：路由懒加载兜底「加载中…」；无存档 / 无最佳记录为空态；Canvas 2D 不可用与坏档为错误态并静默降级。
- 频率控制：箭矢与倒计时按 dt 推进不随帧率波动（单帧上限 100ms）；指针只写准星坐标由 rAF 统一重绘；射箭冷却 0.45s 由引擎计时；存档 4s 周期 + 暂停 / 结束 / pagehide 落盘；埋点脏标记 + 1s 防抖 + pagehide 冲刷。
- 与基线联动：1.4 路由 `/archery`、3.1 首页卡与统计条（`ENTRIES.length` 驱动）、3.5 registry 登记、3.49 小节、第 4 节 3 个存储键、番茄钟 `game` 取值补充 `archery`。

#### 3.49.4 验证

- 引擎单测：`node --test src/game/ArcheryEngine.test.js`，16/16 通过（覆盖环带阈值、start 重置、无风命中 10 环、飞行中禁射与冷却闸门、风力偏移致失手、飞出边界判失手、连续三次命中 +5 奖励、失手断连、靶点重定位、暂停冻结、准星夹紧、非 playing 无效、倒计时结束去重、快照恢复、难度不符拒绝、坏档校验）。
- `npm run verify`：全量单测 572/572、页面冒烟 49/49（含 `/archery`）、Archery 独立分包（gzip ≈8.8kB，不混入主页包）、lint 0 error。
- `npm run audit:mobile -- --url http://localhost:5199/#/archery`：九档 0 违规（横向溢出 / 越界 / 字号 / 触控热区全通过）。
- 交互冒烟：`smoke:game --route /archery --start-text 开始游戏 --track-color f97316 --track-band 0.55,0.65`，7/7 通过（开始按钮、画布绘制、主循环持续变化、准星质心 0.20 → 0.80 跟随、无 console.error）。

### 3.50 冰壶（/ice-curl，2026-12-15 新增，第 44 款）

#### 3.50.1 架构

- 页面壳 `src/pages/IceCurl.jsx` + `IceCurl.css`，引擎 `src/game/IceCurlEngine.js`；引擎纯逻辑、无定时器，状态机 `idle → playing ⇄ paused → over`，playing 内阶段为 `aim → sliding → aim / roundEnd`。
- 主循环：页面单 rAF 驱动 `engine.tick(dt)`，内部以 ≤1/120s 子步完成摩擦减速、随机弧线、边墙反弹、壶石两两碰撞、停稳判定与回合等待，并逐帧重绘画布；非 playing 屏停止 rAF，恢复时 `lastTs` 归零避免跳帧。
- 输入：画布 `pointerdown` 开始拖动，window 级 `pointermove` 把指针映射为瞄准点，`pointerup / pointercancel` 松开投壶；键盘 ← → ↑ ↓ / WASD 按 220px/s 微调、空格 / Enter 投壶、Esc 暂停、R 重开。
- 持久化键：`game-ice-curl-save-v1`（进度）、`game-ice-curl-best-v1`（分档最佳）、`game-ice-curl-stats-v1`（累计埋点）。
- 自动暂停：`visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，回前台需手动继续。
- 一言寄语：结束时拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池，不阻塞结算。

#### 3.50.2 玩法规则

- 目标：从 `(180,420)` 向 `(180,110)` 附近的营垒投壶，利用力度与碰撞让本回合更多壶石靠近圆心，多回合累计总分。
- 瞄准与力度：瞄准点夹紧在 `[24,W-24] × [55,ORIGIN_Y-35]`；拖动距离归一为 0~1 力度，初速度 `20 + 216 × power`，方向为发射点指向瞄准点；滑行和回合结算期间禁止改瞄准或重复投壶。
- 冰面物理：每子步速度模长减去 `friction × dt`，低于 5px/s 归零；投壶时横向弧线为 `(rng×2-1) × curl`。简单为 3 回合 × 4 壶、摩擦 100、无弧线；普通为 4 回合 × 3 壶、摩擦 90、弧线 ±8；困难为 5 回合 × 3 壶、摩擦 78、弧线 ±16。
- 碰撞与出界：壶石按等质量圆碰撞做位置分离与法向冲量（恢复系数 0.88）；左右边墙反弹并衰减（恢复系数 0.72）；越过顶部或底部出界线即移除，不参与回合计分。
- 计分：每回合全部壶石投完且停稳后，所有留场壶按圆心距 ≤10 / 26 / 48 / 70 / 95 分别计 5 / 4 / 3 / 2 / 1 分，超出 0 分；非最后回合展示 1.6s 后清场进入下一回合，最后回合直接结束。
- 结算：结束展示总分、各回合得分、中心壶数与最佳回合；对局 ≥120s 追加 `pomodoro-sessions-v1`，同局仅一条。
- 回退：实时物理不支持逐帧撤销，提供「暂停后继续（保留全部进度）」「重开 (R) 回本档开局」「返回菜单回开始屏」三级回退入口。

#### 3.50.3 约束卡

- 移动端优先：容器 `max-width:520px`、画布 `aspect-ratio:3/4` 百分比自适应；普通按钮 ≥40px、遮罩按钮 ≥44px、最小字号 0.75rem；画布 `touch-action:none` 防拖动滚动；320px 视口 HUD 转 3 列、无横向溢出。
- 三态设计：路由懒加载兜底「加载中…」；无存档 / 无最佳记录为空态；Canvas 2D 不可用与坏档为错误态并静默降级。
- 频率控制：物理按 dt 与 ≤1/120s 子步推进（单帧上限 100ms），不随帧率变化；指针只写瞄准坐标由 rAF 统一重绘；存档 4s 周期 + 暂停 / 结束 / pagehide 落盘；埋点脏标记 + 1s 防抖 + pagehide 冲刷。
- 与基线联动：1.4 路由 `/ice-curl`、3.1 首页卡与统计条（`ENTRIES.length` 驱动）、3.5 registry 登记、3.50 小节、第 4 节 3 个存储键、番茄钟 `game` 取值补充 `ice-curl`。

#### 3.50.4 验证

- 引擎单测：`node --test src/game/IceCurlEngine.test.js`，17/17 通过（覆盖五环带阈值、start 重置、力度映射、无弧线中心落点、滑行中禁投、瞄准点夹紧、随机弧线、壶石碰撞、边墙反弹、回合计分与清场、完整对局结束去重、暂停冻结、非 playing 无效、滑行与回合等待快照恢复、难度不符拒绝、坏档校验）。
- `npm run verify`：全量单测 589/589、页面冒烟 50/50（含 `/ice-curl`）、IceCurl 独立分包（gzip ≈9.5kB，不混入主页包）、lint 0 error。
- `npm run audit:mobile -- --url http://localhost:5199/#/ice-curl`：九档 0 违规（横向溢出 / 越界 / 字号 / 触控热区全通过）。
- 交互冒烟：`smoke:game --route /ice-curl --start-text 开始游戏 --track-color f59e0b --track-band 0.55,0.65`，7/7 通过（开始按钮、画布绘制、主循环持续变化、瞄准标记质心 0.20 → 0.80 跟随、无 console.error）。

### 3.51 拼图（/jigsaw-puzzle，2026-12-16 新增，第 45 款）

#### 3.51.1 架构

- 页面壳 `src/pages/JigsawPuzzle.jsx` + `JigsawPuzzle.css`，引擎 `src/game/JigsawPuzzleEngine.js`；引擎纯逻辑、无定时器，状态机 `idle → playing ⇄ paused → over`。
- 渲染：**DOM 网格（非 Canvas）**——`role="grid"` 容器 + 一组 `button[role="gridcell"]`，每格用 `background-image: url(dataURL)` 加百分比 `background-position` 做碎片裁剪；roving tabindex 保证键盘可访问（方向键移动焦点、Enter/Space 选中）。
- 主循环：页面单 rAF 仅在 playing 时驱动 `engine.tick(dt)` 推进用时（不触发重绘，DOM 由 React state 驱动，仅交换时 setState）；非 playing 屏停止 rAF，恢复时 `lastTs` 归零避免跳帧。
- 图片无外部依赖：`drawTheme(ctx, theme)` 在离屏 Canvas 程序化绘制 3 张主题图（`sunset` / `forest` / `ocean`），`buildImageDataUrl` 导出 dataURL，开局与切换主题时由 `useMemo([theme])` 重建。
- 输入双路：点选两块交换（`engine.select`）；HTML5 拖拽一块到另一格（`onDragStart/onDragOver/onDrop`，以 `document.elementFromPoint` 兜底定位目标格）；键盘方向键移动焦点、Enter/Space 选中、Esc 暂停、R 重开。
- 持久化键：`game-jigsaw-puzzle-save-v1`（进度）、`game-jigsaw-puzzle-best-v1`（分档最佳）、`game-jigsaw-puzzle-stats-v1`（累计埋点）。
- 自动暂停：`visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，回前台需手动继续。
- 一言寄语：结束时拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池，不阻塞结算。

#### 3.51.2 玩法规则

- 目标：图片被切成 `size×size` 碎片，Fisher-Yates 打乱后通过两两交换还原（每格碎片 id === 其位置索引即 `isSolved` 为真）；可解性由「交换生成对称群」天然保证，开局极小概率已解则强制交换前两块。
- 操作：点选两块或拖拽一块到另一块即交换，每次合法交换 `moves + 1`；任意排列均可还原，无失败态（仅限时模式超时判负，计 0 分）。
- 难度：easy 3×3 底分 800 / normal 4×4 底分 1200 / hard 5×5 底分 1800；得分 `max(100, base - moves×12 - floor(elapsed)×3)`。
- 主题与预览：`sunset` / `forest` / `ocean` 三张内置程序化图，开始屏可选缩略图；对局中可切换「预览原图 / 隐藏原图」查看完整参考图，不影响进度。
- 结算：还原后展示得分、步数、用时、分档最佳与一言寄语；对局 ≥120s 追加一条 `pomodoro-sessions-v1`（`game='jigsaw-puzzle'`），同局仅一条。
- 回退：实时交换不支持逐帧撤销，提供「暂停后继续（保留全部进度）」「重开 (R) 回本档开局」「返回菜单回开始屏」三级回退入口。

#### 3.51.3 约束卡

- 移动端优先：容器 `max-width:560px`、网格 `min(92vw, 520px)` 正方形自适应；普通按钮 ≥40px、遮罩按钮 ≥44px、最小字号 0.75rem；320px 视口 HUD 转 3 列、无横向溢出（audit:mobile 九档 0 违规实证）。
- 三态设计：路由懒加载兜底「加载中…」；无存档 / 无最佳记录为空态；`toDataURL` 失败与坏档为错误态并静默降级（返回空串 / 空记录，不崩）。
- 频率控制：rAF 只推进时间不重绘（交换才 setState），不随帧率变化；存档 2s 周期 + 暂停 / 结束 / pagehide 落盘；埋点脏标记 + 1s 防抖 + pagehide 冲刷；图片 dataURL 由 `useMemo([theme])` 缓存，避免每帧重建。
- 与基线联动：1.4 路由 `/jigsaw-puzzle`、3.1 首页卡与统计条（`ENTRIES.length` 驱动）、3.5 registry 登记、3.51 小节、第 4 节 3 个存储键、番茄钟 `game` 取值补充 `jigsaw-puzzle`。

#### 3.51.4 验证

- 引擎单测：`node --test src/game/JigsawPuzzleEngine.test.js`，13/13 通过（覆盖可解性判定、打乱后非已解、点选交换与步数累加、拖拽交换、得分公式、暂停冻结计时、限时超时判负、快照恢复、难度不符拒绝、坏档 `validateJigsawSave` 校验、非法 select 边界等）。
- `npm run verify`：全量单测 602/602、页面冒烟 51/51（含 `/jigsaw-puzzle`）、JigsawPuzzle 独立分包（gzip ≈7.79kB，不混入主页包）、lint 0 error 且无新增 warning（移除了未使用的 `clamp`，`imgUrl` / `hasSave` 由 effect 改为 `useMemo` / 惰性初始化）。
- `npm run audit:mobile -- --url http://localhost:5199/#/jigsaw-puzzle`：九档（320/360/375/414/480/600/768/820/1024）0 违规（横向溢出 / 越界 / 字号 / 触控热区全通过）。
- 交互走查：本页为纯 DOM 实现，`smoke:game` 的 canvas 挂载检查不适用，改用真实浏览器走查 4/4 PASS——开始游戏出现 4×4 网格 + 步数/用时 HUD；点选两块交换且步数 +1；「预览原图 / 隐藏原图」切换正常且对局状态不丢；全程无控制台报错。

### 3.52 冲浪（/surfing，2026-12-17 新增，第 46 款）

#### 3.52.1 架构

- 页面壳 `src/pages/Surfing.jsx` + `Surfing.css`，引擎 `src/game/SurfEngine.js`；引擎纯逻辑、无定时器，状态机 `idle → playing ⇄ paused → over`。
- 主循环：页面单 rAF 驱动 `engine.tick(dt)`，内部以 ≤1/120s 子步推进「里程累加 → 障碍下移 → 按里程生成礁石/浪门 → 碰撞与穿门判定 → 剩余时间扣减」，并逐帧重绘浪道；非 playing 屏停止 rAF，恢复时 `lastTs` 归零避免跳帧。
- 输入双路：指针 `pointerdown / pointermove`（window 级）即时把冲浪者定位到指针对应的逻辑 x 并夹紧浪道；键盘 ← → / A D 通过 `engine.steer(dir)` 按 330px/s 连续移动，松开归零。
- 持久化键：`game-surfing-save-v1`（进度）、`game-surfing-best-v1`（分档最佳）、`game-surfing-stats-v1`（累计埋点）。
- 自动暂停：`visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，回前台需手动继续。
- 一言寄语：结束时拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池，不阻塞结算。

#### 3.52.2 玩法规则

- 目标：浪道自上而下滚动（逻辑尺寸 360×540，冲浪者固定在 y=452），横向走位躲开礁石、从开口穿过浪门，限时结束或生命耗尽即结算。
- 障碍生成：礁石每 `rockGap` 里程一颗（圆半径 20）、浪门每 `gateGap` 里程一道（两侧浮标半径 10）；同一纵向窗口内若礁石会与浪门开口重叠则推迟生成，避免出现无法通过的路线。
- 穿门判定：浪门中线越过冲浪者所在 y 时结算一次——落在开口内（|dx| ≤ half-4）判穿门成功，连击 +1（上限 9）、得分 `60 × 连击`、加速层 +10（上限 120）；开口外判错过，连击清零但不扣血；撞到浮标等同撞礁石。
- 碰撞：礁石按圆形检测，命中后生命 -1、连击清零、加速层 -24、进入 1.4s（困难 1.2s）无敌帧；无敌帧内只闪烁不重复扣血。
- 难度：简单 60s / 3 命 / 礁石间隔 320px / 浪门 820px；普通 75s / 3 命 / 280px / 720px；困难 90s / 2 命 / 240px / 640px，基础速度 150 / 185 / 220 且随时间线性提速。
- 计分：穿门得分 + `floor(里程/40)` 的距离分；限时耗尽额外奖励 `剩余生命 × 120`；生命归零（reason='wrecked'）不再追加奖励。
- 结算：展示得分、穿门数、最高连击、撞礁石次数、里程与用时；对局 ≥120s 追加 `pomodoro-sessions-v1`（`game='surfing'`，`win` 取限时完成），同局仅一条。
- 回退：实时位移不支持逐帧撤销，提供「暂停后继续（保留全部进度）」「重开 (R) 回本档开局」「返回菜单回开始屏」三级回退入口。

#### 3.52.3 约束卡

- 移动端优先：容器 `max-width:520px`、浪道 `max-width:360px` + `aspect-ratio:2/3` 百分比自适应；普通按钮 ≥40px、遮罩按钮 ≥44px、最小字号 0.75rem；浪道 `touch-action:none` 防页面滚动；320px 视口 HUD 转 3 列、无横向溢出（audit:mobile 九档 0 违规实证）。
- 三态设计：路由懒加载兜底「加载中…」；无存档 / 无最佳记录为空态；Canvas 2D 不可用与坏档为错误态并静默降级。
- 频率控制：物理按 dt 与 ≤1/120s 子步推进（单帧上限 100ms），不随帧率变化；指针仅在事件回调中写入位置，由 rAF 统一推进；存档 2s 周期 + 暂停 / 结束 / pagehide 落盘；埋点脏标记 + 1s 防抖 + pagehide 冲刷。
- 与基线联动：1.4 路由 `/surfing`、3.1 首页卡与统计条（`ENTRIES.length` 驱动）、3.5 registry 登记、3.52 小节、第 4 节 3 个存储键、番茄钟 `game` 取值补充 `surfing`。

#### 3.52.4 验证

- 引擎单测：`node --test src/game/SurfEngine.test.js`，16/16 通过（覆盖初始态、start 重置、tick 推进与 100ms 单帧上限、指针夹紧边界、键盘连续转向、礁石碰撞扣血/清连击/降加速、无敌帧去重、穿门加分与连击加成、门外通过判错过、生命归零结束去重、限时结束生命奖励、暂停冻结、快照恢复、难度不符拒绝、坏档校验）。
- `npm run verify`：全量单测 618/618、页面冒烟 52/52（含 `/surfing`）、Surfing 独立分包（gzip ≈9.16kB，不混入主页包）、lint 0 error 且无新增 warning（移除了与 `steer()` 方法重名的 `get steer()`）。
- `npm run audit:mobile -- --url http://localhost:5199/#/surfing`：九档（320/360/375/414/480/600/768/820/1024）0 违规（横向溢出 / 越界 / 字号 / 触控热区全通过）。
- 交互冒烟：`smoke:game --route /surfing --start-text 开始游戏 --track-color f97316 --track-band 0.78,0.90`，7/7 通过（开始按钮、画布绘制、主循环持续变化、冲浪板质心 0.20 → 0.80 跟随、无 console.error）。

### 3.53 叠杯子（/cup-stack，2026-12-19 新增，第 47 款）

#### 3.53.1 架构

- 页面壳 `src/pages/CupStack.jsx` + `CupStack.css`，引擎 `src/game/CupStackEngine.js`；引擎纯逻辑、无定时器，状态机 `idle → playing ⇄ paused → over`。
- 主循环：页面单 rAF 驱动 `engine.tick(dt)`，推进节奏指针往返（到两端反射折返，不越界）、冷却倒计时与剩余时间，并逐帧重绘杯塔与节奏条；非 playing 屏停止 rAF，恢复时 `lastTs` 归零避免跳帧。
- 输入：画布 `pointerdown` 与「叠杯」按钮均调用 `engine.tap()`；键盘空格 / Enter 叠杯、Esc 暂停 / 继续、R 重开；`tap()` 自带 0.35s 冷却，冷却期内点击直接忽略。
- 持久化键：`game-cup-stack-save-v1`（进度）、`game-cup-stack-best-v1`（分档最佳）、`game-cup-stack-stats-v1`（累计埋点）。
- 自动暂停：`visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，回前台需手动继续。
- 一言寄语：结束时拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池，不阻塞结算。

#### 3.53.2 玩法规则

- 目标：节奏指针在横向节奏条上来回扫动，玩家在指针进入随机目标区的瞬间叠杯；每叠满 10 只杯子完成一层 4-3-2-1 金字塔，限时结束时按累计得分结算。
- 命中判定：`|cursor - zoneCenter| <= zoneHalf` 判命中（简单 0.14 / 普通 0.11 / 困难 0.085），落在中心 35% 内为完美；否则判失误。
- 计分：命中得 `100 + 20 × (连击 - 1)`，完美额外 +60（完美数 +1），连击上限 9；每次命中后随机刷新目标区，且与指针当前位置至少相距 0.08。
- 叠层：杯数达到 10 即完成一层——层数 +1、额外 +200 分、剩余时间 +5s（不超过难度上限）、指针速度 ×1.08（上限 2.2 倍）、杯塔重置并刷新目标区。
- 失误：连击清零、失误数 +1、剩余时间 -1.5s（不低于 0），目标区保持不变便于重新对准；时间扣至 0 立即结束。
- 难度：简单 70s / 指针 0.55 周期每秒 / 目标区半宽 0.14；普通 60s / 0.72 / 0.11；困难 50s / 0.90 / 0.085。
- 结算：展示得分、完成层数、完美次数、最高连击、失误数与用时；对局 ≥120s 才写番茄钟（本作限时 ≤70s，实际不触发），逻辑仍沿用统一实现。
- 回退：节奏判定不支持逐次撤销，提供「暂停后继续（保留全部进度）」「重开 (R) 回本档开局」「返回菜单回开始屏」三级回退入口。

#### 3.53.3 约束卡

- 移动端优先：容器 `max-width:520px`、画布 `max-width:380px` + `aspect-ratio:3/4` 百分比自适应；普通按钮 ≥40px、遮罩按钮 ≥44px、最小字号 0.75rem；画布 `touch-action:manipulation` 保证点击即时响应；320px 视口 HUD 转 3 列、无横向溢出（audit:mobile 九档 0 违规实证）。
- 三态设计：路由懒加载兜底「加载中…」；无存档 / 无最佳记录为空态；Canvas 2D 不可用与坏档为错误态并静默降级。
- 频率控制：指针按 dt 推进（单帧上限 100ms），不随帧率变化；判定只在 tap 事件中发生并由 0.35s 冷却限流；存档 2s 周期 + 暂停 / 结束 / pagehide 落盘；埋点脏标记 + 1s 防抖 + pagehide 冲刷。
- 与基线联动：1.4 路由 `/cup-stack`、3.1 首页卡与统计条（`ENTRIES.length` 驱动）、3.5 registry 登记、3.53 小节、第 4 节 3 个存储键、番茄钟 `game` 取值补充 `cup-stack`。

#### 3.53.4 验证

- 引擎单测：`node --test src/game/CupStackEngine.test.js`，17/17 通过（覆盖初始态、start 重置、指针推进与两端折返、冷却限流、命中/完美/连击加成、失误扣时与连击清零、叠满一层奖励与加速、时间耗尽结束去重、失误扣时归零立即结束、暂停冻结、快照恢复、难度不符拒绝、坏档校验、金字塔行号分配）。
- `npm run verify`：全量单测 635/635、页面冒烟 53/53（含 `/cup-stack`）、CupStack 独立分包（gzip ≈8.01kB，不混入主页包）、lint 0 error 且无新增 warning（移除了未使用的 `clamp`）。
- `npm run audit:mobile -- --url http://localhost:5199/#/cup-stack`：九档（320/360/375/414/480/600/768/820/1024）0 违规（横向溢出 / 越界 / 字号 / 触控热区全通过）。
- 交互冒烟：`smoke:game --route /cup-stack --start-text 开始游戏 --no-track`，5/5 通过（开始按钮、画布绘制、主循环持续变化、无 console.error）；另用 headless Chrome 直连验证点击判定生效——首击播报「空杯 · 连击中断 · 扣 1.5s」，连点 28 次后 HUD 变为「得分 680 · 本层 6/10」，暂停遮罩与继续均正常。

### 3.54 攀岩（/rock-climbing，2026-12-21 新增，第 48 款）

#### 3.54.1 架构

- 页面壳 `src/pages/RockClimbing.jsx` + `RockClimbing.css`，引擎 `src/game/RockClimbEngine.js`；引擎纯逻辑、无定时器，状态机 `idle → playing ⇄ paused → over`。
- 渲染：**DOM 网格（非 Canvas）**——`role="grid"` + 每行 `role="row"` + `button[role="gridcell"]`，稳固抓手/松动石块/空缺三态着色；roving tabindex 只在玩家格为 0，岩壁容器 `max-height:52vh` 纵向滚动并用 `scrollIntoView({block:'nearest'})` 自动跟随玩家。
- 主循环：页面单 rAF 仅推进限时（`engine.tick(dt)`），移动是离散事件，网格只在 `climb / loose / undo` 时通过 `setBoard` 重新渲染；非 playing 屏停止 rAF。
- 输入：点击可落脚格（`rc-stepable`）、四个方向按钮、键盘 ↑/W 直上、← →/A D 斜上、Z 撤销、Esc 暂停、R 重开。
- 关卡生成：每行随机 2~3 个抓手（按难度混入松动石块），生成后用 BFS 校验「从起点逐行上升且列差 ≤1」可达顶行；20 次重试失败则退化为固定列保底图，保证一定可解。
- 持久化键：`game-rock-climbing-save-v1`（进度）、`game-rock-climbing-best-v1`（分档最佳）、`game-rock-climbing-stats-v1`（累计埋点）。
- 自动暂停：`visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，回前台需手动继续。
- 一言寄语：结束时拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池，不阻塞结算。

#### 3.54.2 玩法规则

- 目标：从底行起点向上换手，每次只能移动到**下一行、列差 ≤1** 的格子；限时内到达顶行即登顶通关，否则按到达过的最高层结算。
- 三态格子：稳固抓手（可落脚）、松动石块（踩中即脱落：生命 -1、时间 -2s、该格变空缺、**不移动**）、空缺（落空：生命 -1、时间 -2s、不移动）；列越界同样按落空处理。
- 撤销：每局有限次数（简单/普通 3 次、困难 2 次），回退到上一格但不回退最高高度与已扣生命，避免刷高度；不返还已消耗时间。
- 难度：简单 70s / 8 行 / 3 命 / 松动占比 15%；普通 60s / 9 行 / 3 命 / 22%；困难 50s / 10 行 / 2 命 / 30%。
- 计分：实时分数 = 最高高度 × 100；结算追加 `剩余时间(整秒) × 10` 与登顶奖励 +500；生命归零（reason='fell'）或超时（reason='timeup'）按当前值结算。
- 结算：展示得分、最高高度、攀升次数、滑坠次数、撤销次数与用时；对局 ≥120s 才写番茄钟（本作限时 ≤70s，实际不触发），逻辑沿用统一实现。
- 回退：除「撤销上一步」外，另提供「暂停后继续」「重开 (R)」「返回菜单」三级回退入口。

#### 3.54.3 约束卡

- 移动端优先：容器 `max-width:520px`、岩壁 5 列等分、格子 `aspect-ratio:1` 且 `min-height:44px`；普通按钮 ≥40px、遮罩按钮 ≥44px、最小字号 0.75rem；320px 视口 HUD 转 3 列、无横向溢出（audit:mobile 九档 0 违规实证）。
- 三态设计：路由懒加载兜底「加载中…」；无存档 / 无最佳记录为空态；岩壁生成异常与坏档为错误态并静默降级。
- 频率控制：计时按 dt 推进（单帧上限 100ms）；移动为离散事件无连发；网格重渲染只在 `climb/loose/undo` 时发生，避免逐帧 setState；存档 2s 周期 + 暂停 / 结束 / pagehide 落盘；埋点脏标记 + 1s 防抖 + pagehide 冲刷。
- 与基线联动：1.4 路由 `/rock-climbing`、3.1 首页卡与统计条（`ENTRIES.length` 驱动）、3.5 registry 登记、3.54 小节、第 4 节 3 个存储键、番茄钟 `game` 取值补充 `rock-climbing`。

#### 3.54.4 验证

- 引擎单测：`node --test src/game/RockClimbEngine.test.js`，18/18 通过（覆盖初始态、start 生成可解图、20 组随机种子可解性、tick 推进与单帧上限、攀升/越界/空缺/松动四类落点判定、生命归零结束去重、撤销（余量、最高高度不回退）、登顶奖励、超时结算、暂停冻结、快照恢复、难度不符拒绝、坏档校验、BFS 可达性与起点统计）。
- `npm run verify`：全量单测 653/653、页面冒烟 54/54（含 `/rock-climbing`）、RockClimbing 独立分包（gzip ≈8.12kB，不混入主页包）、lint 0 error 且无新增 warning（消除了 4 条「渲染期访问 ref」告警，改为 `setBoard` 同步渲染态）。
- `npm run audit:mobile -- --url http://localhost:5199/#/rock-climbing`：九档（320/360/375/414/480/600/768/820/1024）0 违规（横向溢出 / 越界 / 字号 / 触控热区全通过）。
- 交互验证：本页为纯 DOM 实现，`smoke:game` 的 canvas 挂载断言不适用，改用 headless Chrome 直连走查——开始游戏后渲染 45 个格子（9 行 × 5 列）、连续点击可落脚格把高度从 0 攀升到 6、点击撤销后撤销余量 3→2 且高度保持 6、暂停与继续正常、无 console 报错。

### 3.55 滑板（/skateboard，2026-12-22 新增，第 49 款）

#### 3.55.1 架构

- 页面壳 `src/pages/Skateboard.jsx` + `Skateboard.css`，引擎 `src/game/SkateEngine.js`；引擎纯逻辑、无定时器，状态机 `idle → playing ⇄ paused → over`。
- 主循环：页面单 rAF 驱动 `engine.tick(dt)`，内部以 ≤1/120s 子步推进「重力与跳跃 → 横移与地面滚动 → 按距离生成物件 → 碰撞/沟壑判定 → 剩余时间扣减」，并逐帧重绘滑道；非 playing 屏停止 rAF，恢复时 `lastTs` 归零避免跳帧。
- 输入：← → / A D 通过 `engine.setMove(dir)` 连续横移；指针 `pointermove` 直接定位（`setPlayerX`）；空格按住 `chargeStart`、松开 `chargeRelease` 起跳；↑ / 翻板按钮 `spin()`；Esc 暂停、R 重开。
- 持久化键：`game-skateboard-save-v1`（进度）、`game-skateboard-best-v1`（分档最佳）、`game-skateboard-stats-v1`（累计埋点）。
- 自动暂停：`visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，回前台需手动继续。
- 一言寄语：结束时拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池，不阻塞结算。

#### 3.55.2 玩法规则

- 目标：滑道持续左移（逻辑尺寸 480×270，地面 y=208），横向走位躲避路障、蓄力起跳跨越沟壑；限时结束或生命耗尽即结算。
- 蓄力跳：按住蓄力，`0.7s` 充满；初速 `-(420 + 300 × 蓄力量)`，重力 1500，满蓄力最高约 173px、滞空约 0.96s；空中不能再次蓄力（无二段跳）。
- 翻板特技：空中每次按 ↑ 旋转 +180°（上限 720°）；落地时角度为 360 的整倍数且 ≥360 → 特技成功，圈数 = 角度/360，得分 `200 × 圈数 × 连击倍率`，连击 +1（上限 5）；角度为 180/540 等非整圈 → 摔倒掉命、连击清零。
- 赛道物件：路障（撞到掉命、连击清零、1.2s 无敌帧）、沟壑（触地时落在区间内立即结束）、金币（+50 分并移除）；按 `gapEvery / hurdleEvery / coinEvery` 里程生成，物件间距 ≥120px、同时在场 ≤30。
- 难度：简单 45s / 3 命 / 速度 240→420 / 沟壑 70~95px；普通 55s / 3 命 / 280→480 / 80~110px；困难 65s / 2 命 / 330→560 / 90~120px。
- 计分：特技分 + 金币分 + `floor(距离/50)`；生命归零（reason='wrecked'）、掉沟（reason='fall'）或超时（reason='timeup'）时结算。
- 结算：展示得分、距离、特技次数、翻板圈数、金币、最高连击与用时；对局 ≥120s 才写番茄钟（本作限时 ≤65s，实际不触发），逻辑沿用统一实现。
- 回退：实时物理不支持逐帧撤销，提供「暂停后继续（保留全部进度）」「重开 (R) 回本档开局」「返回菜单回开始屏」三级回退入口。

#### 3.55.3 约束卡

- 移动端优先：容器 `max-width:520px`、画布 `max-width:480px` + `aspect-ratio:16/9` 百分比自适应；普通按钮 ≥44px、遮罩按钮 ≥44px、最小字号 0.75rem；画布 `touch-action:none` 防页面滚动，横向拖动走位；320px 视口 HUD 转 3 列、无横向溢出（audit:mobile 九档 0 违规实证）。
- 三态设计：路由懒加载兜底「加载中…」；无存档 / 无最佳记录为空态；Canvas 2D 不可用与坏档为错误态并静默降级。
- 频率控制：物理按 dt 与 ≤1/120s 子步推进（单帧上限 100ms），不随帧率变化；蓄力/起跳/翻板均为离散事件；存档 2s 周期 + 暂停 / 结束 / pagehide 落盘；埋点脏标记 + 1s 防抖 + pagehide 冲刷。
- 与基线联动：1.4 路由 `/skateboard`、3.1 首页卡与统计条（`ENTRIES.length` 驱动）、3.5 registry 登记、3.55 小节、第 4 节 3 个存储键、番茄钟 `game` 取值补充 `skateboard`。

#### 3.55.4 验证

- 引擎单测：`node --test src/game/SkateEngine.test.js`，19/19 通过（覆盖初始态、start 重置、tick 推进与单帧上限、蓄力增长与封顶、起跳与落地、整圈特技结算、非整圈摔倒、地面/空中输入互斥、路障碰撞与无敌帧去重、金币收集、掉沟结束、生命归零、超时、暂停冻结、快照恢复、难度不符拒绝、坏档校验、横向夹紧）。
- `npm run verify`：全量单测 672/672、页面冒烟 55/55（含 `/skateboard`）、Skateboard 独立分包、lint 0 error 且无新增 warning。
- `npm run audit:mobile -- --url http://localhost:5199/#/skateboard`：九档（320/360/375/414/480/600/768/820/1024）0 违规（横向溢出 / 越界 / 字号 / 触控热区全通过）。
- 交互冒烟：`smoke:game --route /skateboard --start-text 开始游戏 --track-color f43f5e --track-band 0.66,0.88`，7/7 通过（开始按钮、画布绘制、主循环持续变化、滑板质心 0.20 → 0.80 跟随、拖动后仍运行、无 console.error）。

### 3.56 走钢丝（/tightrope，2026-12-23 新增，第 50 款）

#### 3.56.1 架构

- 页面壳 `src/pages/Tightrope.jsx` + `Tightrope.css`，引擎 `src/game/TightropeEngine.js`；引擎纯逻辑、无定时器，状态机 `idle → playing ⇄ paused → over`。
- 主循环：页面单 rAF 驱动 `engine.tick(dt)`，内部以 ≤1/120s 子步推进「风力平滑逼近目标 → 重心积分（风力 + 压杆 + 正反馈）→ 越界判掉落 → 剩余时间扣减」，并逐帧重绘钢丝、小人与重心刻度；非 playing 屏停止 rAF。
- 输入：← → / A D 通过 `engine.setLean(dir)` 持续压杆；指针 `pointermove` 把横向位置映射成压杆力度、`pointerup` 归零；空格 / 迈步按钮 `engine.step()`；Z / 撤销按钮 `engine.undo()`；Esc 暂停、R 重开。
- 持久化键：`game-tightrope-save-v1`（进度）、`game-tightrope-best-v1`（分档最佳）、`game-tightrope-stats-v1`（累计埋点）。
- 自动暂停：`visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，回前台需手动继续。
- 一言寄语：结束时拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池，不阻塞结算。

#### 3.56.2 玩法规则

- 目标：重心 `balance ∈ [-1, 1]`，风力持续推偏、重心越大越容易继续倾倒；玩家压杆修正，在重心稳定时按节奏迈步，走到目标步数即完成全程。
- 重心物理：`balance += (wind + lean × leanPower + balance × instability) × dt`；风力每 1.2~2.4s 重掷目标值并平滑逼近；`|balance| ≥ 1` 立即掉落结束（reason='fall'）。
- 迈步：0.35s 节流，且 `|balance| > 0.6` 时无法迈步；成功则步数 +1、距离 +1.2m、得分 +100，`|balance| ≤ 0.25` 时额外 +20 并计入稳定步数；迈步本身让重心随机晃动 ±0.14。
- 撤销：每局有限次数（简单/普通 3 次、困难 2 次），回退步数/距离/得分/重心/迈步时刻，不返还已消耗时间。
- 难度：简单 60s / 40 步 / 风力 0.30 / 失衡系数 0.5 / 压杆 1.15；普通 70s / 55 步 / 0.42 / 0.7 / 1.0；困难 80s / 70 步 / 0.55 / 0.9 / 0.9。
- 计分：每步 100 + 稳定奖励 20；完成全程追加 `剩余时间(整秒) × 20`；掉落（reason='fall'）或超时（reason='timeup'）按当前值结算。
- 结算：展示得分、步数与距离、稳定步数、撤销次数与用时；对局 ≥120s 才写番茄钟（本作限时 ≤80s，实际不触发），逻辑沿用统一实现。
- 回退：除「撤销上一步」外，另提供「暂停后继续」「重开 (R)」「返回菜单」三级回退入口。

#### 3.56.3 约束卡

- 移动端优先：容器 `max-width:520px`、画布 `max-width:480px` + `aspect-ratio:16/9` 百分比自适应；普通按钮 ≥44px、遮罩按钮 ≥44px、最小字号 0.75rem；画布 `touch-action:none`，横向拖动压杆；320px 视口 HUD 转 3 列、无横向溢出（audit:mobile 九档 0 违规实证）。
- 三态设计：路由懒加载兜底「加载中…」；无存档 / 无最佳记录为空态；Canvas 2D 不可用与坏档为错误态并静默降级。
- 频率控制：物理按 dt 与 ≤1/120s 子步推进（单帧上限 100ms）；迈步 0.35s 节流（防连点）；存档 2s 周期 + 暂停 / 结束 / pagehide 落盘；埋点脏标记 + 1s 防抖 + pagehide 冲刷。
- 与基线联动：1.4 路由 `/tightrope`、3.1 首页卡与统计条（`ENTRIES.length` 驱动）、3.5 registry 登记、3.56 小节、第 4 节 3 个存储键、番茄钟 `game` 取值补充 `tightrope`。

#### 3.56.4 验证

- 引擎单测：`node --test src/game/TightropeEngine.test.js`，18/18 通过（覆盖初始态、start 重置、tick 推进、风力推偏、压杆回正、迈步计分与稳定加成、0.35s 节流、重心不稳禁止迈步、完成全程奖励、撤销回退与余量耗尽、越界掉落、超时、暂停冻结、快照恢复、难度不符拒绝、坏档校验）。
- `npm run verify`：全量单测 690/690、页面冒烟 56/56（含 `/tightrope`）、Tightrope 独立分包、lint 0 error 且无新增 warning。
- `npm run audit:mobile -- --url http://localhost:5199/#/tightrope`：九档（320/360/375/414/480/600/768/820/1024）0 违规（横向溢出 / 越界 / 字号 / 触控热区全通过）。
- 交互冒烟：`smoke:game --route /tightrope --start-text 开始游戏 --track-color f59e0b --track-band 0.80,0.92`，7/7 通过（开始按钮、画布绘制、主循环持续变化、压杆指示质心 0.33 → 0.67 跟随、拖动后仍运行、无 console.error）。

### 3.57 冰球（/ice-hockey，2026-12-24 新增，第 51 款）

#### 3.57.1 架构

- 页面壳 `src/pages/IceHockey.jsx` + `IceHockey.css`，引擎 `src/game/IceHockeyEngine.js`；引擎纯逻辑、无定时器，状态机 `idle → playing ⇄ paused → over`。
- 主循环：页面单 rAF 驱动 `engine.tick(dt)`，内部以 ≤1/120s 子步推进「球杆趋近目标/方向驱动 → 守门员封堵 → 冰球摩擦与位移 → 四壁与球门判定 → 球杆/守门员碰撞 → 剩余时间扣减」，并逐帧重绘冰面、球门、守门员、冰球拖尾与触控游标；非 playing 屏停止 rAF。
- 输入：指针 `pointerdown/pointermove` 把画布坐标映射为球杆目标点（`setMallet`，夹在左半场），方向键 / WASD 通过 `setMalletDir(dx,dy)` 持续驱动球杆，空格急停，Esc 暂停，R 重开；触控游标以 `#f59e0b` 圆环绘制在指针落点。
- 持久化键：`game-ice-hockey-save-v1`（进度）、`game-ice-hockey-best-v1`（分档最佳）、`game-ice-hockey-stats-v1`（累计埋点）。
- 自动暂停：`visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，回前台需手动继续。
- 一言寄语：结束时拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池，不阻塞结算。

#### 3.57.2 玩法规则

- 目标：玩家在左半场推射冰球，攻破右侧球门；达到目标球数即胜利（追加剩余时间奖励），失球达上限或时间到按进球数结算胜负。
- 冰球物理：速度按 `v *= (1 - 0.55×dt)` 衰减；撞上/下壁按 `-v × 0.94` 反射；左右门线在球门口范围内不反弹而判进球/失球，非门口则正常反射；速度上限 820px/s。
- 球杆碰撞：球杆半径 15、冰球半径 7，重叠时沿法线推出并反射，同时按 `球杆法向速度 × 0.85` 传递动量；非 playing 输入被忽略。
- 守门员 AI：冰球朝右半场运动时以难度速度追向 `冰球 y + 随机误差`，否则回球门中心；误差每 0.6~1.4s 重掷，超出球门口纵向范围时夹住；碰到冰球按法线反弹并计入扑救。
- 计分：进球 `+100 + min(连击-1,5)×20`；失球连击归零且 `-50`（不低于 0）；达标结束追加 `剩余时间(整秒) × 15`。
- 难度：简单 90s / 3 球 / 守门员 120px·s⁻¹ 误差 20；普通 80s / 4 球 / 170 / 12；困难 70s / 5 球 / 215 / 6；三档失球上限均为 3。
- 开球：进球或失球后冰球回中圈并进入 0.8s 开球倒计时，倒计时结束给一个朝玩家的低速球。
- 回退：提供「暂停后继续（保留全部进度）」「重开 (R) 回到本档开局」「返回菜单回开始屏」三级回退入口。

#### 3.57.3 约束卡

- 移动端优先：容器 `max-width:520px`、画布 `max-width:480px` + `aspect-ratio:16/9` 百分比自适应；普通按钮 ≥44px、遮罩按钮 ≥44px、最小字号 0.75rem；画布 `touch-action:none`，拖动即推杆；320px 视口 HUD 转 3 列、无横向溢出（audit:mobile 九档 0 违规实证）。
- 三态设计：路由懒加载兜底「加载中…」；无存档 / 无最佳记录为空态；Canvas 2D 不可用与坏档为错误态并静默降级。
- 键盘与无障碍：画布 `tabIndex=0` + `role="application"` 提供比分/进球/失球/连击/剩余时间的 `aria-label`；方向键 / WASD 驱动球杆、空格急停、Esc 暂停、R 重开；`aria-live` 播报比分与结算结果；`:focus-visible` 焦点环。
- 频率控制：物理按 dt 与 ≤1/120s 子步推进（单帧上限 100ms，避免高速穿模）；守门员误差 0.6~1.4s 重掷；存档 2s 周期 + 暂停 / 结束 / pagehide 落盘；埋点脏标记 + 1s 防抖 + pagehide 冲刷。
- 埋点统计：进球 / 失球 / 扑救 / 推射四类关键行为累计进 `game-ice-hockey-stats-v1`，结算屏展示本局扑救与推射次数。
- 与基线联动：1.4 路由 `/ice-hockey`、3.1 首页卡与统计条（`ENTRIES.length` 驱动）、3.5 registry 登记、3.57 小节、第 4 节 3 个存储键、番茄钟 `game` 取值补充 `ice-hockey`。

#### 3.57.4 验证

- 引擎单测：`node --test src/game/IceHockeyEngine.test.js`，21/21 通过（覆盖初始态、start 重置与开球、tick 计时、开球后给球、指针夹取、键盘驱动、推杆动量与推射计数、上下壁反弹不穿透、进球与连击加成、失球扣分与连击归零、失球上限结束、达标结束与时间奖励、超时判负、守门员扑救、暂停冻结、非 playing 输入忽略、快照恢复、难度不符拒绝、坏档校验）。
- `npm run verify`：全量单测 711/711、页面冒烟 57/57（含 `/ice-hockey`）、IceHockey 独立分包、lint 0 error 且无新增 warning。
- `npm run audit:mobile -- --url http://localhost:5199/#/ice-hockey`：九档（320/360/375/414/480/600/768/820/1024）0 违规（横向溢出 / 越界 / 字号 / 触控热区全通过）。
- 交互冒烟：`smoke:game --route /ice-hockey --start-text 开始比赛 --track-color f59e0b --track-band 0.40,0.60`，7/7 通过（开始按钮、画布绘制、主循环持续变化、触控游标质心 0.20 → 0.80 跟随、拖动后仍运行、无 console.error）。

### 3.58 潜水（/diving，2026-12-26 新增，第 52 款）

#### 3.58.1 架构

- 页面壳 `src/pages/Diving.jsx` + `Diving.css`，引擎 `src/game/DivingEngine.js`；引擎纯逻辑、无定时器，状态机 `idle → playing ⇄ paused → over`。
- 主循环：页面单 rAF 驱动 `engine.tick(dt)`，内部以 ≤1/120s 子步推进「潜水员移动 → 无敌帧 / 深度 / 氧气 → 生成障碍 → 障碍上移与碰撞 → 越界清理 → 目标深度判定」，并逐帧重绘深海背景、光束、环境气泡、障碍、潜水员、氧气条与触控游标；非 playing 屏停止 rAF。
- 输入：指针 `pointerdown/pointermove` 把画布横坐标映射为潜水员目标点（`setTargetX`），← → / A D 通过 `setMove(dir)` 持续移动；Esc 暂停，R 重开；触控游标以 `#f59e0b` 圆环绘制在指针落点。
- 持久化键：`game-diving-save-v1`（进度）、`game-diving-best-v1`（分档最佳）、`game-diving-stats-v1`（累计埋点）。
- 自动暂停：`visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，回前台需手动继续。
- 一言寄语：结束时拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池，不阻塞结算。

#### 3.58.2 玩法规则

- 目标：潜水员持续下潜，岩石 / 珍珠 / 气泡从下方迎面升起；躲避岩石、收集珍珠与气泡，抵达目标深度完成下潜，氧气耗尽即结束。
- 深度与速度：`depth += speed × dt × 0.1`，`speed = 基础速度 + min(60, depth × 0.12)`；深度 ≥ goalDepth → 结束（reason='finish'）并追加 `氧气(整值) × 10`。
- 氧气：`oxygen -= drain × (1 + depth / goalDepth × 0.25) × dt`；氧气 ≤ 0 → 结束（reason='oxygen'）；优先于目标深度判定。
- 障碍生成：间隔 `max(0.35, spawnInterval - depth × 0.0004)` 秒生成 1 个，权重岩石 44% / 珍珠 34% / 气泡 22%，从底部升入，升出顶部后清理；障碍上限 40。
- 碰撞：圆对圆。岩石在无敌帧归零时扣 `rockDamage` 氧、连击清零、撞击 +1、进入 0.9s 无敌；无敌帧内再碰只移除岩石不扣血；珍珠先连击 +1 再计分 `50 + min(连击-1, 5) × 10`；气泡 +22 氧并封顶 100。
- 难度：简单 目标 220m / 耗氧 1.9/s / 速度 85 / 间隔 0.95s / 岩石 -20 氧；普通 320m / 2.5 / 105 / 0.8 / -25；困难 420m / 3.1 / 125 / 0.65 / -30。
- 回退：提供「暂停后继续（保留全部进度）」「重开 (R) 回到本档开局」「返回菜单回开始屏」三级回退入口。

#### 3.58.3 约束卡

- 移动端优先：容器 `max-width:520px`、画布 `max-width:480px` + `aspect-ratio:16/9` 百分比自适应；普通按钮 ≥44px、遮罩按钮 ≥44px、最小字号 0.75rem；画布 `touch-action:none`，横向拖动/点击即移动；320px 视口 HUD 转 3 列、无横向溢出（audit:mobile 九档 0 违规实证）。
- 三态设计：路由懒加载兜底「加载中…」；无存档 / 无最佳记录为空态；Canvas 2D 不可用与坏档为错误态并静默降级。
- 键盘与无障碍：← → / A D 横向移动，Esc 暂停，R 重开；画布 `role="img"` 提供得分 / 深度 / 氧气 / 连击 / 珍珠的 `aria-label`；`aria-live` 播报实时状态与结算结果；`:focus-visible` 焦点环。
- 频率控制：物理按 dt 与 ≤1/120s 子步推进（单帧上限 100ms）；障碍生成间隔随深度递减（下限 0.35s）；存档 2s 周期 + 暂停 / 结束 / pagehide 落盘；埋点脏标记 + 1s 防抖 + pagehide 冲刷。
- 埋点统计：下潜局数 / 结算 / 珍珠 / 气泡 / 撞击 / 最高连击累计进 `game-diving-stats-v1`，结算屏展示本局珍珠、气泡、撞击与最高连击。
- 与基线联动：1.4 路由 `/diving`、3.1 首页卡与统计条（`ENTRIES.length` 驱动）、3.5 registry 登记、3.58 小节、第 4 节 3 个存储键、番茄钟 `game` 取值补充 `diving`。

#### 3.58.4 验证

- 引擎单测：`node --test src/game/DivingEngine.test.js`，21/21 通过（覆盖初始态、start 重置、深度与氧气推进、指针目标夹取、键盘移动、珍珠计分与连击加成 / 封顶、岩石扣氧与无敌帧、气泡补氧与满氧计数、氧气耗尽结束、目标深度结束与氧气奖励、障碍上移清理与生成权重、暂停冻结、非 playing 输入忽略、快照恢复、难度不符拒绝、坏档校验）。
- `npm run verify`：全量单测 732/732、页面冒烟 58/58（含 `/diving`）、Diving 独立分包、lint 0 error 且无新增 warning。
- `npm run audit:mobile -- --url http://localhost:5199/#/diving`：九档（320/360/375/414/480/600/768/820/1024）0 违规（横向溢出 / 越界 / 字号 / 触控热区全通过）。
- 交互冒烟：`smoke:game --route /diving --start-text 开始游戏 --track-color f59e0b --track-band 0.52,0.68`，7/7 通过（开始按钮、画布绘制、主循环持续变化、触控游标质心 0.20 → 0.80 跟随、拖动后仍运行、无 console.error）。

### 3.59 击剑（/fencing，2026-12-28 新增，第 53 款）

#### 3.59.1 架构

- 页面壳 `src/pages/Fencing.jsx` + `Fencing.css`，引擎 `src/game/FencingEngine.js`；引擎纯逻辑、无定时器，状态机 `idle → playing ⇄ paused → over`，对局内阶段机 `ready → windup（读招窗口）→ resolve（展示结果）`。
- 主循环：页面单 rAF 驱动 `engine.tick(dt)`，内部以 ≤1/120s 子步推进阶段计时「ready 到点 → 随机起手并 emit telegraph → windup 到点未出手判对手得分 → resolve 到点进入下一回合或结算」，逐帧同步 HUD（整数字段变化才 setState）、同步事件提示并重绘剑道、双方剑客、起手徽标与读招倒计时条；非 playing 屏停止 rAF。
- 输入：读招窗口内按 J / 1 突刺（抢攻）、K / 2 格挡、L / 3 后撤；页面下方三个等宽动作按钮同源调用 `engine.act(action)`；Esc 暂停 / 继续，R 重开；每次交锋只接受首个动作。
- 持久化键：`game-fencing-save-v1`（进度）、`game-fencing-best-v1`（分档最佳）、`game-fencing-stats-v1`（累计埋点）。
- 自动暂停：`visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，回前台需手动继续。
- 一言寄语：结束时拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池，不阻塞结算。

#### 3.59.2 玩法规则

- 目标：三局两胜，每回合先得 2 点者胜，先赢 2 回合者赢得比赛；每回合内玩家与对手轮流交锋，读招反制正确得点，失误或超时对手得点。
- 对手起手：`thrust`（直刺）/ `lunge`（重刺）/ `feint`（假动作）按 rng 等概率选择；克制关系 `COUNTER = { thrust: 'parry', lunge: 'dodge', feint: 'attack' }`（直刺→格挡、重刺→后撤、假动作→突刺）。
- 出手判定：`act(action)` 仅在 playing 且 windup 且本次交锋未出手时接受一次，其余阶段或重复出手返回 false。
- 计分：反制正确 `+100 + round(剩余窗口 / 读招窗口 × 50)`（速度加成夹在 0~50）；赢下回合 +300；赢得比赛 +500。
- 失误 / 超时：本回合对手点数 +1、连击清零、不加分；回合点数达到 2 的回合结算后，在 resolve 结束时进入下一回合（最多 3 回合）并重置本回合点数。
- 难度：简单 读招 1.1s / 准备 0.8s / 结算 0.65s；普通 0.85 / 0.6 / 0.55；困难 0.65 / 0.45 / 0.45。
- 回退：提供「暂停后继续（保留全部进度）」「重开 (R) 回到本档开局」「返回菜单回开始屏」三级回退入口。

#### 3.59.3 约束卡

- 移动端优先：容器 `max-width:520px`、画布 `max-width:480px` + `aspect-ratio:16/9` 百分比自适应；普通按钮 ≥44px、动作按钮高 ≥64px、遮罩按钮 ≥44px、最小字号 0.75rem；320px 视口 HUD 转 3 列、无横向溢出（audit:mobile 九档 0 违规实证）。
- 三态设计：路由懒加载兜底「加载中…」；无存档 / 无最佳记录为空态；Canvas 2D 不可用与坏档为错误态并静默降级。
- 键盘与无障碍：J/K/L（或 1/2/3）对应三个动作、Esc 暂停、R 重开；画布 `role="img"` 提供回合 / 大比分 / 本回合 / 起手 `aria-label`；起手横幅与 `aria-live` 播报起手提示、命中失分与结算结果；`:focus-visible` 焦点环。
- 频率控制：阶段计时按 dt 与 ≤1/120s 子步推进（单帧上限 100ms）；每次交锋只接受一次动作输入（`act()` 在 ready / resolve 返回 false）；存档 2s 周期 + 暂停 / 结束 / pagehide 落盘；埋点脏标记 + 1s 防抖 + pagehide 冲刷。
- 埋点统计：局数 / 胜负 / 命中 / 被刺 / 赢下回合数累计进 `game-fencing-stats-v1`，结算屏展示命中、被刺、最高连击与交锋次数。
- 与基线联动：1.4 路由 `/fencing`、3.1 首页卡与统计条（`ENTRIES.length` 驱动）、3.5 registry 登记、3.59 小节、第 4 节 3 个存储键、番茄钟 `game` 取值补充 `fencing`。

#### 3.59.4 验证

- 引擎单测：`node --test src/game/FencingEngine.test.js`，23/23 通过（覆盖初始态、start 重置、ready→windup 与 telegraph、三种起手映射、反制正确计分与速度加成封顶、反制错误、ready / resolve 出手忽略、重复出手忽略、非法动作拒绝、超时判负、回合胜利与下一回合重置、比赛胜利 / 失败结算、三回合制、暂停冻结、快照恢复（含 windup 与 resolve 落点）、难度不符拒绝、坏档校验）。
- `npm run verify`：全量单测 755/755、页面冒烟 59/59（含 `/fencing`）、Fencing 独立分包、lint 0 error 且无新增 warning（75 warning 均为既有）。
- `npm run audit:mobile -- --url http://localhost:5199/#/fencing`：九档（320/360/375/414/480/600/768/820/1024）0 违规（横向溢出 / 越界 / 字号 / 触控热区全通过）。
- 渲染动画冒烟：`smoke:game --route /fencing --start-text 开始比赛 --no-track`，5/5 通过（开始按钮、画布绘制、主循环持续变化、无 console.error）。
- 真实交互走查（headless Chrome + CDP）：键盘 J 命中假动作得 +149 分（速度加成 +49），HUD 同步为得分 149 / 本回合 1-0 / 连击 1；下一交锋点击「后撤」克制重刺，回合胜出后得分 598 / 大比分 1-0 / 本回合 2-0；Esc 暂停出现遮罩，点击继续后遮罩关闭。

## 4. 数据与存储一览

| 键 / 来源 | 位置 | 用途 |
|-----------|------|------|
| `game-leaderboard-v1` | localStorage | 飞机大战排行榜记录（≤50 条） |
| `game-player-name` | localStorage | 游戏玩家昵称（飞机大战/俄罗斯方块/贪吃蛇/打砖块共用，下次自动填充） |
| `game-2048-state` | localStorage | 2048 完整状态（`{ v:1, board, score, bestScore, undosLeft(0~3), history≤5, won, ts }`；版本校验、QuotaExceededError 降级内存、>5000B 丢弃 history 压缩；1s 兜底写入） |
| `game-2048-touch-starts` | localStorage | 2048 触摸操作启动累计次数（0~99999 封顶，每局 1 次） |
| `game-tetris-leaderboard-v1` | localStorage | 俄罗斯方块排行榜记录（≤50 条，`createLeaderboard` 参数化绑定，结构对齐 `game-leaderboard-v1`） |
| `game-snake-leaderboard-v1` | localStorage | 贪吃蛇排行榜记录（≤50 条，`createLeaderboard` 参数化绑定，结构对齐 `game-leaderboard-v1`） |
| `game-breakout-leaderboard-v1` | localStorage | 打砖块排行榜记录（≤50 条，`createLeaderboard` 参数化绑定，结构对齐 `game-leaderboard-v1`） |
| `game-breakout-state` | localStorage | 打砖块局中快照（`{ v:1, level, score, lives, bricks, won, ts }`；版本校验、7 天 TTL 自动清理、>4000B 丢弃、配额满降级内存；5s 兜底写入） |
| `game-breakout-touch-starts` | localStorage | 打砖块触摸操作启动累计次数（0~99999 封顶，每局 1 次） |
| `game-memory-leaderboard-v1` | localStorage | 记忆翻牌排行榜记录（≤50 条，`createLeaderboard` 参数化绑定，结构对齐 `game-leaderboard-v1`） |
| `game-whack-stats-v1` | localStorage | 打地鼠行为统计与最佳分（`{ v:1, starts, hits, misses, games, best, maxCombo, ts }`；计数 0~99999 封顶，`best` 单调递增；版本不符/损坏回退清零；配额满降级内存 + 顶部提示条；30s 兜底写入） |
| `pomo-completed` | localStorage | 番茄钟累计完成数 |
| `home-entry-clicks` | localStorage | 首页各作品入口点击次数（JSON，轻量行为统计，0~99999 封顶） |
| `game-touch-starts` | localStorage | 飞机大战触摸操作启动累计次数（0~99999 封顶，每局1次） |
| `game-pause-snapshot-v1` | localStorage | 飞机大战中断快照（`{ v:1, score, health, elapsed, pausedAt, reason }`；30 分钟 TTL，新开局/结束/过期清除） |
| `game-pause-board-cache-v1` | localStorage | 飞机大战暂停页排行榜降级缓存（`{ ts, items≤10 }`；TTL 5 分钟，成功响应覆盖） |
| `game-pause-events-v1` | localStorage | 飞机大战暂停来源计数（`{ manual, visibility, blur, contextlost, total }`，0~999 封顶，仅本地累计） |
| `mobile-layout-pref` | localStorage | 简历页移动端阅读偏好（`{ v:1, compact:boolean, fontScale:number(0.9~1.3), ts:number }`；30 天 TTL 自动清理；版本不符重置；`ts` 缺失/非正数视为过期清理；`fontScale` 按 0.1 步长归一后越界回退 1.0；>200B 截断；配额满降级内存；仅用户改动后落盘） |
| `game-sokoban-best-v1` | localStorage | 推箱子每关最佳 `{ v:1, best:{ [levelId]:{score,moves,time} }, updatedAt }`；仅更高分覆盖，损坏回退空对象 |
| `game-sokoban-stats-v1` | localStorage | 推箱子累计埋点 `{ v:1, plays, clears, pushes, timeByTier, updatedAt }`；1s 兜底 + pagehide 落盘，写入失败静默 |
| `game-sokoban-quote-v1` | localStorage | 推箱子当日通关寄语缓存 `{ v:1, date, text, source, fallback }`；按日失效，超 200 字符不写 |
| `game-lightsout-best-v1` | localStorage | 关灯挑战每档最佳 `{ v:1, best:{easy:{score,steps,time},normal:{...},hard:{...}}, updatedAt }`；仅更高分覆盖 |
| `game-lightsout-stats-v1` | localStorage | 关灯挑战累计埋点 `{ v:1, plays, wins, steps, timeByLevel, updatedAt }`；1s 兜底 + pagehide 落盘 |
| `game-connect4-best-v1` | localStorage | 四连棋每档最佳 `{ v:1, best:{easy:{score,moves,time},...}, updatedAt }`；仅胜利且更高分覆盖 |
| `game-connect4-stats-v1` | localStorage | 四连棋累计埋点 `{ v:1, plays, wins, losses, draws, moves, timeByLevel, updatedAt }` |
| `game-lianliankan-best-v1` | localStorage | 连连看每档最佳 `{ v:1, best:{easy:{score,time,pairs},...}, updatedAt }`；仅通关且更高分覆盖 |
| `game-lianliankan-stats-v1` | localStorage | 连连看累计埋点 `{ v:1, plays, wins, pairs, timeByLevel, updatedAt }` |
| `game-reversi-best-v1` | localStorage | 黑白棋每档最佳 `{ v:1, best:{easy:{score,moves,time},...}, updatedAt }`；仅胜利且更高分覆盖 |
| `game-reversi-stats-v1` | localStorage | 黑白棋累计埋点 `{ v:1, plays, wins, losses, draws, moves, timeByLevel, updatedAt }` |
| `game-minesweeper-best-v1` | localStorage | 扫雷每档最佳 `{ v:1, best:{easy:{score,time,undoLeft},...}, updatedAt }`；仅胜利且更高分覆盖 |
| `game-minesweeper-stats-v1` | localStorage | 扫雷累计埋点 `{ v:1, plays, wins, losses, timeouts, timeByLevel, reveals, updatedAt }` |
| `game-maze-best-v1` | localStorage | 迷宫寻路每档最佳 `{ easy:{score,steps,time,hints}, normal:{...}, hard:{...} }`；仅胜利且更高分覆盖，损坏回退空对象 |
| `game-maze-stats-v1` | localStorage | 迷宫寻路累计埋点 `{ plays, wins, timeouts, resets, steps, timeByLevel, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-sudoku-best-v1` | localStorage | 数独每档最佳 `{ easy:{score,time,errors,hints}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-sudoku-stats-v1` | localStorage | 数独累计埋点 `{ v:1, plays, wins, fails, timeouts, cells, timeByLevel, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-pipe-best-v1` | localStorage | 接水管分档最佳 `{ easy:{score,clicks,timeSec}, normal:{...}, hard:{...} }`；仅胜局入榜，更高分优先（同分更少点击优先），损坏回退空对象 |
| `game-pipe-stats-v1` | localStorage | 接水管累计埋点 `{ v:1, plays, wins, clicks, timeByDifficulty, updatedAt }`；脏标记 + pagehide 落盘 |
| `game-nonogram-best-v1` | localStorage | 数织分档最佳 `{ easy:{elapsed,moves}, normal:{...}, hard:{...} }`；仅胜局入榜，用时更短优先（同用时步数更少优先），损坏回退空对象 |
| `game-nonogram-stats-v1` | localStorage | 数织累计埋点 `{ v:1, plays, wins, timeByLevel, hintsUsed, updatedAt }`；脏标记 + pagehide 落盘，0~99999 封顶 |
| `game-nonogram-progress-v1` | localStorage | 数织未完成对局 `{ level, grid, elapsed, ts }`；单条覆盖写、序列化 ≤400 字符（超限拒写）、读取时 >24h 直接丢弃、通关瞬间清除 |
| `game-checkers-stats-v1` | localStorage | 跳棋累计埋点 `{ plays, wins, losses, draws, captures, promotions, aiMs, dailyPlays, dailyWins, updatedAt }`；每次结算写入，读取时逐字段归一为非负整数，写入失败静默降级内存 |
| `game-checkers-daily-v1` | localStorage | 跳棋每日残局战绩 `{ 'YYYY-MM-DD': { result, elapsed, level, ts } }`；按日期覆盖当天记录，读取时过滤非法日期与非法结果 |
| `game-onestroke-stats-v1` | localStorage | 一笔画累计埋点 `{ plays, wins, undos, resets, timeByLevel:{easy,normal,hard}, updatedAt }`；通关写入，读取时逐字段归一为非负数，失败静默降级内存 |
| `game-onestroke-best-v1` | localStorage | 一笔画分档最佳 `{ easy:{time,moves,ts}, normal:{...}, hard:{...} }`；仅更短用时覆盖，损坏回退空记录 |
| `game-onestroke-daily-v1` | localStorage | 一笔画每日关卡记录 `{ 'YYYY-MM-DD': { time, level, ts } }`；按日期覆盖当天记录，过滤非法日期与数值 |
| `game-match3-stats-v1` | localStorage | 消消乐累计埋点 `{ v:1, plays, wins, losses, swaps, matches, cascades, maxCombo, bestScore, timeByLevel, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-match3-best-v1` | localStorage | 消消乐分档最佳 `{ easy:{score,ts}, normal:{...}, hard:{...} }`；仅胜利且更高分覆盖，损坏回退空记录 |
| `game-match3-save-v1` | localStorage | 消消乐未完成对局 `{ v:1, level, board, movesLeft, score, swaps, matches, cascades, maxCombo, elapsed, ts }`；单条覆盖写、≤4096 字符、24h TTL、通关/失败/重开即删 |
| `game-life-stats-v1` | localStorage | 生命游戏累计埋点 `{ runs, generations, maxPopulation, maxGeneration, extinctions, randomizes, imports, importErrors, speedChanges, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘，逐字段归一为非负整数 |
| `game-hanoi-save-v1` | localStorage | 汉诺塔未完成对局 `{ v:1, disks, pegs, moves, mistakes, undos, assisted, elapsed, ts }`；≤4096 字符、24h TTL、通关/重开/放弃/结束即删，坏档自动清理 |
| `game-hanoi-stats-v1` | localStorage | 汉诺塔累计统计 `{ plays, wins, totalMoves, mistakes, undos, bestMoves:{3..8}, updatedAt }`；脏标记 + 1s 防抖 + pagehide 写入；使用撤销的局不更新最佳 |
| `game-piano-tiles-save-v1` | localStorage | 钢琴块未完成对局 `{ v:1, rows:[{id,lane,y,hit}], score, combo, maxCombo, hits, misses, wrongTaps, elapsed, ts }`；≤4096 字符、24h TTL、命中 0 不写、结束/重开/放弃/菜单即删，坏档自动清理 |
| `game-piano-tiles-stats-v1` | localStorage | 钢琴块累计统计 `{ plays, gamesOver, totalTiles, maxCombo, bestScore, misses, wrongTaps, updatedAt }`；脏标记 + 1s 防抖 + pagehide 写入，读取逐字段归一为非负整数 |
| `game-sudoku-quote-v1` | localStorage | 数独通关寄语当日缓存 `{ v:1, date, text, source, fallback }`；按日失效，序列化 >200 字符不写 |
| `game-gomoku-best-v1` | localStorage | 五子棋分档最佳 `{ easy:{moves,timeSec,date}, normal:{...}, hard:{...} }`；单人 AI 仅胜局入榜，双人黑/白胜均入；更少落子优先（落子相同用时更少优先），损坏回退空对象 |
| `game-gomoku-stats-v1` | localStorage | 五子棋累计埋点 `{ v:1, plays, wins, losses, draws, moves, aiTimeouts, timeByDifficulty, winsByDifficulty, lossesByDifficulty, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘，0~99999 封顶 |
| `pomodoro-sessions-v1` | localStorage | 番茄钟 session 数组 `[{startTs,endTs,durSec,game,win,level?,mode?}]`；番茄钟专注完成 + 跳过、五子棋 / 跳棋 / 一笔画 / 消消乐 / 生命游戏 / 汉诺塔 / 钢琴块 / 数回 / 井字棋 / 西蒙记忆 / 猜数字 / 棍子英雄 / 接水果 / 飞行躲避 / 层叠塔 / 气球射击 / Flappy 小鸟 / 节奏大师 / 投篮 / 跑酷 / 弹球打靶 / 躲避球 / 射箭 / 冰壶 / 拼图 / 冲浪 / 叠杯子 / 攀岩 / 滑板 / 走钢丝 / 冰球 / 潜水 / 击剑对局结束（≥120s，`game` 字段区分 gomoku/checkers/one-stroke/match3/life/hanoi/piano-tiles/slitherlink/tic-tac-toe/simon-says/bubble-shooter/pin-circle/bulls-cows/stick-hero/fruit-catch/sky-dodge/stack-tower/balloon-pop/flappy-bird/rhythm-tap/basketball-shot/endless-runner/pinball-target/dodgeball/archery/ice-curl/jigsaw-puzzle/surfing/cup-stack/rock-climbing/skateboard/tightrope/ice-hockey/diving/fencing）均追加；仅保留最近 14 天；番茄钟统计条滚动窗口按 endTs 过滤最近 24h + durSec ≥ 120 计有效数 |
| `weather-geo-denied-tip` | sessionStorage | 定位拒绝提示的会话标记（自动提示每会话最多 1 次） |
| `weather-last-ok` | localStorage | 天气上次成功快照 `{ current, daily, place, ts }`；单条覆盖写，序列化 >500KB 放弃写入，配额满清空后降级内存；7 天 TTL 自动清理 |
| `weather-auto-backoff` | localStorage | 天气连续失败退避记录 `{ failCount, nextAt }`；成功清零，7 天 TTL 自动清理 |
| Open-Meteo API | 外部 | 天气实况与今日温度 |
| BigDataCloud API | 外部 | 坐标 → 城市名逆地理编码 |
| Hitokoto API | 外部 | 每日一句 / 推箱子通关寄语 / 数独通关寄语（均 3s 超时，按日缓存）；失败降级本地句子池并缓存 |

| `game-slitherlink-save-v1` | localStorage | 数回未完成对局存档 `{ v:1, difficulty, rows, cols, clues, edges(0/1/2 序列), moves, hintLeft, elapsed, ts }`；≤1024 字符、24h TTL、通关/放弃/重开即删、坏档自动清理 |
| `game-slitherlink-best-v1` | localStorage | 数回分档最佳用时（easy / normal / hard 三档；用时更少优先，同用时步数更少优先） |
| `game-slitherlink-stats-v1` | localStorage | 数回累计埋点 `{ plays, wins, timeByLevel, hintsUsed, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-slitherlink-daily-v1` | localStorage | 数回每日关卡缓存（按日失效，timeapi.io 失败降级本地关卡池） |
| `game-ttt-save-v1` | localStorage | 井字棋未完成对局存档 `{ v:1, size, difficulty, playerSide, board, currentPlayer, moves, elapsed, ts }`；≤4096 字符、24h TTL、结束/重开/放弃即删 |
| `game-ttt-best-v1` | localStorage | 井字棋分档最佳（size × difficulty × playerSide；用时更少优先） |
| `game-ttt-stats-v1` | localStorage | 井字棋累计埋点 `{ plays, wins, losses, draws, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-simon-says-save-v1` | localStorage | 西蒙记忆未完成对局 `{ v:1, sequence, inputIndex, round, lives, elapsed, ts }`；序列 ≤60、≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 |
| `game-simon-says-best-v1` | localStorage | 西蒙记忆最佳关卡 `{ bestRound, date }`；仅更高关卡覆盖，损坏回退空对象 |
| `game-simon-says-stats-v1` | localStorage | 西蒙记忆累计埋点 `{ plays, gamesOver, bestRound, totalRounds, wrongPresses, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-simon-says-settings-v1` | localStorage | 西蒙记忆音效开关 `{ sound:boolean }` |
| `game-bubble-shooter-save-v1` | localStorage | 泡泡龙未完成对局 `{ v:1, rows:[{o,c:[]}], score, shotsFired, current, next, aim, elapsed, ts }`；行数 ≤20、≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 |
| `game-bubble-shooter-best-v1` | localStorage | 泡泡龙最佳得分 `{ bestScore, date }`；仅更高分覆盖，损坏回退空对象 |
| `game-bubble-shooter-stats-v1` | localStorage | 泡泡龙累计埋点 `{ plays, gamesOver, clears, bestScore, totalPops, totalShots, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-pin-circle-save-v1` | localStorage | 见缝插针未完成对局 `{ v:1, level, score, discAngle, pins:[], inserted, required, dir, elapsed, ts }`；针数 ≤28、≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 |
| `game-pin-circle-best-v1` | localStorage | 见缝插针最佳得分 `{ bestScore, date }`；仅更高分覆盖，损坏回退空对象 |
| `game-pin-circle-stats-v1` | localStorage | 见缝插针累计埋点 `{ plays, gamesOver, bestScore, totalPins, levelsCleared, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-bulls-cows-save-v1` | localStorage | 猜数字未完成对局 `{ v:1, difficulty, length, maxGuesses, secret, guesses:[], elapsed, ts }`；≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 |
| `game-bulls-cows-best-v1` | localStorage | 猜数字分档最佳 `{ easy:{guesses,timeSec,date}, normal:{...}, hard:{...} }`；步数更少优先（同步骤用时更少优先），损坏回退空对象 |
| `game-bulls-cows-stats-v1` | localStorage | 猜数字累计埋点 `{ plays, wins, losses, totalGuesses, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-stick-hero-save-v1` | localStorage | 棍子英雄未完成对局 `{ v:1, difficulty, score, crossings, perfects, current, next, elapsed, ts }`；≤4096 字符、24h TTL、仅 aim 阶段落盘、结束/重开/放弃即删、坏档清理 |
| `game-stick-hero-best-v1` | localStorage | 棍子英雄分档最佳 `{ easy:{score,perfects,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-stick-hero-stats-v1` | localStorage | 棍子英雄累计埋点 `{ plays, gamesOver, bestScore, crossings, perfects, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-fruit-catch-save-v1` | localStorage | 接水果未完成对局 `{ v:1, difficulty, score, lives, combo, maxCombo, basketX, items:[{id,x,y,vy,kind}], elapsed, ts }`；items ≤24、≤4096 字符、24h TTL、周期/暂停/结束/pagehide 落盘、结束/重开/放弃即删、坏档清理 |
| `game-fruit-catch-best-v1` | localStorage | 接水果分档最佳 `{ easy:{score,maxCombo,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-fruit-catch-stats-v1` | localStorage | 接水果累计埋点 `{ plays, gamesOver, bestScore, fruitsCaught, bombsHit, maxCombo, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-player-name` | localStorage | 玩家昵称（飞机大战 / 打砖块 / 俄罗斯方块 / 贪吃蛇 / 记忆翻牌排行榜提交共用；≤12 字符，默认「无名飞侠」） |
| `game-touch-starts` | localStorage | 打砖块触控开局计数（每局首次触摸 +1，0~99999 封顶） |
| `game-2048-touch-starts` | localStorage | 2048 触控滑动操作计数（每局首次滑动 +1，0~99999 封顶） |
| `game-sky-dodge-save-v1` | localStorage | 飞行躲避未完成对局 `{ v:1, difficulty, score, shields, shieldsPicked, shipX, meteors:[{id,x,y,r,vy}], pickups:[{id,x,y,vy}], elapsed, ts }`；meteors ≤22、pickups ≤4、≤4096 字符、24h TTL、周期/暂停/结束/pagehide 落盘、结束/重开/放弃即删、坏档清理 |
| `game-sky-dodge-best-v1` | localStorage | 飞行躲避分档最佳 `{ easy:{score,elapsed,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-sky-dodge-stats-v1` | localStorage | 飞行躲避累计埋点 `{ plays, gamesOver, bestScore, meteorsDodged, shieldsPicked, maxElapsed, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-stack-tower-save-v1` | localStorage | 层叠塔未完成对局 `{ v:1, difficulty, score, placed, perfects, combo, maxCombo, blocks:[{x,w}], current:{x,w,dir}, elapsed, ts }`；blocks 最近 36 层、≤4096 字符、24h TTL、周期/暂停/结束/pagehide 落盘、结束/重开/放弃即删、坏档清理 |
| `game-stack-tower-best-v1` | localStorage | 层叠塔分档最佳 `{ easy:{score,height,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-stack-tower-stats-v1` | localStorage | 层叠塔累计埋点 `{ plays, gamesOver, bestScore, blocksPlaced, perfects, maxHeight, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-balloon-pop-save-v1` | localStorage | 气球射击未完成对局 `{ v:1, difficulty, score, remaining, combo, maxCombo, hits, golds, bombs, elapsed, balloons:[{id,x,y,r,vx,vy,kind}], ts }`；balloons ≤24、≤4096 字符、24h TTL、周期/暂停/结束/pagehide 落盘、结束/重开/放弃即删、坏档清理 |
| `game-balloon-pop-best-v1` | localStorage | 气球射击分档最佳 `{ easy:{score,popped,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-balloon-pop-stats-v1` | localStorage | 气球射击累计埋点 `{ plays, gamesOver, bestScore, balloonsPopped, golds, bombs, maxCombo, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-flappy-bird-save-v1` | localStorage | Flappy 小鸟未完成对局 `{ v:1, difficulty, score, birdY, birdVy, pipes:[{id,x,gapY,gapH,scored}], elapsed, ts }`；pipes ≤6、≤4096 字符、24h TTL、周期/暂停/结束/pagehide 落盘、结束/重开/放弃即删、坏档清理 |
| `game-flappy-bird-best-v1` | localStorage | Flappy 小鸟分档最佳 `{ easy:{score,pipes,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-flappy-bird-stats-v1` | localStorage | Flappy 小鸟累计埋点 `{ plays, gamesOver, bestScore, pipesPassed, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-rhythm-tap-save-v1` | localStorage | 节奏大师未完成对局 `{ v:1, difficulty, elapsed, score, combo, maxCombo, perfect, good, miss, tapMiss, ts }`；不存音符（恢复时重建曲谱并按窗口过滤）、≤4096 字符、24h TTL、周期/暂停/结束/pagehide 落盘、结束/重开/放弃即删、坏档清理 |
| `game-rhythm-tap-best-v1` | localStorage | 节奏大师分档最佳 `{ easy:{score,accuracy,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-rhythm-tap-stats-v1` | localStorage | 节奏大师累计埋点 `{ plays, gamesOver, bestScore, notesHit, perfects, maxCombo, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-basketball-shot-save-v1` | localStorage | 投篮未完成对局 `{ v:1, difficulty, score, streak, maxStreak, shots, made, remaining, ball:{x,y,vx,vy,active}, hoopPhase, aim:{angle,power}, elapsed, ts }`；≤4096 字符、24h TTL、周期/暂停/结束/pagehide 落盘、结束/重开/放弃即删、坏档清理 |
| `game-basketball-shot-best-v1` | localStorage | 投篮分档最佳 `{ easy:{score,baskets,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-basketball-shot-stats-v1` | localStorage | 投篮累计埋点 `{ plays, gamesOver, bestScore, baskets, shots, maxStreak, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-endless-runner-save-v1` | localStorage | 跑酷未完成对局 `{ v:1, difficulty, score, distance, elapsed, speed, maxSpeed, playerY, playerVy, jumpsUsed, dodged, obstacles:[{id,x,y,w,h,kind,dodged}], ts }`；obstacles ≤8、≤4096 字符、24h TTL、周期/暂停/结束/pagehide 落盘、结束/重开/放弃即删、坏档清理 |
| `game-endless-runner-best-v1` | localStorage | 跑酷分档最佳 `{ easy:{score,distance,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-endless-runner-stats-v1` | localStorage | 跑酷累计埋点 `{ plays, gamesOver, bestScore, totalDistance, obstaclesDodged, maxSpeed, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-pinball-target-save-v1` | localStorage | 弹球打靶未完成对局 `{ v:1, difficulty, score, level, lives, remaining, elapsed, speed, paddleX, ball:{x,y,vx,vy,attached}, bricks:[{id,row,col,x,y,w,h}], bricksBroken, ts }`；bricks ≤30、≤4096 字符、24h TTL、周期/暂停/结束/pagehide 落盘、结束/重开/放弃即删、坏档清理 |
| `game-pinball-target-best-v1` | localStorage | 弹球打靶分档最佳 `{ easy:{score,level,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-pinball-target-stats-v1` | localStorage | 弹球打靶累计埋点 `{ plays, gamesOver, bestScore, bricksBroken, maxLevel, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-dodgeball-best-v1` | localStorage | 躲避球分档最佳 `{ easy:{score,level,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-dodgeball-save-v1` | localStorage | 躲避球未完成对局 `{ v:1, difficulty, score, level, lives, remaining, elapsed, speed, playerX, invincible, cooldown, toSpawn, spawnTimer, enemies:[{id,x,y,vx,vy}], shots:[{id,x,y}], hits, ts }`；enemies ≤60、shots ≤10、≤4096 字符、24h TTL、周期 / 暂停 / 结束 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 |
| `game-dodgeball-stats-v1` | localStorage | 躲避球累计埋点 `{ plays, gamesOver, bestScore, hits, maxLevel, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-archery-best-v1` | localStorage | 射箭分档最佳 `{ easy:{score,hits,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-archery-save-v1` | localStorage | 射箭未完成对局 `{ v:1, difficulty, score, streak, bestStreak, arrows, hits, bullseyes, remaining, elapsed, target:{x,y}, wind, aim:{x,y}, cooldown, arrow:null\|{x,y,vx,vy}, ts }`；≤4096 字符、24h TTL、周期 / 暂停 / 结束 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 |
| `game-archery-stats-v1` | localStorage | 射箭累计埋点 `{ plays, gamesOver, bestScore, hits, bullseyes, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-ice-curl-best-v1` | localStorage | 冰壶分档最佳 `{ easy:{score,throws,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空对象 |
| `game-ice-curl-save-v1` | localStorage | 冰壶未完成对局 `{ v:1, difficulty, score, round, throwsInRound, totalThrows, centers, roundScores:number[], elapsed, phase, roundDelay, aim:{x,y}, stones:[{id,x,y,vx,vy,curl}], nextId, ts }`；≤4096 字符、24h TTL、已投壶才写、周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 |
| `game-ice-curl-stats-v1` | localStorage | 冰壶累计埋点 `{ plays, gamesOver, bestScore, stones, centers, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘 |
| `game-jigsaw-puzzle-best-v1` | localStorage | 拼图分档最佳 `{ easy:{score,moves,time,date,theme}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏 / 非法回退空记录 `EMPTY_BEST` |
| `game-jigsaw-puzzle-save-v1` | localStorage | 拼图未完成对局 `{ v:1, difficulty, pieces:number[], moves, elapsed, selected, ts, theme }`；≤4096 字符、24h TTL、开局后才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理（`validateJigsawSave` 校验版本、难度与碎片长度） |
| `game-jigsaw-puzzle-stats-v1` | localStorage | 拼图累计埋点 `{ plays, gamesOver, bestScore, moves, solved, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘，损坏回退 `EMPTY_STATS` |
| `game-surfing-best-v1` | localStorage | 冲浪分档最佳 `{ easy:{score,gates,maxCombo,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空记录 `EMPTY_BEST` |
| `game-surfing-save-v1` | localStorage | 冲浪未完成对局 `{ v:1, difficulty, score, lives, combo, maxCombo, gates, rocks, elapsed, timeLeft, travelled, playerX, steer, speedBonus, invuln, items:number[][], nextId, lastRockAt, lastGateAt, ts }`；障碍按 `[0,x,y,r]`（礁石）/`[1,x,y,half,scored]`（浪门）压缩；≤4096 字符、24h TTL、里程>0 才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 |
| `game-surfing-stats-v1` | localStorage | 冲浪累计埋点 `{ plays, gamesOver, bestScore, gates, rocks, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘，损坏回退 `EMPTY_STATS` |
| `game-cup-stack-best-v1` | localStorage | 叠杯分档最佳 `{ easy:{score,layers,maxCombo,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空记录 `EMPTY_BEST` |
| `game-cup-stack-save-v1` | localStorage | 叠杯未完成对局 `{ v:1, difficulty, score, combo, maxCombo, cups, layers, perfects, misses, timeLeft, elapsed, cursor, dir, zoneCenter, speedMul, cooldown, ts }`；≤4096 字符、24h TTL、已叠杯或已过层才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 |
| `game-cup-stack-stats-v1` | localStorage | 叠杯累计埋点 `{ plays, gamesOver, bestScore, cups, perfects, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘，损坏回退 `EMPTY_STATS` |
| `game-rock-climbing-best-v1` | localStorage | 攀岩分档最佳 `{ easy:{score,height,maxHeight,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空记录 `EMPTY_BEST` |
| `game-rock-climbing-save-v1` | localStorage | 攀岩未完成对局 `{ v:1, difficulty, grid:number[][], player:{row,col}, maxRow, lives, timeLeft, elapsed, undosLeft, undos, slips, climbs, history:[{row,col}], ts }`；网格按行存 0 空缺 / 1 稳固 / 2 松动；≤4096 字符、24h TTL、发生攀升才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 |
| `game-rock-climbing-stats-v1` | localStorage | 攀岩累计埋点 `{ plays, gamesOver, bestScore, climbs, summits, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘，损坏回退 `EMPTY_STATS` |
| `game-skateboard-best-v1` | localStorage | 滑板分档最佳 `{ easy:{score,distance,tricks,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空记录 `EMPTY_BEST` |
| `game-skateboard-save-v1` | localStorage | 滑板未完成对局 `{ v:1, difficulty, score, lives, combo, maxCombo, flips, tricks, coins, distance, elapsed, timeLeft, playerX, playerY, vy, onGround, charge, charging, spinAngle, invuln, obstacles:number[][], nextId, lastGapAt, lastHurdleAt, lastCoinAt, ts }`；物件按 `[kind,x,y,w,h]` 压缩（0 路障 / 1 沟壑 / 2 金币）；≤4096 字符、24h TTL、距离>0 才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 |
| `game-skateboard-stats-v1` | localStorage | 滑板累计埋点 `{ plays, gamesOver, bestScore, distance, tricks, coins, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘，损坏回退 `EMPTY_STATS` |
| `game-tightrope-best-v1` | localStorage | 走钢丝分档最佳 `{ easy:{score,steps,steadySteps,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空记录 `EMPTY_BEST` |
| `game-tightrope-save-v1` | localStorage | 走钢丝未完成对局 `{ v:1, difficulty, balance, lean, wind, windTarget, windTimer, steps, distance, score, steadySteps, timeLeft, elapsed, undosLeft, undos, lastStepAt, undoStack:number[][], ts }`；撤销栈按 `[steps,distance,score,balance,lastStepAt]` 压缩；≤4096 字符、24h TTL、步数>0 才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 |
| `game-tightrope-stats-v1` | localStorage | 走钢丝累计埋点 `{ plays, gamesOver, bestScore, steps, steadySteps, falls, updatedAt }`；脏标记 + 1s 防抖 + pagehide 落盘，损坏回退 `EMPTY_STATS` |
| `game-ice-hockey-best-v1` | localStorage | 冰球分档最佳 `{ easy:{score,goals,conceded,saves,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空记录 `EMPTY_BEST` |
| `game-ice-hockey-save-v1` | localStorage | 冰球未完成对局 `{ v:1, difficulty, state, puck:{x,y,vx,vy}, mallet:{x,y}, keeper:{x,y}, playerGoals, conceded, streak, maxStreak, shots, saves, score, timeLeft, elapsed, serveLeft, ts }`；≤4096 字符、24h TTL、elapsed>0 才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 |
| `game-ice-hockey-stats-v1` | localStorage | 冰球累计埋点 `{ plays, gamesOver, bestScore, goals, conceded, saves, shots, updatedAt }`；进球 / 失球 / 扑救 / 推射四类行为统计，脏标记 + 1s 防抖 + pagehide 落盘，损坏回退 `EMPTY_STATS` |
| `game-diving-best-v1` | localStorage | 潜水（Diving）分档最佳 `{ easy:{score,depth,pearls,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空记录 `EMPTY_BEST` |
| `game-diving-save-v1` | localStorage | 潜水（Diving）未完成对局 `{ v:1, difficulty, state, x, oxygen, depth, score, pearls, combo, maxCombo, hits, bubbles, invuln, elapsed, spawnTimer, nextId, obstacles:[{id,type,x,y,r}], ts }`；≤4096 字符、24h TTL、elapsed>0 才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 |
| `game-diving-stats-v1` | localStorage | 潜水（Diving）累计埋点 `{ plays, gamesOver, bestScore, pearls, bubbles, hits, maxCombo, updatedAt }`；珍珠 / 气泡 / 撞击 / 最高连击统计，脏标记 + 1s 防抖 + pagehide 落盘，损坏回退 `EMPTY_STATS` |
| `game-fencing-best-v1` | localStorage | 击剑（Fencing）分档最佳 `{ easy:{score,rounds,touches,date}, normal:{...}, hard:{...} }`；仅更高分覆盖，损坏回退空记录 `EMPTY_BEST` |
| `game-fencing-save-v1` | localStorage | 击剑（Fencing）未完成对局 `{ v:1, difficulty, state, phase, phaseTimer, opponentAction, round, playerRounds, opponentRounds, playerTouches, opponentTouches, score, touches, opponentPoints, exchanges, streak, maxStreak, elapsed, pendingEnd, ts }`；≤4096 字符、24h TTL、elapsed>0 才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 |
| `game-fencing-stats-v1` | localStorage | 击剑（Fencing）累计埋点 `{ plays, gamesOver, wins, bestScore, touches, opponentTouches, roundsWon, updatedAt }`；局数 / 胜负 / 命中 / 被刺 / 赢下回合统计，脏标记 + 1s 防抖 + pagehide 落盘，损坏回退 `EMPTY_STATS` |

## 5. 已知不一致点（对比需求文档时需注意）

目前无已知不一致点。原第 1 条「拖拽为交换语义」已于 2026-11-18 修正：`DragList.jsx` 改为插入式排序，鼠标拖拽与键盘 Alt+↑/↓ 语义一致（见 3.1.3）。

## 6. 基线对比使用方式

1. 生成新需求文档后，逐节与本文档第 3 节对应页面比对。
2. 标记三类变更：**新增**（基线中不存在的功能）、**修改**（与基线行为不一致的描述）、**删除**（基线有但需求中移除的功能）。
3. 第 5 节的已知不一致点如需求中要求"修正"，属于变更；如需求照抄了错误文案，应标记为需求缺陷。
4. 本文档基于代码事实编写；代码变更后应同步更新本文档，保持基线有效。
