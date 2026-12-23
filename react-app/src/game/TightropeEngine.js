/**
 * 走钢丝（Tightrope）引擎 — 纯逻辑，无定时器；重心物理、迈步节流与撤销由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：重心 balance ∈ [-1, 1]，风力持续推偏、重心越大越容易继续倾（正反馈）。玩家左右压杆修正，
 *       在重心稳定时按节奏迈步前进；重心越界即掉落结束，走到目标步数即完成全程。
 *
 * 状态机：idle → playing ⇄ paused → over。
 */

export const TROPE = Object.freeze({
  W: 480,
  H: 270,
  WIRE_Y: 170,
  MAX_TICK_MS: 100,
  PHYSICS_STEP: 1 / 120,
  STEP_INTERVAL: 0.35,
  STEP_SAFE: 0.6,
  STEP_WOBBLE: 0.14,
  STEP_POINTS: 100,
  STEADY_POINTS: 20,
  STEADY_THRESHOLD: 0.25,
  FINISH_TIME_POINTS: 20,
  STRIDE: 1.2,
  MAX_UNDO: 64,
  SAVE_KEY: 'game-tightrope-save-v1',
  BEST_KEY: 'game-tightrope-best-v1',
  STATS_KEY: 'game-tightrope-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', timeLimit: 60, goal: 40, wind: 0.3, instability: 0.5, leanPower: 1.15, undos: 3 },
    normal: { label: '普通', timeLimit: 70, goal: 55, wind: 0.42, instability: 0.7, leanPower: 1.0, undos: 3 },
    hard: { label: '困难', timeLimit: 80, goal: 70, wind: 0.55, instability: 0.9, leanPower: 0.9, undos: 2 },
  },
})

const clamp = (v, min, max) => Math.min(Math.max(v, min), max)
const isFiniteNum = (n) => typeof n === 'number' && Number.isFinite(n)

export default class TightropeEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = TROPE.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = TROPE.STATE.IDLE
    this._balance = 0
    this._lean = 0
    this._wind = 0
    this._windTarget = 0
    this._windTimer = 0
    this._steps = 0
    this._distance = 0
    this._score = 0
    this._steadySteps = 0
    this._timeLeft = this.conf.timeLimit
    this._elapsed = 0
    this._undosLeft = this.conf.undos
    this._undos = 0
    this._lastStepAt = -10
    this._undoStack = []
    this._won = false
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get balance() { return this._balance }
  get lean() { return this._lean }
  get wind() { return this._wind }
  get steps() { return this._steps }
  get distance() { return this._distance }
  get score() { return this._score }
  get steadySteps() { return this._steadySteps }
  get timeLeft() { return this._timeLeft }
  get elapsed() { return this._elapsed }
  get undosLeft() { return this._undosLeft }
  get undos() { return this._undos }
  get won() { return this._won }
  get lastEvent() { return this._lastEvent }
  get conf() { return TROPE.DIFFICULTIES[this.difficulty] }
  get goal() { return this.conf.goal }
  get canStep() {
    return this._state === TROPE.STATE.PLAYING
      && this._elapsed - this._lastStepAt >= TROPE.STEP_INTERVAL
      && Math.abs(this._balance) <= TROPE.STEP_SAFE
  }

  // ---------- 生命周期 ----------
  start() {
    this._balance = (this._rng() * 2 - 1) * 0.1
    this._lean = 0
    this._wind = 0
    this._windTarget = 0
    this._windTimer = 0
    this._steps = 0
    this._distance = 0
    this._score = 0
    this._steadySteps = 0
    this._timeLeft = this.conf.timeLimit
    this._elapsed = 0
    this._undosLeft = this.conf.undos
    this._undos = 0
    this._lastStepAt = -10
    this._undoStack = []
    this._won = false
    this._lastEvent = null
    this._rerollWind()
    this._state = TROPE.STATE.PLAYING
    this._emit()
  }

  tick(dtMs) {
    if (this._state !== TROPE.STATE.PLAYING) return
    const dt = isFiniteNum(dtMs) && dtMs > 0 ? Math.min(dtMs, TROPE.MAX_TICK_MS) : 0
    if (!dt) return
    let left = dt / 1000
    while (left > 1e-9 && this._state === TROPE.STATE.PLAYING) {
      const step = Math.min(TROPE.PHYSICS_STEP, left)
      this._advance(step)
      left -= step
    }
    if (this._state === TROPE.STATE.PLAYING) this._emit()
  }

  /** 压杆：-1 左 / 0 停 / 1 右，持续作用于重心 */
  setLean(dir) {
    if (this._state !== TROPE.STATE.PLAYING) return false
    if (!isFiniteNum(dir)) return false
    this._lean = clamp(dir, -1, 1)
    return true
  }

  /** 迈步：0.35s 节流，且重心必须稳定 */
  step() {
    if (this._state !== TROPE.STATE.PLAYING) return false
    if (this._elapsed - this._lastStepAt < TROPE.STEP_INTERVAL) return false
    if (Math.abs(this._balance) > TROPE.STEP_SAFE) return false
    this._undoStack.push([this._steps, this._distance, this._score, this._balance, this._lastStepAt])
    if (this._undoStack.length > TROPE.MAX_UNDO) this._undoStack.shift()
    const steady = Math.abs(this._balance) <= TROPE.STEADY_THRESHOLD
    this._steps += 1
    this._distance = this._steps * TROPE.STRIDE
    this._score += TROPE.STEP_POINTS + (steady ? TROPE.STEADY_POINTS : 0)
    if (steady) this._steadySteps += 1
    this._balance += (this._rng() * 2 - 1) * TROPE.STEP_WOBBLE
    this._lastStepAt = this._elapsed
    this._lastEvent = { type: 'step', steps: this._steps, steady }
    if (this._steps >= this.conf.goal) {
      this._won = true
      this._score += Math.floor(this._timeLeft) * TROPE.FINISH_TIME_POINTS
      this._end('finish')
      return true
    }
    this._emit()
    return true
  }

  /** 撤销上一步：回退步数/距离/得分/重心，不返还时间 */
  undo() {
    if (this._state !== TROPE.STATE.PLAYING) return false
    if (this._undosLeft <= 0 || this._undoStack.length === 0) return false
    const snap = this._undoStack.pop()
    this._steps = snap[0]
    this._distance = snap[1]
    this._score = snap[2]
    this._balance = snap[3]
    this._lastStepAt = snap[4]
    this._undosLeft -= 1
    this._undos += 1
    this._lastEvent = { type: 'undo', left: this._undosLeft }
    this._emit()
    return true
  }

  pause() {
    if (this._state !== TROPE.STATE.PLAYING) return false
    this._state = TROPE.STATE.PAUSED
    this._lean = 0
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== TROPE.STATE.PAUSED) return false
    this._state = TROPE.STATE.PLAYING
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
      balance: this._balance,
      lean: this._lean,
      wind: this._wind,
      windTarget: this._windTarget,
      windTimer: this._windTimer,
      steps: this._steps,
      distance: this._distance,
      score: this._score,
      steadySteps: this._steadySteps,
      timeLeft: this._timeLeft,
      elapsed: this._elapsed,
      undosLeft: this._undosLeft,
      undos: this._undos,
      lastStepAt: this._lastStepAt,
      undoStack: this._undoStack.map((s) => [...s]),
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，重心、风力、步数与撤销栈完整还原 */
  restore(save) {
    if (!validateTightropeSave(save) || save.difficulty !== this.difficulty) return false
    this._balance = save.balance
    this._lean = 0
    this._wind = save.wind
    this._windTarget = save.windTarget
    this._windTimer = save.windTimer
    this._steps = save.steps
    this._distance = save.distance
    this._score = save.score
    this._steadySteps = save.steadySteps
    this._timeLeft = save.timeLeft
    this._elapsed = save.elapsed
    this._undosLeft = save.undosLeft
    this._undos = save.undos
    this._lastStepAt = save.lastStepAt
    this._undoStack = save.undoStack.map((s) => [...s])
    this._won = false
    this._lastEvent = null
    this._state = TROPE.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _rerollWind() {
    this._windTarget = (this._rng() * 2 - 1) * this.conf.wind
    this._windTimer = 1.2 + this._rng() * 1.2
  }

  _advance(step) {
    this._elapsed += step
    this._timeLeft = Math.max(0, this._timeLeft - step)

    this._windTimer -= step
    if (this._windTimer <= 0) this._rerollWind()
    this._wind += (this._windTarget - this._wind) * Math.min(1, 3 * step)

    const acc = this._wind + this._lean * this.conf.leanPower + this._balance * this.conf.instability
    this._balance += acc * step
    if (Math.abs(this._balance) >= 1) {
      this._balance = clamp(this._balance, -1, 1)
      this._lastEvent = { type: 'drop', balance: this._balance }
      this._end('fall')
      return
    }

    if (this._timeLeft <= 0) this._end('timeup')
  }

  _end(reason) {
    if (this._state === TROPE.STATE.OVER) return
    this._state = TROPE.STATE.OVER
    this._lean = 0
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        won: this._won,
        score: this._score,
        steps: this._steps,
        distance: this._distance,
        steadySteps: this._steadySteps,
        undos: this._undos,
        timeLeft: this._timeLeft,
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
      balance: this._balance,
      lean: this._lean,
      wind: this._wind,
      steps: this._steps,
      distance: this._distance,
      score: this._score,
      steadySteps: this._steadySteps,
      goal: this.conf.goal,
      timeLeft: this._timeLeft,
      elapsed: this._elapsed,
      undosLeft: this._undosLeft,
      undos: this._undos,
      canStep: this.canStep,
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、重心/风力范围、步数一致性与撤销栈格式 */
export function validateTightropeSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1 || !TROPE.DIFFICULTIES[save.difficulty]) return false
  const conf = TROPE.DIFFICULTIES[save.difficulty]
  if (!isFiniteNum(save.balance) || save.balance < -1 || save.balance > 1) return false
  if (!isFiniteNum(save.lean) || save.lean < -1 || save.lean > 1) return false
  if (!isFiniteNum(save.wind) || Math.abs(save.wind) > conf.wind + 0.001) return false
  if (!isFiniteNum(save.windTarget) || Math.abs(save.windTarget) > conf.wind + 0.001) return false
  if (!isFiniteNum(save.windTimer) || save.windTimer < 0 || save.windTimer > 3) return false
  if (!Number.isInteger(save.steps) || save.steps < 0 || save.steps > conf.goal) return false
  if (!isFiniteNum(save.distance) || save.distance < 0 || save.distance > conf.goal * TROPE.STRIDE + 0.001) return false
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 2000000) return false
  if (!Number.isInteger(save.steadySteps) || save.steadySteps < 0 || save.steadySteps > save.steps) return false
  if (!isFiniteNum(save.timeLeft) || save.timeLeft < 0 || save.timeLeft > conf.timeLimit + 0.001) return false
  if (!isFiniteNum(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!Number.isInteger(save.undosLeft) || save.undosLeft < 0 || save.undosLeft > conf.undos) return false
  if (!Number.isInteger(save.undos) || save.undos < 0 || save.undos > 10000) return false
  if (!isFiniteNum(save.lastStepAt) || save.lastStepAt < -1 || save.lastStepAt > save.elapsed + 1) return false
  if (!Array.isArray(save.undoStack) || save.undoStack.length > TROPE.MAX_UNDO) return false
  for (const snap of save.undoStack) {
    if (!Array.isArray(snap) || snap.length !== 5) return false
    if (!Number.isInteger(snap[0]) || snap[0] < 0 || snap[0] > conf.goal) return false
    if (!isFiniteNum(snap[1]) || snap[1] < 0) return false
    if (!Number.isInteger(snap[2]) || snap[2] < 0) return false
    if (!isFiniteNum(snap[3]) || Math.abs(snap[3]) > 2) return false
    if (!isFiniteNum(snap[4])) return false
  }
  if (!isFiniteNum(save.ts) || save.ts <= 0) return false
  return true
}
