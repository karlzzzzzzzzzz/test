/**
 * 气球射击（Balloon Pop）引擎 — 纯逻辑，无定时器，气球上升 / 生成 / 倒计时 / 命中判定由页面 rAF 调 tick(dt) 与 shoot(x, y) 驱动。
 *
 * 玩法：限时内移动准星点击击破从底部升起的气球；普通气球得分并累计连击，
 *       金色气球高分且加时，炸弹气球扣分并清零连击。时间耗尽即结算。
 *
 * 状态机：idle → playing ⇄ paused → over
 * 控制：页面负责准星位置（指针 / 方向键），引擎只接收射击坐标。
 */

export const BP = Object.freeze({
  W: 360,
  H: 480,
  BALLOON_R: 16,
  AIM_R: 12,
  MAX_BALLOONS: 24,
  SPAWN_MIN: 260,          // 生成间隔下限（ms）
  RISE_MAX: 170,           // 上升速度上限（px/s）
  GOLD_PROB: 0.10,         // 金色气球概率
  COMBO_WINDOW_MS: 2500,   // 连击衰减窗口
  COMBO_BONUS_CAP: 10,     // 连击加成封顶
  SCORE_NORMAL: 10,
  SCORE_GOLD: 30,
  GOLD_TIME: 2,            // 金色气球加时（秒）
  BOMB_PENALTY: 15,
  MAX_TICK_MS: 100,
  SAVE_KEY: 'game-balloon-pop-save-v1',
  BEST_KEY: 'game-balloon-pop-best-v1',
  STATS_KEY: 'game-balloon-pop-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', limit: 150, spawn: 900, rise: 60, bomb: 0.06 },
    normal: { label: '普通', limit: 120, spawn: 720, rise: 80, bomb: 0.12 },
    hard: { label: '困难', limit: 90, spawn: 560, rise: 105, bomb: 0.18 },
  },
})

const clamp01 = (v) => Math.min(Math.max(v, 0), 0.999999)
const rand = (rng, min, max) => min + (max - min) * clamp01(Number(rng()) || 0)

/** 生成间隔随时间收窄、上升速度随时间提升，均有上下限 */
export function curveFor(difficulty, elapsedSec) {
  const conf = BP.DIFFICULTIES[difficulty] || BP.DIFFICULTIES.normal
  const t = Math.max(0, Number(elapsedSec) || 0)
  const spawnInterval = Math.max(BP.SPAWN_MIN, conf.spawn - t * 6)
  const riseSpeed = Math.min(BP.RISE_MAX, conf.rise + t * 0.5)
  return { spawnInterval, riseSpeed }
}

function validBalloon(b) {
  if (!b || typeof b !== 'object') return false
  return Number.isInteger(b.id) && b.id > 0
    && Number.isFinite(b.x) && b.x >= -60 && b.x <= BP.W + 60
    && Number.isFinite(b.y) && b.y >= -BP.H && b.y <= BP.H + 80
    && Number.isFinite(b.r) && b.r >= 10 && b.r <= 22
    && Number.isFinite(b.vy) && b.vy > 0 && b.vy <= 300
    && Number.isFinite(b.vx) && Math.abs(b.vx) <= 80
    && (b.kind === 'normal' || b.kind === 'gold' || b.kind === 'bomb')
}

export default class BalloonPopEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = BP.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = BP.STATE.IDLE
    this._score = 0
    this._combo = 0
    this._maxCombo = 0
    this._hits = 0
    this._golds = 0
    this._bombs = 0
    this._remaining = this.conf.limit
    this._elapsed = 0
    this._balloons = []
    this._spawnT = 0
    this._sinceHit = 0
    this._idSeq = 0
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get score() { return this._score }
  get combo() { return this._combo }
  get maxCombo() { return this._maxCombo }
  get hits() { return this._hits }
  get golds() { return this._golds }
  get bombs() { return this._bombs }
  get remaining() { return this._remaining }
  get elapsed() { return this._elapsed }
  get balloons() { return this._balloons }
  get lastEvent() { return this._lastEvent }
  get conf() { return BP.DIFFICULTIES[this.difficulty] }

  // ---------- 生命周期 ----------
  start() {
    this._score = 0
    this._combo = 0
    this._maxCombo = 0
    this._hits = 0
    this._golds = 0
    this._bombs = 0
    this._remaining = this.conf.limit
    this._elapsed = 0
    this._balloons = []
    this._spawnT = 0
    this._sinceHit = 0
    this._idSeq = 0
    this._lastEvent = null
    this._state = BP.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：倒计时、气球上升、生成、连击衰减 */
  tick(dtMs) {
    if (this._state !== BP.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, BP.MAX_TICK_MS) : 0
    if (!dt) return
    const sec = dt / 1000
    this._elapsed += sec
    this._remaining = Math.max(0, this._remaining - sec)
    const curve = curveFor(this.difficulty, this._elapsed)

    this._sinceHit += dt
    if (this._combo > 0 && this._sinceHit > BP.COMBO_WINDOW_MS) {
      this._combo = 0
      this._lastEvent = { type: 'combo-end' }
    }

    this._spawnT += dt
    if (this._spawnT >= curve.spawnInterval) {
      this._spawnT = 0
      this._spawn(curve)
    }

    const kept = []
    for (const b of this._balloons) {
      b.y -= b.vy * sec
      b.x += b.vx * sec
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) }
      if (b.x > BP.W - b.r) { b.x = BP.W - b.r; b.vx = -Math.abs(b.vx) }
      if (b.y + b.r > 0) kept.push(b)
    }
    this._balloons = kept

    if (this._remaining <= 0) {
      this._end('time')
      return
    }
    this._emit()
  }

  /** 射击：命中半径 = 气球半径 + 准星半径，取最近目标；返回 { hit, kind, points } 或 null */
  shoot(x, y) {
    if (this._state !== BP.STATE.PLAYING) return null
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    let bestIdx = -1
    let bestDist = Infinity
    for (let i = 0; i < this._balloons.length; i += 1) {
      const b = this._balloons[i]
      const reach = b.r + BP.AIM_R
      const d = Math.hypot(b.x - x, b.y - y)
      if (d <= reach && d < bestDist) {
        bestDist = d
        bestIdx = i
      }
    }
    if (bestIdx < 0) {
      this._lastEvent = { type: 'miss-shot', x, y }
      this._emit()
      return { hit: false, kind: null, points: 0 }
    }
    const target = this._balloons[bestIdx]
    this._balloons.splice(bestIdx, 1)
    const bonus = Math.min(this._combo, BP.COMBO_BONUS_CAP)

    if (target.kind === 'bomb') {
      this._score = Math.max(0, this._score - BP.BOMB_PENALTY)
      this._combo = 0
      this._bombs += 1
      this._lastEvent = { type: 'bomb', points: -BP.BOMB_PENALTY, x: target.x, y: target.y }
      this._emit()
      return { hit: true, kind: 'bomb', points: -BP.BOMB_PENALTY }
    }

    this._combo += 1
    if (this._combo > this._maxCombo) this._maxCombo = this._combo
    this._hits += 1
    this._sinceHit = 0
    let points = BP.SCORE_NORMAL
    if (target.kind === 'gold') {
      points = BP.SCORE_GOLD
      this._golds += 1
      this._remaining = Math.min(this.conf.limit, this._remaining + BP.GOLD_TIME)
    }
    points += bonus
    this._score = Math.min(999999, this._score + points)
    this._lastEvent = { type: 'pop', kind: target.kind, points, combo: this._combo, x: target.x, y: target.y }
    this._emit()
    return { hit: true, kind: target.kind, points }
  }

  pause() {
    if (this._state !== BP.STATE.PLAYING) return false
    this._state = BP.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== BP.STATE.PAUSED) return false
    this._state = BP.STATE.PLAYING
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
      remaining: this._remaining,
      combo: this._combo,
      maxCombo: this._maxCombo,
      hits: this._hits,
      golds: this._golds,
      bombs: this._bombs,
      elapsed: this._elapsed,
      balloons: this._balloons.map((b) => ({ id: b.id, x: b.x, y: b.y, r: b.r, vx: b.vx, vy: b.vy, kind: b.kind })),
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，气球与剩余时间还原 */
  restore(save) {
    if (!validateBalloonSave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this._score = save.score
    this._remaining = save.remaining
    this._combo = save.combo
    this._maxCombo = Math.max(save.maxCombo, save.combo)
    this._hits = save.hits
    this._golds = save.golds
    this._bombs = save.bombs
    this._elapsed = Math.max(0, Number(save.elapsed) || 0)
    this._balloons = save.balloons.map((b) => ({ ...b }))
    this._idSeq = this._balloons.reduce((mx, b) => Math.max(mx, b.id), 0)
    this._spawnT = 0
    this._sinceHit = 0
    this._lastEvent = null
    this._state = BP.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _spawn(curve) {
    if (this._balloons.length >= BP.MAX_BALLOONS) return
    const r = BP.BALLOON_R
    const x = rand(this._rng, r, BP.W - r)
    const roll = clamp01(this._rng())
    let kind = 'normal'
    if (roll < this.conf.bomb) kind = 'bomb'
    else if (roll < this.conf.bomb + BP.GOLD_PROB) kind = 'gold'
    const vy = curve.riseSpeed * (0.85 + this._rng() * 0.3)
    const vx = (this._rng() * 2 - 1) * 24
    this._balloons.push({ id: ++this._idSeq, x, y: BP.H + r, r, vx, vy, kind })
  }

  _end(reason) {
    if (this._state === BP.STATE.OVER) return
    this._state = BP.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        remaining: this._remaining,
        hits: this._hits,
        golds: this._golds,
        bombs: this._bombs,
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
      combo: this._combo,
      maxCombo: this._maxCombo,
      hits: this._hits,
      golds: this._golds,
      bombs: this._bombs,
      remaining: this._remaining,
      elapsed: this._elapsed,
      balloons: this._balloons.map((b) => ({ id: b.id, x: b.x, y: b.y, r: b.r, kind: b.kind })),
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、分数 / 计时 / 连击关系、气球几何 */
export function validateBalloonSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  const conf = BP.DIFFICULTIES[save.difficulty]
  if (!conf) return false
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 999999) return false
  if (!Number.isFinite(save.remaining) || save.remaining < 0 || save.remaining > conf.limit + 0.001) return false
  if (!Number.isInteger(save.combo) || save.combo < 0 || save.combo > 99999) return false
  if (!Number.isInteger(save.maxCombo) || save.maxCombo < save.combo) return false
  if (!Number.isInteger(save.hits) || save.hits < 0 || save.hits > 99999) return false
  if (!Number.isInteger(save.golds) || save.golds < 0 || save.golds > save.hits) return false
  if (!Number.isInteger(save.bombs) || save.bombs < 0 || save.bombs > 99999) return false
  if (!Number.isFinite(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!Array.isArray(save.balloons) || save.balloons.length > BP.MAX_BALLOONS + 4) return false
  for (const b of save.balloons) {
    if (!validBalloon(b)) return false
  }
  return true
}
