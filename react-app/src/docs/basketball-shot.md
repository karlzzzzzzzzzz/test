# 投篮（Basketball Shot）需求文档
> 随机生成于 2026-12-10，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 37 款小游戏，街机品类已覆盖「躲避」「射击」「堆叠」「音游」，但缺少**拖拽瞄准 + 抛物线物理**的投掷玩法：玩家从篮球位置向斜上方拖拽蓄力，松手后篮球按抛物线飞行，命中篮筐得分，连中还有加成；篮筐会左右缓慢移动增加难度。投篮（Basketball Shot）操作直觉、单局 1.5~2 分钟，适合作为第 38 款小游戏补齐「抛射物理」玩法。

目标：新增第 38 款 `/basketball-shot`，三档难度（篮筐移动速度 / 限时不同）、拖拽瞄准与键盘角度力度双输入、重力抛物线、篮筐左右移动、打铁弹框、连中加成、恢复卡片、分档最佳记录、累计统计、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档、埋点与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 46 行（含 `/rhythm-tap`） | 【新增】追加 `/basketball-shot`，`lazy(() => import('./pages/BasketballShot'))` 独立分包 |
| 3.1 首页作品入口 42 张卡片 | 【修改】追加第 43 张卡「投篮」→ `/basketball-shot` |
| 3.1 统计条 42 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 43 |
| 3.5 技术文档中心 registry 34 篇 | 【新增】登记 `basketball-shot` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-basketball-shot-*` 键，番茄钟 `game` 取值补充 `basketball-shot` |
| 3.x 小节 44 个 | 【新增】3.45 投篮小节 |
| 文档头「共 38 款」 | 【修改】改为 39 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 投篮 · Basketball Shot ──────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 连中 / 剩余 / 命中 / 本档最佳
│   ├─ Canvas 场景：球场背景、篮板与篮筐、篮球、拖拽瞄准轨迹
│   ├─ 状态文案：命中 / 打铁 / 连中提示
│   ├─ 操作：暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（得分、命中/出手、命中率、最高连中、一言寄语、新纪录）
└─ aria-live 播报区（得分 / 连中 / 剩余时间 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|----------|----------|
| `BasketballShotEngine.start` | 开局 | 球回到起始点，篮筐相位归零，得分/连中/出手清零，剩余时间 = 难度限时，state='playing' | 重复 start 先重置全部状态 |
| `Engine.tick(dt)` | rAF 驱动 | 篮筐左右正弦移动；球受重力抛物运动；检测命中 / 打铁 / 出界；倒计时归零结束 | 非 playing 忽略；单帧上限 100ms 防跳帧 |
| `Engine.shoot(vx, vy)` | 拖拽松手 | 仅当球未在飞行且 playing 时发射，速度幅值封顶 1000px/s | 球在飞行或非 playing 返回 false |
| 命中判定 | 每帧 | 球心自上而下穿过篮筐线且水平偏差在筐内宽度内记命中 | 每球只判定一次（resolved 标记） |
| 打铁弹框 | 碰撞 | 球与左右筐沿圆形碰撞时按法线反弹（恢复系数 0.55），可继续落入或弹出 | 弹框不直接判负，出界才记 miss |
| 计分 | 命中 | 基础 2 分 + 连中加成 `min(连中,3)`（首球 2、连中第 2 球 3、第 3 球 4、第 4 球起 5） | 得分上限 999999 |
| 连中 | 命中/打铁 | 命中连中 +1，打铁或出界清零 | 连中用于加成与 HUD 展示 |
| 球权 | 出界 | 球飞出屏幕或落出底部后回到起始点，等待下一投 | 每球只记一次 miss |
| 键盘瞄准 | 方向键 | ← → 调整角度（25°~75°）、↑ ↓ 调整力度（300~950px/s），空格发射 | 球飞行中不响应 |
| `Engine.pause/resume` | 暂停/继续 | 冻结篮筐、球与倒计时；恢复后从原状态继续 | 非 playing/非 paused 忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, difficulty, score, streak, maxStreak, shots, made, remaining, ball:{x,y,vx,vy,active}, hoopPhase, aim:{angle,power}, elapsed, ts}`，≤4096 字符；恢复后进入 paused | 坏档校验失败返回 false |
| `BasketballShot.jsx` 指针 | 触控/鼠标 | 球就绪时在画布按下拖动，松手按「起点-终点」向量映射速度发射 | 拖动距离 < 16px 视为取消 |
| `BasketballShot.jsx` 键盘 | 方向键 + 空格 | 调整引擎瞄准角度/力度并发射；Esc 暂停、R 重开 | 暂停/结束态忽略 |
| `BasketballShot.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次 | 已暂停不重复触发 |
| `BasketballShot.jsx` 存档 | 4s 周期 | `game-basketball-shot-save-v1`：playing/paused 快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| `BasketballShot.jsx` 埋点 | 1s 防抖 + pagehide | `game-basketball-shot-stats-v1`：`{plays, gamesOver, bestScore, baskets, shots, maxStreak, updatedAt}` | 写入失败静默 |
| `BasketballShot.jsx` 最佳记录 | 结束时 | `game-basketball-shot-best-v1`：`{easy|normal|hard: {score, baskets, date}}`，仅更高分覆盖 | 损坏回退空对象 |
| `BasketballShot.jsx` 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| `BasketballShot.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'basketball-shot'`，`win:true`，`level` 为「难度 · N 分」，同局仅一次 | 时长不足跳过；简单档 150s 可触发 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「投篮」卡 → `/basketball-shot`，span 3 | — |
| `App.jsx` 路由 | 访问 `/basketball-shot` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后画布同步初始化，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、难度非法、分数/计时/球坐标异常）→ 丢弃并新局
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算
- 本作无音效，无音频降级链路

**边界情况**：
1. 拖拽向量映射速度后幅值封顶 1000px/s，防止一甩飞天。
2. 球飞行中不响应新拖拽与空格，避免同球重复发射。
3. 打铁后球可能仍落入筐内，命中判定以「是否穿过筐线」为准而非是否碰框。
4. 球出界后自动回到起始点，倒计时继续，不额外扣时。
5. 320px 视口画布与按钮单行不溢出；HUD 在窄屏改为 3 列换行。
6. 游戏中切后台：自动暂停，回到前台需手动继续，球与篮筐位置不跳变。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：画布 `role="img"` + 动态 `aria-label`；方向键调整角度/力度、空格发射，Esc 暂停、R 重开；`aria-live="polite"` 播报得分、连中、剩余与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；按钮 ≥44px、最小字号 0.75rem；画布 `touch-action: none` 防止拖拽时页面滚动；320px 无横向溢出。
- **频率控制**：球与篮筐由引擎按 dt 推进，不随帧率波动；指针 `pointermove` 只写 ref，由 rAF 统一重绘；存档 4s 周期；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：仅绘制篮筐、球、瞄准轨迹（≤14 个采样点）与静态背景，常数级绘制；HUD 仅在得分/连中/剩余秒数变化时更新。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.45 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 球在起始点、得分 0、连中 0、出手 0、剩余时间等于难度限时、状态 playing。
2. Given 对局进行 When 时间推移 Then 篮筐左右正弦移动，球飞行时受重力加速下坠。
3. Given 球自上而下穿过篮筐且水平在筐内 Then 记命中、得分 +2、连中 +1、命中数 +1。
4. Given 连续命中 Then 得分加成递增并在第 4 球起封顶 +3。
5. Given 球撞到筐沿 Then 速度按法线反弹，仍可能落入筐内。
6. Given 球飞出屏幕或落出底部 Then 该球记 miss、连中清零、球回到起点。
7. Given 球在飞行中 When 再次拖拽或按空格 Then 不发射。
8. Given 按 ← → ↑ ↓ Then 角度与力度在范围内调整；空格发射。
9. Given 剩余时间归零 Then 对局结束且只回调一次，结算展示得分、命中/出手、命中率、最高连中。
10. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续，球与篮筐位置不变。
11. Given 按下 Esc Then 暂停/继续；按 R 重开；暂停中按空格不发射。
12. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且球与篮筐位置还原。
13. Given 320px 视口 Then 画布、操作按钮完整可见、无横向滚动、热区 ≥44px。
14. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
15. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-basketball-shot-save-v1` | 未完成对局：`{v:1, difficulty, score, streak, maxStreak, shots, made, remaining, ball:{x,y,vx,vy,active}, hoopPhase, aim:{angle,power}, elapsed, ts}`；≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-basketball-shot-best-v1` | 分档最佳记录：`{easy/normal/hard: {score, baskets, date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-basketball-shot-stats-v1` | 累计埋点：`{plays, gamesOver, bestScore, baskets, shots, maxStreak, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
