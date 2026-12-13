# 躲避球（Dodgeball）需求文档
> 随机生成于 2026-12-13，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 41 款小游戏，街机品类已覆盖「躲避」「射击」「堆叠」「音游」「抛射」「跑酷」「反弹」，但缺少**躲避 + 反击**的双轴玩法：敌方球从顶部斜向飞来，玩家在底部左右移动躲避，同时可发射反击球击碎来球得分，逐波推进关卡。躲避球（Dodgeball）把「走位规避」与「时机反击」结合，反馈密集、单局 1.5~2 分钟，作为第 42 款小游戏补齐「移动闪避 + 主动反击」玩法。

目标：新增第 42 款 `/dodgeball`，三档难度（球速 / 生成密度 / 限时不同）、指针拖动与键盘双控走位、反击球发射与冷却、敌方球碰撞扣命与无敌帧、波次过关与球速递增、恢复卡片、分档最佳记录、累计统计、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档、埋点与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 48 行（含 `/pinball-target`） | 【新增】追加 `/dodgeball`，`lazy(() => import('./pages/Dodgeball'))` 独立分包 |
| 3.1 首页作品入口 45 张卡片 | 【修改】追加第 46 张卡「躲避球」→ `/dodgeball` |
| 3.1 统计条 45 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 46 |
| 3.5 技术文档中心 registry 37 篇 | 【新增】登记 `dodgeball` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-dodgeball-*` 键，番茄钟 `game` 取值补充 `dodgeball` |
| 3.x 小节 47 个 | 【新增】3.48 躲避球小节 |
| 文档头「共 41 款」 | 【修改】改为 42 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 躲避球 · Dodgeball ──────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 关卡 / 命数 / 剩余 / 本波进度 / 本档最佳
│   ├─ Canvas 场景：边框、敌方来球、反击球、底部玩家、反击冷却条
│   ├─ 状态文案：击碎来球 / 被击中 / 过关 / 冷却就绪
│   ├─ 操作：反击 (空格) · 暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（得分、关卡、击碎数、一言寄语、新纪录）
└─ aria-live 播报区（得分 / 关卡 / 命数 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|----------|----------|
| `DodgeballEngine.start` | 开局 | 玩家居中、清空球与反击、命数 / 得分 / 计时重置、第 1 波生成数载入、state='playing' | 重复 start 先重置全部状态 |
| `Engine.tick(dt)` | rAF 驱动 | 波次生成敌方球、球飞行与左右墙反弹、反击球上升、碰撞判定（反击击中来球 / 玩家被击中）、无敌与冷却计时、过关与倒计时 | 非 playing 忽略；单帧上限 100ms 防跳帧 |
| `Engine.fire()` | 空格/点击 | 玩家位置向上发射一颗反击球，进入 0.5s 冷却 | 冷却中或非 playing 返回 false |
| `Engine.setPlayerX(x)` | 指针/键盘 | 玩家中心夹紧在 `[半径+4, W-半径-4]` | 非 playing 忽略 |
| 敌方球生成 | 波次 | 每波生成 `8 + (关卡-1)×2` 个，间隔 `max(0.35, 难度间隔 - (关卡-1)×0.06)` 秒；随机 x 起点与水平速度，向下飞行 | 全部生成后等待清空 |
| 敌方球移动 | 物理 | 向下 + 斜向飞行，触碰左右墙法线反弹；飞出底部移除（成功躲避） | — |
| 反击球移动 | 物理 | 匀速上升，飞出顶部移除 | — |
| 反击击中 | 圆形碰撞 | 反击球与敌方球相交则双方移除，+15 分，`lastEvent='hit'` | 每对只结算一次 |
| 玩家被击中 | 圆形碰撞 | 玩家与敌方球相交且非无敌时扣 1 命，移除该球，进入 0.8s 无敌闪烁；命数归零结束 | 无敌期间忽略所有来球 |
| 过关 | 波次清空 | 本波生成完毕且场上无敌方球 → 关卡 +1，载入下一波生成数，球速 +30，+50 分，`lastEvent='level'` | 同波只结算一次 |
| 限时 | 倒计时 | 剩余时间归零结束 | 同局只回调一次 |
| `Engine.pause/resume` | 暂停/继续 | 冻结球、玩家、倒计时、冷却与无敌计时；恢复后从原状态继续 | 非 playing/非 paused 忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, difficulty, score, level, lives, remaining, elapsed, speed, playerX, invincible, cooldown, toSpawn, spawnTimer, enemies, shots, ts}`，≤4096 字符；恢复后进入 paused | 坏档校验失败返回 false |
| `Dodgeball.jsx` 指针 | 触控/鼠标 | 画布 `pointermove` / `pointerdown` 把 x 映射到玩家中心；点击同时尝试反击 | 非 playing 忽略 |
| `Dodgeball.jsx` 键盘 | 方向键 | ← → / A D 按速度移动玩家（rAF 内积分）；空格反击；Esc 暂停、R 重开 | 暂停/结束态忽略 |
| `Dodgeball.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次 | 已暂停不重复触发 |
| `Dodgeball.jsx` 存档 | 4s 周期 | `game-dodgeball-save-v1`：playing/paused 快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| `Dodgeball.jsx` 埋点 | 1s 防抖 + pagehide | `game-dodgeball-stats-v1`：`{plays, gamesOver, bestScore, hits, maxLevel, updatedAt}` | 写入失败静默 |
| `Dodgeball.jsx` 最佳记录 | 结束时 | `game-dodgeball-best-v1`：`{easy|normal|hard: {score, level, date}}`，仅更高分覆盖 | 损坏回退空对象 |
| `Dodgeball.jsx` 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| `Dodgeball.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'dodgeball'`，`win:true`，`level` 为「难度 · 第 N 关 · M 分」，同局仅一次 | 时长不足跳过；简单档 150s 可触发 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「躲避球」卡 → `/dodgeball`，span 3 | — |
| `App.jsx` 路由 | 访问 `/dodgeball` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后画布同步初始化，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、难度非法、得分/关卡/命数异常、球几何越界、数组类型错误）→ 丢弃并新局
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算
- 本作无音效，无音频降级链路

**边界情况**：
1. 反击冷却未就绪时 `fire()` 无效；冷却就绪后状态文案提示「可反击」。
2. 玩家被击中后 0.8s 无敌，期间来球穿过不扣命，避免一颗球连扣多命。
3. 敌方球触碰左右墙反弹，延长在场时间增加躲避压力；飞出底部视为成功躲避不扣分。
4. 关卡越高生成数越多、间隔越短、球速越快（间隔下限 0.35s，球速无硬顶但受单帧上限约束）。
5. 320px 视口画布与按钮单行不溢出；HUD 在窄屏改为 3 列换行。
6. 游戏中切后台：自动暂停，回到前台需手动继续，球与玩家位置不跳变。
7. **回退能力**：实时物理不支持逐帧撤销；提供「暂停后继续（保留全部进度）」「重开 (R) 回本档开局」「返回菜单回开始屏」三级回退入口，误触操作可快速回到上一个稳定状态。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：画布 `role="img"` + 动态 `aria-label`；← → / A D 移动玩家、空格反击，Esc 暂停、R 重开；`aria-live="polite"` 播报得分、关卡、命数与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；按钮 ≥44px、最小字号 0.75rem；画布 `touch-action: none` 防止拖动时页面滚动；320px 无横向溢出。
- **频率控制**：球与玩家由引擎按 dt 推进，不随帧率波动；指针 `pointermove` 只写目标玩家位置，由 rAF 统一重绘；反击冷却由引擎计时；存档 4s 周期；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：每帧绘制场上敌方球（通常 <20）+ 反击球（≤2）+ 玩家 + 边框，常数级绘制；HUD 仅在得分 / 关卡 / 命数 / 剩余秒数 / 波次变化时更新。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.48 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 玩家居中、无球、3 命、剩余时间等于难度限时、第 1 波生成数载入、状态 playing。
2. Given 冷却就绪 When 按空格或点击画布 Then 从玩家位置向上发射一颗反击球，进入冷却。
3. Given 敌方球在场 When 时间推进 Then 球向下斜飞，触碰左右墙反弹，飞出底部移除。
4. Given 反击球撞到敌方球 Then 双方移除、得分 +15、记录击碎事件。
5. Given 敌方球撞到玩家且非无敌 Then 扣 1 命、移除该球、进入 0.8s 无敌；命数归零时结束。
6. Given 本波球全部生成并清空 Then 关卡 +1、载入下一波、球速提升、额外 +50 分。
7. Given 剩余时间归零 Then 对局结束且只回调一次，结算展示得分、关卡、击碎数。
8. Given 按 ← → 或 A D Then 玩家按速度移动并夹紧在边界内；指针拖动时玩家跟随。
9. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续，球与玩家位置不变。
10. Given 按下 Esc Then 暂停/继续；按 R 重开；暂停中按空格不反击。
11. Given 冷却未就绪 When 调用 fire Then 返回 false 且不生成反击球。
12. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且玩家 / 球 / 关卡 / 波次还原。
13. Given 320px 视口 Then 画布、操作按钮完整可见、无横向滚动、热区 ≥44px。
14. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
15. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-dodgeball-save-v1` | 未完成对局：`{v:1, difficulty, score, level, lives, remaining, elapsed, speed, playerX, invincible, cooldown, toSpawn, spawnTimer, enemies, shots, ts}`；enemies/shots 数组、≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-dodgeball-best-v1` | 分档最佳记录：`{easy/normal/hard: {score, level, date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-dodgeball-stats-v1` | 累计埋点：`{plays, gamesOver, bestScore, hits, maxLevel, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
