# 拼图（Jigsaw Puzzle）需求文档

> 随机生成于 2026-12-16，规模：大型，类型：新增功能

## 1. 背景与目标

项目已上线 44 款小游戏，益智品类已覆盖数字滑块、数独、数织、推箱子、连连看等「网格推理 / 换位」玩法，但缺少**图片碎片还原**的经典拼图体验。拼图（Jigsaw Puzzle）以「拖拽或点选交换碎片还原完整画面」为核心：图片被切成 size×size 碎片并打乱，玩家通过两两交换还原，按步数与用时结算得分。

目标：新增第 45 款 `/jigsaw-puzzle`，三档难度（3×3 / 4×4 / 5×5）、3 张内置程序化生成图片、点选两块交换与拖拽一块到另一块双交互、方向键漫游焦点的键盘操作、原图预览、步数与用时统计、分档最佳记录、累计埋点、一言寄语（外部 API 失败降级）、双路自动暂停、24h 进度存档，并满足键盘可访问性与 320px 窄屏触控要求。

## 2. 与基线的关系

| 基线现状 | 本次动作 |
|---------|---------|
| 1.4 路由表已登记 52 条应用路由 | 【新增】追加 `/jigsaw-puzzle`，`lazy(() => import('./pages/JigsawPuzzle'))` 独立分包 |
| 3.1 首页作品入口 48 张卡片 | 【修改】追加第 49 张卡「拼图」→ `/jigsaw-puzzle` |
| 3.1 统计条 48 个功能模块 | 【修改】`ENTRIES.length` 驱动自动变为 49 |
| 3.5 技术文档中心 registry 40 篇 | 【新增】登记 `jigsaw-puzzle` 文档 |
| 第 4 节存储键一览 | 【新增】3 个 `game-jigsaw-puzzle-*` 键，番茄钟 `game` 取值补充 `jigsaw-puzzle` |
| 3.x 小节 50 个 | 【新增】3.51 拼图小节 |
| 文档头「共 44 款」 | 【修改】改为 45 款 |

## 3. 页面结构

```
┌─ nav：← 返回首页 | 拼图 · Jigsaw Puzzle ──────────┐
├─ 开始屏：规则说明 / 恢复卡片 / 图片选择 / 三档难度 / 最佳记录 / 累计统计 / 开始游戏
├─ 游戏屏（playing / paused / over）
│   ├─ HUD：难度 / 步数 / 用时 / 最佳 / 主题
│   ├─ 原图预览按钮（按住/切换显示完整目标图）
│   ├─ 网格棋盘：role="grid"，每格 role="gridcell"，显示图片碎片
│   ├─ 操作：暂停 (Esc) · 重开 (R) · 重新打乱 · 返回菜单
│   ├─ 暂停遮罩（含自动暂停原因）
│   └─ 结束遮罩（得分、步数、用时、新纪录、一言寄语）
└─ aria-live 播报区（步数 / 用时 / 选中 / 完成信息）
```

## 4. 功能点明细

| 模块 | 交互 | 规则/逻辑 | 异常处理 |
|------|------|----------|----------|
| `JigsawPuzzleEngine.start` | 开局 | 生成 0..n-1 的恒等排列后 Fisher–Yates 洗牌；若极小概率洗成已解则强制交换前两块；重置步数/用时/选中，state='playing' | 难度非法回退 normal |
| `Engine.tick(dt)` | rAF 驱动 | 仅 playing 态累计用时（单帧上限 100ms） | 非 playing 忽略 |
| `Engine.select(idx)` | 点选 | 首次点选中一块；再点另一块即交换并步数 +1；点同一块取消选中；还原则结束 | 非 playing / 越界返回 false |
| `Engine.swap(a,b)` | 拖拽 | 交换 a、b 位置碎片，步数 +1；还原则结束；a===b 视为取消选中 | 非 playing / 越界返回 false |
| 可解性 | 开局 | 任意排列都可通过两两交换还原（交换生成对称群），天然可解，无需奇偶校验 | 保证开局非已解 |
| 图片碎片 | 渲染 | 目标图由 Canvas 程序化生成（日落 / 森林 / 海洋），导出 dataURL；每格用 `background-size: size×100%` + 百分比 `background-position` 显示对应碎片，无外部图片依赖 | Canvas 不可用 → 错误屏 |
| 指针拖拽 | 触控/鼠标 | pointerdown 记录起点坐标与格索引；pointerup 用 `document.elementFromPoint` 取目标格：落点同格且位移 <8px 视为点选（select），落点异格视为拖拽交换 | 松开到棋盘外忽略 |
| 键盘 | 方向键 | 棋盘 `role="grid"`，roving tabindex；← → ↑ ↓ 移动焦点，Enter/Space 选中/交换，Esc 暂停，R 重开 | 按钮焦点与暂停/结束态不重复处理 |
| 原图预览 | 按钮 | 切换显示完整目标图（半透明覆盖在棋盘上，不阻挡操作），辅助定位 | — |
| `Engine.pause/resume` | 暂停/继续 | 冻结用时与选中态；恢复后从原布局继续 | 非对应态忽略 |
| `Engine.getSnapshot/restore` | 存档 | `{v:1,difficulty,pieces:number[],moves,elapsed,selected,ts}`；页面合并 `theme`；≤4096 字符；恢复后进入 paused | 版本、排列、计数或难度不符返回 false |
| 页面存档 | 4s 周期 | `game-jigsaw-puzzle-save-v1`：playing/paused 且步数>0 时写快照（含 theme），24h TTL，结束/重开/放弃即删 | 写入失败静默降级 |
| 页面埋点 | 1s 防抖 + pagehide | `game-jigsaw-puzzle-stats-v1`：`{plays,gamesOver,bestScore,moves,solved,updatedAt}` | 写入失败静默 |
| 最佳记录 | 结束时 | `game-jigsaw-puzzle-best-v1`：`{easy/normal/hard:{score,moves,time,date,theme}}`，仅更高分覆盖 | 损坏回退空对象 |
| 一言寄语 | 结束时 | 拉取 `v1.hitokoto.cn`（6s AbortController），失败降级本地语录池 | 超时/异常/空响应均降级，不阻塞结算 |
| 番茄钟 | 对局 ≥120s | 追加 `pomodoro-sessions-v1`，`game:'jigsaw-puzzle'`，`win:true`，`level` 为「难度 · N 步 · 得分」 | 时长不足跳过；同局只结算一次 |
| `Home.jsx` ENTRIES | 首页入口 | 追加「拼图」卡 → `/jigsaw-puzzle`，span 3 | — |
| `App.jsx` 路由 | 访问 `/jigsaw-puzzle` | lazy + Suspense 兜底 | ErrorBoundary 承接 |

## 5. 状态说明

**加载**：路由懒加载显示「加载中…」；进入对局后生成目标图 dataURL 并初始化引擎，不额外发请求。

**空**：无存档不渲染恢复卡片；无最佳记录显示「暂无记录」；累计统计全为 0 时正常展示 0。

**错误**：
- localStorage 读写失败（隐私模式/配额）→ catch 静默降级内存态。
- 存档损坏（版本、难度、排列合法性、步数/用时范围、已解局面）→ 丢弃并允许新局。
- Canvas 2D 不可用 → 展示错误屏并提供返回首页链接。
- 一言 API 超时/失败/空 → 降级显示本地语录池随机一句，不影响结算。
- 本作无音效，无音频降级链路。

**边界情况**：
1. 已选中一块时，可继续拖拽另一块直接交换（拖拽优先于二次点选）。
2. 拖拽到棋盘外或非格子区域松开 → 忽略，不交换、不清除选中。
3. 选中态会随暂停保留，恢复后仍可继续完成交换。
4. 已解局面不会被写入存档（校验拒绝），结束即清理存档。
5. 320px 视口：5×5 棋盘每格 ≥60px，HUD 换行，按钮不溢出。
6. 游戏中切后台自动暂停，回到前台需手动继续，用时不跳变。
7. **回退能力**：交换不可逐次撤销；提供「暂停后继续（保留全部进度）」「重开 (R) 重新打乱」「返回菜单回开始屏」三级回退入口。

## 6. 非功能需求

- **切后台/失焦**：双路去重自动暂停，页面 rAF 在非 playing 屏停止，恢复时 `lastTs` 归零避免跳帧。
- **键盘与无障碍**：棋盘 `role="grid"` + `button[role="gridcell"]` + roving tabindex；方向键移动焦点、Enter/空格选中交换、Esc 暂停、R 重开；`aria-live` 播报步数、用时、选中与完成信息；焦点环 `:focus-visible` outline。
- **移动端（约束卡①）**：容器 `max-width:520px`、棋盘 `aspect-ratio:1/1` 百分比自适应；普通按钮 ≥40px、遮罩按钮 ≥44px、最小字号 0.75rem；棋盘 `touch-action:none`；320px 无横向溢出。
- **频率控制**：用时按 dt 推进（单帧上限 100ms），不随帧率波动；指针只在 down/up 时计算，由引擎统一改状态；存档 4s 周期；埋点脏标记 + 1s 防抖 + `pagehide` 冲刷。
- **性能**：棋盘最多 25 格，每格一张背景图（同一 dataURL，浏览器缓存一次解码）；HUD 仅在步数/用时整数或选中变化时更新；图片生成只在切换主题时发生一次。
- **三态设计（约束卡②）**：路由懒加载兜底「加载中…」；无存档/无记录为空态；Canvas 不可用与坏档为错误态并静默降级。
- **与基线联动**：同步 1.4 路由表、3.1 首页卡片与统计条、3.5 registry、3.51 小节、第 4 节 3 个存储键与番茄钟 `game` 取值。

## 7. 验收标准

1. Given 新开局 When 进入游戏 Then 步数 0、用时 0、选中 -1、碎片为合法排列且非已解、状态 playing。
2. Given 点选两块 When 依次点击 Then 两块交换、步数 +1、选中清除；点同一块取消选中。
3. Given 拖拽一块到另一块 When 松开 Then 两块交换、步数 +1；拖到棋盘外松开不交换。
4. Given 最后一次交换还原 When 完成 Then 状态 over、onGameOver 只回调一次、携带得分/步数/用时/难度/尺寸。
5. Given 按方向键 Then 焦点在网格内移动；按 Enter/Space Then 选中或交换当前格；Esc 暂停、R 重开。
6. Given 得分公式 Then 简单难度步数 10、用时 5s 得 665 分；惩罚超过基数时下位到 100 分。
7. Given 游戏中切后台 When visibilitychange(hidden) Then 自动暂停；回前台需手动继续，用时不跳变。
8. Given 24h 内未完成对局 When 再次进入 Then 开始屏显示继续卡片，恢复为 paused 且碎片布局、步数、用时、选中态与主题还原。
9. Given 320px 视口 Then 棋盘、操作按钮完整可见、无横向滚动、热区满足尺寸地板。
10. Given 对局 ≥120s When 结束 Then 写入 `pomodoro-sessions-v1` 且同局仅一条。
11. Given 得分超过本档历史最佳 When 结束 Then 更新最佳记录并显示「新纪录」，结束屏显示一条寄语（API 失败时降级本地语录）。
12. Given 切换主题 Then 棋盘碎片与预览图同步更新，不影响当前难度选择。

## 8. 存储变更

| 键名 | 用途 | 生命周期 |
|------|------|---------|
| `game-jigsaw-puzzle-save-v1` | 未完成对局：引擎快照 `{v:1,difficulty,pieces:number[],moves,elapsed,selected,ts}` 合并页面 `theme`；≤4096 字符、24h TTL、步数>0 才写、周期 / 暂停 / pagehide 落盘、结束 / 重开 / 放弃即删、坏档自动清理 | 持久 TTL 24h |
| `game-jigsaw-puzzle-best-v1` | 分档最佳记录：`{easy/normal/hard:{score,moves,time,date,theme}}`；仅更高分覆盖，损坏回退空对象 | 持久无 TTL |
| `game-jigsaw-puzzle-stats-v1` | 累计埋点：`{plays,gamesOver,bestScore,moves,solved,updatedAt}`；脏标记 + 1s 防抖 + pagehide | 持久无 TTL |
