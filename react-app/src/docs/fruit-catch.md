# 接水果（Fruit Catch）需求文档
> 随机生成于 2026-12-04，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 31 款小游戏，街机类以「反应速度」与「路径规划」为主，但缺少**横向移动接物**的手感品类：玩家控制底部篮子左右移动，接住从顶部下落的水果得分、避开炸弹，落速与生成频率随时间递增。接水果（Fruit Catch）规则极简、单局短、随时可暂停，适合作为第 32 款小游戏补齐「移动接物」玩法。

目标：新增第 32 款 `/fruit-catch`，三档难度（基础落速 / 生成间隔 / 炸弹概率 / 篮子宽度不同）、指针拖动与键盘方向键双控、接住水果加分与连击倍率、接到炸弹扣命、漏接水果重置连击、随时间递增的难度曲线、恢复卡片、分档最佳记录、累计统计、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档、埋点与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 40 行（含 `/stick-hero`） | 【新增】追加 `/fruit-catch`，`lazy(() => import('./pages/FruitCatch'))` 独立分包 |
| 3.1 首页作品入口 36 张卡片 | 【修改】追加第 37 张卡「接水果」→ `/fruit-catch` |
| 3.1 统计条 36 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 37 |
| 3.5 技术文档中心 registry 28 篇 | 【新增】登记 `fruit-catch` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-fruit-catch-*` 键，番茄钟 `game` 取值补充 `fruit-catch` |
| 3.x 小节 38 个 | 【新增】3.39 接水果小节 |
| 文档头「共 32 款」 | 【修改】改为 33 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 接水果 · Fruit Catch ────────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 连击 / 生命 / 用时 / 本档最佳
│   ├─ Canvas 场景：背景、下落水果/炸弹、底部篮子
│   ├─ 状态文案：接住加分 / 连击 / 接到炸弹 / 漏接
│   ├─ 操作：暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（原因、得分、最高连击、用时、一言寄语、新纪录）
└─ aria-live 播报区（得分 / 生命 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|-----------|----------|
| `FruitCatchEngine.start` | 开局 | 重置分数/生命/连击/下落物，篮子居中，state='playing' | 重复 start 先重置全部状态 |
| `Engine.tick(dt, input)` | rAF 驱动 | `input.left/right` 驱动篮子键盘移动；推进下落物 y、生成计时、难度曲线、碰撞与漏接判定 | 非 playing 忽略；单帧上限 100ms 防跳帧 |
| `Engine.setBasketX` | 指针 | 指针在画布上移动时篮子 x 直接跟随（夹紧到画布内） | 非 playing 忽略 |
| 下落物生成 | 定时 | 生成间隔随时间递减（有下限）；随机 x；按概率选普通水果 / 金色水果 / 炸弹 | 同屏物品数有上限，避免堆满 |
| 接住判定 | 碰撞 | 物品中心越过篮子顶线且 x 落在篮子宽度内 → 接住 | 每物品只判定一次 |
| 计分 | 接住 | 普通水果 10 + 连击奖励，金色 50；连击每接 1 个 +1，漏接水果或接炸弹清零 | 连击倍率封顶避免溢出 |
| 生命 | 炸弹 | 接到炸弹 -1 命并清零连击；生命为 0 → 结束 | 简单难度 4 命，普通/困难 3 命 |
| 难度曲线 | 随时间 | 落速随用时线性增长（封顶）、生成间隔递减（有下限）、炸弹概率微增（封顶） | 简单/普通/困难基础值不同 |
| `Engine.pause/resume` | 暂停/继续 | 冻结下落与生成；恢复后从原状态继续 | 非 playing/非 paused 忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, difficulty, score, lives, combo, basketX, items, elapsed, ts}`，≤4096 字符；恢复后进入 paused | 坏档校验失败返回 false |
| `FruitCatch.jsx` 指针 | 触控/鼠标 | 画布 `pointermove` 调 `setBasketX`，手指拖动篮子 | 移出画布仍夹紧，不丢帧 |
| `FruitCatch.jsx` 键盘 | 方向键 | ←/→ 或 A/D 每帧移动篮子（按住 repeat 由 rAF 统一驱动，不依赖 key repeat）；Esc 暂停、R 重开 | 暂停/结束态忽略移动键 |
| `FruitCatch.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次 | 已暂停不重复触发 |
| `FruitCatch.jsx` 存档 | 800ms 防抖 | `game-fruit-catch-save-v1`：playing/paused 任意阶段快照 + elapsed，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| `FruitCatch.jsx` 埋点 | 1s 防抖 + pagehide | `game-fruit-catch-stats-v1`：`{plays, gamesOver, bestScore, fruitsCaught, bombsHit, maxCombo, updatedAt}` | 写入失败静默 |
| `FruitCatch.jsx` 最佳记录 | 结束时 | `game-fruit-catch-best-v1`：`{easy|normal|hard: {score, combo, date}}`，仅更高分覆盖 | 损坏回退空对象 |
| `FruitCatch.jsx` 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| `FruitCatch.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'fruit-catch'`，`win:false`，`level` 为「难度 · N 分」，同局仅一次 | 时长不足跳过 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「接水果」卡 → `/fruit-catch`，span 3 | — |
| `App.jsx` 路由 | 访问 `/fruit-catch` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后画布同步初始化，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、难度非法、分数/生命/连击关系异常、物品几何越界）→ 丢弃并新局
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算
- 本作无音效，无音频降级链路

**边界情况**：
1. 篮子宽度随难度不同（简单更宽），移动时夹紧到 `[basketW/2, W - basketW/2]`。
2. 同屏下落物上限 24，防止性能与存档体积膨胀。
3. 320px 视口画布与按钮单行不溢出；HUD 在窄屏改为 3 列换行。
4. 游戏中切后台：自动暂停，回到前台需手动继续，下落物位置不跳变。
5. 金色水果概率低（≤8%），炸弹概率封顶 32%，避免不可玩。
6. 键盘与指针可混用，最后一次输入决定篮子位置。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：画布 `role="img"` + 动态 `aria-label`；←/→/A/D 移动篮子，Esc 暂停、R 重开；`aria-live="polite"` 播报得分、生命与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；按钮 ≥44px、最小字号 0.75rem；画布 `touch-action: none` 防止拖动时页面滚动；320px 无横向溢出。
- **频率控制**：生成间隔与落速由引擎按 dt 推进，不随帧率波动；指针 `pointermove` 直接写 x（天然节流于 rAF 重绘）；存档 800ms 防抖；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：场景只绘制同屏物品（≤24）+ 篮子，常数级绘制；状态由 ref 承载，React 每秒最多更新一次用时与 HUD 数值变化。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.39 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 篮子居中、生命满、分数 0、状态 playing。
2. Given 指针在画布上移动 When 拖动 Then 篮子 x 跟随指针并夹紧在画布内。
3. Given 按住 ←/→ When 持续按住 Then 篮子匀速左右移动，松开停止。
4. Given 水果下落到篮子顶线且 x 在篮子内 Then 接住并加分，连击 +1。
5. Given 金色水果被接住 Then 加 50 分（不计入普通连击倍率的普通分）。
6. Given 炸弹被接住 Then 生命 -1、连击清零；生命为 0 时游戏结束。
7. Given 水果漏过底部 Then 连击清零，不扣命。
8. Given 对局进行 When 时间增加 Then 落速变快、生成间隔变短，炸弹概率微增但均有上限。
9. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续，下落物位置不变。
10. Given 按下 Esc Then 暂停/继续；按 R 重开；暂停中按方向键不移动篮子。
11. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且下落物位置还原。
12. Given 320px 视口 Then 画布、操作按钮完整可见、无横向滚动、热区 ≥44px。
13. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
14. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-fruit-catch-save-v1` | 未完成对局：`{v:1, difficulty, score, lives, combo, basketX, items, elapsed, ts}`；≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-fruit-catch-best-v1` | 分档最佳记录：`{easy/normal/hard: {score, combo, date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-fruit-catch-stats-v1` | 累计埋点：`{plays, gamesOver, bestScore, fruitsCaught, bombsHit, maxCombo, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
