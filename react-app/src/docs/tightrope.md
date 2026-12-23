# 走钢丝（Tightrope）需求文档

> 随机生成于 2026-12-23，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 49 款小游戏，节奏与平衡类已有叠杯子、跳绳等题材，但缺少**连续物理平衡 + 步伐节奏**的走钢丝体验。走钢丝（Tightrope）把平衡抽象成一条 `[-1, 1]` 的重心区间：风力持续推偏重心、重心越大越容易继续倾倒（正反馈），玩家左右压杆修正，并在重心稳定时按节奏迈步前进，越接近终点分越高。

目标：新增第 50 款 `/tightrope`，三档难度（简单 40 步 / 普通 55 步 / 困难 70 步）、风力随机扰动与正反馈失衡、迈步节流与稳定判定、有限次数撤销、掉落即结束、完成全程奖励、分档最佳记录、累计埋点、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档，并满足键盘可操作性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表已登记 57 条应用路由 | 【新增】追加 `/tightrope`，`lazy(() => import('./pages/Tightrope'))` 独立分包 |
| 3.1 首页作品入口 53 张卡片 | 【修改】追加第 54 张卡「走钢丝」→ `/tightrope` |
| 3.1 统计条 53 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 54 |
| 3.5 技术文档中心 registry 45 篇 | 【新增】登记 `tightrope` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-tightrope-*` 键，番茄钟 `game` 取值补充 `tightrope` |
| 3.x 小节 55 个 | 【新增】3.56 走钢丝小节 |
| 文档头「共 49 款」 | 【修改】改为 50 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 走钢丝 · Tightrope ────────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 步数·目标 / 平衡 / 撤销余量 / 剩余时间
│   ├─ 画布：山谷背景 + 钢丝 + 平衡杆小人（随重心倾斜）+ 重心刻度与压杆指示 + 进度条
│   ├─ 操作：迈步 (空格) · 左压 / 右压 (← →) · 撤销 (Z) · 暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（掉落/超时/抵达终点、得分、步数、稳定步数、撤销次数、新纪录、一言寄语）
└─ aria-live 播报区（得分 / 步数 / 平衡 / 剩余时间）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|----------|----------|
| `TightropeEngine.start` | 开局 | 重心回到 ±0.1 内的随机小值、步数/得分/连击归零、剩余时间取难度配置、风力目标重掷，state='playing' | 难度非法回退 normal |
| `Engine.tick(dt)` | rAF 驱动 | ≤1/120s 子步推进：风力平滑逼近目标 → 重心积分（风力 + 压杆 + 正反馈）→ 越界判掉落 → 剩余时间扣减 | 非 playing 忽略；单帧上限 100ms |
| 重心物理 | 自动 | `balance += (wind + lean × leanPower + balance × instability) × dt`；`\|balance\| ≥ 1` 立即掉落结束 | 风力每 1.2~2.4s 重掷目标值 |
| `Engine.setLean(dir)` | ← → / A D / 指针横向 | dir ∈ [-1,1]，映射到压杆力度，持续作用于重心；松开归零 | 非 playing 或非有限数返回 false |
| `Engine.step()` | 空格 / 迈步按钮 | 节流：距上次迈步 < 0.35s 无效；重心 `\|balance\| > 0.6` 时无法迈步；成功则步数 +1、距离 +1.2m、得分 +100（重心 `\|balance\| ≤ 0.25` 时额外 +20），并让重心随机晃动 ±0.14 | 失败返回 false 且不改状态 |
| 完成全程 | 步数达目标 | 立即结束（reason='finish'）并额外奖励 `剩余时间(整秒) × 20` | 同局只结算一次 |
| `Engine.undo()` | Z / 撤销按钮 | 回退上一步的步数、距离、得分、重心与迈步时刻；撤销余量 -1；不返还已消耗时间 | 余量为 0、栈为空或非 playing 返回 false |
| 计分 | 实时 | 每步 100 + 稳定奖励 20；完成全程追加剩余时间 × 20 | 分数非负单调 |
| 掉落结束 | 重心越界 | `\|balance\| ≥ 1` → 结束（reason='fall'） | 同局只结算一次 |
| 限时结束 | 时间归零 | 剩余时间 ≤ 0 → 结束（reason='timeup'） | 同局只结算一次 |
| `Engine.pause/resume` | 暂停/继续 | 冻结重心、风力与剩余时间；恢复后从原局面继续 | 非对应态忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1,difficulty,balance,lean,wind,windTarget,windTimer,steps,distance,score,timeLeft,elapsed,undosLeft,undos,steadySteps,lastStepAt,undoStack:number[][],ts}`；≤4096 字符；恢复后进入 paused | 版本、难度、范围或撤销栈不符返回 false |
| 页面存档 | 2s 周期 | `game-tightrope-save-v1`：playing/paused 且步数 > 0 时写快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| 页面埋点 | 1s 防抖 + pagehide | `game-tightrope-stats-v1`：`{plays,gamesOver,bestScore,steps,steadySteps,falls,updatedAt}` | 写入失败静默 |
| 最佳记录 | 结束时 | `game-tightrope-best-v1`：`{easy/normal/hard:{score,steps,steadySteps,date}}`，仅更高分覆盖 | 损坏回退空对象 |
| 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'tightrope'`，`win` 取是否抵达终点 | 时长不足跳过；同局只结算一次 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「走钢丝」卡 → `/tightrope`，span 3 | — |
| `App.jsx` 路由 | 访问 `/tightrope` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后初始化引擎并挂载 Canvas，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态。
- 存档损坏（版本、难度、重心/风力越界、撤销栈非法）→ 丢弃并允许新局。
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接。
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算。
- 本作无音效，无音频降级链路。

**边界情况**：
1. 迈步节流 0.35s：连续抢步不会前进，也不扣分（只是无效）。
2. 重心 |balance| > 0.6 时无法迈步，必须先压杆回正。
3. 迈步会让重心随机晃动 ±0.14，可能因此越界掉落，属风险设计。
4. 撤销只回退步数/距离/得分/重心/迈步时刻，不回退已消耗时间与撤销余量。
5. 撤销后重心回到上一步记录值，可用来规避一步致命晃动。
6. 320px 视口：画布按 `aspect-ratio` 缩放、HUD 换行、按钮不溢出。
7. 游戏中切后台自动暂停，回到前台需手动继续，剩余时间不跳变。
8. **回退能力**：除「撤销上一步」外，另提供「暂停后继续（保留全部进度）」「重开 (R) 回到本档开局」「返回菜单回开始屏」三级回退入口。

## 6. 非功能需求

- **切后台/失焦**：`visibilitychange(hidden)` + `window blur` 双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：← → / A D 压杆，空格迈步，Z 撤销，Esc 暂停，R 重开；画布 `role="img"` 提供完整状态描述；`aria-live` 播报得分、步数与剩余时间；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width:520px`、画布 `aspect-ratio:16/9` 百分比自适应；普通按钮 ≥44px、遮罩按钮 ≥44px、最小字号 0.75rem；画布 `touch-action:none`，横向拖动压杆；320px 无横向溢出。
- **频率控制**：物理按 dt 与 ≤1/120s 子步推进（单帧上限 100ms）；迈步 0.35s 节流；存档 2s 周期 + 暂停/结束/pagehide 落盘；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：画布只绘制背景、钢丝、小人、平衡杆与刻度，无对象池需求；HUD 只在整数字段变化时 setState；DPR 上限 2。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.56 小节、第 4 节 3 个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 得分 0、步数 0、剩余时间等于限时、`\|balance\| ≤ 0.1`、状态 playing。
2. Given 持续不压杆 When 重心被风力推偏 Then `\|balance\|` 单调增大直至 ≥1 触发掉落结束（reason='fall'）。
3. Given 重心偏右 When 按住左压键 Then 重心向下修正；反向同理。
4. Given 距上次迈步不足 0.35s When 再次迈步 Then 不前进、不加分。
5. Given 重心 `\|balance\| > 0.6` When 迈步 Then 失败且状态不变。
6. Given 重心稳定（`\|balance\| ≤ 0.25`）When 迈步 Then 得分 +120（100 + 稳定奖励 20）。
7. Given 步数达到目标 When 迈步 Then 立即结束（reason='finish'）并追加 `剩余时间 × 20`。
8. Given 撤销余量 > 0 且已迈步 When 按 Z Then 步数/得分/重心回退到上一步，余量 -1。
9. Given 撤销余量为 0 When 按 Z Then 不生效。
10. Given 剩余时间归零 When 超时 Then 状态 over、reason='timeup'。
11. Given 游戏中按 Esc 或切后台 When 暂停 Then 重心、风力与剩余时间冻结；恢复后从原局面继续。
12. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且重心、步数、得分、撤销余量完整还原。
13. Given 320px 视口 Then 画布、HUD 与操作按钮完整可见、无横向滚动、热区满足尺寸地板。
14. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-tightrope-save-v1` | 未完成对局：引擎快照 `{v:1,difficulty,balance,lean,wind,windTarget,windTimer,steps,distance,score,timeLeft,elapsed,undosLeft,undos,steadySteps,lastStepAt,undoStack:number[][],ts}`；撤销栈按 `[steps,distance,score,balance,lastStepAt]` 压缩存储；≤4096 字符、24h TTL、步数>0 才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 | 持久 TTL 24h |
| `game-tightrope-best-v1` | 分档最佳记录：`{easy/normal/hard:{score,steps,steadySteps,date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-tightrope-stats-v1` | 累计埋点：`{plays,gamesOver,bestScore,steps,steadySteps,falls,updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
