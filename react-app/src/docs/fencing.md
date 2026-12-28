# 击剑（Fencing）需求文档

> 随机生成于 2026-12-28，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 52 款小游戏，反应与节奏题材只有节奏大师（按键音游）与打地鼠（点反应），缺少**读招—反制的心智博弈**。击剑（Fencing）把「观察对手起手 → 在收招窗口内选择唯一正确的反制动作」做成三局两胜的对抗：对手起手分为直刺、重刺、假动作三种，分别对应格挡、后撤、抢攻三种反制；选对即得分，选错或超时则对手得分。读招越快，速度加成越高。

目标：新增第 53 款 `/fencing`，三档难度（读招窗口 1.1s / 0.85s / 0.65s）、三回合两胜制（每回合先得 2 点、每场先胜 2 回合）、速度加成封顶 +50、连击统计、回合与比赛奖励分、完整埋点、一言寄语降级、双路自动暂停、24h 进度存档、分档最佳记录，并满足键盘可操作性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表已登记 59 条应用路由 | 【新增】追加 `/fencing`，`lazy(() => import('./pages/Fencing'))` 独立分包 |
| 3.1 首页作品入口 56 张卡片 | 【修改】追加第 57 张卡「击剑」→ `/fencing` |
| 3.1 统计条 56 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 57 |
| 3.5 技术文档中心 registry 48 篇 | 【新增】登记 `fencing` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-fencing-*` 键，番茄钟 `game` 取值补充 `fencing` |
| 3.x 小节 58 个 | 【新增】3.59 击剑小节 |
| 文档头「共 52 款」 | 【修改】改为 53 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 击剑 · Fencing ──────────────────┐
├─ 开始屏：规则与克制关系 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始比赛
├─ 对战屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 大比分 / 本回合 / 连击 / 回合
│   ├─ 画布：剑道 + 双方剑客 + 对手起手提示徽标 + 读招倒计时条 + 回合/点数指示
│   ├─ 对手起手提示条（直刺→格挡 / 重刺→后撤 / 假动作→突刺）
│   ├─ 操作：突刺 (J) · 格挡 (K) · 后撤 (L) · 暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（胜/负、得分、大比分、命中、连击、新纪录、一言寄语）
└─ aria-live 播报区（起手提示 / 命中与失分 / 回合结果 / 结算结果）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|----------|----------|
| `FencingEngine.start` | 开局 | 回合 1、大比分 0-0、本回合 0-0、得分/连击/埋点归零，进入 ready 阶段，state='playing' | 难度非法回退 normal |
| `Engine.tick(dt)` | rAF 驱动 | ≤1/120s 子步推进阶段计时：ready 到点 → windup（随机起手并 emit telegraph）；windup 到点未出手 → 判对手得分；resolve 到点 → 进入下一回合或下一回合准备 / 结束比赛 | 非 playing 忽略；单帧上限 100ms |
| 对手起手 | 自动 | 由 rng 等概率选择 `thrust`（直刺）/ `lunge`（重刺）/ `feint`（假动作），windup 时长取难度 `readTime` | 起手仅在 windup 阶段可见 |
| `Engine.act(action)` | 突刺 / 格挡 / 后撤 | 仅 playing 且 windup 且该次交锋未出手时接受 **一次**；`parry` 克 `thrust`、`dodge` 克 `lunge`、`attack` 克 `feint`；其余动作或非法动作返回 false | ready / resolve 阶段与重复按键一律忽略 |
| 命中计分 | 自动 | 反制正确：本回合点数 +1、总命中 +1、连击 +1、得分 `+100 + round(剩余窗口/读招窗口 × 50)` | 剩余窗口夹在 [0, 1] |
| 被击中 / 超时 | 自动 | 反制错误或 windup 结束未出手：对手本回合点数 +1、连击清零、不加分 | — |
| 回合结束 | 本回合任一方点数达 2 | 胜方大比分 +1；玩家胜回合 +300 分；重置本回合点数并进入下一回合（最多 3 回合） | 同一次交锋只结算一次 |
| 比赛结束 | 任一方大比分达 2 | 立即进入 resolve 展示后结束：reason='win'/'lose'，胜利额外 +500 分 | 同局只结算一次 |
| `Engine.pause/resume` | 暂停/继续 | 冻结阶段计时、起手与全部比分 | 非对应态忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1,difficulty,state,phase,phaseTimer,opponentAction,round,playerRounds,opponentRounds,playerTouches,opponentTouches,score,touches,opponentPoints,exchanges,streak,maxStreak,elapsed,pendingEnd,ts}`；≤4096 字符；恢复后进入 paused | 版本、难度、阶段、起手、比分越界返回 false |
| 页面存档 | 2s 周期 | `game-fencing-save-v1`：playing/paused 且 elapsed > 0 时写快照，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| 页面埋点 | 1s 防抖 + pagehide | `game-fencing-stats-v1`：`{plays,gamesOver,wins,bestScore,touches,opponentTouches,roundsWon,updatedAt}` | 写入失败静默 |
| 最佳记录 | 结束时 | `game-fencing-best-v1`：`{easy/normal/hard:{score,rounds,touches,date}}`，仅更高分覆盖 | 损坏回退空对象 |
| 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'fencing'`，`win` 取是否赢得比赛 | 时长不足跳过；同局只结算一次 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「击剑」卡 → `/fencing`，span 3 | — |
| `App.jsx` 路由 | 访问 `/fencing` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对战屏后初始化引擎并挂载 Canvas，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态。
- 存档损坏（版本、难度、阶段、起手动作、比分或计时越界）→ 丢弃并允许新局。
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接。
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算。
- 本作无音效，无音频降级链路。

**边界情况**：
1. 一次交锋内只接受首个动作；`act()` 在 ready / resolve 阶段返回 false，页面与键盘都不会改变局面。
2. windup 内剩余窗口越短速度加成越低，最后一刻出手接近基础分。
3. 玩家得分达到回合目标时若同时进入 resolve，先展示 resolve 再进入下一回合或结算。
4. 决胜回合（大比分 1-1）胜出时，回合奖励 +300 与比赛奖励 +500 同时计入。
5. 存档点落在 windup：恢复后仍可在剩余窗口内出手；落在 resolve：根据本回合点数推断是否回合刚结束。
6. 对手起手每次等概率重掷，不做「避免连续相同」的额外约束。
7. 320px 视口：画布按 `aspect-ratio` 缩放、三个动作按钮保持可点、HUD 换列、无横向溢出。
8. 对战中切后台自动暂停，回到前台需手动继续，阶段计时不跳变。
9. **回退能力**：提供「暂停后继续（保留全部进度）」「重开 (R) 回到本档开局」「返回菜单回开始屏」三级回退入口。

## 6. 非功能需求

- **切后台/失焦**：`visibilitychange(hidden)` + `window blur` 双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：J / 1 突刺、K / 2 格挡、L / 3 后撤、Esc 暂停、R 重开；画布 `role="img"` 提供完整状态描述；`aria-live` 播报起手提示、命中失分与回合结果；`:focus-visible` 焦点环。
- **移动端（约束卡①）**：容器 `max-width:520px`、画布 `aspect-ratio:16/9` 百分比自适应；普通按钮 ≥44px、遮罩按钮 ≥44px、最小字号 0.75rem；三个动作按钮等宽排布在画布下方；320px 无横向溢出。
- **频率控制（约束卡②）**：物理按 dt 与 ≤1/120s 子步推进（单帧上限 100ms）；每次交锋只接受一次动作输入；存档 2s 周期 + 暂停/结束/pagehide 落盘；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：画布只绘制剑道、两名剑客、起手徽标与计时条；HUD 只在整数字段变化时 setState；DPR 上限 2。
- **三态设计**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **埋点**：对局数、胜负、命中、被击中、赢下回合数、最高分累计入 `game-fencing-stats-v1`，结算屏展示本局命中、对手点数与最高连击。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.59 小节、第 4 节 3 个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入对战 Then 回合 1、大比分 0-0、本回合 0-0、得分 0、阶段 ready、状态 playing。
2. Given ready 计时结束 When 推进 Then 进入 windup 且 `opponentAction` 为三种起手之一，并产生 telegraph 事件。
3. Given windup 中对手起手为直刺 When 调用 `act('parry')` Then 玩家本回合点数 +1、总命中 +1、连击 +1、得分增加 100 + 速度加成。
4. Given 对手起手为直刺 When 调用 `act('dodge')` Then 对手点数 +1、连击清零、不加分。
5. Given windup 内未出手 When 计时归零 Then 判定对手得分并进入 resolve。
6. Given ready 或 resolve 阶段 When 调用 `act()` Then 返回 false 且比分不变。
7. Given 同一次 windup When 连续调用两次 `act()` Then 第二次被忽略。
8. Given 剩余窗口越短 When 反制正确 Then 速度加成越低，且夹在 0~50 之间。
9. Given 玩家本回合点数达到 2 When 回合结算 Then 玩家大比分 +1、得分 +300、进入下一回合且本回合点数清零。
10. Given 玩家赢下第 2 个大比分 When resolve 结束 Then 状态 over、reason='win'、额外 +500 分并判定胜利。
11. Given 对手赢下第 2 个大比分 When resolve 结束 Then 状态 over、reason='lose'、`won=false`。
12. Given 对战中按 Esc 或切后台 When 暂停 Then 阶段计时、起手与比分冻结；恢复后从原阶段继续。
13. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且阶段、计时、起手与比分完整还原。
14. Given 存档落在 resolve 且本回合已达标 When 恢复并继续 When resolve 结束 Then 正确进入下一回合或结算。
15. Given 键盘用户 When 按 J/K/L、Esc、R Then 分别触发突刺 / 格挡 / 后撤、暂停、重开，且 `aria-live` 可读出起手提示与比分。
16. Given 320px 视口 Then 画布、HUD 与三个动作按钮完整可见、无横向滚动、热区满足尺寸地板。
17. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-fencing-save-v1` | 未完成对局：引擎快照 `{v:1,difficulty,state,phase,phaseTimer,opponentAction,round,playerRounds,opponentRounds,playerTouches,opponentTouches,score,touches,opponentPoints,exchanges,streak,maxStreak,elapsed,pendingEnd,ts}`；≤4096 字符、24h TTL、elapsed>0 才写、2s 周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 | 持久 TTL 24h |
| `game-fencing-best-v1` | 分档最佳记录：`{easy/normal/hard:{score,rounds,touches,date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-fencing-stats-v1` | 累计埋点：`{plays,gamesOver,wins,bestScore,touches,opponentTouches,roundsWon,updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
