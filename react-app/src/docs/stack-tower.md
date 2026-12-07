# 层叠塔（Stack Tower）需求文档
> 随机生成于 2026-12-07，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 33 款小游戏，街机类已覆盖「接物」「躲避」「蓄力搭桥」等手感，但缺少**单键节奏堆叠**品类：方块在塔顶左右匀速摆动，点击后落下，与下方方块重叠的部分保留、悬空部分被裁切，越叠越高、速度越快。层叠塔（Stack Tower）规则一句话讲清、单手可玩、单局短，适合作为第 34 款小游戏补齐「时机判定 + 精度收益」玩法。

目标：新增第 34 款 `/stack-tower`，三档难度（基础速度 / 每层加速幅度不同）、点击画布 / 空格双操作落下、完美对齐奖励与连击、裁切与坠落判定、镜头跟随塔身、恢复卡片、分档最佳记录、累计统计、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档、埋点与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 42 行（含 `/sky-dodge`） | 【新增】追加 `/stack-tower`，`lazy(() => import('./pages/StackTower'))` 独立分包 |
| 3.1 首页作品入口 38 张卡片 | 【修改】追加第 39 张卡「层叠塔」→ `/stack-tower` |
| 3.1 统计条 38 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 39 |
| 3.5 技术文档中心 registry 30 篇 | 【新增】登记 `stack-tower` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-stack-tower-*` 键，番茄钟 `game` 取值补充 `stack-tower` |
| 3.x 小节 40 个 | 【新增】3.41 层叠塔小节 |
| 文档头「共 34 款」 | 【修改】改为 35 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 层叠塔 · Stack Tower ──────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 层数 / 得分 / 完美 / 用时 / 本档最佳
│   ├─ Canvas 场景：背景、塔身、塔顶摆动方块
│   ├─ 状态文案：完美对齐 / 连击 / 裁切提示
│   ├─ 操作：落下 (空格) · 暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（得分、层数、完美次数、用时、一言寄语、新纪录）
└─ aria-live 播报区（层数 / 得分 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|-----------|----------|
| `StackTowerEngine.start` | 开局 | 底部生成基座方块（宽 120），塔顶摆动方块同宽，state='playing' | 重复 start 先重置全部状态 |
| `Engine.tick(dt)` | rAF 驱动 | 摆动方块按当前速度水平移动，触及左右边界反向；推进用时 | 非 playing 忽略；单帧上限 100ms 防跳帧 |
| `Engine.drop()` | 点击/空格 | 计算与下方方块重叠区，宽度 = 重叠宽度；无重叠即结束 | 非 playing 忽略并返回 false |
| 裁切判定 | 落下 | 重叠区 `[max(x1,x2), min(x1+w1,x2+w2)]`，宽度≤0 判负 | 悬空部分直接丢弃，不做物理倒塌 |
| 完美对齐 | 落下 | 两次左边界差 ≤2.5px 视为完美：+4 分、连击 +1 | 非完美连击清零 |
| 计分 | 落下 | 每层 +1 分，完美额外 +4 分；HUD 同步显示层数与最高连击 | 分数上限 999999 |
| 速度曲线 | 随层数 | 基础速度随堆叠层数线性提升（封顶 420px/s），三档加速度不同 | 简单/普通/困难基础值与加速度不同 |
| `Engine.pause/resume` | 暂停/继续 | 冻结摆动与计时；恢复后从原位置继续 | 非 playing/非 paused 忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, difficulty, score, placed, perfects, combo, maxCombo, blocks, current, elapsed, ts}`，≤4096 字符；恢复后进入 paused | 坏档校验失败返回 false |
| `StackTower.jsx` 指针 | 触控/鼠标 | 画布 `pointerdown` 调 `engine.drop()`，点哪都算落下 | 非 playing 忽略 |
| `StackTower.jsx` 键盘 | 空格/回车 | 空格或 Enter 落下；Esc 暂停；R 重开 | 暂停/结束态忽略落下键 |
| `StackTower.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次 | 已暂停不重复触发 |
| `StackTower.jsx` 存档 | 4s 周期 | `game-stack-tower-save-v1`：playing/paused 快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| `StackTower.jsx` 埋点 | 1s 防抖 + pagehide | `game-stack-tower-stats-v1`：`{plays, gamesOver, bestScore, blocksPlaced, perfects, maxHeight, updatedAt}` | 写入失败静默 |
| `StackTower.jsx` 最佳记录 | 结束时 | `game-stack-tower-best-v1`：`{easy|normal|hard: {score, height, date}}`，仅更高分覆盖 | 损坏回退空对象 |
| `StackTower.jsx` 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| `StackTower.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'stack-tower'`，`win:false`，`level` 为「难度 · N 层」，同局仅一次 | 时长不足跳过 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「层叠塔」卡 → `/stack-tower`，span 3 | — |
| `App.jsx` 路由 | 访问 `/stack-tower` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后画布同步初始化，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、难度非法、分数/层数异常、方块几何越界）→ 丢弃并新局
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算
- 本作无音效，无音频降级链路

**边界情况**：
1. 摆动方块 x 始终夹紧在 `[0, W - width]`，触边立即反向，不出现半格出界。
2. 塔身只保留最近 36 层用于绘制与存档，更早楼层折叠为塔底填充，分数与层数不受影响。
3. 完美判定阈值 2.5px，适配 320px 窄屏的触控精度。
4. 320px 视口画布与按钮单行不溢出；HUD 在窄屏改为 3 列换行。
5. 游戏中切后台：自动暂停，回到前台需手动继续，摆动位置不跳变。
6. 方块宽度小于 1px 时不再可玩，重合判定必然失败，自然结束。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：画布 `role="img"` + 动态 `aria-label`；空格/Enter 落下，Esc 暂停、R 重开；`aria-live="polite"` 播报层数、得分与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；按钮 ≥44px、最小字号 0.75rem；画布 `touch-action: manipulation` 防止双击缩放；320px 无横向溢出。
- **频率控制**：摆动由引擎按 dt 推进，不随帧率波动；落下为离散事件（pointerdown / 空格 keydown），无需节流；存档 4s 周期；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：只绘制屏幕内可容纳的楼层（≤22 层）+ 塔底填充 + 摆动方块，常数级绘制；HUD 仅在层数/得分/连击变化时更新。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.41 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 基座居中、摆动方块与基座同宽、层数 0、状态 playing。
2. Given 摆动中 When 不操作 Then 方块左右往返移动并在边缘反向，速度随层数增加。
3. Given 点击画布或按空格 When 摆动方块与下方完全对齐 Then 新层等宽保留，得分 +5、连击 +1。
4. Given 部分重叠 When 落下 Then 新层宽度等于重叠宽度，悬空部分被裁切。
5. Given 完全错开 When 落下 Then 游戏立即结束并结算。
6. Given 连续完美对齐 Then 连击累加，最高连击实时显示。
7. Given 堆叠超过屏幕高度 Then 镜头跟随塔顶，新层始终显示在画面上部。
8. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续，摆动位置不变。
9. Given 按下 Esc Then 暂停/继续；按 R 重开；暂停中按空格不落下。
10. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且方块位置还原。
11. Given 320px 视口 Then 画布、操作按钮完整可见、无横向滚动、热区 ≥44px。
12. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
13. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-stack-tower-save-v1` | 未完成对局：`{v:1, difficulty, score, placed, perfects, combo, maxCombo, blocks, current, elapsed, ts}`；blocks 最近 36 层、≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-stack-tower-best-v1` | 分档最佳记录：`{easy/normal/hard: {score, height, date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-stack-tower-stats-v1` | 累计埋点：`{plays, gamesOver, bestScore, blocksPlaced, perfects, maxHeight, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
