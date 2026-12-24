/**
 * 冰球引擎（纯逻辑，无定时器）
 * 状态机：idle → playing ⇄ paused → over
 * 玩家在左半场推杆，守门员在右侧球门口封堵；冰球撞四壁弹性反射。
 * tick(dt) 由页面 rAF 驱动，内部按 ≤1/120s 子步推进，避免高速穿模。
 */

export const STATE = {
  IDLE: 'idle',
  PLAYING: 'playing',
  PAUSED: 'paused',
  OVER: 'over',
}

export const ICE = {
  W: 480,
  H: 270,
  GOAL_H: 76,
  PUCK_R: 7,
  MALLET_R: 15,
  KEEPER_R: 13,
  WALL_RESTITUTION: 0.94,
  KEEPER_RESTITUTION: 0.9,
  DRAG: 0.55,
  MAX_PUCK_SPEED: 820,
  MALLET_TRANSFER: 0.85,
  MAX_TICK_MS: 100,
  PHYSICS_STEP: 1 / 120,
  SERVE_DELAY: 0.8,
  SHOT_COOLDOWN: 0.15,
  SAVE_COOLDOWN: 0.3,
  GOAL_POINTS: 100,
  STREAK_BONUS: 20,
  STREAK_CAP: 5,
  CONCEDE_PENALTY: 50,
  TIME_BONUS: 15,
  MAX_STREAK_TRACK: 99,
  SAVE_KEY: 'game-ice-hockey-save-v1',
  BEST_KEY: 'game-ice-hockey-best-v1',
  STATS_KEY: 'game-ice-hockey-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 24 * 60 * 60 * 1000,
  POMODORO_MIN: 120,
}

export const GOAL_TOP = (ICE.H - ICE.GOAL_H) / 2
export const GOAL_BOTTOM = (ICE.H + ICE.GOAL_H) / 2

const MALLET_MIN_X = ICE.MALLET_R + 3
const MALLET_MAX_X = ICE.W / 2 - 20
const MALLET_MIN_Y = ICE.MALLET_R + 4
const MALLET_MAX_Y = ICE.H - ICE.MALLET_R - 4
const KEEPER_MIN_X = ICE.W - 40
const KEEPER_MAX_X = ICE.W - 20
const KEEPER_MIN_Y = GOAL_TOP - 8
const KEEPER_MAX_Y = GOAL_BOTTOM + 8

export const DIFFICULTIES = {
  easy: { label: '简单', timeLimit: 90, targetGoals: 3, maxConcede: 3, aiSpeed: 120, aiError: 20, malletSpeed: 360 },
  normal: { label: '普通', timeLimit: 80, targetGoals: 4, maxConcede: 3, aiSpeed: 170, aiError: 12, malletSpeed: 400 },
  hard: { label: '困难', timeLimit: 70, targetGoals: 5, maxConcede: 3, aiSpeed: 215, aiError: 6, malletSpeed: 440 },
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
const fin = (v) => typeof v === 'number' && Number.isFinite(v)
const hyp = (x, y) => Math.sqrt(x * x + y * y)

export function validateIceHockeySave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!DIFFICULTIES[save.difficulty]) return false
  const conf = DIFFICULTIES[save.difficulty]
  if (!fin(save.score) || save.score < 0 || save.score > 999999) return false
  if (!Number.isInteger(save.playerGoals) || save.playerGoals < 0 || save.playerGoals >= conf.targetGoals) return false
  if (!Number.isInteger(save.conceded) || save.conceded < 0 || save.conceded >= conf.maxConcede) return false
  if (!Number.isInteger(save.streak) || save.streak < 0 || save.streak > ICE.MAX_STREAK_TRACK) return false
  if (!Number.isInteger(save.maxStreak) || save.maxStreak < save.streak || save.maxStreak > ICE.MAX_STREAK_TRACK) return false
  if (!Number.isInteger(save.shots) || save.shots < 0) return false
  if (!Number.isInteger(save.saves) || save.saves < 0) return false
  if (!fin(save.timeLeft) || save.timeLeft <= 0 || save.timeLeft > conf.timeLimit) return false
  if (!fin(save.elapsed) || save.elapsed < 0) return false
  if (!fin(save.serveLeft) || save.serveLeft < 0 || save.serveLeft > ICE.SERVE_DELAY) return false
  const puck = save.puck
  if (!puck || !fin(puck.x) || !fin(puck.y) || !fin(puck.vx) || !fin(puck.vy)) return false
  if (puck.x < -ICE.PUCK_R * 2 || puck.x > ICE.W + ICE.PUCK_R * 2) return false
  if (puck.y < -ICE.PUCK_R * 2 || puck.y > ICE.H + ICE.PUCK_R * 2) return false
  if (hyp(puck.vx, puck.vy) > ICE.MAX_PUCK_SPEED * 1.05) return false
  const mallet = save.mallet
  if (!mallet || !fin(mallet.x) || !fin(mallet.y)) return false
  if (mallet.x < MALLET_MIN_X || mallet.x > MALLET_MAX_X) return false
  if (mallet.y < MALLET_MIN_Y || mallet.y > MALLET_MAX_Y) return false
  const keeper = save.keeper
  if (!keeper || !fin(keeper.x) || !fin(keeper.y)) return false
  if (keeper.x < KEEPER_MIN_X || keeper.x > KEEPER_MAX_X) return false
  if (keeper.y < KEEPER_MIN_Y || keeper.y > KEEPER_MAX_Y) return false
  return true
}

export default class IceHockeyEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.conf = DIFFICULTIES[difficulty] ? DIFFICULTIES[difficulty] : DIFFICULTIES.normal
    this.difficulty = DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this.rng = typeof rng === 'function' ? rng : Math.random
    this.onState = onState
    this.onGameOver = onGameOver
    this.onPause = onPause

    this.state = STATE.IDLE
    this.puck = { x: ICE.W / 2, y: ICE.H / 2, vx: 0, vy: 0 }
    this.mallet = { x: ICE.W * 0.28, y: ICE.H / 2, vx: 0, vy: 0 }
    this.keeper = { x: ICE.W - 30, y: ICE.H / 2 }
    this._target = null
    this._dir = { x: 0, y: 0 }

    this.playerGoals = 0
    this.conceded = 0
    this.streak = 0
    this.maxStreak = 0
    this.score = 0
    this.shots = 0
    this.saves = 0
    this.timeLeft = this.conf.timeLimit
    this.elapsed = 0
    this.serveLeft = 0
    this.won = false
    this.reason = ''
    this.lastEvent = null
    this._keeperTimer = 0
    this._keeperError = 0
    this._lastShotAt = -99
    this._lastSaveAt = -99
    this._eventSeq = 0
  }

  get goal() { return this.conf.targetGoals }
  get targetGoals() { return this.conf.targetGoals }
  get maxConcede() { return this.conf.maxConcede }

  _emit(type, data = {}) {
    this._eventSeq += 1
    this.lastEvent = { type, seq: this._eventSeq, ...data }
  }

  _setState(next) {
    if (this.state === next) return
    this.state = next
    if (typeof this.onState === 'function') this.onState(this.getSnapshot())
  }

  start() {
    this.playerGoals = 0
    this.conceded = 0
    this.streak = 0
    this.maxStreak = 0
    this.score = 0
    this.shots = 0
    this.saves = 0
    this.timeLeft = this.conf.timeLimit
    this.elapsed = 0
    this.won = false
    this.reason = ''
    this.lastEvent = null
    this._eventSeq = 0
    this._lastShotAt = -99
    this._lastSaveAt = -99
    this._keeperTimer = 0
    this._keeperError = 0
    this.mallet = { x: ICE.W * 0.28, y: ICE.H / 2, vx: 0, vy: 0 }
    this.keeper = { x: ICE.W - 30, y: ICE.H / 2 }
    this._target = null
    this._dir = { x: 0, y: 0 }
    this._serve()
    this._setState(STATE.PLAYING)
    return true
  }

  _serve() {
    this.puck = { x: ICE.W / 2, y: ICE.H / 2, vx: 0, vy: 0 }
    this.serveLeft = ICE.SERVE_DELAY
  }

  _launch() {
    const r = this.rng()
    this.puck.vx = -(150 + r * 90)
    this.puck.vy = (this.rng() * 2 - 1) * 90
  }

  /** 指针：设定球杆目标点（限制在左半场） */
  setMallet(x, y) {
    if (!fin(x) || !fin(y)) return false
    if (this.state !== STATE.PLAYING) return false
    this._target = {
      x: clamp(x, MALLET_MIN_X, MALLET_MAX_X),
      y: clamp(y, MALLET_MIN_Y, MALLET_MAX_Y),
    }
    this._dir = { x: 0, y: 0 }
    return true
  }

  /** 键盘：方向驱动，与指针共用同一套速度上限 */
  setMalletDir(dx, dy) {
    if (!fin(dx) || !fin(dy)) return false
    const len = hyp(dx, dy)
    if (len < 0.001) {
      this._dir = { x: 0, y: 0 }
      return true
    }
    this._dir = { x: dx / len, y: dy / len }
    this._target = null
    return true
  }

  tick(dt) {
    if (this.state !== STATE.PLAYING) return false
    if (!fin(dt) || dt <= 0) return false
    let remain = Math.min(dt, ICE.MAX_TICK_MS) / 1000
    while (remain > 0 && this.state === STATE.PLAYING) {
      const step = Math.min(remain, ICE.PHYSICS_STEP)
      this._advance(step)
      remain -= step
    }
    return true
  }

  _advance(step) {
    this._moveMallet(step)
    this._moveKeeper(step)

    if (this.serveLeft > 0) {
      this.serveLeft = Math.max(0, this.serveLeft - step)
      if (this.serveLeft === 0) this._launch()
    } else {
      this._movePuck(step)
    }

    this.elapsed += step
    this.timeLeft = Math.max(0, this.timeLeft - step)
    if (this.timeLeft <= 0 && this.state === STATE.PLAYING) this._end('timeup')
  }

  _moveMallet(step) {
    const speed = this.conf.malletSpeed
    let vx = 0
    let vy = 0
    if (this._dir.x !== 0 || this._dir.y !== 0) {
      vx = this._dir.x * speed
      vy = this._dir.y * speed
    } else if (this._target) {
      const dx = this._target.x - this.mallet.x
      const dy = this._target.y - this.mallet.y
      const dist = hyp(dx, dy)
      if (dist > 0.5) {
        const s = Math.min(speed, dist / step)
        vx = (dx / dist) * s
        vy = (dy / dist) * s
      }
    }
    this.mallet.vx = vx
    this.mallet.vy = vy
    this.mallet.x = clamp(this.mallet.x + vx * step, MALLET_MIN_X, MALLET_MAX_X)
    this.mallet.y = clamp(this.mallet.y + vy * step, MALLET_MIN_Y, MALLET_MAX_Y)
  }

  _rerollKeeper() {
    this._keeperError = (this.rng() * 2 - 1) * this.conf.aiError
    this._keeperTimer = 0.6 + this.rng() * 0.8
  }

  _moveKeeper(step) {
    this._keeperTimer -= step
    if (this._keeperTimer <= 0) this._rerollKeeper()
    const p = this.puck
    const attacking = p.vx > 20 || p.x > ICE.W * 0.5
    const targetX = attacking ? KEEPER_MAX_X - 6 : KEEPER_MAX_X
    const targetY = attacking
      ? clamp(p.y + this._keeperError, KEEPER_MIN_Y, KEEPER_MAX_Y)
      : clamp(ICE.H / 2, KEEPER_MIN_Y, KEEPER_MAX_Y)
    const dx = targetX - this.keeper.x
    const dy = targetY - this.keeper.y
    const dist = hyp(dx, dy)
    if (dist > 0.5) {
      const s = Math.min(this.conf.aiSpeed, dist / step)
      this.keeper.x = clamp(this.keeper.x + (dx / dist) * s * step, KEEPER_MIN_X, KEEPER_MAX_X)
      this.keeper.y = clamp(this.keeper.y + (dy / dist) * s * step, KEEPER_MIN_Y, KEEPER_MAX_Y)
    }
  }

  _movePuck(step) {
    const p = this.puck
    p.x += p.vx * step
    p.y += p.vy * step

    const damp = Math.max(0, 1 - ICE.DRAG * step)
    p.vx *= damp
    p.vy *= damp

    // 上下壁
    if (p.y - ICE.PUCK_R < 0) {
      p.y = ICE.PUCK_R
      p.vy = Math.abs(p.vy) * ICE.WALL_RESTITUTION
    } else if (p.y + ICE.PUCK_R > ICE.H) {
      p.y = ICE.H - ICE.PUCK_R
      p.vy = -Math.abs(p.vy) * ICE.WALL_RESTITUTION
    }

    const inMouth = p.y > GOAL_TOP && p.y < GOAL_BOTTOM

    // 左壁（玩家自家球门）
    if (p.x - ICE.PUCK_R < 0) {
      if (inMouth) {
        if (p.x < -ICE.PUCK_R) {
          this._concedeGoal()
          return
        }
      } else {
        p.x = ICE.PUCK_R
        p.vx = Math.abs(p.vx) * ICE.WALL_RESTITUTION
      }
    }

    // 右壁（对手球门）
    if (p.x + ICE.PUCK_R > ICE.W) {
      if (inMouth) {
        if (p.x > ICE.W + ICE.PUCK_R) {
          this._scoreGoal()
          return
        }
      } else {
        p.x = ICE.W - ICE.PUCK_R
        p.vx = -Math.abs(p.vx) * ICE.WALL_RESTITUTION
      }
    }

    this._collideMallet()
    this._collideKeeper()

    const sp = hyp(p.vx, p.vy)
    if (sp > ICE.MAX_PUCK_SPEED) {
      const k = ICE.MAX_PUCK_SPEED / sp
      p.vx *= k
      p.vy *= k
    }
  }

  _collideMallet() {
    const p = this.puck
    const m = this.mallet
    const minDist = ICE.PUCK_R + ICE.MALLET_R
    const dx = p.x - m.x
    const dy = p.y - m.y
    const dist = hyp(dx, dy)
    if (dist >= minDist || dist < 0.0001) return
    const nx = dx / dist
    const ny = dy / dist
    p.x = m.x + nx * minDist
    p.y = m.y + ny * minDist
    const vn = p.vx * nx + p.vy * ny
    const mv = m.vx * nx + m.vy * ny
    if (vn < 0) {
      p.vx -= 2 * vn * nx
      p.vy -= 2 * vn * ny
    }
    if (mv > 0) {
      const push = mv * ICE.MALLET_TRANSFER
      p.vx += nx * push
      p.vy += ny * push
      if (this.elapsed - this._lastShotAt >= ICE.SHOT_COOLDOWN) {
        this._lastShotAt = this.elapsed
        this.shots += 1
        this._emit('shot', { shots: this.shots })
      }
    }
  }

  _collideKeeper() {
    const p = this.puck
    const k = this.keeper
    const minDist = ICE.PUCK_R + ICE.KEEPER_R
    const dx = p.x - k.x
    const dy = p.y - k.y
    const dist = hyp(dx, dy)
    if (dist >= minDist || dist < 0.0001) return
    const nx = dx / dist
    const ny = dy / dist
    p.x = k.x + nx * minDist
    p.y = k.y + ny * minDist
    const vn = p.vx * nx + p.vy * ny
    const incoming = p.vx > 60
    if (vn < 0) {
      p.vx -= 2 * vn * nx * ICE.KEEPER_RESTITUTION
      p.vy -= 2 * vn * ny * ICE.KEEPER_RESTITUTION
    }
    if (incoming && this.elapsed - this._lastSaveAt >= ICE.SAVE_COOLDOWN) {
      this._lastSaveAt = this.elapsed
      this.saves += 1
      this._emit('save', { saves: this.saves })
    }
  }

  _scoreGoal() {
    this.playerGoals += 1
    this.streak += 1
    this.maxStreak = Math.max(this.maxStreak, this.streak)
    this.score += ICE.GOAL_POINTS + Math.min(this.streak - 1, ICE.STREAK_CAP) * ICE.STREAK_BONUS
    this._emit('goal', { goals: this.playerGoals, streak: this.streak })
    if (this.playerGoals >= this.conf.targetGoals) {
      this._end('target')
      return
    }
    this._serve()
  }

  _concedeGoal() {
    this.conceded += 1
    this.streak = 0
    this.score = Math.max(0, this.score - ICE.CONCEDE_PENALTY)
    this._emit('concede', { conceded: this.conceded })
    if (this.conceded >= this.conf.maxConcede) {
      this._end('concede')
      return
    }
    this._serve()
  }

  _end(reason) {
    if (this.state === STATE.OVER) return
    this.reason = reason
    if (reason === 'target') this.score += Math.floor(this.timeLeft) * ICE.TIME_BONUS
    this.won = reason === 'target' || (reason === 'timeup' && this.playerGoals >= this.conf.targetGoals)
    this._setState(STATE.OVER)
    if (typeof this.onGameOver === 'function') {
      this.onGameOver({
        score: this.score,
        playerGoals: this.playerGoals,
        conceded: this.conceded,
        streak: this.streak,
        maxStreak: this.maxStreak,
        shots: this.shots,
        saves: this.saves,
        elapsed: Math.round(this.elapsed * 10) / 10,
        timeLeft: Math.max(0, Math.round(this.timeLeft * 10) / 10),
        reason,
        won: this.won,
        difficulty: this.difficulty,
      })
    }
  }

  pause() {
    if (this.state !== STATE.PLAYING) return false
    this._setState(STATE.PAUSED)
    if (typeof this.onPause === 'function') this.onPause()
    return true
  }

  resume() {
    if (this.state !== STATE.PAUSED) return false
    this._setState(STATE.PLAYING)
    return true
  }

  dispose() {
    this._target = null
    this._dir = { x: 0, y: 0 }
  }

  getSnapshot() {
    return {
      v: 1,
      difficulty: this.difficulty,
      state: this.state,
      puck: { x: this.puck.x, y: this.puck.y, vx: this.puck.vx, vy: this.puck.vy },
      mallet: { x: this.mallet.x, y: this.mallet.y },
      keeper: { x: this.keeper.x, y: this.keeper.y },
      playerGoals: this.playerGoals,
      conceded: this.conceded,
      streak: this.streak,
      maxStreak: Math.max(this.maxStreak, this.streak),
      shots: this.shots,
      saves: this.saves,
      score: Math.round(this.score),
      timeLeft: this.timeLeft,
      elapsed: this.elapsed,
      serveLeft: this.serveLeft,
      ts: Date.now(),
    }
  }

  restore(save) {
    if (!validateIceHockeySave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this.conf = DIFFICULTIES[save.difficulty]
    this.puck = { x: save.puck.x, y: save.puck.y, vx: save.puck.vx, vy: save.puck.vy }
    this.mallet = { x: save.mallet.x, y: save.mallet.y, vx: 0, vy: 0 }
    this.keeper = { x: save.keeper.x, y: save.keeper.y }
    this.playerGoals = save.playerGoals
    this.conceded = save.conceded
    this.streak = save.streak
    this.maxStreak = Math.max(save.maxStreak, save.streak)
    this.shots = save.shots
    this.saves = save.saves
    this.score = save.score
    this.timeLeft = save.timeLeft
    this.elapsed = save.elapsed
    this.serveLeft = save.serveLeft
    this.won = false
    this.reason = ''
    this.lastEvent = null
    this._eventSeq = 0
    this._lastShotAt = -99
    this._lastSaveAt = -99
    this._keeperTimer = 0
    this._keeperError = 0
    this._target = null
    this._dir = { x: 0, y: 0 }
    this.state = STATE.PAUSED
    if (typeof this.onState === 'function') this.onState(this.getSnapshot())
    return true
  }
}
