# 气球射击（Balloon Pop）需求文档
> 随机生成于 2026-12-08，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 34 款小游戏，点击类玩法只有「数字华容」「记忆翻牌」等慢节奏解谜，缺少**限时瞄准射击**的高频反馈品类：气球从画面底部不断升起，玩家移动准星点击击破，连击累加奖励，金色气球加分加时、炸弹气球扣分。气球射击（Balloon Pop）上手零门槛、单局 1.5~2.5 分钟、适合触屏与鼠标，作为第 35 款小游戏补齐「限时点击 + 连击」玩法。

目标：新增第 35 款 `/balloon-pop`，三档难度（限时 / 生成频率 / 上升速度 / 炸弹概率不同）、指针点击与键盘准星两种输入、连击加成与 2.5s 连击衰减、金色气球加时、炸弹扣分、准星渲染、恢复卡片、分档最佳记录、累计统计、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档、埋点与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 43 行（含 `/stack-tower`） | 【新增】追加 `/balloon-pop`，`lazy(() => import('./pages/BalloonPop'))` 独立分包 |
| 3.1 首页作品入口 39 张卡片 | 【修改】追加第 40 张卡「气球射击」→ `/balloon-pop` |
| 3.1 统计条 39 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 40 |
| 3.5 技术文档中心 registry 31 篇 | 【新增】登记 `balloon-pop` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-balloon-pop-*` 键，番茄钟 `game` 取值补充 `balloon-pop` |
| 3.x 小节 41 个 | 【新增】3.42 气球射击小节 |
| 文档头「共 35 款」 | 【修改】改为 36 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 气球射击 · Balloon Pop ────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 连击 / 剩余 / 命中 / 本档最佳
│   ├─ Canvas 场景：天空背景、上升气球、金色 / 炸弹气球、准星
│   ├─ 状态文案：命中 / 金色加时 / 炸弹扣分 / 连击中断
│   ├─ 操作：暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（得分、命中、金色、炸弹、最高连击、一言寄语、新纪录）
└─ aria-live 播报区（得分 / 连击 / 剩余时间 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|-----------|----------|
| `BalloonPopEngine.start` | 开局 | 重置分数 / 连击 / 计时 / 气球，剩余时间 = 难度限时，state='playing' | 重复 start 先重置全部状态 |
| `Engine.tick(dt)` | rAF 驱动 | 倒计时递减、气球上升与左右漂移、生成计时、连击 2.5s 衰减 | 非 playing 忽略；单帧上限 100ms 防跳帧 |
| `Engine.shoot(x, y)` | 点击/空格 | 命中判定为圆形距离 ≤ 半径 + 准星半径；取最近目标击破 | 非 playing 返回 null；未命中仅记录空枪事件 |
| 普通气球 | 命中 | 基础 10 分 + 当前连击加成（封顶 +10），连击 +1 | — |
| 金色气球 | 命中 | 30 分 + 连击加成，剩余时间 +2s（不超过难度限时） | 时间已满时只加分 |
| 炸弹气球 | 命中 | 扣 15 分（最低 0），连击清零，不结束对局 | — |
| 连击衰减 | 无命中 | 距离上次命中超过 2.5s，连击清零 | 空枪不额外惩罚 |
| 计时结束 | 剩余 ≤0 | 对局结束，结算得分 / 命中 / 金色 / 炸弹 / 最高连击 | 同局只回调一次 |
| 生成曲线 | 随时间 | 生成间隔随用时收窄（有下限）、上升速度随用时提升（封顶） | 同屏气球上限 24 |
| `Engine.pause/resume` | 暂停/继续 | 冻结倒计时、气球与连击衰减；恢复后从原状态继续 | 非 playing/非 paused 忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, difficulty, score, remaining, combo, maxCombo, hits, golds, bombs, elapsed, balloons, ts}`，≤4096 字符；恢复后进入 paused | 坏档校验失败返回 false |
| `BalloonPop.jsx` 指针 | 触控/鼠标 | `pointermove` 更新准星（坐标映射到逻辑画布），`pointerdown` 调 `shoot` | 移出画布保留最后位置，拖回继续 |
| `BalloonPop.jsx` 键盘 | 方向键 | ←→↑↓ 移动准星（rAF 匀速，不依赖按键重复），空格 / Enter 射击；Esc 暂停、R 重开 | 暂停/结束态忽略移动与射击 |
| `BalloonPop.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次 | 已暂停不重复触发 |
| `BalloonPop.jsx` 存档 | 4s 周期 | `game-balloon-pop-save-v1`：playing/paused 快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| `BalloonPop.jsx` 埋点 | 1s 防抖 + pagehide | `game-balloon-pop-stats-v1`：`{plays, gamesOver, bestScore, balloonsPopped, golds, bombs, maxCombo, updatedAt}` | 写入失败静默 |
| `BalloonPop.jsx` 最佳记录 | 结束时 | `game-balloon-pop-best-v1`：`{easy|normal|hard: {score, popped, date}}`，仅更高分覆盖 | 损坏回退空对象 |
| `BalloonPop.jsx` 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| `BalloonPop.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'balloon-pop'`，`win:true`，`level` 为「难度 · N 分」，同局仅一次 | 时长不足跳过；简单档 150s 可触发 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「气球射击」卡 → `/balloon-pop`，span 3 | — |
| `App.jsx` 路由 | 访问 `/balloon-pop` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后画布同步初始化，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、难度非法、分数/计时/连击异常、气球几何越界）→ 丢弃并新局
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算
- 本作无音效，无音频降级链路

**边界情况**：
1. 准星坐标始终夹紧在 `[0, W] × [0, H]`，指针与键盘混用时以最后一次输入为准。
2. 气球升起过程中左右漂移，触边反向；飘出顶部即移除，不扣分。
3. 同屏气球上限 24，生成间隔下限 260ms，防止性能与存档体积膨胀。
4. 剩余时间增加不超过难度限时（金色气球在满时只加分）。
5. 320px 视口画布与按钮单行不溢出；HUD 在窄屏改为 3 列换行。
6. 游戏中切后台：自动暂停，回到前台需手动继续，气球与倒计时不跳变。
7. 连击在 2.5s 无命中后自动中断，避免长时间挂机保持高倍率。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：画布 `role="img"` + 动态 `aria-label`；方向键移动准星、空格/Enter 射击，Esc 暂停、R 重开；`aria-live="polite"` 播报得分、连击、剩余与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；按钮 ≥44px、最小字号 0.75rem；画布 `touch-action: none` 防止拖动时页面滚动；320px 无横向溢出。
- **频率控制**：气球与倒计时由引擎按 dt 推进，不随帧率波动；指针 `pointermove` 只写 ref，由 rAF 统一重绘；存档 4s 周期；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：场景只绘制同屏气球（≤24）+ 准星 + 静态背景，常数级绘制；React 仅在得分/连击/剩余秒数变化时更新 HUD。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.42 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 气球为空、得分 0、连击 0、剩余时间等于难度限时、状态 playing。
2. Given 对局进行 When 时间推移 Then 气球从底部升起并左右漂移，生成间隔与上升速度随时间收紧 / 加快且有上下限。
3. Given 点击普通气球 Then 气球消失、得分 +10、连击 +1。
4. Given 连续命中数个气球 Then 每个气球得分含连击加成，最高 +10 封顶。
5. Given 2.5s 内无命中 Then 连击清零。
6. Given 命中金色气球 Then 得分 +30（含连击加成）、剩余时间 +2s，且不超过难度限时。
7. Given 命中炸弹气球 Then 扣 15 分（最低 0）、连击清零、对局继续。
8. Given 未命中任何气球 When 射击 Then 不得分、不扣分、记录空枪。
9. Given 剩余时间归零 Then 对局结束且只回调一次，结算展示得分 / 命中 / 金色 / 炸弹 / 最高连击。
10. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续，气球位置与倒计时不变。
11. Given 按下 Esc Then 暂停/继续；按 R 重开；暂停中按空格不射击。
12. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且气球与剩余时间还原。
13. Given 320px 视口 Then 画布、操作按钮完整可见、无横向滚动、热区 ≥44px。
14. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
15. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-balloon-pop-save-v1` | 未完成对局：`{v:1, difficulty, score, remaining, combo, maxCombo, hits, golds, bombs, elapsed, balloons, ts}`；balloons ≤24、≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-balloon-pop-best-v1` | 分档最佳记录：`{easy/normal/hard: {score, popped, date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-balloon-pop-stats-v1` | 累计埋点：`{plays, gamesOver, bestScore, balloonsPopped, golds, bombs, maxCombo, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
