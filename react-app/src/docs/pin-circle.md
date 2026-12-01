# 见缝插针（Pin Circle）需求文档
> 随机生成于 2026-12-01，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 28 款小游戏，但缺少**纯时机判断**的街机玩法：圆盘持续旋转，玩家必须观察角度、在缝隙出现时射针。见缝插针（Pin Circle）以「旋转圆盘 + 夹角碰撞判定 + 逐关加速换向」为核心循环，是本项目第一款零瞄准、只考验时机与节奏的游戏。

目标：新增第 29 款 `/pin-circle`，旋转圆盘 + 底部射针 + 夹角碰撞判负 + 每关递进目标与速度，含加载/空/错误三态、双路自动暂停、24h 进度存档、埋点统计与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 37 行（含 `/bubble-shooter`） | 【新增】追加 `/pin-circle`，`lazy(() => import('./pages/PinCircle'))` 独立分包 |
| 3.1 首页作品入口 33 张卡片 | 【修改】追加第 34 张卡「见缝插针」→ `/pin-circle` |
| 3.1 统计条 33 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 34 |
| 3.5 技术文档中心 registry 25 篇 | 【新增】登记 `pin-circle` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-pin-circle-*` 键，番茄钟 `game` 取值补充 `pin-circle` |
| 3.x 小节 35 个 | 【新增】3.36 见缝插针小节 |
| 文档头「共 29 款」 | 【修改】改为 30 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 见缝插针 · Pin Circle ──────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 历史最佳 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：关卡 / 本关进度 / 盘面针数 / 得分 / 用时
│   ├─ Canvas 圆盘：旋转圆盘、盘面针、落针标记、发射口与飞针
│   ├─ 操作：插针（空格） · 暂停 · 重开 · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（碰撞原因 / 到达关卡 / 得分 / 新纪录）
└─ aria-live 播报区（关卡进度 / 得分 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|-----------|----------|
| `PinCircleEngine.start` | 开局 | level=1、score=0、盘面清空、目标 3 根、旋转角 0、方向 +1，state='playing' | 重复 start 先重置全部状态 |
| `Engine.tick(dtMs)` | 页面 rAF 驱动 | 圆盘按 `direction × speed` 旋转；飞针进度累加；单帧上限 50ms、16ms 子步防跳帧 | dt ≤ 0 或非有限值忽略 |
| `Engine.shoot()` | 点击 / 空格 | 从底部发射一根针，180ms 后落位；飞行中或 120ms 冷却内拒绝 | 返回 false，页面提示稍候 |
| 落位判定 | 自动 | 落针相对圆盘的角度 = `π/2 − discAngle`；与任一已有针夹角 < `2π/28` 判负；否则插入并 +10 分 | 盘面针数达到 28 上限同样判负 |
| 过关 | 自动 | 本关插满 required 根 → +50+10×关卡分，level+1，目标数 +1（上限 7），速度 +0.35 rad/s（上限 3.2），方向反转 | 关卡上限 99 保险 |
| `Engine.pause/resume` | 暂停 | 冻结旋转、飞针与输入；恢复后继续 | 非 playing 态忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, level, score, discAngle, pins[], inserted, required, dir, elapsed, ts}`；针角度 ≤28 个、≤4096 字符 | 坏档校验失败返回 false |
| `PinCircle.jsx` 渲染 | Canvas 2D | 逻辑坐标 20×22，`devicePixelRatio` 上限 2；单 rAF 逐帧驱动旋转与按需重绘 | 2D 上下文不可用 → 错误态提示 |
| `PinCircle.jsx` 指针 | 点击/触控 | 画布 `pointerdown` 即插针；`touch-action: manipulation` 防双击缩放 | 暂停/结束态忽略 |
| `PinCircle.jsx` 键盘 | 空格/Enter、Esc、R | 空格/Enter 插针、Esc 暂停/继续、R 重开；插针按钮原生可 Tab 聚焦 | 战斗态外按键忽略 |
| `PinCircle.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次 | 已暂停不重复触发 |
| `PinCircle.jsx` 存档 | 800ms 防抖 | `game-pin-circle-save-v1`：快照 + elapsed，24h TTL，结束/重开/放弃即删，坏档清理 | 写入失败静默降级 |
| `PinCircle.jsx` 埋点 | 1s 防抖 + pagehide | `game-pin-circle-stats-v1`：`{plays, gamesOver, bestScore, totalPins, levelsCleared, updatedAt}` | 写入失败静默 |
| `PinCircle.jsx` 最佳记录 | 结束时 | `game-pin-circle-best-v1`：`{bestScore, date}`，仅更高分覆盖 | 损坏回退空对象 |
| `PinCircle.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'pin-circle'`，`win:false`，`level:'第N关'`，同局仅结算一次 | 时长不足跳过 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「见缝插针」卡 → `/pin-circle`，span 3 | — |
| `App.jsx` 路由 | 访问 `/pin-circle` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入页面首帧 canvas 尚未挂载时 HUD 显示 0 分占位。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、关卡越界、分数为负、角度非有限值、针数超过 28、本关进度越界、方向非法）→ 丢弃并新局
- Canvas 2D 上下文获取失败（极老浏览器）→ 显示「当前浏览器不支持画布」错误态与返回首页入口
- 本作无音效，无音频降级链路

**边界情况**：
1. 320px 视口画布按 92vw 缩放，圆盘与针完整可见，无横向滚动。
2. 飞针期间点击被忽略，落位后 120ms 内点击同样忽略并给出「稍等」提示。
3. 旋转中切后台：引擎冻结，回到前台需手动继续，圆盘角度与飞针进度不跳帧。
4. 落针与已有针夹角恰好等于最小夹角视为合法（严格小于才判负）。
5. 盘面达到 28 根针时，下一次落针直接判负，避免浮点误差导致无空间插入。
6. 暂停中 tick 不推进、shoot 被忽略。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，恢复不跳帧（rAF 每帧刷新时间基准）。
- **键盘与无障碍**：画布 `role="img"` + `aria-label` 描述关卡、进度与得分；插针/暂停/重开均为原生 `button` 且 ≥44px；空格/Enter 插针、Esc 暂停、R 重开；`aria-live="polite"` 播报关卡进度与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：画布 `width: min(92vw, 420px)`、`aspect-ratio: 20/22`，`touch-action: manipulation`；按钮 ≥44px、最小字号 0.75rem；320px 无横向溢出。
- **频率控制（约束卡③）**：插针由飞行 180ms + 冷却 120ms 双重节流；存档 800ms 防抖；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：旋转积分单帧最多 50ms、16ms 子步；绘制为常数级（≤28 根针）；单 rAF 循环逐帧重绘。
- **与基线联动（约束卡③）**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 文档中心 registry、3.36 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 第 1 关、目标 3 根、盘面为空、得分为 0，状态 playing。
2. Given 点击画布 When 射针 Then 针在 180ms 后钉在圆盘正下方，得分 +10，本关进度 +1。
3. Given 飞针尚未落位 When 再次点击 Then 不发射（返回 false），并提示稍候。
4. Given 落针位置与已有针夹角 < 12.86° When 落位 Then 立即结束并显示「针撞上了」。
5. Given 本关插满目标针数 When 最后一根落位 Then 关卡 +1、目标数 +1、速度提升、旋转方向反转，并加过关分。
6. Given 圆盘旋转 When 未暂停 Then 画布持续旋转；切后台 When visibilitychange(hidden) Then 自动暂停，恢复需手动继续。
7. Given 按下空格/Enter Then 与点击画布等效插针；Esc 暂停、R 重开。
8. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused。
9. Given 320px 视口 Then 圆盘完整可见、无横向滚动、按钮热区 ≥44px。
10. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
11. Given Canvas 2D 不可用 Then 显示错误态提示，不抛未捕获异常。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-pin-circle-save-v1` | 未完成对局：`{v:1, level, score, discAngle, pins, inserted, required, dir, elapsed, ts}`；针数 ≤28、≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-pin-circle-best-v1` | 最佳得分：`{bestScore, date}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-pin-circle-stats-v1` | 累计埋点：`{plays, gamesOver, bestScore, totalPins, levelsCleared, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
