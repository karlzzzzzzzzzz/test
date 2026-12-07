/**
 * 层叠塔（Stack Tower）引擎 — 纯逻辑，无定时器，摆动方块移动 / 落下裁切 / 计分由页面 rAF 调 tick(dt) 与 drop() 驱动。
 *
 * 玩法：方块在塔顶左右匀速摆动，点击后落下；与下方方块重叠的部分保留、悬空部分被裁切，
 *       越叠越高、摆动越快；完全错开即结束。完美对齐额外加分并累计连击。
 *
 * 状态机：idle → playing ⇄ paused → over
 * 控制：指针 / 空格落到当前摆动位置，无方向输入。
 */

export const ST = Object.freeze({
  W: 360,
  H: 480,
  TOP_Y: 150,             // 塔顶方块屏幕 y
  BLOCK_H: 18,            // 单层高度
  BASE_W: 120,            // 基座宽度
  KEEP_BLOCKS: 36,        // 塔身保留层数（更早楼层折叠为塔底填充）
  SPEED_MAX: 420,         // 摆动速度上限（px/s）
  PERFECT_TOL: 2.5,       // 完美对齐容差（px）
  PERFECT_BONUS: 4,       // 完美额外加分
  MAX_TICK_MS: 100,
  SAVE_KEY: 'game-stack-tower-save-v1',
  BEST_KEY: 'game-stack-tower-best-v1',
  STATS_KEY: 'game-stack-tower-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', speed: 150, speedStep: 4 },
    normal: { label: '普通', speed: 200, speedStep: 6 },
    hard: { label: '困难', speed: 250, speedStep: 8 },
  },
})

/** 摆动速度随堆叠层数线性提升，封顶 */
export function speedFor(difficulty, placed) {
  const conf = ST.DIFFICULTIES[difficulty] || ST.DIFFICULTIES.normal
  const n = Math.max(0, Math.floor(Number(placed) || 0))
  return Math.min(ST.SPEED_MAX, conf.speed + n * conf.speedStep)
}

function validBlock(b) {
  if (!b || typeof b !== 'object') return false
  return Number.isFinite(b.x) && b.x >= 0 && b.x <= ST.W
    && Number.isFinite(b.w) && b.w > 0 && b.w <= ST.W
    && b.x + b.w <= ST.W + 1
}

export default class StackTowerEngine {
  constructor({ difficulty = 'normal', onState, onGameOver, onPause } = {}) {
    this.difficulty = ST.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._state = ST.STATE.IDLE
    this._score = 0
    this._placed = 0
    this._perfects = 0
    this._combo = 0
    this._maxCombo = 0
    this._elapsed = 0
    this._blocks = [{ x: (ST.W - ST.BASE_W) / 2, w: ST.BASE_W }]
    this._current = { x: 0, w: ST.BASE_W, dir: 1, speed: this.conf.speed }
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get score() { return this._score }
  get placed() { return this._placed }
  get perfects() { return this._perfects }
  get combo() { return this._combo }
  get maxCombo() { return this._maxCombo }
  get elapsed() { return this._elapsed }
  get blocks() { return this._blocks }
  get current() { return this._current }
  get lastEvent() { return this._lastEvent }
  get conf() { return ST.DIFFICULTIES[this.difficulty] }

  // ---------- 生命周期 ----------
  start() {
    this._score = 0
    this._placed = 0
    this._perfects = 0
    this._combo = 0
    this._maxCombo = 0
    this._elapsed = 0
    this._blocks = [{ x: (ST.W - ST.BASE_W) / 2, w: ST.BASE_W }]
    this._current = { x: 0, w: ST.BASE_W, dir: 1, speed: this.conf.speed }
    this._lastEvent = null
    this._state = ST.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：推进摆动方块与用时 */
  tick(dtMs) {
    if (this._state !== ST.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, ST.MAX_TICK_MS) : 0
    if (!dt) return
    this._elapsed += dt / 1000
    const cur = this._current
    const maxX = ST.W - cur.w
    let x = cur.x + cur.dir * cur.speed * (dt / 1000)
    if (x <= 0) {
      x = 0
      cur.dir = 1
    } else if (x >= maxX) {
      x = maxX
      cur.dir = -1
    }
    cur.x = x
    this._emit()
  }

  /** 落下当前方块：返回 { ok, perfect, width }；完全错开时结束对局 */
  drop() {
    if (this._state !== ST.STATE.PLAYING) return null
    const prev = this._blocks[this._blocks.length - 1]
    const cur = this._current
    const left = Math.max(cur.x, prev.x)
    const right = Math.min(cur.x + cur.w, prev.x + prev.w)
    const overlap = right - left
    if (overlap <= 0.5) {
      this._lastEvent = { type: 'miss' }
      this._end('miss')
      return { ok: false, perfect: false, width: 0 }
    }
    const perfect = Math.abs(cur.x - prev.x) <= ST.PERFECT_TOL
      && Math.abs((cur.x + cur.w) - (prev.x + prev.w)) <= ST.PERFECT_TOL

    this._blocks.push({ x: left, w: overlap })
    if (this._blocks.length > ST.KEEP_BLOCKS) {
      this._blocks.splice(0, this._blocks.length - ST.KEEP_BLOCKS)
    }
    this._placed += 1
    this._score = Math.min(999999, this._score + 1 + (perfect ? ST.PERFECT_BONUS : 0))
    if (perfect) {
      this._combo += 1
      this._perfects += 1
      if (this._combo > this._maxCombo) this._maxCombo = this._combo
    } else {
      this._combo = 0
    }
    this._lastEvent = { type: 'drop', perfect, combo: this._combo, width: overlap, score: this._score }

    const dir = cur.dir > 0 ? -1 : 1
    this._current = {
      x: dir > 0 ? 0 : ST.W - overlap,
      w: overlap,
      dir,
      speed: speedFor(this.difficulty, this._placed),
    }
    this._emit()
    return { ok: true, perfect, width: overlap }
  }

  pause() {
    if (this._state !== ST.STATE.PLAYING) return false
    this._state = ST.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== ST.STATE.PAUSED) return false
    this._state = ST.STATE.PLAYING
    this._emit()
    return true
  }

  dispose() {
    this.onState = null
    this.onGameOver = null
    this.onPause = null
  }

  // ---------- 存档 ----------
  getSnapshot() {
    return {
      v: 1,
      difficulty: this.difficulty,
      score: this._score,
      placed: this._placed,
      perfects: this._perfects,
      combo: this._combo,
      maxCombo: this._maxCombo,
      blocks: this._blocks.map((b) => ({ x: b.x, w: b.w })),
      current: { x: this._current.x, w: this._current.w, dir: this._current.dir },
      elapsed: this._elapsed,
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，塔身与摆动方块位置还原 */
  restore(save) {
    if (!validateStackSave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this._score = save.score
    this._placed = save.placed
    this._perfects = save.perfects
    this._combo = save.combo
    this._maxCombo = Math.max(save.maxCombo, save.combo)
    this._elapsed = Math.max(0, Number(save.elapsed) || 0)
    this._blocks = save.blocks.map((b) => ({ x: b.x, w: b.w }))
    this._current = {
      x: save.current.x,
      w: save.current.w,
      dir: save.current.dir,
      speed: speedFor(this.difficulty, this._placed),
    }
    this._lastEvent = null
    this._state = ST.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _end(reason) {
    if (this._state === ST.STATE.OVER) return
    this._state = ST.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        placed: this._placed,
        perfects: this._perfects,
        maxCombo: this._maxCombo,
        elapsed: this._elapsed,
        difficulty: this.difficulty,
      })
    }
  }

  _emit() {
    if (!this.onState) return
    this.onState({
      state: this._state,
      difficulty: this.difficulty,
      score: this._score,
      placed: this._placed,
      perfects: this._perfects,
      combo: this._combo,
      maxCombo: this._maxCombo,
      elapsed: this._elapsed,
      blocks: this._blocks.map((b) => ({ x: b.x, w: b.w })),
      current: { x: this._current.x, w: this._current.w, dir: this._current.dir },
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、分数 / 层数关系、建筑几何 */
export function validateStackSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!ST.DIFFICULTIES[save.difficulty]) return false
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 999999) return false
  if (!Number.isInteger(save.placed) || save.placed < 0 || save.placed > 99999) return false
  if (!Number.isInteger(save.perfects) || save.perfects < 0 || save.perfects > save.placed) return false
  if (!Number.isInteger(save.combo) || save.combo < 0 || save.combo > save.placed) return false
  if (!Number.isInteger(save.maxCombo) || save.maxCombo < save.combo) return false
  if (!Number.isFinite(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!Array.isArray(save.blocks) || save.blocks.length === 0 || save.blocks.length > ST.KEEP_BLOCKS + 4) return false
  for (const b of save.blocks) {
    if (!validBlock(b)) return false
  }
  const cur = save.current
  if (!cur || typeof cur !== 'object') return false
  if (!Number.isFinite(cur.w) || cur.w <= 0 || cur.w > ST.W) return false
  if (!Number.isFinite(cur.x) || cur.x < 0 || cur.x > ST.W - cur.w + 1) return false
  if (cur.dir !== 1 && cur.dir !== -1) return false
  return true
}
