# 射箭（Archery）需求文档

> 随机生成于 2026-12-14，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 42 款小游戏，街机品类已覆盖「躲避 / 射击 / 堆叠 / 音游 / 抛射 / 跑酷 / 反弹 / 走位反击」，但缺少**瞄准 + 风力预判**的精准射击玩法：靶面固定区域内随机游走，玩家在底部原点瞄准，箭矢沿直线飞出，途中被横向风力推偏，越远的靶点偏移越大。射箭（Archery）把「瞄准」与「读风」结合，单局 1.5~2.5 分钟，作为第 43 款小游戏补齐「精准瞄准 + 环境干扰」玩法。

目标：新增第 43 款 `/archery`，三档难度（限时 / 靶面大小 / 风力上限不同）、指针拖动瞄准与键盘准星微调、点击 / 空格射箭配冷却、按环数计分、连击奖励、靶点每次落点后重定位、风向指示、命中 / 环数实时播报、恢复卡片、分档最佳记录、累计统计、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档、埋点与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 49 行（含 `/dodgeball`） | 【新增】追加 `/archery`，`lazy(() => import('./pages/Archery'))` 独立分包 |
| 3.1 首页作品入口 46 张卡片 | 【修改】追加第 47 张卡「射箭」→ `/archery` |
| 3.1 统计条 46 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 47 |
| 3.5 技术文档中心 registry 38 篇 | 【新增】登记 `archery` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-archery-*` 键，番茄钟 `game` 取值补充 `archery` |
| 3.x 小节 48 个 | 【新增】3.49 射箭小节 |
| 文档头「共 42 款」 | 【修改】改为 43 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 射箭 · Archery ──────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 剩余 / 命中率 / 连击 / 最佳
│   ├─ Canvas 场景：靶面环带、弓与箭、瞄准准星与虚线、飞行箭矢、风向粒子
│   ├─ 状态文案：命中环数 / 失手 / 风向变化
│   ├─ 操作：射箭 (空格) · 暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（得分、命中率、最高连击、一言寄语、新纪录）
└─ aria-live 播报区（得分 / 剩余 / 命中率 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|----------|----------|
| `ArcheryEngine.start` | 开局 | 重置得分 / 连击 / 计时 / 箭数 / 命中数 / 靶心数，靶点重定位，准星归位，state='playing' | 重复 start 先重置全部状态 |
| `Engine.tick(dt)` | rAF 驱动 | 箭矢积分（风力横向加速）、按靶心 y 平面求交点与偏心距、环数判定、冷却与重定位计时、倒计时 | 非 playing 忽略；单帧上限 100ms 防跳帧 |
| `Engine.setAim(x,y)` | 指针/键盘 | 准星位置夹紧在 `[10, W-10] × [40, ORIGIN_Y-40]` | 非 playing/paused 忽略 |
| `Engine.shoot(x,y)` | 点击/空格 | 无飞行箭矢且冷却归零时，从弓位朝准星方向发射，重置风向，箭数 +1 | 冷却中 / 已有箭在飞 / 非 playing 返回 false |
| 箭矢飞行 | 物理 | 方向单位向量 × 速度；每帧 `vx += wind × WIND_ACCEL × dt`，位置积分 | — |
| 命中判定 | 几何 | 箭矢跨越靶心 y 平面时线性插值求 x，`dist = |x - target.x|`，按环带阈值计 10/8/6/4/2 分 | 未跨平面即飞出边界（y<-20 或 x 出界）判失手 0 分 |
| 连击奖励 | 计分 | 连续命中累加连击，每满 3 次额外 +5，断连归零 | 失手立即断连 |
| 靶点重定位 | 每箭结算后 | 在 `x ∈ [60, W-60]`、`y ∈ [90, 200]` 内随机，靶半径由难度决定 | 重定位后清空飞行箭矢 |
| 风向 | 每箭发射时 | `wind = (rng×2-1) × windMax`，HUD 以「←← / ← / 无风 / → / →→」指示 | — |
| 限时 | 倒计时 | 剩余时间归零结束 | 同局只回调一次 |
| `Engine.pause/resume` | 暂停/继续 | 冻结箭矢、冷却、重定位与倒计时；恢复后从原状态继续 | 非 playing/非 paused 忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, difficulty, score, streak, bestStreak, arrows, hits, bullseyes, remaining, elapsed, target, wind, aim, cooldown, arrow, ts}`，≤4096 字符；恢复后进入 paused | 坏档校验失败返回 false |
| `Archery.jsx` 指针 | 触控/鼠标 | 画布 `pointerdown` 先定位准星再射箭；`pointermove`（含 window 级）只更新准星 | 非 playing 忽略 |
| `Archery.jsx` 键盘 | 方向键 | ← → ↑ ↓ / WASD 微调准星；空格 / Enter 射箭；Esc 暂停、R 重开 | 暂停/结束态忽略 |
| `Archery.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次 | 已暂停不重复触发 |
| `Archery.jsx` 存档 | 4s 周期 | `game-archery-save-v1`：playing/paused 快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| `Archery.jsx` 埋点 | 1s 防抖 + pagehide | `game-archery-stats-v1`：`{plays, gamesOver, bestScore, hits, bullseyes, updatedAt}` | 写入失败静默 |
| `Archery.jsx` 最佳记录 | 结束时 | `game-archery-best-v1`：`{easy|normal|hard: {score, hits, date}}`，仅更高分覆盖 | 损坏回退空对象 |
| `Archery.jsx` 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| `Archery.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'archery'`，`win:true`，`level` 为「难度 · M 分 · 命中 N」 | 时长不足跳过；简单档 150s 可触发 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「射箭」卡 → `/archery`，span 3 | — |
| `App.jsx` 路由 | 访问 `/archery` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后画布同步初始化，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、难度非法、得分/计数异常、靶点或准星越界、箭矢字段非法）→ 丢弃并新局
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算
- 本作无音效，无音频降级链路

**边界情况**：
1. 冷却未结束或已有箭在飞时 `shoot()` 无效，箭头按钮保持禁用提示。
2. 准星被夹紧在靶面上方区域，向下拖到弓位以下不会产生水平/向后射击。
3. 靶点每次结算后重定位，避免固定点位刷分；越远的靶（y 更小）受风力偏移越大，读风更重要。
4. 箭矢飞出左右边界或穿过顶部计为失手（0 分），不计入命中率分子但计入分母。
5. 连击满 3 的整数倍时给 +5 奖励，失手立即断连。
6. 320px 视口画布与按钮单行不溢出；HUD 在窄屏改为 3 列换行。
7. 游戏中切后台：自动暂停，回到前台需手动继续，箭矢与准星位置不跳变。
8. **回退能力**：实时飞行不支持逐帧撤销；提供「暂停后继续（保留全部进度）」「重开 (R) 回本档开局」「返回菜单回开始屏」三级回退入口，误触操作可快速回到上一个稳定状态。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：画布 `role="img"` + 动态 `aria-label`；← → ↑ ↓ 微调准星、空格射箭，Esc 暂停、R 重开；`aria-live="polite"` 播报得分、剩余、命中率与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；按钮 ≥44px、最小字号 0.75rem；画布 `touch-action: none` 防止拖动时页面滚动；320px 无横向溢出。
- **频率控制**：箭矢与倒计时由引擎按 dt 推进，不随帧率波动；指针移动只写准星坐标，由 rAF 统一重绘；射箭冷却由引擎计时；存档 4s 周期；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：每帧绘制静态靶面（5 个同心圆）+ 单支飞行箭矢 + 准星 + 风向粒子，常数级绘制；HUD 仅在得分 / 剩余秒 / 命中率 / 连击变化时更新。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.49 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 得分 0、连击 0、剩余时间等于难度限时、靶点已生成、准星居中、状态 playing。
2. Given 无风且准星对准靶心 When 射箭 Then 箭矢沿直线命中靶心，得 10 分。
3. Given 冷却未结束 When 再次调用 shoot Then 返回 false 且不新增飞行箭矢。
4. Given 有风 When 射箭 Then 箭矢被横向推偏，偏心距随飞行距离增大而增大，得分随之降低。
5. Given 箭矢偏心距落在环带阈值内 Then 按 10/8/6/4/2 计分；超出靶面为 0 分（失手）。
6. Given 连续命中 3 次 Then 额外 +5 奖励分并播报连击；一旦失手连击归零。
7. Given 每箭结算完成 Then 靶点在允许区域内重新定位，冷却进入倒计时。
8. Given 剩余时间归零 Then 对局结束且只回调一次，结算展示得分、命中率、最高连击。
9. Given 按 ← → ↑ ↓ Then 准星在边界内移动；指针拖动时准星跟随指针位置。
10. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续，箭矢与准星位置不变。
11. Given 按下 Esc Then 暂停/继续；按 R 重开；暂停中按空格不射箭。
12. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且得分 / 靶点 / 准星 / 冷却还原。
13. Given 320px 视口 Then 画布、操作按钮完整可见、无横向滚动、热区 ≥44px。
14. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
15. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-archery-save-v1` | 未完成对局：`{v:1, difficulty, score, streak, bestStreak, arrows, hits, bullseyes, remaining, elapsed, target:{x,y}, wind, aim:{x,y}, cooldown, arrow:null\|{x,y,vx,vy}, ts}`；≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-archery-best-v1` | 分档最佳记录：`{easy/normal/hard: {score, hits, date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-archery-stats-v1` | 累计埋点：`{plays, gamesOver, bestScore, hits, bullseyes, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
