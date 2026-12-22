# 滑板（Skateboard）需求文档

> 随机生成于 2026-12-22，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 48 款小游戏，动作类已有冲浪、跑酷、躲避等题材，但缺少**蓄力起跳 + 空中特技**的滑板体验。滑板（Skateboard）以「左右走位躲障、蓄力跳跃跨越沟壑、落地完成翻板特技」为核心：滑道持续向左滚动，玩家左右移动调整落点，按住蓄力、松开起跳，空中按翻板键累计旋转角度，落地角度为整圈时视为特技成功并加分，否则摔倒掉命。

目标：新增第 49 款 `/skateboard`，三档难度（简单 45s / 普通 55s / 困难 65s）、蓄力跳物理、路障/沟壑/金币三类赛道物件、翻板特技与连击乘数、撞后无敌帧、掉入沟壑即结束、分档最佳记录、累计埋点、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档，并满足键盘可操作性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表已登记 56 条应用路由 | 【新增】追加 `/skateboard`，`lazy(() => import('./pages/Skateboard'))` 独立分包 |
| 3.1 首页作品入口 52 张卡片 | 【修改】追加第 53 张卡「滑板」→ `/skateboard` |
| 3.1 统计条 52 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 53 |
| 3.5 技术文档中心 registry 44 篇 | 【新增】登记 `skateboard` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-skateboard-*` 键，番茄钟 `game` 取值补充 `skateboard` |
| 3.x 小节 54 个 | 【新增】3.55 滑板小节 |
| 文档头「共 48 款」 | 【修改】改为 49 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 滑板 · Skateboard ─────────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 生命 / 连击 / 距离 / 剩余时间
│   ├─ 滑道画布：滚动地面 + 路障 / 沟壑 / 金币 + 滑板者 + 蓄力条 + 旋转指示
│   ├─ 操作：蓄力起跳 (空格/按住) · 翻板 (↑) · 暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（摔倒/掉沟/超时、得分、距离、特技圈数、最高连击、新纪录、一言寄语）
└─ aria-live 播报区（得分 / 生命 / 连击 / 剩余时间）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|----------|----------|
| `SkateEngine.start` | 开局 | 玩家回到地面中央、生命/连击/距离归零、剩余时间取难度配置、清空物件与蓄力，state='playing' | 难度非法回退 normal |
| `Engine.tick(dt)` | rAF 驱动 | ≤1/120s 子步推进：重力与跳跃、地面滚动与距离累加、物件左移与按距离生成、碰撞与沟壑判定、剩余时间扣减、无敌帧递减 | 非 playing 忽略；单帧上限 100ms |
| `Engine.setMove(dir)` | ← → / A D / 指针横向 | dir ∈ [-1,1]，按 260px/s 移动玩家横向位置并夹紧到滑道内边界 | 非 playing 或非有限数返回 false |
| `Engine.chargeStart` | 按住空格 / 按住画面 | 仅地面可蓄力：charging=true，蓄力量按 `dt/0.7` 递增，上限 1 | 空中或非 playing 返回 false |
| `Engine.chargeRelease` | 松开 | 地面且蓄力中 → 起跳：初速 `-(420 + 300 × 蓄力量)`，清空蓄力；未蓄力时返回 false | 空中松开不触发 |
| `Engine.spin()` | ↑ / 点击「翻板」 | 仅空中可翻板：旋转角 +180°（上限 720°），并记录空中翻板次数 | 地面或非 playing 返回 false |
| 落地结算 | 自动 | 由空中转为触地瞬间：旋转角为 360 的整倍数且 ≥360 → 特技成功，`圈数 = 角度/360`，得分 `200 × 圈数 × 连击倍率`，连击 +1（上限 5）；否则摔倒：生命 -1、连击清零、进入 1.2s 无敌帧 | 摔倒后角度清零 |
| 路障碰撞 | 实时 | 玩家矩形与路障矩形相交 → 生命 -1、连击清零、进入 1.2s 无敌帧、速度惩罚（距离计分不变） | 无敌帧内不重复扣血 |
| 沟壑判定 | 实时 | 玩家触地且横向位置落在沟壑区间内 → 立即结束（reason='fall'） | 同一局只结算一次 |
| 金币收集 | 实时 | 玩家矩形与金币相交 → 得分 +50、金币数 +1、金币移除 | 已收集不再判定 |
| 生成规则 | 按距离 | 每 `gapEvery` 距离生成一段沟壑（宽度随难度 70~120px），每 `hurdleEvery` 生成路障，金币按间隔散布；物件之间保留至少 120px 安全间距 | 同时在场物件 ≤ 30 |
| 速度 | 实时 | `conf.speed + 距离/40`，上限 `conf.maxSpeed`；距离越远滚得越快 | 速度不溢出 |
| 计分 | 实时 | 特技分 + 金币分 + `floor(距离/50)` | 分数非负单调 |
| 限时结束 | 时间归零 | 剩余时间 ≤ 0 → 结束（reason='timeup'），生命仍存活视为完成挑战 | 同局只结算一次 |
| 生命归零 | 实时 | 生命 ≤ 0 → 结束（reason='wrecked'） | 同局只结算一次 |
| `Engine.pause/resume` | 暂停/继续 | 冻结物理、滚动、蓄力与剩余时间；恢复后从原局面继续 | 非对应态忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1,difficulty,score,lives,combo,maxCombo,flips,distance,timeLeft,elapsed,playerX,playerY,vy,onGround,charge,charging,spinAngle,tricks,coins,invuln,obstacles:number[][],nextId,lastSpawnAt,ts}`；≤4096 字符；恢复后进入 paused | 版本、难度、坐标或物件几何不符返回 false |
| 页面存档 | 2s 周期 | `game-skateboard-save-v1`：playing/paused 且距离 > 0 时写快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| 页面埋点 | 1s 防抖 + pagehide | `game-skateboard-stats-v1`：`{plays,gamesOver,bestScore,distance,tricks,coins,updatedAt}` | 写入失败静默 |
| 最佳记录 | 结束时 | `game-skateboard-best-v1`：`{easy/normal/hard:{score,distance,tricks,date}}`，仅更高分覆盖 | 损坏回退空对象 |
| 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'skateboard'`，`win` 取限时完成与否 | 时长不足跳过（本作限时 ≤65s 实际不触发）；同局只结算一次 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「滑板」卡 → `/skateboard`，span 3 | — |
| `App.jsx` 路由 | 访问 `/skateboard` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后初始化引擎并挂载 Canvas，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态。
- 存档损坏（版本、难度、坐标越界、物件几何非法）→ 丢弃并允许新局。
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接。
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算。
- 本作无音效，无音频降级链路。

**边界情况**：
1. 空中再次按蓄力键不生效（只有地面可蓄力），避免二段跳。
2. 蓄力量上限 1，最长蓄力 0.7s；跳跃最高约 173px，滞空约 0.96s。
3. 落地角度为 180°/540° 等非整圈时判摔倒，不会误判成功。
4. 摔倒后的 1.2s 无敌帧内，撞路障不重复扣血，但掉入沟壑仍然立即结束。
5. 沟壑宽度小于最远跳跃距离，保证可跨越；两段沟壑之间留足安全间距。
6. 320px 视口：画布按 `aspect-ratio` 缩放、HUD 换行、按钮不溢出。
7. 游戏中切后台自动暂停，回到前台需手动继续，剩余时间不跳变。
8. **回退能力**：实时物理不可逐帧撤销；提供「暂停后继续（保留全部进度）」「重开 (R) 回到本档开局」「返回菜单回开始屏」三级回退入口。

## 6. 非功能需求

- **切后台/失焦**：`visibilitychange(hidden)` + `window blur` 双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：← → / A D 走位，空格按住蓄力、松开起跳，↑ 翻板，Esc 暂停，R 重开；画布 `role="img"` 提供完整状态描述；`aria-live` 播报得分、生命、连击与剩余时间；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width:520px`、画布 `aspect-ratio:16/9` 百分比自适应；普通按钮 ≥40px、遮罩按钮 ≥44px、最小字号 0.75rem；画布 `touch-action:none` 防页面滚动，横向拖动走位、按住蓄力；320px 无横向溢出。
- **频率控制**：物理按 dt 与 ≤1/120s 子步推进（单帧上限 100ms），不随帧率变化；存档 2s 周期 + 暂停/结束/pagehide 落盘；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：同时在场物件 ≤ 30，全部为简单矩形/圆；HUD 只在整数字段变化时 setState；画布按 DPR 上限 2 渲染。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.55 小节、第 4 节 3 个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 得分 0、生命为难度上限、连击 0、距离 0、剩余时间等于限时、玩家在地面、状态 playing。
2. Given 按住蓄力键 When 经过 0.35s Then 蓄力量约 0.5；继续按住到 1.4s Then 蓄力量封顶 1。
3. Given 地面蓄力后松开 When 起跳 Then 玩家离地、纵向速度为负，滞空后回到地面。
4. Given 空中按翻板两次 When 落地 Then 旋转角 360°，特技成功：圈数 +1、连击 +1、得分增加 `200 × 圈数 × 连击倍率`。
5. Given 空中按翻板一次（180°）When 落地 Then 判摔倒：生命 -1、连击清零、进入无敌帧。
6. Given 玩家与路障矩形相交 When 碰撞 Then 生命 -1、连击清零、进入无敌帧；同一无敌帧内再次相交不重复扣血。
7. Given 玩家触地且位于沟壑区间 When 判定 Then 立即结束（reason='fall'），onGameOver 只回调一次。
8. Given 生命归零 When 结算 Then 状态 over、reason='wrecked'。
9. Given 剩余时间归零 When 超时 Then 状态 over、reason='timeup'。
10. Given 游戏中按 Esc 或切后台 When 暂停 Then 物理、滚动与剩余时间冻结；恢复后从原局面继续。
11. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且位置、生命、得分、距离与物件完整还原。
12. Given 320px 视口 Then 画布、HUD 与操作按钮完整可见、无横向滚动、热区满足尺寸地板。
13. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-skateboard-save-v1` | 未完成对局：引擎快照 `{v:1,difficulty,score,lives,combo,maxCombo,flips,distance,timeLeft,elapsed,playerX,playerY,vy,onGround,charge,charging,spinAngle,tricks,coins,invuln,obstacles:number[][],nextId,lastSpawnAt,ts}`；物件按 `[kind,x,y,w,h]` 压缩（0 路障 / 1 沟壑 / 2 金币）；≤4096 字符、24h TTL、距离>0 才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 | 持久 TTL 24h |
| `game-skateboard-best-v1` | 分档最佳记录：`{easy/normal/hard:{score,distance,tricks,date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-skateboard-stats-v1` | 累计埋点：`{plays,gamesOver,bestScore,distance,tricks,coins,updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
