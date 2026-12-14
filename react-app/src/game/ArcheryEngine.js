/**
 * 射箭（Archery）引擎 — 纯逻辑，无定时器，箭矢飞行 / 风力偏移 / 环数判定 / 冷却由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：底部弓位瞄准上方靶面，箭矢沿直线飞出，途中被横向风力推偏；越远的靶点偏移越大。
 *       命中按环数计 10/8/6/4/2 分，连续命中每满 3 次额外 +5；每箭结算后靶点重新定位。
 *       限时内尽可能拿高分。
 *
 * 状态机：idle → playing ⇄ paused → over
 */

export const AR = Object.freeze({
  W: 360,
  H: 480,
  ORIGIN_X: 180,
  ORIGIN_Y: 430,
  BOW_R: 16,
  SPEED: 360,
  WIND_ACCEL: 170,
  COOLDOWN: 0.45,
  MIN_AIM_DIST: 40,
  AIM_PAD_X: 10,
  AIM_MIN_Y: 40,
  AIM_MAX_LIFT: 40,
  MAX_TICK_MS: 100,
  STREAK_BONUS: 5,
  STREAK_STEP: 3,
  MAX_SCORE: 999999,
  SAVE_KEY: 'game-archery-save-v1',
  BEST_KEY: 'game-archery-best-v1',
  STATS_KEY: 'game-archery-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  TARGET_X_MIN: 60,
  TARGET_Y_MIN: 90,
  TARGET_Y_MAX: 200,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', limit: 150, targetR: 48, windMax: 0.5 },
    normal: { label: '普通', limit: 120, targetR: 42, windMax: 0.8 },
    hard: { label: '困难', limit: 90, targetR: 36, windMax: 1.0 },
  },
  // 环带阈值：偏心距 ≤ ratio × 靶半径 时得对应分
  RINGS: [
    { ratio: 0.18, points: 10 },
    { ratio: 0.38, points: 8 },
    { ratio: 0.6, points: 6 },
    { ratio: 0.8, points: 4 },
    { ratio: 1, points: 2 },
  ],
})

const clamp = (v, min, max) => Math.min(Math.max(v, min), max)

/** 环数计分：偏心距落在哪一环给对应分，超出靶面 0 分 */
export function ringScore(dist, radius) {
  if (!Number.isFinite(dist) || dist < 0) return 0
  if (!Number.isFinite(radius) || radius <= 0) return 0
  for (const ring of AR.RINGS) {
    if (dist <= ring.ratio * radius) return ring.points
  }
  return 0
}

function validPoint(p, padX = AR.W, padY = AR.H) {
  if (!p || typeof p !== 'object') return false
  if (!Number.isFinite(p.x) || p.x < -padX || p.x > AR.W + padX) return false
  if (!Number.isFinite(p.y) || p.y < -padY || p.y > AR.H + padY) return false
  return true
}

function validArrow(a) {
  if (!validPoint(a, 60, 60)) return false
  if (!Number.isFinite(a.vx) || Math.abs(a.vx) > 1200) return false
  if (!Number.isFinite(a.vy) || Math.abs(a.vy) > 1200) return false
  return true
}

export default class ArcheryEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = AR.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = AR.STATE.IDLE
    this._score = 0
    this._streak = 0
    this._bestStreak = 0
    this._arrows = 0
    this._hits = 0
    this._bullseyes = 0
    this._remaining = this.conf.limit
    this._elapsed = 0
    this._target = { x: AR.ORIGIN_X, y: 145 }
    this._wind = 0
    this._aim = { x: AR.ORIGIN_X, y: 145 }
    this._cooldown = 0
    this._arrow = null
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get score() { return this._score }
  get streak() { return this._streak }
  get bestStreak() { return this._bestStreak }
  get arrows() { return this._arrows }
  get hits() { return this._hits }
  get bullseyes() { return this._bullseyes }
  get remaining() { return this._remaining }
  get elapsed() { return this._elapsed }
  get target() { return this._target }
  get wind() { return this._wind }
  get aim() { return this._aim }
  get cooldown() { return this._cooldown }
  get arrow() { return this._arrow }
  get lastEvent() { return this._lastEvent }
  get conf() { return AR.DIFFICULTIES[this.difficulty] }

  // ---------- 生命周期 ----------
  start() {
    this._score = 0
    this._streak = 0
    this._bestStreak = 0
    this._arrows = 0
    this._hits = 0
    this._bullseyes = 0
    this._remaining = this.conf.limit
    this._elapsed = 0
    this._wind = 0
    this._cooldown = 0
    this._arrow = null
    this._lastEvent = null
    this._relocateTarget()
    this._aim = { x: this._target.x, y: this._target.y }
    this._state = AR.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：箭矢积分、命中判定、冷却与倒计时 */
  tick(dtMs) {
    if (this._state !== AR.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, AR.MAX_TICK_MS) : 0
    if (!dt) return
    const sec = dt / 1000
    this._elapsed += sec
    this._remaining = Math.max(0, this._remaining - sec)
    this._cooldown = Math.max(0, this._cooldown - sec)

    if (this._arrow) {
      const a = this._arrow
      const px = a.x
      const py = a.y
      a.vx += this._wind * AR.WIND_ACCEL * sec
      a.x += a.vx * sec
      a.y += a.vy * sec

      if (py > this._target.y && a.y <= this._target.y) {
        // 跨越靶心 y 平面：线性插值求交点，算偏心距
        const t = (py - this._target.y) / (py - a.y)
        const xAt = px + (a.x - px) * t
        this._resolveShot(Math.abs(xAt - this._target.x))
      } else if (a.y < -20 || a.x < -20 || a.x > AR.W + 20) {
        this._resolveShot(Infinity)
      }
    }

    if (this._remaining <= 0) {
      this._end('time')
      return
    }
    this._emit()
  }

  /** 设置准星：夹紧在靶面上方可瞄准区域 */
  setAim(x, y) {
    if (this._state !== AR.STATE.PLAYING) return false
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false
    this._aim = {
      x: clamp(x, AR.AIM_PAD_X, AR.W - AR.AIM_PAD_X),
      y: clamp(y, AR.AIM_MIN_Y, AR.ORIGIN_Y - AR.AIM_MAX_LIFT),
    }
    return true
  }

  /** 射箭：无飞行箭矢且冷却归零时，朝准星方向发射并重置风向 */
  shoot(aimX, aimY) {
    if (this._state !== AR.STATE.PLAYING) return false
    if (this._arrow || this._cooldown > 0) return false
    const ax = clamp(
      Number.isFinite(aimX) ? aimX : this._aim.x,
      AR.AIM_PAD_X,
      AR.W - AR.AIM_PAD_X,
    )
    const ay = clamp(
      Number.isFinite(aimY) ? aimY : this._aim.y,
      AR.AIM_MIN_Y,
      AR.ORIGIN_Y - AR.AIM_MAX_LIFT,
    )
    const dx = ax - AR.ORIGIN_X
    const dy = ay - AR.ORIGIN_Y
    const len = Math.hypot(dx, dy)
    if (len < AR.MIN_AIM_DIST) return false
    this._aim = { x: ax, y: ay }
    this._arrow = {
      x: AR.ORIGIN_X,
      y: AR.ORIGIN_Y,
      vx: (dx / len) * AR.SPEED,
      vy: (dy / len) * AR.SPEED,
    }
    this._arrows += 1
    this._wind = (this._rng() * 2 - 1) * this.conf.windMax
    this._lastEvent = { type: 'shoot' }
    this._emit()
    return true
  }

  pause() {
    if (this._state !== AR.STATE.PLAYING) return false
    this._state = AR.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== AR.STATE.PAUSED) return false
    this._state = AR.STATE.PLAYING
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
      streak: this._streak,
      bestStreak: this._bestStreak,
      arrows: this._arrows,
      hits: this._hits,
      bullseyes: this._bullseyes,
      remaining: this._remaining,
      elapsed: this._elapsed,
      target: { ...this._target },
      wind: this._wind,
      aim: { ...this._aim },
      cooldown: this._cooldown,
      arrow: this._arrow ? { ...this._arrow } : null,
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，得分 / 靶点 / 准星 / 箭矢还原 */
  restore(save) {
    if (!validateArcherySave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this._score = save.score
    this._streak = save.streak
    this._bestStreak = save.bestStreak
    this._arrows = save.arrows
    this._hits = save.hits
    this._bullseyes = save.bullseyes
    this._remaining = save.remaining
    this._elapsed = save.elapsed
    this._target = { x: save.target.x, y: save.target.y }
    this._wind = save.wind
    this._aim = { x: save.aim.x, y: save.aim.y }
    this._cooldown = save.cooldown
    this._arrow = save.arrow ? { ...save.arrow } : null
    this._lastEvent = null
    this._state = AR.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _relocateTarget() {
    this._target = {
      x: AR.TARGET_X_MIN + this._rng() * (AR.W - AR.TARGET_X_MIN * 2),
      y: AR.TARGET_Y_MIN + this._rng() * (AR.TARGET_Y_MAX - AR.TARGET_Y_MIN),
    }
  }

  _resolveShot(dist) {
    const points = ringScore(dist, this.conf.targetR)
    this._arrow = null
    this._cooldown = AR.COOLDOWN
    if (points > 0) {
      this._hits += 1
      if (points === 10) this._bullseyes += 1
      this._streak += 1
      if (this._streak > this._bestStreak) this._bestStreak = this._streak
      const bonus = this._streak % AR.STREAK_STEP === 0 ? AR.STREAK_BONUS : 0
      this._score = Math.min(AR.MAX_SCORE, this._score + points + bonus)
      this._lastEvent = { type: 'hit', points, bonus, streak: this._streak }
    } else {
      this._streak = 0
      this._lastEvent = { type: 'miss' }
    }
    this._relocateTarget()
  }

  _end(reason) {
    if (this._state === AR.STATE.OVER) return
    this._state = AR.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        arrows: this._arrows,
        hits: this._hits,
        bullseyes: this._bullseyes,
        bestStreak: this._bestStreak,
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
      streak: this._streak,
      bestStreak: this._bestStreak,
      arrows: this._arrows,
      hits: this._hits,
      bullseyes: this._bullseyes,
      remaining: this._remaining,
      elapsed: this._elapsed,
      target: { ...this._target },
      wind: this._wind,
      aim: { ...this._aim },
      cooldown: this._cooldown,
      arrow: this._arrow ? { ...this._arrow } : null,
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、计数关系、靶点 / 准星 / 箭矢几何 */
export function validateArcherySave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!AR.DIFFICULTIES[save.difficulty]) return false
  const conf = AR.DIFFICULTIES[save.difficulty]
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > AR.MAX_SCORE) return false
  if (!Number.isInteger(save.streak) || save.streak < 0 || save.streak > 9999) return false
  if (!Number.isInteger(save.bestStreak) || save.bestStreak < save.streak || save.bestStreak > 9999) return false
  if (!Number.isInteger(save.arrows) || save.arrows < 0 || save.arrows > 100000) return false
  if (!Number.isInteger(save.hits) || save.hits < 0 || save.hits > save.arrows) return false
  if (!Number.isInteger(save.bullseyes) || save.bullseyes < 0 || save.bullseyes > save.hits) return false
  if (!Number.isFinite(save.remaining) || save.remaining < 0 || save.remaining > conf.limit + 0.001) return false
  if (!Number.isFinite(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!validPoint(save.target, 0, 0)) return false
  if (!Number.isFinite(save.wind) || Math.abs(save.wind) > 1.5) return false
  if (!validPoint(save.aim, 0, 0)) return false
  if (!Number.isFinite(save.cooldown) || save.cooldown < 0 || save.cooldown > 5) return false
  if (save.arrow !== null && !validArrow(save.arrow)) return false
  return true
}
