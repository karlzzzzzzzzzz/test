# 飞行躲避（Sky Dodge）需求文档
> 随机生成于 2026-12-06，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 32 款小游戏，街机类中「下落接物」「蓄力跨缺口」均已覆盖，但缺少**纵向躲避 + 拾取增益**的生存品类：玩家操控底部小飞船左右穿梭，躲避从顶部不断落下的陨石，途中拾取护盾抵挡一次撞击，存活越久速度越快、陨石越密。飞行躲避（Sky Dodge）规则直观、单局短、可随时暂停，适合作为第 33 款小游戏补齐「纯躲避生存」玩法。

目标：新增第 33 款 `/sky-dodge`，三档难度（基础落速 / 生成间隔 / 飞船移速 / 计分速率不同）、指针拖动与键盘方向键双控、随时间递增的难度曲线、护盾拾取与撞击抵挡、生存计分、恢复卡片、分档最佳记录、累计统计、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档、埋点与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 41 行（含 `/fruit-catch`） | 【新增】追加 `/sky-dodge`，`lazy(() => import('./pages/SkyDodge'))` 独立分包 |
| 3.1 首页作品入口 37 张卡片 | 【修改】追加第 38 张卡「飞行躲避」→ `/sky-dodge` |
| 3.1 统计条 37 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 38 |
| 3.5 技术文档中心 registry 29 篇 | 【新增】登记 `sky-dodge` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-sky-dodge-*` 键，番茄钟 `game` 取值补充 `sky-dodge` |
| 3.x 小节 39 个 | 【新增】3.40 飞行躲避小节 |
| 文档头「共 33 款」 | 【修改】改为 34 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 飞行躲避 · Sky Dodge ──────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 护盾 / 用时 / 躲过陨石 / 本档最佳
│   ├─ Canvas 场景：星空背景、下落陨石、护盾道具、底部飞船
│   ├─ 状态文案：拾取护盾 / 护盾破碎 / 躲过陨石
│   ├─ 操作：暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（得分、用时、护盾拾取、躲过陨石、一言寄语、新纪录）
└─ aria-live 播报区（得分 / 护盾 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|-----------|----------|
| `SkyDodgeEngine.start` | 开局 | 重置分数/护盾/陨石/道具，飞船居中，state='playing' | 重复 start 先重置全部状态 |
| `Engine.tick(dt, input)` | rAF 驱动 | `input.left/right` 驱动飞船键盘移动；推进陨石与道具 y、生成计时、难度曲线、碰撞判定 | 非 playing 忽略；单帧上限 100ms 防跳帧 |
| `Engine.setShipX` | 指针 | 指针在画布上移动时飞船 x 直接跟随（夹紧到画布内） | 非 playing 忽略 |
| 陨石生成 | 定时 | 生成间隔随时间递减（有下限）；随机半径与 x；下落速度随机波动 | 同屏陨石数上限 22，避免堆满 |
| 护盾道具 | 定时 | 首次 6~10s，之后每 8~13s 生成一个，缓慢下落 | 同屏道具上限 4；护盾满时拾取不再增加 |
| 碰撞判定 | 圆形 vs 矩形 | 陨石圆与飞船矩形最近点距离小于半径即撞击 | 无敌帧内跳过判定，陨石穿身而过 |
| 护盾抵挡 | 撞击 | 有护盾时 -1 护盾并进入 900ms 无敌帧，撞击陨石不消失 | 护盾为 0 时撞击立即结束 |
| 计分 | 生存 | 每秒按难度速率累计（简单 10 / 普通 14 / 困难 18），拾取护盾 +30 | 分数取整，避免浮点抖动 |
| 难度曲线 | 随时间 | 落速随用时线性增长（封顶 460px/s）、生成间隔递减（下限 300ms） | 简单/普通/困难基础值不同 |
| `Engine.pause/resume` | 暂停/继续 | 冻结陨石、道具、生成与无敌帧；恢复后从原状态继续 | 非 playing/非 paused 忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, difficulty, score, shields, shieldsPicked, shipX, meteors, pickups, elapsed, ts}`，≤4096 字符；恢复后进入 paused | 坏档校验失败返回 false |
| `SkyDodge.jsx` 指针 | 触控/鼠标 | 画布 `pointerdown/move` 调 `setShipX`，手指拖动飞船 | 移出画布仍夹紧，不丢帧 |
| `SkyDodge.jsx` 键盘 | 方向键 | ←/→ 或 A/D 每帧移动飞船（按住由 rAF 统一驱动，不依赖 key repeat）；Esc 暂停、R 重开 | 暂停/结束态忽略移动键 |
| `SkyDodge.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次 | 已暂停不重复触发 |
| `SkyDodge.jsx` 存档 | 4s 周期 | `game-sky-dodge-save-v1`：playing/paused 任意阶段快照 + elapsed，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| `SkyDodge.jsx` 埋点 | 1s 防抖 + pagehide | `game-sky-dodge-stats-v1`：`{plays, gamesOver, bestScore, meteorsDodged, shieldsPicked, maxElapsed, updatedAt}` | 写入失败静默 |
| `SkyDodge.jsx` 最佳记录 | 结束时 | `game-sky-dodge-best-v1`：`{easy|normal|hard: {score, elapsed, date}}`，仅更高分覆盖 | 损坏回退空对象 |
| `SkyDodge.jsx` 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| `SkyDodge.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'sky-dodge'`，`win:false`，`level` 为「难度 · N 分」，同局仅一次 | 时长不足跳过 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「飞行躲避」卡 → `/sky-dodge`，span 3 | — |
| `App.jsx` 路由 | 访问 `/sky-dodge` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后画布同步初始化，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、难度非法、分数/护盾/用时异常、陨石或道具几何越界）→ 丢弃并新局
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算
- 本作无音效，无音频降级链路

**边界情况**：
1. 飞船 x 夹紧到 `[SHIP_W/2, W - SHIP_W/2]`，指针与键盘混用时以最后一次输入为准。
2. 同屏陨石上限 22、道具上限 4，防止性能与存档体积膨胀。
3. 320px 视口画布与按钮单行不溢出；HUD 在窄屏改为 3 列换行。
4. 游戏中切后台：自动暂停，回到前台需手动继续，陨石与道具位置不跳变。
5. 护盾上限 2，满护盾时拾取不叠层；无敌帧 900ms 内不重复扣护盾。
6. 难度曲线落速与生成间隔均有上下限，保证长时间对局仍可玩。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：画布 `role="img"` + 动态 `aria-label`；←/→/A/D 移动飞船，Esc 暂停、R 重开；`aria-live="polite"` 播报得分、护盾与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；按钮 ≥44px、最小字号 0.75rem；画布 `touch-action: none` 防止拖动时页面滚动；320px 无横向溢出。
- **频率控制**：陨石与道具由引擎按 dt 推进，不随帧率波动；指针 `pointermove` 直接写 x（天然节流于 rAF 重绘）；存档 4s 周期；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：场景只绘制同屏陨石（≤22）+ 道具（≤4）+ 飞船与静态星空，常数级绘制；状态由 ref 承载，React 仅在得分/护盾数值变化时更新 HUD。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.40 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 飞船居中、护盾 0、分数 0、状态 playing。
2. Given 指针在画布上移动 When 拖动 Then 飞船 x 跟随指针并夹紧在画布内。
3. Given 按住 ←/→ When 持续按住 Then 飞船匀速左右移动，松开停止。
4. Given 陨石落到飞船矩形范围 Then 无护盾时游戏立即结束并结算。
5. Given 有 1 层护盾 When 被陨石撞击 Then 护盾 -1、进入 900ms 无敌帧、游戏继续。
6. Given 护盾道具与飞船重叠 Then 护盾 +1（上限 2）、分数 +30。
7. Given 对局进行 When 时间增加 Then 落速变快、生成间隔变短，但均有上下限。
8. Given 陨石落出画面底部 Then 计为躲过一颗，不影响分数与护盾。
9. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续，画面位置不变。
10. Given 按下 Esc Then 暂停/继续；按 R 重开；暂停中按方向键不移动飞船。
11. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且陨石/道具位置还原。
12. Given 320px 视口 Then 画布、操作按钮完整可见、无横向滚动、热区 ≥44px。
13. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
14. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-sky-dodge-save-v1` | 未完成对局：`{v:1, difficulty, score, shields, shieldsPicked, shipX, meteors, pickups, elapsed, ts}`；≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-sky-dodge-best-v1` | 分档最佳记录：`{easy/normal/hard: {score, elapsed, date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-sky-dodge-stats-v1` | 累计埋点：`{plays, gamesOver, bestScore, meteorsDodged, shieldsPicked, maxElapsed, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
