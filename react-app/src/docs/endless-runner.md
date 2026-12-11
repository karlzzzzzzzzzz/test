# 跑酷（Endless Runner）需求文档
> 随机生成于 2026-12-11，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 38 款小游戏，横版动作类只有「Flappy 小鸟」的上下飞行，缺少**横向自动奔跑 + 跳跃障碍**的跑酷玩法：角色自动向右奔跑，玩家点击 / 空格跳跃（可二段跳），躲开地面尖刺与低空飞鸟，速度随时间递增，距离即得分，撞到障碍即结束。跑酷（Endless Runner）节奏明快、单键操作、单局短，作为第 39 款小游戏补齐「反应 + 跳跃时机」玩法。

目标：新增第 39 款 `/endless-runner`，三档难度（初速 / 加速度 / 跳跃力度 / 障碍生成间隔不同）、点击画布与空格双操作跳跃、二段跳、地面与空中两类障碍、速度递增与距离计分、恢复卡片、分档最佳记录、累计统计、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档、埋点与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 47 行（含 `/basketball-shot`） | 【新增】追加 `/endless-runner`，`lazy(() => import('./pages/EndlessRunner'))` 独立分包 |
| 3.1 首页作品入口 43 张卡片 | 【修改】追加第 44 张卡「跑酷」→ `/endless-runner` |
| 3.1 统计条 43 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 44 |
| 3.5 技术文档中心 registry 35 篇 | 【新增】登记 `endless-runner` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-endless-runner-*` 键，番茄钟 `game` 取值补充 `endless-runner` |
| 3.x 小节 45 个 | 【新增】3.46 跑酷小节 |
| 文档头「共 39 款」 | 【修改】改为 40 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 跑酷 · Endless Runner ──────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 距离得分 / 速度 / 用时 / 本档最佳
│   ├─ Canvas 场景：远景山丘、地面、角色、地面尖刺与低空飞鸟
│   ├─ 状态文案：跳跃 / 二段跳 / 越过障碍 / 撞击
│   ├─ 操作：暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（距离得分、越过障碍数、最高速度、用时、一言寄语、新纪录）
└─ aria-live 播报区（得分 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|----------|----------|
| `EndlessRunnerEngine.start` | 开局 | 角色站地、障碍清空、距离 / 用时 / 速度清零，state='playing' | 重复 start 先重置全部状态 |
| `Engine.tick(dt)` | rAF 驱动 | 速度随时间递增（封顶 520px/s）、距离累加、角色重力、障碍左移与生成、碰撞判定 | 非 playing 忽略；单帧上限 100ms 防跳帧 |
| `Engine.jump()` | 点击/空格 | 地面起跳 vy 设为向上；空中可再跳一次（二段跳），落地重置次数 | 非 playing 或次数用尽返回 false |
| 重力物理 | 每帧 | `vy += gravity * dt`，`y += vy * dt`；落地夹紧并清零 vy / 跳跃次数 | 单帧上限防止穿透 |
| 障碍生成 | 定时 | 地面尖刺与低空飞鸟两类；生成间隔随速度收窄（有下限），同屏上限 8 | 位置随机高度 / 宽度 |
| 碰撞判定 | AABB | 角色矩形与障碍矩形相交即结束；飞鸟底部高于站立头顶，站着不撞、跳起会撞 | 每局只回调一次 |
| 计分 | 距离 | 得分 = `floor(距离 / 10)`，HUD 实时显示 | 上限 999999 |
| 越过障碍 | 障碍出左侧 | 障碍右边缘越过角色左界记「越过」+1 | 每个障碍只计一次 |
| `Engine.pause/resume` | 暂停/继续 | 冻结速度、距离、角色与障碍；恢复后从原状态继续 | 非 playing/非 paused 忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, difficulty, distance, score, elapsed, speed, playerY, playerVy, jumpsUsed, obstacles, ts}`，≤4096 字符；恢复后进入 paused | 坏档校验失败返回 false |
| `EndlessRunner.jsx` 指针 | 触控/鼠标 | 画布 `pointerdown` 调 `engine.jump()` | 非 playing 忽略 |
| `EndlessRunner.jsx` 键盘 | 空格/↑ | 空格、Enter 或 ↑ 跳跃；Esc 暂停；R 重开 | 暂停/结束态忽略跳跃 |
| `EndlessRunner.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次 | 已暂停不重复触发 |
| `EndlessRunner.jsx` 存档 | 4s 周期 | `game-endless-runner-save-v1`：playing/paused 快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| `EndlessRunner.jsx` 埋点 | 1s 防抖 + pagehide | `game-endless-runner-stats-v1`：`{plays, gamesOver, bestScore, totalDistance, obstaclesDodged, maxSpeed, updatedAt}` | 写入失败静默 |
| `EndlessRunner.jsx` 最佳记录 | 结束时 | `game-endless-runner-best-v1`：`{easy|normal|hard: {score, distance, date}}`，仅更高分覆盖 | 损坏回退空对象 |
| `EndlessRunner.jsx` 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| `EndlessRunner.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'endless-runner'`，`win:false`，`level` 为「难度 · N 分」，同局仅一次 | 时长不足跳过 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「跑酷」卡 → `/endless-runner`，span 3 | — |
| `App.jsx` 路由 | 访问 `/endless-runner` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后画布同步初始化，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、难度非法、距离/速度异常、障碍几何越界）→ 丢弃并新局
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算
- 本作无音效，无音频降级链路

**边界情况**：
1. 二段跳仅在角色处于空中且未用完跳跃次数时可用，落地立即重置；连续三段按键无效。
2. 障碍生成间隔有下限（简单 0.85s / 普通 0.72s / 困难 0.62s），避免无解连排。
3. 飞鸟障碍底部高于站立头顶，站着可通过、跳起会撞，形成「不该跳时别跳」的判断点。
4. 同屏障碍上限 8，防止性能与存档体积膨胀。
5. 320px 视口画布与按钮单行不溢出；HUD 在窄屏改为 3 列换行。
6. 游戏中切后台：自动暂停，回到前台需手动继续，速度与距离不跳变。
7. **回退能力**：实时跑酷不做逐帧撤销；通过「重开 (R)」回到本档开局、「返回菜单」回到开始屏，作为回退到上一个稳定状态的入口，误触时可快速恢复。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：画布 `role="img"` + 动态 `aria-label`；空格 / Enter / ↑ 跳跃，Esc 暂停、R 重开；`aria-live="polite"` 播报得分与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；按钮 ≥44px、最小字号 0.75rem；画布 `touch-action: manipulation` 防止双击缩放；320px 无横向溢出。
- **频率控制**：角色、障碍与速度由引擎按 dt 推进，不随帧率波动；跳跃为离散事件（pointerdown / 空格 keydown），无需节流；存档 4s 周期；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：只绘制同屏障碍（≤8）+ 角色 + 静态前景 / 远景，常数级绘制；HUD 仅在得分 / 速度 / 用时变化时更新。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.46 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 角色站在地面、距离 0、速度等于难度初速、障碍为空、状态 playing。
2. Given 对局进行 Then 速度随时间递增且封顶，距离与得分持续增长。
3. Given 点击画布或按空格 Then 角色起跳；空中再次操作触发二段跳；落地后次数重置。
4. Given 三次连跳 Then 第三次无效。
5. Given 地面尖刺接近 Then 不跳会被撞到并结束；跳起可越过。
6. Given 低空飞鸟接近 Then 站着通过不碰撞，跳起会撞。
7. Given 障碍从左侧出屏 Then 越过数 +1，每个障碍只计一次。
8. Given 速度达到上限 Then 不再增长但距离继续累积。
9. Given 撞击障碍 Then 对局结束且只回调一次，结算展示得分、越过数、最高速度、用时。
10. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续，角色与障碍位置不变。
11. Given 按下 Esc Then 暂停/继续；按 R 重开；暂停中按空格不跳跃。
12. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且角色 / 障碍 / 距离还原。
13. Given 320px 视口 Then 画布、操作按钮完整可见、无横向滚动、热区 ≥44px。
14. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
15. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-endless-runner-save-v1` | 未完成对局：`{v:1, difficulty, distance, score, elapsed, speed, playerY, playerVy, jumpsUsed, obstacles, ts}`；obstacles ≤8、≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-endless-runner-best-v1` | 分档最佳记录：`{easy/normal/hard: {score, distance, date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-endless-runner-stats-v1` | 累计埋点：`{plays, gamesOver, bestScore, totalDistance, obstaclesDodged, maxSpeed, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
