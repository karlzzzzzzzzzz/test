# 猜数字（Bulls & Cows）需求文档
> 随机生成于 2026-12-02，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 29 款小游戏，覆盖街机、棋盘、消除与解谜，但缺少**纯数字推理**品类：玩家需要在有限步数内，用「A 数字与位置全对 / B 数字对但位置错」的反馈逐步缩小候选空间，最终破解谜底。猜数字（Bulls & Cows）规则源自经典 Mastermind 变体，零渲染压力、单局短、可随时暂停，适合作为第 30 款小游戏补齐逻辑推理类。

目标：新增第 30 款 `/bulls-cows`，三档难度（4 位 12 步 / 4 位 10 步 / 5 位 12 步）、不重复数字谜底、逐条猜测历史与 A/B 反馈、限步判负，含恢复卡片、最佳记录、累计统计、双路自动暂停、24h 进度存档、埋点与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 38 行（含 `/pin-circle`） | 【新增】追加 `/bulls-cows`，`lazy(() => import('./pages/BullsCows'))` 独立分包 |
| 3.1 首页作品入口 34 张卡片 | 【修改】追加第 35 张卡「猜数字」→ `/bulls-cows` |
| 3.1 统计条 34 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 35 |
| 3.5 技术文档中心 registry 26 篇 | 【新增】登记 `bulls-cows` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-bulls-cows-*` 键，番茄钟 `game` 取值补充 `bulls-cows` |
| 3.x 小节 36 个 | 【新增】3.37 猜数字小节 |
| 文档头「共 30 款」 | 【修改】改为 31 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 猜数字 · Bulls & Cows ───────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 位数 / 已用步数 / 剩余步数 / 用时
│   ├─ 猜测历史：每条显示数字串与 nAnB 反馈，最新一条高亮
│   ├─ 输入区：数字输入框（inputmode=numeric）+ 提交按钮 + 格式错误提示
│   ├─ 操作：暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（胜/负、谜底、步数、用时、新纪录）
└─ aria-live 播报区（最新反馈 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|-----------|----------|
| `BullsCowsEngine.start` | 开局 | 按难度生成 `length` 位不重复数字谜底（首位可为 0），清空历史，steps=0，state='playing' | 重复 start 先重置全部状态 |
| `Engine.submit(text)` | 输入 + 提交 | 校验位数/纯数字/不重复后，计算 A（数字与位置全对）与 B（数字对位置错），追加历史并 steps+1 | 非法输入返回 `{ok:false, reason}`，不消耗步数 |
| 反馈算法 | 自动 | 逐位比较：同 digit 同位置记 A；否则若该 digit 存在于谜底其他位置记 B；A+B ≤ length | 导出纯函数 `evaluateGuess(secret, guess)` 供单测 |
| 判胜 | 自动 | A === length → state='won'，结算统计、最佳记录、番茄钟 | 同局只结算一次 |
| 判负 | 自动 | steps 达到 maxGuesses 且未猜中 → state='lost'，展示谜底，结算统计 | 无剩余步数时输入区禁用 |
| 重复猜测 | 提交时 | 与历史中任一条数字串相同则拒绝，提示「这组数字已经猜过」 | 不消耗步数 |
| `Engine.pause/resume` | 暂停/继续 | 冻结计时与提交；恢复后继续 | 非 playing 态忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, difficulty, length, maxGuesses, secret, guesses[], elapsed, ts}`，≤4096 字符 | 坏档校验失败返回 false |
| `BullsCows.jsx` 输入 | 触控/键盘 | 受控 `<input inputMode="numeric" maxLength={length}>`，Enter 提交；提交后自动聚焦并清空 | 输入非数字字符时保留原值并提示 |
| `BullsCows.jsx` 键盘 | Esc / R | Esc 暂停/继续；输入框内不拦截 R，非输入焦点时 R 重开 | 暂停/结束态忽略无关按键 |
| `BullsCows.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，记录原因 | 已暂停不重复触发 |
| `BullsCows.jsx` 存档 | 800ms 防抖 | `game-bulls-cows-save-v1`：快照 + elapsed，24h TTL，胜/负/重开/放弃即删 | 写入失败静默降级 |
| `BullsCows.jsx` 埋点 | 1s 防抖 + pagehide | `game-bulls-cows-stats-v1`：`{plays, wins, losses, totalGuesses, updatedAt}` | 写入失败静默 |
| `BullsCows.jsx` 最佳记录 | 结束时 | `game-bulls-cows-best-v1`：`{easy|normal|hard: {guesses, timeSec, date}}`，步数更少或同步骤更快才覆盖 | 损坏回退空对象 |
| `BullsCows.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'bulls-cows'`，`win` 为是否猜中，`level` 为难度标签，同局仅一次 | 时长不足跳过 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「猜数字」卡 → `/bulls-cows`，span 3 | — |
| `App.jsx` 路由 | 访问 `/bulls-cows` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；恢复存档时先展示暂停遮罩。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、难度非法、位数与难度不符、谜底含重复或非数字、历史条目越界）→ 丢弃并新局
- 引擎对非法猜测返回 reason，页面用 `aria-live` 与输入区提示，不抛异常
- 本作无音效，无音频降级链路

**边界情况**：
1. 谜底允许首位为 0（按数字串处理），输入同样接受前导 0。
2. 320px 视口输入区与按钮单行不溢出；历史列表超长时容器内滚动。
3. 游戏中切后台：自动暂停，回到前台需手动继续，用时与步数不跳变。
4. 最后一步猜中判胜（优先于判负）；同一步不会同时胜与负。
5. 重复猜测被拒绝且不消耗步数。
6. 暂停中提交被忽略；恢复后输入框保持原内容。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，`lastTs` 归零避免恢复时跳帧。
- **键盘与无障碍**：输入框带 `aria-label` 与 `aria-describedby` 格式提示；提交/暂停/重开均为原生 `button` 且 ≥44px；Enter 提交、Esc 暂停、R 重开（输入框聚焦时不拦截 R）；`aria-live="polite"` 播报最新反馈与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width: 480px`、间距百分比化，输入框 `inputMode="numeric"`、字号 ≥1rem；按钮 ≥44px、最小字号 0.75rem；320px 无横向溢出。
- **频率控制（约束卡③）**：提交按钮在历史写入后即时可用，重复提交同一内容被引擎拒绝；存档 800ms 防抖；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：单局历史最多 maxGuesses 条，渲染常数级；rAF 仅推进用时显示。
- **与基线联动（约束卡②）**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 文档中心 registry、3.37 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 按难度生成对应位数且不重复的谜底，历史为空、步数 0、状态 playing。
2. Given 猜测 1234 When 提交 Then 历史追加一条并显示 nAnB，步数 +1。
3. Given 猜测与谜底完全一致 When 提交 Then 判胜，遮罩显示步数、用时与「新纪录」状态（若破纪录）。
4. Given 已用步数达到上限且未猜中 When 最后一次提交 Then 判负并展示谜底。
5. Given 输入位数不足/含重复/含非数字 When 提交 Then 提示对应原因且不消耗步数。
6. Given 提交历史中已有的数字串 When 再次提交 Then 提示「已经猜过」且不消耗步数。
7. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续。
8. Given 按下 Esc Then 暂停/继续；输入框失焦时按 R 重开。
9. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused。
10. Given 320px 视口 Then 输入区与按钮完整可见、无横向滚动、热区 ≥44px。
11. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-bulls-cows-save-v1` | 未完成对局：`{v:1, difficulty, length, maxGuesses, secret, guesses, elapsed, ts}`；≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-bulls-cows-best-v1` | 分档最佳记录：`{easy/normal/hard: {guesses, timeSec, date}}`；步数更少或同步骤更快才覆盖，损坏回退空对象 | 持久无 TTL |
| `game-bulls-cows-stats-v1` | 累计埋点：`{plays, wins, losses, totalGuesses, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
