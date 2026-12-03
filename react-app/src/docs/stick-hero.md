# 棍子英雄（Stick Hero）需求文档
> 随机生成于 2026-12-03，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 30 款小游戏，街机类以「反应速度」与「路径规划」为主，但缺少**单指蓄力判距**的手感品类：玩家按住让木棍变长、松手搭桥，长度必须刚好落在下一块平台的范围内，太长太短都会掉下去。棍子英雄（Stick Hero）规则极简、单局短、随时可暂停，适合作为第 31 款小游戏补齐「蓄力手感」玩法。

目标：新增第 31 款 `/stick-hero`，三档难度（缺口区间 / 平台宽度 / 生长速度 / 行走速度不同）、按住蓄力与松手放棍、行走过桥、完美落点额外加分、失败坠落动画、恢复卡片、分档最佳记录、累计统计、双路自动暂停、24h 进度存档、埋点与番茄钟联动，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表 39 行（含 `/bulls-cows`） | 【新增】追加 `/stick-hero`，`lazy(() => import('./pages/StickHero'))` 独立分包 |
| 3.1 首页作品入口 35 张卡片 | 【修改】追加第 36 张卡「棍子英雄」→ `/stick-hero` |
| 3.1 统计条 35 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 36 |
| 3.5 技术文档中心 registry 27 篇 | 【新增】登记 `stick-hero` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-stick-hero-*` 键，番茄钟 `game` 取值补充 `stick-hero` |
| 3.x 小节 37 个 | 【新增】3.38 棍子英雄小节 |
| 文档头「共 31 款」 | 【修改】改为 32 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 棍子英雄 · Stick Hero ────────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 得分 / 完美次数 / 用时 / 本档最佳
│   ├─ Canvas 场景：夜空星点、平台、木棍、小人、缺口
│   ├─ 蓄力按钮：按住蓄力，松开搭棍（键盘空格/Enter 同效）
│   ├─ 状态文案：蓄力中 / 前进中 / 完美落点提示
│   ├─ 操作：暂停 (Esc) · 重开 (R) · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（太短/过长、得分、完美次数、用时、新纪录）
└─ aria-live 播报区（得分 / 完美 / 结束信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|-----------|----------|
| `StickHeroEngine.start` | 开局 | 重置分数/完美/平台，首块平台 `x=0, width=110`，随机生成下一块，state='playing'、phase='aim' | 重复 start 先重置全部状态 |
| `Engine.pressStart` | 按住 | 仅 aim 阶段有效，木棍长度归零并进入 stretch | 非 playing/非 aim 返回 false |
| `Engine.pressEnd` | 松开 | 仅 stretch 阶段有效，进入 rotate；旋转 `170ms` 后判定落点 | 非 stretch 返回 false |
| `Engine.tick(dt)` | rAF 驱动 | stretch 按难度生长速度加长（上限 320）；rotate 插值放平；walk 沿木棍前进；fall 按重力坠落；镜头平滑跟随当前平台 | 非 playing 忽略；单帧上限 100ms 防跳帧 |
| 落点判定 | 旋转结束 | 木棍尖端 `tip = 平台右缘 + 长度`；`tip ∈ [next.x, next.x+next.width]` 视为成功，否则按 `tip < next.x` 记 `short`、否则 `long` | 成功/失败均只判定一次 |
| 计分 | 成功 | 普通落点 +1；尖端距平台中心 ≤10 记「完美」+2，并累计 perfects/crossings | 失败不加分 |
| 回合推进 | 成功后 | 小人走到新平台落脚点，当前平台前移、生成新平台、木棍归零回到 aim | 镜头平滑跟随，避免跳变 |
| 难度曲线 | 随得分 | 缺口区间随得分变宽、平台宽度变窄，均设上限；三档基础区间与速度见引擎常量 `SH.DIFFICULTIES` | 平台宽度下限 44，缺口上限保证下一块仍在画布内 |
| `Engine.pause/resume` | 暂停/继续 | 冻结蓄力、旋转、行走与坠落；恢复后从原阶段继续 | 非 playing/非 paused 忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1, difficulty, score, crossings, perfects, current, next, elapsed, ts}`，≤4096 字符；恢复后进入 paused/aim | 坏档校验失败返回 false |
| `StickHero.jsx` 指针 | 触控/鼠标 | 按住画布或蓄力按钮调用 pressStart，window `pointerup/pointercancel` 统一 pressEnd | 移出画布松手仍能放棍，不卡在蓄力态 |
| `StickHero.jsx` 键盘 | 空格/Enter | 按住蓄力、松开搭棍（忽略 key repeat）；按钮聚焦时交给原生点击；Esc 暂停/继续；R 重开 | 暂停/结束态忽略蓄力键 |
| `StickHero.jsx` 自动暂停 | 后台/失焦 | `visibilitychange(hidden)` + `window blur` 双路去重，仅 playing 触发一次，记录原因 | 已暂停不重复触发 |
| `StickHero.jsx` 存档 | 800ms 防抖 | `game-stick-hero-save-v1`：仅 aim 阶段快照 + elapsed，24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| `StickHero.jsx` 埋点 | 1s 防抖 + pagehide | `game-stick-hero-stats-v1`：`{plays, gamesOver, bestScore, crossings, perfects, updatedAt}` | 写入失败静默 |
| `StickHero.jsx` 最佳记录 | 结束时 | `game-stick-hero-best-v1`：`{easy|normal|hard: {score, perfects, date}}`，仅更高分覆盖 | 损坏回退空对象 |
| `StickHero.jsx` 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'stick-hero'`，`win:false`，`level` 为「难度 · N 分」，同局仅一次 | 时长不足跳过 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「棍子英雄」卡 → `/stick-hero`，span 3 | — |
| `App.jsx` 路由 | 访问 `/stick-hero` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后画布同步初始化，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态
- 存档损坏（v≠1、难度非法、分数关系异常、平台几何或缺口越界）→ 丢弃并新局
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接
- 本作无音效，无音频降级链路

**边界情况**：
1. 蓄力到 320 上限后不再增长，玩家仍需松手；松手后按当前长度判定。
2. 木棍长度 0 时松手也会放平并按 `short` 判负，不会卡死。
3. 成功落点后小人继续走到新平台落脚点再进入下一回合，镜头平滑跟随。
4. 320px 视口画布与按钮单行不溢出；HUD 在窄屏改为 3 列换行。
5. 游戏中切后台：自动暂停，回到前台需手动继续，用时与木棍长度不跳变。
6. 暂停中按空格被忽略；恢复后蓄力值保持暂停时的长度。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：画布 `role="img"` + 动态 `aria-label`；蓄力按钮为原生 `button`（≥48px），按住空格/Enter 蓄力、松开搭棍；Esc 暂停、R 重开；`aria-live="polite"` 播报得分、完美与结束信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width: 520px`、画布 `aspect-ratio: 3/4` 百分比自适应；按钮 ≥44px、最小字号 0.75rem；`touch-action: none` 防止蓄力时页面滚动；320px 无横向溢出。
- **频率控制（约束卡③）**：旋转/行走/坠落阶段忽略新的蓄力与松手；键盘忽略 key repeat；存档 800ms 防抖且仅 aim 阶段写入；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：场景只绘制两块平台、木棍与小人，常数级绘制；状态由 ref 承载，React 每秒最多更新一次用时。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 文档中心 registry、3.38 小节、第 4 节三个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 首块平台与下一块平台按难度区间生成，分数 0、完美 0、状态 playing/aim。
2. Given 按住画布/空格 When 持续按住 Then 木棍随时间增长，达到 320 后停止增长。
3. Given 松手 When 木棍放平 Then 尖端落在下一块平台范围内，小人走到新平台并 +1 分（中心 ±10 内 +2 分）。
4. Given 松手 When 木棍太短或过长 Then 小人走到尖端后坠落，结束遮罩显示「没搭上」或「冲过头了」。
5. Given 连续成功 When 分数增加 Then 缺口区间变宽、平台变窄，但下一块平台始终完整可见。
6. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续，木棍长度保持不变。
7. Given 按下 Esc Then 暂停/继续；按 R 重开；暂停中按空格不改变木棍。
8. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused/aim。
9. Given 320px 视口 Then 画布、蓄力按钮与操作按钮完整可见、无横向滚动、热区 ≥44px。
10. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
11. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-stick-hero-save-v1` | 未完成对局：`{v:1, difficulty, score, crossings, perfects, current, next, elapsed, ts}`；≤4096 字符、24h TTL、结束/重开/放弃即删、坏档清理 | 持久 TTL 24h |
| `game-stick-hero-best-v1` | 分档最佳记录：`{easy/normal/hard: {score, perfects, date}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-stick-hero-stats-v1` | 累计埋点：`{plays, gamesOver, bestScore, crossings, perfects, updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
