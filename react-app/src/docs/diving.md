# 潜水（Diving）需求文档

> 随机生成于 2026-12-26，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 51 款小游戏，海洋题材只有冲浪（横向浪尖冲刺），缺少**纵向下潜 + 资源管理**的潜水体验。潜水（Diving）把「深度推进、氧气消耗、障碍规避、收集物奖励」组合成一条不断加压的纵向通道：潜水员持续下潜，岩石随水流迎面升起，珍珠加分、气泡补氧、岩石扣氧，氧气耗尽即结束，抵达目标深度即完成一次下潜。

目标：新增第 52 款 `/diving`，三档难度（简单 220m / 普通 320m / 困难 420m）、随深度递增的下潜速度与氧气消耗、珍珠连击加成、岩石扣氧与 0.9s 无敌帧、气泡补氧、氧气耗尽与抵达目标深度双结束条件、完整埋点（下潜局数 / 珍珠 / 气泡 / 撞击 / 最高连击）、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档，并满足键盘可操作性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表已登记 58 条应用路由 | 【新增】追加 `/diving`，`lazy(() => import('./pages/Diving'))` 独立分包 |
| 3.1 首页作品入口 55 张卡片 | 【修改】追加第 56 张卡「潜水」→ `/diving` |
| 3.1 统计条 55 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 56 |
| 3.5 技术文档中心 registry 47 篇 | 【新增】登记 `diving` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-diving-*` 键，番茄钟 `game` 取值补充 `diving` |
| 3.x 小节 57 个 | 【新增】3.58 潜水小节 |
| 文档头「共 51 款」 | 【修改】改为 52 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 潜水 · Diving ──────────────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始下潜
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 深度·目标 / 氧气 / 连击 / 珍珠
│   ├─ 画布：深海渐变 + 光束 + 上升气泡 + 岩石/珍珠/气泡 + 潜水员 + 氧气条
│   ├─ 操作：← → 移动（或拖动）· 暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（抵达目标深度/氧气耗尽、得分、深度、珍珠、连击、气泡、撞击、新纪录、一言寄语）
└─ aria-live 播报区（深度 / 氧气 / 珍珠 / 事件结果）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|----------|----------|
| `DivingEngine.start` | 开局 | 潜水员回到中线、氧气满、深度/得分/连击/埋点归零、生成计时器 0.6s，state='playing' | 难度非法回退 normal |
| `Engine.tick(dt)` | rAF 驱动 | ≤1/120s 子步推进：潜水员移动 → 无敌帧 / 深度 / 氧气 → 生成障碍 → 障碍上移与碰撞 → 越界清理 → 目标深度判定 | 非 playing 忽略；单帧上限 100ms |
| 下潜 | 自动 | `depth += speed × dt × 0.1`；`speed = 基础速度 + min(60, depth × 0.12)`；深度 ≥ 目标深度 → 结束（reason='finish'）并追加 `氧气(整值) × 10` | 同局只结算一次 |
| 氧气 | 自动 | `oxygen -= drain × (1 + depth / goalDepth × 0.25) × dt`；氧气 ≤ 0 → 结束（reason='oxygen'） | 同局只结算一次 |
| `Engine.setTargetX(x)` | 指针拖动 / 点击 | 设定潜水员目标横坐标并平滑趋近，夹在 `[15, 465]` | 非 playing 或非有限数返回 false |
| `Engine.setMove(dir)` | ← → / A D | dir ∈ [-1, 1]，以 220px/s 横向移动，与指针共用边界 | 零或非有限数视为不移动 |
| 障碍生成 | 自动 | 每 `max(0.35, spawnInterval - depth × 0.0004)` 秒生成 1 个；rng 权重：岩石 44% / 珍珠 34% / 气泡 22%；从底部升入，升出顶部后清理 | 单帧最多补生 4 个，防卡顿雪崩 |
| 岩石碰撞 | 自动 | 圆心距 < 岩石半径 + 潜水员半径且无敌帧归零 → 氧气扣 `rockDamage`、连击清零、撞击 +1、无敌 0.9s；岩石无论是否扣血都移除 | 无敌帧内只移除岩石不扣血 |
| 珍珠收集 | 自动 | 得分 `+50 + min(连击-1, 5) × 10`（先连击 +1 再计分），珍珠 +1，最高连击同步 | 同一珍珠只计一次 |
| 气泡收集 | 自动 | 氧气 `+22`，封顶 100，气泡 +1；连击保持 | 满氧时仍计数 |
| `Engine.pause/resume` | 暂停/继续 | 冻结潜水员、障碍、深度、氧气与无敌帧 | 非对应态忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1,difficulty,state,x,oxygen,depth,score,pearls,combo,maxCombo,hits,bubbles,invuln,elapsed,spawnTimer,nextId,obstacles:[{id,type,x,y,r}],ts}`；≤4096 字符；恢复后进入 paused | 版本、难度、坐标/计数/障碍字段不符返回 false |
| 页面存档 | 2s 周期 | `game-diving-save-v1`：playing/paused 且 elapsed > 0 时写快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| 页面埋点 | 1s 防抖 + pagehide | `game-diving-stats-v1`：`{plays,gamesOver,bestScore,pearls,bubbles,hits,maxCombo,updatedAt}` | 写入失败静默 |
| 最佳记录 | 结束时 | `game-diving-best-v1`：`{easy/normal/hard:{score,depth,pearls,date}}`，仅更高分覆盖 | 损坏回退空对象 |
| 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'diving'`，`win` 取是否抵达目标深度 | 时长不足跳过；同局只结算一次 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「潜水」卡 → `/diving`，span 3 | — |
| `App.jsx` 路由 | 访问 `/diving` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入下潜后初始化引擎并挂载 Canvas，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态。
- 存档损坏（版本、难度、氧气/深度越界、障碍列表非法）→ 丢弃并允许新局。
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接。
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算。
- 本作无音效，无音频降级链路。

**边界情况**：
1. 无敌帧 0.9s 内再次碰到岩石：岩石被移除，但不扣氧、不重置连击、不累加撞击。
2. 满氧（100）时吃到气泡：仍计入气泡数，氧气保持 100。
3. 氧气扣到 0 与抵达目标深度发生在同一子步时，以「氧气耗尽偏负判定」为准：先判氧气再判深度。
4. 珍珠连击加成封顶为 `min(连击-1, 5) × 10`，第 7 颗起单颗固定 100 分。
5. 障碍生成计时器在暂停期间冻结，恢复后从原计时继续。
6. 潜水员横向移动夹在 `[15, 465]`，贴边不会越出画布。
7. 320px 视口：画布按 `aspect-ratio` 缩放、HUD 换列、按钮不溢出。
8. 游戏中切后台自动暂停，回到前台需手动继续，氧气与深度不跳变。
9. **回退能力**：提供「暂停后继续（保留全部进度）」「重开 (R) 回到本档开局」「返回菜单回开始屏」三级回退入口。

## 6. 非功能需求

- **切后台/失焦**：`visibilitychange(hidden)` + `window blur` 双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：← → / A D 横向移动，Esc 暂停，R 重开；画布 `role="img"` 提供完整状态描述；`aria-live` 播报深度、氧气、珍珠数与结算结果；`:focus-visible` 焦点环。
- **移动端（约束卡①）**：容器 `max-width:520px`、画布 `aspect-ratio:16/9` 百分比自适应；普通按钮 ≥44px、遮罩按钮 ≥44px、最小字号 0.75rem；画布 `touch-action:none`，横向拖动/点击即移动；320px 无横向溢出。
- **频率控制**：物理按 dt 与 ≤1/120s 子步推进（单帧上限 100ms）；障碍生成间隔随深度递减；存档 2s 周期 + 暂停/结束/pagehide 落盘；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：画布只绘制背景、光束、气泡粒子（复用固定数组）、障碍（上限 40）与潜水员，无对象池需求；HUD 只在整数字段变化时 setState；DPR 上限 2。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **埋点（约束卡③）**：下潜局数与结算、珍珠、气泡、撞击、最高连击累计入 `game-diving-stats-v1`，结算屏展示本局数据。
- **与基线联动（约束卡②）**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.58 小节、第 4 节 3 个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 得分 0、珍珠 0、氧气 100、深度 0、状态 playing。
2. Given 正常下潜 When 时间推进 Then 深度增加、氧气按 `drain × (1 + depth/goalDepth × 0.25)` 下降。
3. Given 指针拖到右侧 When 进入对局 Then 潜水员平滑向右移动且被夹在 `[15, 465]`。
4. Given 按住方向键 When 移动 Then 潜水员按 220px/s 横向移动，松开停止。
5. Given 潜水员碰到珍珠 When 收集 Then 珍珠 +1、连击 +1、得分 +50 + min(连击-1,5)×10。
6. Given 连击已达 5 以上 When 再收珍珠 Then 单颗得分固定为 100。
7. Given 无敌帧归零 When 碰到岩石 Then 氧气扣当前档位伤害、连击清零、撞击 +1、进入 0.9s 无敌。
8. Given 无敌帧未归零 When 再次碰到岩石 Then 岩石被移除但不扣氧、不重置连击。
9. Given 氧气 95 When 吃到气泡 Then 氧气变为 100、气泡 +1。
10. Given 氧气扣至 0 When 下潜中 Then 立即结束（reason='oxygen'）、判定失败。
11. Given 深度达到目标 When 再推进 Then 立即结束（reason='finish'）、追加 `氧气(整值) × 10` 并判定胜利。
12. Given 障碍升出画布顶部 When 继续推进 Then 障碍被清理且列表长度有上限。
13. Given 下潜中按 Esc 或切后台 When 暂停 Then 深度、氧气、障碍位置与生成计时冻结；恢复后从原局面继续。
14. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且深度、氧气、得分、连击、障碍列表完整还原。
15. Given 键盘用户 When 操作页面 Then 方向键可移动、Esc 可暂停、R 可重开，且 `aria-live` 可读出深度与氧气。
16. Given 320px 视口 Then 画布、HUD 与操作按钮完整可见、无横向滚动、热区满足尺寸地板。
17. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-diving-save-v1` | 未完成对局：引擎快照 `{v:1,difficulty,state,x,oxygen,depth,score,pearls,combo,maxCombo,hits,bubbles,invuln,elapsed,spawnTimer,nextId,obstacles:[{id,type,x,y,r}],ts}`；≤4096 字符、24h TTL、elapsed>0 才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 | 持久 TTL 24h |
| `game-diving-best-v1` | 分档最佳记录：`{easy/normal/hard:{score,depth,pearls,date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-diving-stats-v1` | 累计埋点：`{plays,gamesOver,bestScore,pearls,bubbles,hits,maxCombo,updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
