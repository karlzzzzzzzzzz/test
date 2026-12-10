# 节奏大师（Rhythm Tap）需求文档
> 随机生成于 2026-12-10，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 36 款小游戏，街机品类已覆盖「躲避」「射击」「堆叠」，但缺少**多轨下落式音游**：音符沿 4 条轨道从顶部下落，玩家在判定线附近按下对应轨道键，按时间差给出 Perfect / Good 判定，连击与准确率驱动得分。节奏大师（Rhythm Tap）不需要音频素材，纯靠视觉节奏与判定窗口，桌面键盘与移动端四个大按钮都能玩，作为第 37 款小游戏补齐「节奏判定 + 准确率」玩法。

目标：新增第 37 款 `/rhythm-tap`，三档难度（BPM / 下落速度 / 判定窗口不同）、4 轨键盘（D F J K 与方向键）与触控按钮双输入、Perfect / Good / Miss 三档判定、连击与准确率、固定曲谱与进度、恢复卡片、分档最佳记录、累计统计、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档、埋点与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 45 行（含 `/flappy-bird`） | 【新增】追加 `/rhythm-tap`，`lazy(() => import('./pages/RhythmTap'))` 独立分包 |
| 3.1 首页作品入口 41 张卡片 | 【修改】追加第 42 张卡「节奏大师」→ `/rhythm-tap` |
| 3.1 统计条 41 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 42 |
| 3.5 技术文档中心 registry 33 篇 | 【新增】登记 `rhythm-tap` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-rhythm-tap-*` 键，番茄钟 `game` 取值补充 `rhythm-tap` |
| 3.x 小节 43 个 | 【新增】3.44 节奏大师小节 |
| 文档头「共 37 款」 | 【修改】改为 38 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 节奏大师 · Rhythm Tap ──────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 连击 / 准确率 / 完美 / 本档最佳
│   ├─ Canvas 场景：4 条轨道、判定线、下落音符、判定反馈
│   ├─ 轨道按钮：4 个 ≥44px 触控键（D F J K）
│   ├─ 状态文案：Perfect / Good / Miss / 连击
│   ├─ 操作：暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（得分、准确率、Perfect/Good/Miss、最高连击、一言寄语、新纪录）
└─ aria-live 播报区（判定 / 连击 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|----------|----------|
| `RhythmTapEngine.start` | 开局 | 按难度生成固定曲谱（BPM × 拍数），elapsed=0，计数清零，state='playing' | 重复 start 先重置全部状态 |
| 曲谱生成 `buildChart` | 开局 | 每拍一个音符，轨道由固定 16 拍循环模式决定；首音前留 1.2s 前奏；三档 BPM 与拍数不同 | 导出供单测直接校验数量与时序单调性 |
| `Engine.tick(dt)` | rAF 驱动 | elapsed 递增；越过判定窗口上限未击中的音符自动 Miss；曲终后结束 | 非 playing 忽略；单帧上限 100ms 防跳帧 |
| `Engine.tap(lane)` | 点击/按键 | 取该轨 `|elapsed - hitTime|` 最小的未处理音符，按时间差分档判定 | 非 playing 返回 null；该轨无音符记空打 |
| 判定窗口 | 输入 | Perfect ≤ 难度窗口（12~18ms），Good ≤ 难度窗口（30~42ms），超出记 Miss | 早于窗口改为空打，不清除音符 |
| 计分 | 判定 | Perfect +300、Good +150、Miss 0；连击命中断则 +1，Miss / 空打清零 | 得分上限 999999 |
| 准确率 | 实时 | `(Perfect×100 + Good×60) / (已判定数×100)`，无判定时 100% | 四舍五入显示百分比 |
| 曲终 | elapsed | 超过最后一个音符 hitTime + 1.5s 结束，触发结算 | 同局只回调一次 |
| `Engine.pause/resume` | 暂停/继续 | 冻结 elapsed 与音符推进；恢复后从原状态继续 | 非 playing/非 paused 忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, difficulty, elapsed, score, combo, maxCombo, perfect, good, miss, tapMiss, ts}`，≤4096 字符；恢复时重建曲谱并过滤已越过窗口的音符，进入 paused | 坏档校验失败返回 false |
| `RhythmTap.jsx` 指针 | 触控/鼠标 | 画布按 x 分区映射 4 轨点击；底部 4 个轨道按钮 `pointerdown` 触发 | 非 playing 忽略 |
| `RhythmTap.jsx` 键盘 | 键盘 | D F J K 与 ← ↓ ↑ → 对应 4 轨；Esc 暂停、R 重开 | 暂停/结束态忽略轨道键 |
| `RhythmTap.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次 | 已暂停不重复触发 |
| `RhythmTap.jsx` 存档 | 4s 周期 | `game-rhythm-tap-save-v1`：playing/paused 快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| `RhythmTap.jsx` 埋点 | 1s 防抖 + pagehide | `game-rhythm-tap-stats-v1`：`{plays, gamesOver, bestScore, notesHit, perfects, maxCombo, updatedAt}` | 写入失败静默 |
| `RhythmTap.jsx` 最佳记录 | 结束时 | `game-rhythm-tap-best-v1`：`{easy|normal|hard: {score, accuracy, date}}`，仅更高分覆盖 | 损坏回退空对象 |
| `RhythmTap.jsx` 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| `RhythmTap.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'rhythm-tap'`，`win:true`，`level` 为「难度 · N 分」，同局仅一次 | 时长不足跳过；三档曲长均约 120s |
| `Home.jsx` ENTRIES | 首页入口 | 追加「节奏大师」卡 → `/rhythm-tap`，span 3 | — |
| `App.jsx` 路由 | 访问 `/rhythm-tap` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后画布同步初始化，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、难度非法、计数关系异常、elapsed 越界）→ 丢弃并新局
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算
- 本作无音频，无音频降级链路；节奏完全由视觉与时间判定驱动

**边界情况**：
1. 同一时刻多轨按键互不影响；同轨连按逐次消费窗口内最近音符，不重复命中同一音符。
2. 音符越过 Good 窗口即自动 Miss，不会长时间滞留。
3. 空打（该轨无音符或过早）只中断连击，不计入 Miss 数量，避免误触拖垮准确率。
4. 恢复存档时，已越过判定窗口的音符统一按离场处理，不重复计入 Miss。
5. 320px 视口画布与 4 个轨道按钮不溢出；HUD 在窄屏改为 3 列换行。
6. 游戏中切后台：自动暂停，回到前台需手动继续，elapsed 与音符位置不跳变。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：画布 `role="img"` + 动态 `aria-label`；D F J K / 方向键对应 4 轨，Esc 暂停、R 重开；4 个轨道按钮原生 `button` 可 Tab 聚焦；`aria-live="polite"` 播报判定与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；轨道按钮 ≥44px、最小字号 0.75rem；`touch-action: manipulation` 防止双击缩放与长按选中；320px 无横向溢出。
- **频率控制**：音符位置由 elapsed 与 hitTime 计算，不随帧率波动；按键为离散事件无需节流；存档 4s 周期；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：只绘制屏幕内音符（约 10~20 个）+ 轨道 + 判定线，常数级绘制；HUD 仅在得分/连击/准确率变化时更新。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.44 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 曲谱按难度生成、得分 0、连击 0、准确率 100%、状态 playing。
2. Given 音符下落 To 判定线 When 在 Perfect 窗口按下对应轨道 Then 记 Perfect、+300 分、连击 +1。
3. Given 在 Good 窗口按下 Then 记 Good、+150 分、连击 +1。
4. Given 音符越过 Good 窗口未按 Then 自动记 Miss、连击清零。
5. Given 该轨无音符或按下过早 Then 记空打、连击清零、不计 Miss。
6. Given 连续命中 Then 连击累加，最高连击实时更新。
7. Given 对局进行 Then 准确率随 Perfect/Good/Miss 实时变化。
8. Given 曲谱最后一个音符结束 1.5s Then 对局结束且只回调一次。
9. Given 点击画布分区或按 D F J K / 方向键 Then 对应轨道触发判定。
10. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续，elapsed 不变。
11. Given 按下 Esc Then 暂停/继续；按 R 重开；暂停中按轨道键无效。
12. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且进度还原。
13. Given 320px 视口 Then 画布、4 个轨道按钮完整可见、无横向滚动、热区 ≥44px。
14. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
15. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-rhythm-tap-save-v1` | 未完成对局：`{v:1, difficulty, elapsed, score, combo, maxCombo, perfect, good, miss, tapMiss, ts}`；≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-rhythm-tap-best-v1` | 分档最佳记录：`{easy/normal/hard: {score, accuracy, date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-rhythm-tap-stats-v1` | 累计埋点：`{plays, gamesOver, bestScore, notesHit, perfects, maxCombo, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
