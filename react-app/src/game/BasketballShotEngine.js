/**
 * 投篮（Basketball Shot）引擎 — 纯逻辑，无定时器，篮筐移动 / 抛物飞行 / 命中判定由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：拖拽或键盘设定角度力度投篮，篮球按抛物线飞行；自上而下穿过筐线得分，连中递增加成；
 *       筐沿可打铁反弹，球出界回到起始点重投。倒计时结束结算。
 *
 * 状态机：idle → playing ⇄ paused → over
 */

export const BS = Object.freeze({
  W: 360,
  H: 480,
  BALL_R: 12,
  BALL_START_X: 180,
  BALL_START_Y: 410,
  HOOP_Y: 150,              // 筐线高度
  HOOP_R: 30,               // 筐口半径（左右筐沿距中心）
  HOOP_CX: 180,             // 筐口中心 x
  HOOP_AMP: 60,             // 篮筐左右摆动幅度
  RIM_R: 4,                 // 筐沿碰撞半径
  GRAVITY: 900,             // 重力加速度（px/s²）
  MAX_SHOT_SPEED: 1000,     // 出手速度上限
  RIM_RESTITUTION: 0.55,
  ANGLE_MIN: 25,
  ANGLE_MAX: 75,
  POWER_MIN: 300,
  POWER_MAX: 950,
  MAX_TICK_MS: 100,
  SAVE_KEY: 'game-basketball-shot-save-v1',
  BEST_KEY: 'game-basketball-shot-best-v1',
  STATS_KEY: 'game-basketball-shot-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', limit: 150, hoopSpeed: 0.6 },
    normal: { label: '普通', limit: 120, hoopSpeed: 1.0 },
    hard: { label: '困难', limit: 90, hoopSpeed: 1.4 },
  },
})

const clamp = (v, min, max) => Math.min(Math.max(v, min), max)

export default class BasketballShotEngine {
  constructor({ difficulty = 'normal', onState, onGameOver, onPause } = {}) {
    this.difficulty = BS.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._state = BS.STATE.IDLE
    this._score = 0
    this._streak = 0
    this._maxStreak = 0
    this._shots = 0
    this._made = 0
    this._remaining = this.conf.limit
    this._elapsed = 0
    this._hoopPhase = 0
    this._ball = { x: BS.BALL_START_X, y: BS.BALL_START_Y, vx: 0, vy: 0, active: false }
    this._resolved = false
    this._aim = { angle: 55, power: 700 }
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get score() { return this._score }
  get streak() { return this._streak }
  get maxStreak() { return this._maxStreak }
  get shots() { return this._shots }
  get made() { return this._made }
  get remaining() { return this._remaining }
  get elapsed() { return this._elapsed }
  get ball() { return this._ball }
  get aim() { return this._aim }
  get hoopX() { return BS.HOOP_CX + Math.sin(this._hoopPhase) * BS.HOOP_AMP }
  get hoopY() { return BS.HOOP_Y }
  get lastEvent() { return this._lastEvent }
  get conf() { return BS.DIFFICULTIES[this.difficulty] }

  // ---------- 生命周期 ----------
  start() {
    this._score = 0
    this._streak = 0
    this._maxStreak = 0
    this._shots = 0
    this._made = 0
    this._remaining = this.conf.limit
    this._elapsed = 0
    this._hoopPhase = 0
    this._ball = { x: BS.BALL_START_X, y: BS.BALL_START_Y, vx: 0, vy: 0, active: false }
    this._resolved = false
    this._aim = { angle: 55, power: 700 }
    this._lastEvent = null
    this._state = BS.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：篮筐移动、球的抛物运动、碰撞 / 命中 / 出界、倒计时 */
  tick(dtMs) {
    if (this._state !== BS.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, BS.MAX_TICK_MS) : 0
    if (!dt) return
    const sec = dt / 1000
    this._elapsed += sec
    this._remaining = Math.max(0, this._remaining - sec)
    this._hoopPhase += this.conf.hoopSpeed * sec

    const ball = this._ball
    if (ball.active) {
      const prevY = ball.y
      ball.vy += BS.GRAVITY * sec
      ball.x += ball.vx * sec
      ball.y += ball.vy * sec
      const hoopX = this.hoopX

      // 筐沿碰撞（左右两个碰撞圆），按法线反弹
      for (const sign of [-1, 1]) {
        const px = hoopX + sign * BS.HOOP_R
        const dx = ball.x - px
        const dy = ball.y - BS.HOOP_Y
        const dist = Math.hypot(dx, dy)
        const minDist = BS.BALL_R + BS.RIM_R
        if (dist > 0 && dist < minDist) {
          const nx = dx / dist
          const ny = dy / dist
          ball.x += nx * (minDist - dist)
          ball.y += ny * (minDist - dist)
          const vn = ball.vx * nx + ball.vy * ny
          if (vn < 0) {
            ball.vx -= (1 + BS.RIM_RESTITUTION) * vn * nx
            ball.vy -= (1 + BS.RIM_RESTITUTION) * vn * ny
          }
        }
      }

      // 命中：自上而下穿过筐线且水平在筐口内
      if (!this._resolved && prevY <= BS.HOOP_Y && ball.y > BS.HOOP_Y && ball.vy > 0
        && Math.abs(ball.x - this.hoopX) <= BS.HOOP_R - 2) {
        this._resolved = true
        this._made += 1
        const points = 2 + Math.min(this._streak, 3)
        this._score = Math.min(999999, this._score + points)
        this._streak += 1
        if (this._streak > this._maxStreak) this._maxStreak = this._streak
        this._lastEvent = { type: 'basket', points, streak: this._streak }
      }

      // 出界：未命中记 miss 并准备回球
      const out = ball.y > BS.H + 50 || ball.x < -50 || ball.x > BS.W + 50
      if (out && !this._resolved) {
        this._resolved = true
        this._streak = 0
        this._lastEvent = { type: 'miss' }
      }
      if (out) {
        this._ball = { x: BS.BALL_START_X, y: BS.BALL_START_Y, vx: 0, vy: 0, active: false }
        this._resolved = false
      }
    }

    if (this._remaining <= 0) {
      this._end('time')
      return
    }
    this._emit()
  }

  /** 发射：vx/vy 为像素/秒，幅值封顶；球在飞行中或非 playing 时忽略 */
  shoot(vx, vy) {
    if (this._state !== BS.STATE.PLAYING) return false
    if (this._ball.active) return false
    if (!Number.isFinite(vx) || !Number.isFinite(vy)) return false
    const speed = Math.hypot(vx, vy)
    if (speed < 1) return false
    let nx = vx
    let ny = vy
    if (speed > BS.MAX_SHOT_SPEED) {
      nx = (vx / speed) * BS.MAX_SHOT_SPEED
      ny = (vy / speed) * BS.MAX_SHOT_SPEED
    }
    this._ball = { x: BS.BALL_START_X, y: BS.BALL_START_Y, vx: nx, vy: ny, active: true }
    this._resolved = false
    this._shots += 1
    this._lastEvent = { type: 'shoot' }
    this._emit()
    return true
  }

  /** 按当前瞄准角度/力度发射（键盘） */
  shootAim() {
    const rad = (this._aim.angle * Math.PI) / 180
    return this.shoot(Math.cos(rad) * this._aim.power, -Math.sin(rad) * this._aim.power)
  }

  /** 调整瞄准：角度与力度均夹紧在范围内（键盘） */
  adjustAim(dAngle = 0, dPower = 0) {
    this._aim = {
      angle: clamp(this._aim.angle + (Number(dAngle) || 0), BS.ANGLE_MIN, BS.ANGLE_MAX),
      power: clamp(this._aim.power + (Number(dPower) || 0), BS.POWER_MIN, BS.POWER_MAX),
    }
    this._emit()
    return this._aim
  }

  pause() {
    if (this._state !== BS.STATE.PLAYING) return false
    this._state = BS.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== BS.STATE.PAUSED) return false
    this._state = BS.STATE.PLAYING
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
      maxStreak: this._maxStreak,
      shots: this._shots,
      made: this._made,
      remaining: this._remaining,
      ball: { x: this._ball.x, y: this._ball.y, vx: this._ball.vx, vy: this._ball.vy, active: this._ball.active },
      hoopPhase: this._hoopPhase,
      aim: { angle: this._aim.angle, power: this._aim.power },
      elapsed: this._elapsed,
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，球 / 篮筐 / 瞄准还原 */
  restore(save) {
    if (!validateBasketballSave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this._score = save.score
    this._streak = save.streak
    this._maxStreak = Math.max(save.maxStreak, save.streak)
    this._shots = save.shots
    this._made = save.made
    this._remaining = save.remaining
    this._ball = { ...save.ball }
    this._hoopPhase = save.hoopPhase
    this._aim = { angle: save.aim.angle, power: save.aim.power }
    this._elapsed = Math.max(0, Number(save.elapsed) || 0)
    this._resolved = false
    this._lastEvent = null
    this._state = BS.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _end(reason) {
    if (this._state === BS.STATE.OVER) return
    this._state = BS.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        streak: this._streak,
        maxStreak: this._maxStreak,
        shots: this._shots,
        made: this._made,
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
      maxStreak: this._maxStreak,
      shots: this._shots,
      made: this._made,
      remaining: this._remaining,
      elapsed: this._elapsed,
      hoopX: this.hoopX,
      ball: { x: this._ball.x, y: this._ball.y, vx: this._ball.vx, vy: this._ball.vy, active: this._ball.active },
      aim: { angle: this._aim.angle, power: this._aim.power },
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、计数关系、球与瞄准几何 */
export function validateBasketballSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!BS.DIFFICULTIES[save.difficulty]) return false
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 999999) return false
  if (!Number.isInteger(save.streak) || save.streak < 0) return false
  if (!Number.isInteger(save.maxStreak) || save.maxStreak < save.streak) return false
  if (!Number.isInteger(save.shots) || save.shots < 0 || save.shots > 99999) return false
  if (!Number.isInteger(save.made) || save.made < 0 || save.made > save.shots) return false
  if (!Number.isFinite(save.remaining) || save.remaining < 0 || save.remaining > BS.DIFFICULTIES[save.difficulty].limit + 0.001) return false
  if (!Number.isFinite(save.hoopPhase)) return false
  const b = save.ball
  if (!b || typeof b !== 'object') return false
  if (!Number.isFinite(b.x) || b.x < -200 || b.x > BS.W + 200) return false
  if (!Number.isFinite(b.y) || b.y < -800 || b.y > BS.H + 200) return false
  if (!Number.isFinite(b.vx) || Math.abs(b.vx) > 2000) return false
  if (!Number.isFinite(b.vy) || Math.abs(b.vy) > 2000) return false
  if (typeof b.active !== 'boolean') return false
  const aim = save.aim
  if (!aim || typeof aim !== 'object') return false
  if (!Number.isFinite(aim.angle) || aim.angle < BS.ANGLE_MIN - 1 || aim.angle > BS.ANGLE_MAX + 1) return false
  if (!Number.isFinite(aim.power) || aim.power < BS.POWER_MIN - 1 || aim.power > BS.POWER_MAX + 1) return false
  if (!Number.isFinite(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  return true
}
