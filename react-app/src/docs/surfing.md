# 冲浪（Surfing）需求文档

> 随机生成于 2026-12-17，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 45 款小游戏，动作品类已覆盖飞行、跑酷、躲避、弹球等题材，但缺少**水上位移 + 穿门加速**的冲浪体验。冲浪（Surfing）以「左右转向避开礁石并穿过浪门」为核心：浪道自上而下滚动，玩家控制冲浪者横向移动，穿过浪门累计连击并持续加速，撞上礁石损耗生命，限时内坚持越久得分越高。

目标：新增第 46 款 `/surfing`，三档难度（简单 60s / 普通 75s / 困难 90s）、礁石与浪门双类障碍、连击加速机制、生命值机制、撞后无敌帧、限时结束结算、分档最佳记录、累计埋点、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档，并满足键盘可操作性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表已登记 53 条应用路由 | 【新增】追加 `/surfing`，`lazy(() => import('./pages/Surfing'))` 独立分包 |
| 3.1 首页作品入口 49 张卡片 | 【修改】追加第 50 张卡「冲浪」→ `/surfing` |
| 3.1 统计条 49 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 50 |
| 3.5 技术文档中心 registry 41 篇 | 【新增】登记 `surfing` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-surfing-*` 键，番茄钟 `game` 取值补充 `surfing` |
| 3.x 小节 51 个 | 【新增】3.52 冲浪小节 |
| 文档头「共 45 款」 | 【修改】改为 46 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 冲浪 · Surfing ──────────────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 生命 / 连击 / 剩余时间 / 最佳
│   ├─ 浪道画布：滚动海面 + 礁石 + 浪门 + 冲浪者 + 尾迹
│   ├─ 操作：暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（成功/失败、得分、穿门数、最高连击、新纪录、一言寄语）
└─ aria-live 播报区（得分 / 生命 / 连击 / 剩余时间）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|----------|----------|
| `SurfEngine.start` | 开局 | 冲浪者回到浪道中央、生命为难度上限、得分/连击/里程归零、速度回基础值，state='playing' | 难度非法回退 normal |
| `Engine.tick(dt)` | rAF 驱动 | 仅 playing 态推进：以 ≤1/120s 子步累加里程、移动障碍、按里程生成礁石与浪门、判定碰撞与穿门、扣减剩余时间 | 非 playing 忽略；单帧上限 100ms |
| `Engine.setPlayerX(x)` | 指针/触控 | 直接把冲浪者横向位置设为目标 x 并夹紧到浪道内边界，用于手指/鼠标即时定位 | 非 playing 或非有限数返回 false |
| `Engine.steer(dir)` | 键盘 | dir ∈ [-1,1]，tick 内按 `LATERAL_SPEED × dir × dt` 连续移动并夹紧边界 | 非 playing 返回 false |
| 障碍生成 | 按里程 | 礁石每 `rockGap` 里程一颗、浪门每 `gateGap` 里程一道；同一纵向窗口内若礁石会与浪门开口重叠则推迟生成，避免不可能路线 | 生成数量上限 40，超出不再生成 |
| 礁石碰撞 | 圆形检测 | 冲浪者与礁石圆心距 < 双方半径和 → 生命 -1、连击清零、加速层 -24、进入 1.4s 无敌帧；生命为 0 立即结束（reason='wrecked'） | 无敌帧内重复接触不重复扣血 |
| 浪门穿越 | 纵向越线 | 浪门中线越过冲浪者所在 y 时判定：落在开口内 → 穿门成功，连击 +1（上限 9）、得分 `60 × 连击`、加速层 +10（上限 120）；开口外 → 判为错过，连击清零 | 同一道门只判定一次 |
| 缓冲浮标 | 圆形检测 | 浪门两侧浮标按圆形障碍处理，撞上等同礁石（扣血 + 无敌帧），并标记该门已判定 | 已判定浪门不再计错过 |
| 计分 | 实时 | 得分 = 穿门得分累计 + `floor(里程 / 40)`；限时耗尽时额外奖励 `剩余生命 × 120` | — |
| 速度 | 实时 | `conf.speed + conf.growth × 已用秒 + 加速层`，上限 520 px/s；撞礁石会降低加速层，形成「连续穿门才更快」的正反馈 | 速度不随时间溢出 |
| 限时结束 | 时间归零 | 剩余时间 ≤ 0 → 结束（reason='timeup'），生命仍存活视为挑战完成 | 同局只结算一次 |
| `Engine.pause/resume` | 暂停/继续 | 冻结计时、里程与障碍位置；恢复后从原局面继续 | 非对应态忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1,difficulty,score,lives,combo,maxCombo,elapsed,timeLeft,travelled,playerX,steer,speedBonus,invuln,items:number[],nextId,lastRockAt,lastGateAt,ts}`；≤4096 字符；恢复后进入 paused | 版本、难度、计数关系或障碍几何不符返回 false |
| 页面存档 | 2s 周期 | `game-surfing-save-v1`：playing/paused 且里程 > 0 时写快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| 页面埋点 | 1s 防抖 + pagehide | `game-surfing-stats-v1`：`{plays,gamesOver,bestScore,gates,rocks,updatedAt}` | 写入失败静默 |
| 最佳记录 | 结束时 | `game-surfing-best-v1`：`{easy/normal/hard:{score,gates,maxCombo,date}}`，仅更高分覆盖 | 损坏回退空对象 |
| 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'surfing'`，`win` 取限时完成与否，`level` 为「难度 · 得分 · 最高连击」 | 时长不足跳过；同局只结算一次 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「冲浪」卡 → `/surfing`，span 3 | — |
| `App.jsx` 路由 | 访问 `/surfing` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后初始化引擎并挂载 Canvas，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态。
- 存档损坏（版本、难度、生命/连击越界、障碍几何非法、里程与计时不符）→ 丢弃并允许新局。
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接。
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算。
- 本作无音效，无音频降级链路。

**边界情况**：
1. 指针定位与键盘转向可混用；松开指针后键盘方向键立即接管，不残留惯性。
2. 撞礁石后的 1.4s 无敌帧内，冲浪者闪烁但不再扣血、不重复清零连击。
3. 同一道浪门的「撞浮标」与「错过」互斥：撞浮标已标记判定，不再计错过。
4. 浪门开口宽度在三档难度下分别为 128 / 120 / 112px，均大于冲浪者直径，保证可通过。
5. 320px 视口：HUD 换行、浪道按 `aspect-ratio` 缩放、按钮不溢出。
6. 游戏中切后台自动暂停，回到前台需手动继续，剩余时间不跳变。
7. **回退能力**：实时位移不可逐帧撤销；提供「暂停后继续（保留全部进度）」「重开 (R) 回到本档开局」「返回菜单回开始屏」三级回退入口。

## 6. 非功能需求

- **切后台/失焦**：`visibilitychange(hidden)` + `window blur` 双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：← → / A D 转向，空格开始，Esc 暂停，R 重开；画布 `role="img"` 提供完整状态描述；`aria-live` 播报得分、生命、连击与剩余时间；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width:520px`、浪道 `aspect-ratio:2/3` 百分比自适应；普通按钮 ≥40px、遮罩按钮 ≥44px、最小字号 0.75rem；浪道 `touch-action:none` 阻止页面滚动；320px 无横向溢出。
- **频率控制**：物理按 dt 与 ≤1/120s 子步推进（单帧上限 100ms），不随帧率变化；指针只在事件回调中写入目标位置，由 rAF 统一推进；存档 2s 周期 + 暂停/结束/pagehide 落盘；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：障碍同时在场 ≤ 40 个，绘制为简单圆与圆角矩形；海面波纹用静态网格 + 时间偏移，不做逐像素操作；HUD 只在整数变化时 setState。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.52 小节、第 4 节 3 个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 得分 0、连击 0、生命为难度上限、里程 0、剩余时间等于限时、状态 playing。
2. Given 指针移动到某个横向位置 When 事件触发 Then 冲浪者立即移动到该位置并夹紧在浪道内边界。
3. Given 按住 → 键 When 经过一个 tick Then 冲浪者按 `LATERAL_SPEED × dt` 向右移动；到达右边界后不再越界。
4. Given 冲浪者与礁石圆心距小于半径和 When 碰撞 Then 生命 -1、连击清零、加速层 -24、进入无敌帧，同一无敌帧内再次接触不再扣血。
5. Given 穿越浪门开口 When 门中线越过冲浪者 Then 连击 +1、得分增加 `60 × 连击`、加速层 +10；一次穿越只结算一次。
6. Given 从浪门开口外通过 When 门中线越过冲浪者 Then 连击清零、不加分。
7. Given 剩余生命 1 时再撞礁石 When 生命归零 Then 状态 over、reason='wrecked'、onGameOver 只回调一次并携带得分/穿门数/最高连击/里程。
8. Given 剩余时间归零 When 时间耗尽 Then 状态 over、reason='timeup'、额外奖励 `剩余生命 × 120` 计入总分。
9. Given 游戏中按 Esc 或切后台 When 暂停 Then 计时、里程与障碍位置冻结；恢复后从原局面继续且剩余时间不跳变。
10. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且得分/生命/连击/里程/剩余时间/障碍位置还原。
11. Given 320px 视口 Then 浪道、HUD 与操作按钮完整可见、无横向滚动、热区满足尺寸地板。
12. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
13. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-surfing-save-v1` | 未完成对局：引擎快照 `{v:1,difficulty,score,lives,combo,maxCombo,elapsed,timeLeft,travelled,playerX,steer,speedBonus,invuln,items:number[],nextId,lastRockAt,lastGateAt,ts}`；≤4096 字符、24h TTL、里程>0 才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 | 持久 TTL 24h |
| `game-surfing-best-v1` | 分档最佳记录：`{easy/normal/hard:{score,gates,maxCombo,date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-surfing-stats-v1` | 累计埋点：`{plays,gamesOver,bestScore,gates,rocks,updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
