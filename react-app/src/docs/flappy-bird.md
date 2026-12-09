# Flappy 小鸟（Flappy Bird）需求文档
> 随机生成于 2026-12-09，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 35 款小游戏，但缺少**单键物理飞行**品类：小鸟受重力下落，玩家点击或按空格让它扇动翅膀上升，穿过不断向右移动的管道间隙，撞到管道或地面即结束。Flappy 小鸟（Flappy Bird）规则极简、节奏紧凑、单局短，适合作为第 36 款小游戏补齐「单键时机 + 物理惯性」玩法。

目标：新增第 36 款 `/flappy-bird`，三档难度（重力 / 扇动力度 / 管道速度 / 间隙宽度不同）、点击画布与空格双操作扇翅、重力惯性、管道生成与碰撞判定、通过计分、恢复卡片、分档最佳记录、累计统计、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档、埋点与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 44 行（含 `/balloon-pop`） | 【新增】追加 `/flappy-bird`，`lazy(() => import('./pages/FlappyBird'))` 独立分包 |
| 3.1 首页作品入口 40 张卡片 | 【修改】追加第 41 张卡「Flappy 小鸟」→ `/flappy-bird` |
| 3.1 统计条 40 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 41 |
| 3.5 技术文档中心 registry 32 篇 | 【新增】登记 `flappy-bird` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-flappy-bird-*` 键，番茄钟 `game` 取值补充 `flappy-bird` |
| 3.x 小节 42 个 | 【新增】3.43 Flappy 小鸟小节 |
| 文档头「共 36 款」 | 【修改】改为 37 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | Flappy 小鸟 · Flappy Bird ─────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 管道 / 用时 / 本档最佳
│   ├─ Canvas 场景：天空背景、小鸟、管道、地面
│   ├─ 状态文案：扇翅提示 / 通过管道 / 碰撞
│   ├─ 操作：暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（得分、管道数、用时、一言寄语、新纪录）
└─ aria-live 播报区（得分 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|-----------|----------|
| `FlappyBirdEngine.start` | 开局 | 小鸟居中偏左，初始 vy=0，管道为空，得分 0，state='playing' | 重复 start 先重置全部状态 |
| `Engine.tick(dt)` | rAF 驱动 | 小鸟受重力加速下落，管道向左移动，按间隔生成新管道，判定碰撞与通过 | 非 playing 忽略；单帧上限 100ms 防跳帧 |
| `Engine.flap()` | 点击/空格 | 小鸟 vy 立即设为向上（负值），覆盖当前下落速度 | 非 playing 返回 false |
| 重力物理 | 每帧 | `vy += gravity * dt`，`y += vy * dt`，vy 有下限（终端速度） | 终端速度封顶防止穿透 |
| 管道生成 | 定时 | 从右边缘生成上下管道，间隙位置随机；三档难度间隙宽度与生成间隔不同 | 同屏管道上限 6 |
| 碰撞判定 | 圆形 vs 矩形 | 小鸟圆与上下管道矩形碰撞，或触地/触顶即结束 | 边缘碰撞取圆形与矩形最近点 |
| 通过计分 | 管道 | 管道右边缘越过小鸟 x 坐标时 +1 分，标记已计分 | 每个管道只计一次 |
| `Engine.pause/resume` | 暂停/继续 | 冻结重力、管道移动与计时；恢复后从原状态继续 | 非 playing/非 paused 忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, difficulty, score, birdY, birdVy, pipes, elapsed, ts}`，≤4096 字符；恢复后进入 paused | 坏档校验失败返回 false |
| `FlappyBird.jsx` 指针 | 触控/鼠标 | 画布 `pointerdown` 调 `engine.flap()` | 非 playing 忽略 |
| `FlappyBird.jsx` 键盘 | 空格/Enter | 空格或 Enter 扇翅；Esc 暂停；R 重开 | 暂停/结束态忽略扇翅 |
| `FlappyBird.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次 | 已暂停不重复触发 |
| `FlappyBird.jsx` 存档 | 4s 周期 | `game-flappy-bird-save-v1`：playing/paused 快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| `FlappyBird.jsx` 埋点 | 1s 防抖 + pagehide | `game-flappy-bird-stats-v1`：`{plays, gamesOver, bestScore, pipesPassed, updatedAt}` | 写入失败静默 |
| `FlappyBird.jsx` 最佳记录 | 结束时 | `game-flappy-bird-best-v1`：`{easy|normal|hard: {score, pipes, date}}`，仅更高分覆盖 | 损坏回退空对象 |
| `FlappyBird.jsx` 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| `FlappyBird.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'flappy-bird'`，`win:false`，`level` 为「难度 · N 分」，同局仅一次 | 时长不足跳过 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「Flappy 小鸟」卡 → `/flappy-bird`，span 3 | — |
| `App.jsx` 路由 | 访问 `/flappy-bird` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后画布同步初始化，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、难度非法、分数异常、管道几何越界）→ 丢弃并新局
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算
- 本作无音效，无音频降级链路

**边界情况**：
1. 小鸟 x 固定（BIRD_X），y 受重力与扇翅控制；vy 有终端速度上限防止穿透管道。
2. 管道生成间隔与间隙宽度随难度固定，但间隙位置随机；同屏管道上限 6 防止堆积。
3. 小鸟触顶不结束（y 夹紧到 0），触地立即结束。
4. 320px 视口画布与按钮单行不溢出；HUD 在窄屏改为 3 列换行。
5. 游戏中切后台：自动暂停，回到前台需手动继续，小鸟与管道位置不跳变。
6. 每个管道只计一次分（scored 标记），防止帧率抖动重复计分。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：画布 `role="img"` + 动态 `aria-label`；空格/Enter 扇翅，Esc 暂停、R 重开；`aria-live="polite"` 播报得分与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；按钮 ≥44px、最小字号 0.75rem；画布 `touch-action: manipulation` 防止双击缩放；320px 无横向溢出。
- **频率控制**：小鸟与管道由引擎按 dt 推进，不随帧率波动；扇翅为离散事件（pointerdown / 空格 keydown），无需节流；存档 4s 周期；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：只绘制同屏管道（≤6）+ 小鸟 + 地面 + 背景，常数级绘制；HUD 仅在得分变化时更新。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.43 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 小鸟在 BIRD_X 位置、vy=0、得分 0、管道为空、状态 playing。
2. Given 对局进行 When 不操作 Then 小鸟受重力下落，速度逐渐增大。
3. Given 点击画布或按空格 When 扇翅 Then 小鸟 vy 立即变为向上，位置上升。
4. Given 管道生成后 When 时间推移 Then 管道向左匀速移动，间隙位置随机。
5. Given 小鸟穿过管道间隙 Then 得分 +1，HUD 同步显示。
6. Given 小鸟撞到管道 Then 对局立即结束并结算。
7. Given 小鸟触地 Then 对局立即结束。
8. Given 小鸟触顶 Then y 夹紧到 0，不结束对局。
9. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续，小鸟与管道位置不变。
10. Given 按下 Esc Then 暂停/继续；按 R 重开；暂停中按空格不扇翅。
11. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且小鸟/管道位置还原。
12. Given 320px 视口 Then 画布、操作按钮完整可见、无横向滚动、热区 ≥44px。
13. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
14. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-flappy-bird-save-v1` | 未完成对局：`{v:1, difficulty, score, birdY, birdVy, pipes, elapsed, ts}`；pipes ≤6、≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-flappy-bird-best-v1` | 分档最佳记录：`{easy/normal/hard: {score, pipes, date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-flappy-bird-stats-v1` | 累计埋点：`{plays, gamesOver, bestScore, pipesPassed, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
