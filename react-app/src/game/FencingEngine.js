/**
 * 击剑引擎（纯逻辑，无定时器）
 * 状态机：idle → playing ⇄ paused → over
 * 内部阶段：ready → windup（读招窗口）→ resolve（展示结果）
 * 三局两胜，每回合先得 2 点；直刺→格挡、重刺→后撤、假动作→突刺。
 */

export const STATE = {
  IDLE: 'idle',
  PLAYING: 'playing',
  PAUSED: 'paused',
  OVER: 'over',
}

export const PHASE = {
  READY: 'ready',
  WINDUP: 'windup',
  RESOLVE: 'resolve',
}

export const OPPONENT_ACTIONS = ['thrust', 'lunge', 'feint']
export const PLAYER_ACTIONS = ['attack', 'parry', 'dodge']
export const COUNTER = { thrust: 'parry', lunge: 'dodge', feint: 'attack' }

export const FENCE = {
  MAX_TICK_MS: 100,
  PHYSICS_STEP: 1 / 120,
  TOUCH_POINTS: 100,
  MAX_SPEED_BONUS: 50,
  ROUND_BONUS: 300,
  MATCH_BONUS: 500,
  MAX_STREAK: 99,
  TOTAL_ROUNDS: 3,
  ROUNDS_TO_WIN: 2,
  TOUCHES_TO_WIN_ROUND: 2,
  SAVE_KEY: 'game-fencing-save-v1',
  BEST_KEY: 'game-fencing-best-v1',
  STATS_KEY: 'game-fencing-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 24 * 60 * 60 * 1000,
  POMODORO_MIN: 120,
}

export const DIFFICULTIES = {
  easy: { label: '简单', readTime: 1.1, readyTime: 0.8, resolveTime: 0.65 },
  normal: { label: '普通', readTime: 0.85, readyTime: 0.6, resolveTime: 0.55 },
  hard: { label: '困难', readTime: 0.65, readyTime: 0.45, resolveTime: 0.45 },
}

const fin = (v) => typeof v === 'number' && Number.isFinite(v)
const int = (v) => Number.isInteger(v)

export function validateFencingSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!DIFFICULTIES[save.difficulty]) return false
  const conf = DIFFICULTIES[save.difficulty]
  if (![PHASE.READY, PHASE.WINDUP, PHASE.RESOLVE].includes(save.phase)) return false
  const maxTimer = Math.max(conf.readTime, conf.readyTime, conf.resolveTime) + 0.1
  if (!fin(save.phaseTimer) || save.phaseTimer < 0 || save.phaseTimer > maxTimer) return false
  if (save.opponentAction !== null && !OPPONENT_ACTIONS.includes(save.opponentAction)) return false
  if (save.phase === PHASE.WINDUP && !OPPONENT_ACTIONS.includes(save.opponentAction)) return false
  if (!int(save.round) || save.round < 1 || save.round > FENCE.TOTAL_ROUNDS) return false
  if (!int(save.playerRounds) || save.playerRounds < 0 || save.playerRounds > FENCE.ROUNDS_TO_WIN) return false
  if (!int(save.opponentRounds) || save.opponentRounds < 0 || save.opponentRounds > FENCE.ROUNDS_TO_WIN) return false
  if (!int(save.playerTouches) || save.playerTouches < 0 || save.playerTouches > FENCE.TOUCHES_TO_WIN_ROUND) return false
  if (!int(save.opponentTouches) || save.opponentTouches < 0 || save.opponentTouches > FENCE.TOUCHES_TO_WIN_ROUND) return false
  if (!fin(save.score) || save.score < 0 || save.score > 999999) return false
  if (!int(save.touches) || save.touches < 0) return false
  if (!int(save.opponentPoints) || save.opponentPoints < 0) return false
  if (!int(save.exchanges) || save.exchanges < 0) return false
  if (!int(save.streak) || save.streak < 0 || save.streak > FENCE.MAX_STREAK) return false
  if (!int(save.maxStreak) || save.maxStreak < save.streak || save.maxStreak > FENCE.MAX_STREAK) return false
  if (!fin(save.elapsed) || save.elapsed < 0) return false
  if (save.pendingEnd !== null && save.pendingEnd !== 'win' && save.pendingEnd !== 'lose') return false
  if (save.pendingEnd !== null && save.phase !== PHASE.RESOLVE) return false
  return true
}

export default class FencingEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.conf = DIFFICULTIES[difficulty] ? DIFFICULTIES[difficulty] : DIFFICULTIES.normal
    this.difficulty = DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this.rng = typeof rng === 'function' ? rng : Math.random
    this.onState = onState
    this.onGameOver = onGameOver
    this.onPause = onPause

    this.state = STATE.IDLE
    this.phase = PHASE.READY
    this.phaseTimer = 0
    this.opponentAction = null
    this.round = 1
    this.playerRounds = 0
    this.opponentRounds = 0
    this.playerTouches = 0
    this.opponentTouches = 0
    this.score = 0
    this.touches = 0
    this.opponentPoints = 0
    this.exchanges = 0
    this.streak = 0
    this.maxStreak = 0
    this.elapsed = 0
    this.pendingEnd = null
    this.won = false
    this.reason = ''
    this.lastEvent = null
    this._acted = true
    this._roundEnded = false
    this._eventSeq = 0
  }

  get roundsToWin() { return FENCE.ROUNDS_TO_WIN }
  get touchesToWinRound() { return FENCE.TOUCHES_TO_WIN_ROUND }
  get totalRounds() { return FENCE.TOTAL_ROUNDS }
  get canAct() { return this.state === STATE.PLAYING && this.phase === PHASE.WINDUP && !this._acted }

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
    this.phase = PHASE.READY
    this.phaseTimer = this.conf.readyTime
    this.opponentAction = null
    this.round = 1
    this.playerRounds = 0
    this.opponentRounds = 0
    this.playerTouches = 0
    this.opponentTouches = 0
    this.score = 0
    this.touches = 0
    this.opponentPoints = 0
    this.exchanges = 0
    this.streak = 0
    this.maxStreak = 0
    this.elapsed = 0
    this.pendingEnd = null
    this.won = false
    this.reason = ''
    this.lastEvent = null
    this._acted = true
    this._roundEnded = false
    this._eventSeq = 0
    this._setState(STATE.PLAYING)
    return true
  }

  tick(dt) {
    if (this.state !== STATE.PLAYING) return false
    if (!fin(dt) || dt <= 0) return false
    let remain = Math.min(dt, FENCE.MAX_TICK_MS) / 1000
    while (remain > 0 && this.state === STATE.PLAYING) {
      const step = Math.min(remain, FENCE.PHYSICS_STEP)
      this._advance(step)
      remain -= step
    }
    return true
  }

  _advance(step) {
    this.elapsed += step
    this.phaseTimer = Math.max(0, this.phaseTimer - step)
    if (this.phaseTimer > 0) return
    if (this.phase === PHASE.READY) {
      this._beginWindup()
    } else if (this.phase === PHASE.WINDUP) {
      this._missAction()
    } else if (this.phase === PHASE.RESOLVE) {
      this._afterResolve()
    }
  }

  _beginWindup() {
    const roll = this.rng()
    const action = roll < 1 / 3 ? 'thrust' : roll < 2 / 3 ? 'lunge' : 'feint'
    this.opponentAction = action
    this.exchanges += 1
    this._acted = false
    this.phase = PHASE.WINDUP
    this.phaseTimer = this.conf.readTime
    this._emit('telegraph', { action, readTime: this.conf.readTime })
  }

  _missAction() {
    this.opponentTouches = Math.min(FENCE.TOUCHES_TO_WIN_ROUND, this.opponentTouches + 1)
    this.opponentPoints += 1
    this.streak = 0
    this._emit('miss', { opponentAction: this.opponentAction })
    this._startResolve()
  }

  /** 玩家出手：每次交锋只接受一次，window 内有效 */
  act(action) {
    if (this.state !== STATE.PLAYING) return false
    if (this.phase !== PHASE.WINDUP || this._acted) return false
    if (!PLAYER_ACTIONS.includes(action)) return false
    this._acted = true
    const correct = COUNTER[this.opponentAction] === action
    if (correct) {
      const ratio = Math.max(0, Math.min(1, this.phaseTimer / this.conf.readTime))
      const bonus = Math.round(ratio * FENCE.MAX_SPEED_BONUS)
      this.playerTouches = Math.min(FENCE.TOUCHES_TO_WIN_ROUND, this.playerTouches + 1)
      this.touches += 1
      this.streak = Math.min(FENCE.MAX_STREAK, this.streak + 1)
      this.maxStreak = Math.max(this.maxStreak, this.streak)
      const gain = FENCE.TOUCH_POINTS + bonus
      this.score += gain
      this._emit('touch', {
        action,
        opponentAction: this.opponentAction,
        gain,
        bonus,
        correct: true,
      })
    } else {
      this.opponentTouches = Math.min(FENCE.TOUCHES_TO_WIN_ROUND, this.opponentTouches + 1)
      this.opponentPoints += 1
      this.streak = 0
      this._emit('hit', {
        action,
        opponentAction: this.opponentAction,
        correct: false,
      })
    }
    this._startResolve()
    return true
  }

  _startResolve() {
    this._acted = true
    this.phase = PHASE.RESOLVE
    this.phaseTimer = this.conf.resolveTime
    this._roundEnded = false

    if (this.playerTouches >= FENCE.TOUCHES_TO_WIN_ROUND) {
      this.playerRounds += 1
      this.score += FENCE.ROUND_BONUS
      this._roundEnded = true
      this._emit('round', { winner: 'player', playerRounds: this.playerRounds, opponentRounds: this.opponentRounds })
      if (this.playerRounds >= FENCE.ROUNDS_TO_WIN) {
        this.pendingEnd = 'win'
        this.score += FENCE.MATCH_BONUS
      }
    } else if (this.opponentTouches >= FENCE.TOUCHES_TO_WIN_ROUND) {
      this.opponentRounds += 1
      this._roundEnded = true
      this._emit('round', { winner: 'opponent', playerRounds: this.playerRounds, opponentRounds: this.opponentRounds })
      if (this.opponentRounds >= FENCE.ROUNDS_TO_WIN) {
        this.pendingEnd = 'lose'
      }
    }
  }

  _afterResolve() {
    if (this.pendingEnd) {
      this._end(this.pendingEnd)
      return
    }
    if (this._roundEnded) {
      this.round = Math.min(FENCE.TOTAL_ROUNDS, this.round + 1)
      this.playerTouches = 0
      this.opponentTouches = 0
      this._roundEnded = false
    }
    this.opponentAction = null
    this.phase = PHASE.READY
    this.phaseTimer = this.conf.readyTime
    this._acted = true
  }

  _end(reason) {
    if (this.state === STATE.OVER) return
    this.reason = reason
    this.won = reason === 'win'
    this._setState(STATE.OVER)
    if (typeof this.onGameOver === 'function') {
      this.onGameOver({
        score: Math.round(this.score),
        playerRounds: this.playerRounds,
        opponentRounds: this.opponentRounds,
        touches: this.touches,
        opponentTouches: this.opponentPoints,
        exchanges: this.exchanges,
        maxStreak: this.maxStreak,
        elapsed: Math.round(this.elapsed * 10) / 10,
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
    this.lastEvent = null
  }

  getSnapshot() {
    return {
      v: 1,
      difficulty: this.difficulty,
      state: this.state,
      phase: this.phase,
      phaseTimer: this.phaseTimer,
      opponentAction: this.opponentAction,
      round: this.round,
      playerRounds: this.playerRounds,
      opponentRounds: this.opponentRounds,
      playerTouches: this.playerTouches,
      opponentTouches: this.opponentTouches,
      score: Math.round(this.score),
      touches: this.touches,
      opponentPoints: this.opponentPoints,
      exchanges: this.exchanges,
      streak: this.streak,
      maxStreak: Math.max(this.maxStreak, this.streak),
      elapsed: this.elapsed,
      pendingEnd: this.pendingEnd,
      ts: Date.now(),
    }
  }

  restore(save) {
    if (!validateFencingSave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this.conf = DIFFICULTIES[save.difficulty]
    this.phase = save.phase
    this.phaseTimer = save.phaseTimer
    this.opponentAction = save.opponentAction
    this.round = save.round
    this.playerRounds = save.playerRounds
    this.opponentRounds = save.opponentRounds
    this.playerTouches = save.playerTouches
    this.opponentTouches = save.opponentTouches
    this.score = save.score
    this.touches = save.touches
    this.opponentPoints = save.opponentPoints
    this.exchanges = save.exchanges
    this.streak = save.streak
    this.maxStreak = Math.max(save.maxStreak, save.streak)
    this.elapsed = save.elapsed
    this.pendingEnd = save.pendingEnd
    this.won = false
    this.reason = ''
    this.lastEvent = null
    this._eventSeq = 0
    this._acted = save.phase !== PHASE.WINDUP
    this._roundEnded = save.phase === PHASE.RESOLVE
      && (save.playerTouches >= FENCE.TOUCHES_TO_WIN_ROUND || save.opponentTouches >= FENCE.TOUCHES_TO_WIN_ROUND)
    this.state = STATE.PAUSED
    if (typeof this.onState === 'function') this.onState(this.getSnapshot())
    return true
  }
}
