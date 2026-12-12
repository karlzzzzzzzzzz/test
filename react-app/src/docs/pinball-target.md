# 弹球打靶（Pinball Target）需求文档
> 随机生成于 2026-12-12，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 39 款小游戏，街机品类已覆盖「躲避」「射击」「堆叠」「音游」「抛射」「跑酷」，但缺少**弹球反弹打靶**玩法：底部挡板左右移动接球，弹球在墙壁与靶块之间反复反弹，击碎靶块得分，清空全部靶块进入下一关，球落底扣命。弹球打靶（Pinball Target）规则经典、反馈密集、单局 1.5~2 分钟，作为第 40 款小游戏补齐「反弹角度控制」玩法。

目标：新增第 40 款 `/pinball-target`，三档难度（挡板宽度 / 弹球速度 / 保护命数 / 限时不同）、指针拖动与键盘双控挡板、发射与反弹物理、靶块计分与关卡递进、恢复卡片、分档最佳记录、累计统计、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档、埋点与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 48 行（含 `/endless-runner`） | 【新增】追加 `/pinball-target`，`lazy(() => import('./pages/PinballTarget'))` 独立分包 |
| 3.1 首页作品入口 44 张卡片 | 【修改】追加第 45 张卡「弹球打靶」→ `/pinball-target` |
| 3.1 统计条 44 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 45 |
| 3.5 技术文档中心 registry 36 篇 | 【新增】登记 `pinball-target` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-pinball-target-*` 键，番茄钟 `game` 取值补充 `pinball-target` |
| 3.x 小节 46 个 | 【新增】3.47 弹球打靶小节 |
| 文档头「共 40 款」 | 【修改】改为 41 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 弹球打靶 · Pinball Target ──────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 关卡 / 命数 / 剩余 / 本档最佳
│   ├─ Canvas 场景：边框、彩色靶块、弹球、底部挡板、发射提示
│   ├─ 状态文案：发射 / 击碎靶块 / 掉球 / 过关
│   ├─ 操作：发射 (空格) · 暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（得分、关卡、击碎靶块、一言寄语、新纪录）
└─ aria-live 播报区（得分 / 关卡 / 命数 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|----------|----------|
| `PinballTargetEngine.start` | 开局 | 挡板居中、球吸附挡板、靶块按关卡生成、命数 / 得分 / 计时重置，state='playing' | 重复 start 先重置全部状态 |
| `Engine.tick(dt)` | rAF 驱动 | 球按速度飞行、四壁反弹、挡板反弹、靶块碰撞、掉球扣命、倒计时、过关判定 | 非 playing 忽略；单帧上限 100ms 防跳帧 |
| `Engine.launch()` | 空格/点击 | 球脱离挡板，以 ±25° 向上发射 | 球已在飞行或非 playing 返回 false |
| `Engine.setPaddleX(x)` | 指针/键盘 | 挡板中心夹紧在 `[半宽+4, W-半宽-4]`；球吸附时跟随挡板 | 非 playing 忽略 |
| 挡板反弹 | 碰撞 | 球落到挡板顶面且水平在挡板范围内时反弹；反弹水平分量由击球点偏移决定（±60°），避免水平过小卡死 | 球向下穿透时按帧末位置判定 |
| 墙面反弹 | 边界 | 左右墙与顶墙法线反弹，球心夹紧在边界内 | — |
| 靶块碰撞 | AABB | 球包围盒与靶块相交时按最小穿透轴反弹并移除靶块 | 每块只计一次分 |
| 计分 | 击碎 | 每块 `10 + (行数-1-行号) × 5`，越靠上分越高；过关额外 +50 | 得分上限 999999 |
| 过关 | 清空靶块 | 关卡 +1，重建靶块（行数随关卡递增，上限 5 行），球速 +25（封顶 700），球重新吸附 | 同关只结算一次 |
| 掉球 | 生命 | 球落出底部扣 1 命；命数归零结束；否则球重新吸附挡板 | 同球只扣一次 |
| 限时 | 倒计时 | 剩余时间归零结束 | 同局只回调一次 |
| `Engine.pause/resume` | 暂停/继续 | 冻结球、挡板、倒计时；恢复后从原状态继续 | 非 playing/非 paused 忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, difficulty, score, level, lives, remaining, elapsed, speed, paddleX, ball:{x,y,vx,vy,attached}, bricks, ts}`，≤4096 字符；恢复后进入 paused | 坏档校验失败返回 false |
| `PinballTarget.jsx` 指针 | 触控/鼠标 | 画布 `pointermove` / `pointerdown` 把 x 映射到挡板中心；未发射时点击发射 | 非 playing 忽略 |
| `PinballTarget.jsx` 键盘 | 方向键 | ← → / A D 按速度移动挡板（rAF 内积分）；空格发射；Esc 暂停、R 重开 | 暂停/结束态忽略 |
| `PinballTarget.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次 | 已暂停不重复触发 |
| `PinballTarget.jsx` 存档 | 4s 周期 | `game-pinball-target-save-v1`：playing/paused 快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| `PinballTarget.jsx` 埋点 | 1s 防抖 + pagehide | `game-pinball-target-stats-v1`：`{plays, gamesOver, bestScore, bricksBroken, maxLevel, updatedAt}` | 写入失败静默 |
| `PinballTarget.jsx` 最佳记录 | 结束时 | `game-pinball-target-best-v1`：`{easy|normal|hard: {score, level, date}}`，仅更高分覆盖 | 损坏回退空对象 |
| `PinballTarget.jsx` 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| `PinballTarget.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'pinball-target'`，`win:true`，`level` 为「难度 · 第 N 关 · M 分」，同局仅一次 | 时长不足跳过；简单档 150s 可触发 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「弹球打靶」卡 → `/pinball-target`，span 3 | — |
| `App.jsx` 路由 | 访问 `/pinball-target` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后画布同步初始化，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、难度非法、得分/关卡/命数异常、球或靶块几何越界）→ 丢弃并新局
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算
- 本作无音效，无音频降级链路

**边界情况**：
1. 球飞行中 `launch()` 无效；球吸附在挡板上时随挡板移动。
2. 挡板反弹的水平分量最低 40px/s，避免垂直上下死循环。
3. 靶块行数随关卡递增但上限 5 行，球速上限 700px/s。
4. 球落底只扣 1 命；命数归零后不再扣命直接结束。
5. 320px 视口画布与按钮单行不溢出；HUD 在窄屏改为 3 列换行。
6. 游戏中切后台：自动暂停，回到前台需手动继续，球与挡板位置不跳变。
7. **回退能力**：实时物理反弹不支持逐帧撤销；提供「暂停后继续（保留全部进度）」「重开 (R) 回本档开局」「返回菜单回开始屏」三级回退入口，误触操作可快速回到上一个稳定状态。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：画布 `role="img"` + 动态 `aria-label`；← → / A D 移动挡板、空格发射，Esc 暂停、R 重开；`aria-live="polite"` 播报得分、关卡、命数与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；按钮 ≥44px、最小字号 0.75rem；画布 `touch-action: none` 防止拖动时页面滚动；320px 无横向溢出。
- **频率控制**：球与挡板由引擎按 dt 推进，不随帧率波动；指针 `pointermove` 只写目标挡板位置，由 rAF 统一重绘；存档 4s 周期；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：只绘制同屏靶块（≤30）+ 球 + 挡板 + 边框，常数级绘制；HUD 仅在得分 / 关卡 / 命数 / 剩余秒数变化时更新。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.47 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 挡板居中、球吸附挡板、靶块按关卡生成、3 命、剩余时间等于难度限时、状态 playing。
2. Given 球吸附 When 按空格或点击 Then 球以向上角度发射。
3. Given 球飞行 When 撞到左右墙或顶墙 Then 按法线反弹且球心不越界。
4. Given 球落到挡板 When 击球点偏左/偏右 Then 反弹方向对应偏左/偏右，且水平分量不低于下限。
5. Given 球撞到靶块 Then 靶块移除、得分按行加成增加、球反弹。
6. Given 清空全部靶块 Then 关卡 +1、靶块重建、球速提升并重新吸附、额外 +50 分。
7. Given 球落出底部 Then 扣 1 命并重新吸附；命数归零时结束。
8. Given 剩余时间归零 Then 对局结束且只回调一次，结算展示得分、关卡、击碎靶块数。
9. Given 按 ← → 或 A D Then 挡板按速度移动并夹紧在边界内；指针拖动时挡板跟随。
10. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续，球与挡板位置不变。
11. Given 按下 Esc Then 暂停/继续；按 R 重开；暂停中按空格不发射。
12. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且球 / 挡板 / 靶块 / 关卡还原。
13. Given 320px 视口 Then 画布、操作按钮完整可见、无横向滚动、热区 ≥44px。
14. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
15. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-pinball-target-save-v1` | 未完成对局：`{v:1, difficulty, score, level, lives, remaining, elapsed, speed, paddleX, ball:{x,y,vx,vy,attached}, bricks, ts}`；bricks ≤30、≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-pinball-target-best-v1` | 分档最佳记录：`{easy/normal/hard: {score, level, date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-pinball-target-stats-v1` | 累计埋点：`{plays, gamesOver, bestScore, bricksBroken, maxLevel, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
