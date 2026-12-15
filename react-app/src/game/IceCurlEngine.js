/**
 * 冰壶（Ice Curl）引擎 — 纯逻辑，无定时器，惯性滑行 / 壶石碰撞 / 多回合计分由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：从底部发射点瞄准上方营垒，拖动距离决定力度；壶石受摩擦减速并产生轻微随机弧线。
 *       同一回合内壶石可相互碰撞，全部投完且停稳后按圆心距统一计分，多回合累计总分。
 *
 * 状态机：idle → playing ⇄ paused → over；playing 内阶段：aim → sliding → aim / roundEnd。
 */

export const IC = Object.freeze({
  W: 360,
  H: 480,
  HOUSE_X: 180,
  HOUSE_Y: 110,
  ORIGIN_X: 180,
  ORIGIN_Y: 420,
  STONE_R: 10,
  MIN_SPEED: 5,
  MAX_TICK_MS: 100,
  PHYSICS_STEP: 1 / 120,
  WALL_RESTITUTION: 0.72,
  COLLISION_RESTITUTION: 0.88,
  MAX_DRAG: 300,
  MIN_THROW_DIST: 35,
  AIM_PAD_X: 24,
  AIM_MIN_Y: 55,
  ROUND_DELAY: 1.6,
  SAVE_KEY: 'game-ice-curl-save-v1',
  BEST_KEY: 'game-ice-curl-best-v1',
  STATS_KEY: 'game-ice-curl-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  PHASE: { AIM: 'aim', SLIDING: 'sliding', ROUND_END: 'roundEnd' },
  DIFFICULTIES: {
    easy: { label: '简单', ends: 3, stones: 4, friction: 100, curl: 0 },
    normal: { label: '普通', ends: 4, stones: 3, friction: 90, curl: 8 },
    hard: { label: '困难', ends: 5, stones: 3, friction: 78, curl: 16 },
  },
  RINGS: [
    { radius: 10, points: 5 },
    { radius: 26, points: 4 },
    { radius: 48, points: 3 },
    { radius: 70, points: 2 },
    { radius: 95, points: 1 },
  ],
})

const clamp = (v, min, max) => Math.min(Math.max(v, min), max)
const copyStone = (s) => ({ id: s.id, x: s.x, y: s.y, vx: s.vx, vy: s.vy, curl: s.curl })

/** 圆心距对应的环值，超出最外层计分区为 0 分 */
export function houseScore(distance) {
  if (!Number.isFinite(distance) || distance < 0) return 0
  for (const ring of IC.RINGS) {
    if (distance <= ring.radius) return ring.points
  }
  return 0
}

/** 瞄准点到发射点的距离映射为 0~1 力度 */
export function aimPower(aim) {
  if (!aim || !Number.isFinite(aim.x) || !Number.isFinite(aim.y)) return 0
  return clamp(Math.hypot(aim.x - IC.ORIGIN_X, aim.y - IC.ORIGIN_Y) / IC.MAX_DRAG, 0, 1)
}

function validAim(aim) {
  if (!aim || typeof aim !== 'object') return false
  if (!Number.isFinite(aim.x) || aim.x < IC.AIM_PAD_X - 0.001 || aim.x > IC.W - IC.AIM_PAD_X + 0.001) return false
  if (!Number.isFinite(aim.y) || aim.y < IC.AIM_MIN_Y - 0.001 || aim.y > IC.ORIGIN_Y - IC.MIN_THROW_DIST + 0.001) return false
  return true
}

function validStone(s) {
  if (!s || typeof s !== 'object') return false
  if (!Number.isInteger(s.id) || s.id < 1) return false
  if (!Number.isFinite(s.x) || s.x < -30 || s.x > IC.W + 30) return false
  if (!Number.isFinite(s.y) || s.y < -40 || s.y > IC.H + 40) return false
  if (!Number.isFinite(s.vx) || Math.abs(s.vx) > 400) return false
  if (!Number.isFinite(s.vy) || Math.abs(s.vy) > 400) return false
  if (!Number.isFinite(s.curl) || Math.abs(s.curl) > 30) return false
  return true
}

export default class IceCurlEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = IC.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = IC.STATE.IDLE
    this._phase = IC.PHASE.AIM
    this._score = 0
    this._round = 1
    this._throwsInRound = 0
    this._totalThrows = 0
    this._centers = 0
    this._roundScores = []
    this._elapsed = 0
    this._roundDelay = 0
    this._aim = { x: IC.HOUSE_X, y: IC.HOUSE_Y }
    this._stones = []
    this._nextId = 1
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get phase() { return this._phase }
  get score() { return this._score }
  get round() { return this._round }
  get throwsInRound() { return this._throwsInRound }
  get totalThrows() { return this._totalThrows }
  get centers() { return this._centers }
  get roundScores() { return this._roundScores }
  get elapsed() { return this._elapsed }
  get roundDelay() { return this._roundDelay }
  get aim() { return this._aim }
  get stones() { return this._stones }
  get nextId() { return this._nextId }
  get lastEvent() { return this._lastEvent }
  get power() { return aimPower(this._aim) }
  get canThrow() { return this._state === IC.STATE.PLAYING && this._phase === IC.PHASE.AIM }
  get conf() { return IC.DIFFICULTIES[this.difficulty] }

  // ---------- 生命周期 ----------
  start() {
    this._phase = IC.PHASE.AIM
    this._score = 0
    this._round = 1
    this._throwsInRound = 0
    this._totalThrows = 0
    this._centers = 0
    this._roundScores = []
    this._elapsed = 0
    this._roundDelay = 0
    this._aim = { x: IC.HOUSE_X, y: IC.HOUSE_Y }
    this._stones = []
    this._nextId = 1
    this._lastEvent = null
    this._state = IC.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：内部细分子步，避免高速壶石穿过彼此 */
  tick(dtMs) {
    if (this._state !== IC.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, IC.MAX_TICK_MS) : 0
    if (!dt) return
    const sec = dt / 1000
    this._elapsed += sec

    if (this._phase === IC.PHASE.SLIDING) {
      let left = sec
      while (left > 1e-9) {
        const step = Math.min(IC.PHYSICS_STEP, left)
        this._step(step)
        left -= step
      }
      if (this._stones.every((s) => s.vx === 0 && s.vy === 0)) this._settleThrow()
    } else if (this._phase === IC.PHASE.ROUND_END) {
      this._roundDelay = Math.max(0, this._roundDelay - sec)
      if (this._roundDelay <= 0) {
        this._round += 1
        this._throwsInRound = 0
        this._stones = []
        this._phase = IC.PHASE.AIM
        this._aim = { x: IC.HOUSE_X, y: IC.HOUSE_Y }
        this._lastEvent = { type: 'newRound', round: this._round }
      }
    }

    if (this._state === IC.STATE.PLAYING) this._emit()
  }

  /** 设置瞄准点：仅在可投壶阶段生效 */
  setAim(x, y) {
    if (!this.canThrow || !Number.isFinite(x) || !Number.isFinite(y)) return false
    this._aim = {
      x: clamp(x, IC.AIM_PAD_X, IC.W - IC.AIM_PAD_X),
      y: clamp(y, IC.AIM_MIN_Y, IC.ORIGIN_Y - IC.MIN_THROW_DIST),
    }
    return true
  }

  /** 投壶：方向由瞄准点决定，距离决定初速度，并按难度加入随机弧线 */
  throwStone(aimX, aimY) {
    if (!this.canThrow) return false
    if (Number.isFinite(aimX) && Number.isFinite(aimY)) this.setAim(aimX, aimY)
    const dx = this._aim.x - IC.ORIGIN_X
    const dy = this._aim.y - IC.ORIGIN_Y
    const len = Math.hypot(dx, dy)
    if (len < IC.MIN_THROW_DIST || dy >= 0) return false
    const power = this.power
    const speed = 20 + 216 * power
    const curl = (this._rng() * 2 - 1) * this.conf.curl
    this._stones.push({
      id: this._nextId,
      x: IC.ORIGIN_X,
      y: IC.ORIGIN_Y,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed,
      curl,
    })
    this._nextId += 1
    this._throwsInRound += 1
    this._totalThrows += 1
    this._phase = IC.PHASE.SLIDING
    this._lastEvent = { type: 'throw', power, curl }
    this._emit()
    return true
  }

  pause() {
    if (this._state !== IC.STATE.PLAYING) return false
    this._state = IC.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== IC.STATE.PAUSED) return false
    this._state = IC.STATE.PLAYING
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
      round: this._round,
      throwsInRound: this._throwsInRound,
      totalThrows: this._totalThrows,
      centers: this._centers,
      roundScores: [...this._roundScores],
      elapsed: this._elapsed,
      phase: this._phase,
      roundDelay: this._roundDelay,
      aim: { ...this._aim },
      stones: this._stones.map(copyStone),
      nextId: this._nextId,
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，回合、壶石位置与速度完整还原 */
  restore(save) {
    if (!validateIceCurlSave(save) || save.difficulty !== this.difficulty) return false
    this._score = save.score
    this._round = save.round
    this._throwsInRound = save.throwsInRound
    this._totalThrows = save.totalThrows
    this._centers = save.centers
    this._roundScores = [...save.roundScores]
    this._elapsed = save.elapsed
    this._phase = save.phase
    this._roundDelay = save.roundDelay
    this._aim = { ...save.aim }
    this._stones = save.stones.map(copyStone)
    this._nextId = save.nextId
    this._lastEvent = null
    this._state = IC.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _step(sec) {
    for (const s of this._stones) {
      if (s.vx === 0 && s.vy === 0) continue
      s.vx += s.curl * sec
      s.x += s.vx * sec
      s.y += s.vy * sec
      const speed = Math.hypot(s.vx, s.vy)
      const nextSpeed = Math.max(0, speed - this.conf.friction * sec)
      if (nextSpeed < IC.MIN_SPEED) {
        s.vx = 0
        s.vy = 0
      } else {
        const ratio = nextSpeed / speed
        s.vx *= ratio
        s.vy *= ratio
      }

      if (s.x < IC.STONE_R) {
        s.x = IC.STONE_R
        s.vx = Math.abs(s.vx) * IC.WALL_RESTITUTION
      } else if (s.x > IC.W - IC.STONE_R) {
        s.x = IC.W - IC.STONE_R
        s.vx = -Math.abs(s.vx) * IC.WALL_RESTITUTION
      }
    }

    this._stones = this._stones.filter((s) => s.y >= 24 && s.y <= IC.H + 24)
    const diameter = IC.STONE_R * 2
    for (let i = 0; i < this._stones.length; i += 1) {
      for (let j = i + 1; j < this._stones.length; j += 1) {
        const a = this._stones[i]
        const b = this._stones[j]
        let dx = b.x - a.x
        let dy = b.y - a.y
        let dist = Math.hypot(dx, dy)
        if (dist >= diameter) continue
        if (dist < 1e-8) {
          dx = 1
          dy = 0
          dist = 1
        }
        const nx = dx / dist
        const ny = dy / dist
        const overlap = diameter - dist
        a.x -= nx * overlap * 0.5
        a.y -= ny * overlap * 0.5
        b.x += nx * overlap * 0.5
        b.y += ny * overlap * 0.5

        const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
        if (relative >= 0) continue
        const impulse = (-(1 + IC.COLLISION_RESTITUTION) * relative) / 2
        a.vx -= impulse * nx
        a.vy -= impulse * ny
        b.vx += impulse * nx
        b.vy += impulse * ny
      }
    }
  }

  _settleThrow() {
    const last = this._stones.find((s) => s.id === this._nextId - 1)
    const distance = last ? Math.hypot(last.x - IC.HOUSE_X, last.y - IC.HOUSE_Y) : Infinity
    if (this._throwsInRound >= this.conf.stones) {
      let points = 0
      let centers = 0
      for (const stone of this._stones) {
        const d = Math.hypot(stone.x - IC.HOUSE_X, stone.y - IC.HOUSE_Y)
        points += houseScore(d)
        if (d <= IC.RINGS[0].radius) centers += 1
      }
      this._score += points
      this._centers += centers
      this._roundScores.push(points)
      this._lastEvent = { type: 'round', round: this._round, points, centers }
      if (this._round >= this.conf.ends) {
        this._end('completed')
        return
      }
      this._phase = IC.PHASE.ROUND_END
      this._roundDelay = IC.ROUND_DELAY
      return
    }
    this._phase = IC.PHASE.AIM
    this._lastEvent = {
      type: 'ready',
      distance: Number.isFinite(distance) ? distance : null,
      ringPoints: houseScore(distance),
    }
  }

  _end(reason) {
    if (this._state === IC.STATE.OVER) return
    this._state = IC.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        throws: this._totalThrows,
        centers: this._centers,
        rounds: this.conf.ends,
        roundScores: [...this._roundScores],
        bestRound: Math.max(0, ...this._roundScores),
        elapsed: this._elapsed,
        difficulty: this.difficulty,
      })
    }
  }

  _emit() {
    if (!this.onState) return
    this.onState({
      state: this._state,
      phase: this._phase,
      difficulty: this.difficulty,
      score: this._score,
      round: this._round,
      throwsInRound: this._throwsInRound,
      totalThrows: this._totalThrows,
      centers: this._centers,
      roundScores: [...this._roundScores],
      remainingStones: Math.max(0, this.conf.stones - this._throwsInRound),
      elapsed: this._elapsed,
      roundDelay: this._roundDelay,
      aim: { ...this._aim },
      power: this.power,
      canThrow: this.canThrow,
      stones: this._stones.map(copyStone),
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、回合计数关系、得分汇总、瞄准点与壶石几何 */
export function validateIceCurlSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1 || !IC.DIFFICULTIES[save.difficulty]) return false
  const conf = IC.DIFFICULTIES[save.difficulty]
  const maxRoundScore = conf.stones * 5
  const maxScore = conf.ends * maxRoundScore
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > maxScore) return false
  if (!Number.isInteger(save.round) || save.round < 1 || save.round > conf.ends) return false
  if (!Number.isInteger(save.throwsInRound) || save.throwsInRound < 0 || save.throwsInRound > conf.stones) return false
  if (!Number.isInteger(save.totalThrows) || save.totalThrows !== (save.round - 1) * conf.stones + save.throwsInRound) return false
  if (!Number.isInteger(save.centers) || save.centers < 0 || save.centers > save.totalThrows) return false
  if (!Number.isInteger(save.nextId) || save.nextId !== save.totalThrows + 1) return false
  if (!Number.isFinite(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!Object.values(IC.PHASE).includes(save.phase)) return false
  if (!Array.isArray(save.roundScores)) return false
  const expectedRounds = save.phase === IC.PHASE.ROUND_END ? save.round : save.round - 1
  if (save.roundScores.length !== expectedRounds) return false
  if (!save.roundScores.every((n) => Number.isInteger(n) && n >= 0 && n <= maxRoundScore)) return false
  if (save.roundScores.reduce((sum, n) => sum + n, 0) !== save.score) return false
  if (!Number.isFinite(save.roundDelay) || save.roundDelay < 0 || save.roundDelay > IC.ROUND_DELAY + 0.001) return false
  if (save.phase === IC.PHASE.ROUND_END && save.throwsInRound !== conf.stones) return false
  if (save.phase !== IC.PHASE.ROUND_END && save.roundDelay !== 0) return false
  if (save.phase === IC.PHASE.AIM && save.throwsInRound >= conf.stones) return false
  if (save.phase === IC.PHASE.SLIDING && save.throwsInRound < 1) return false
  if (!validAim(save.aim)) return false
  if (!Array.isArray(save.stones) || save.stones.length > save.throwsInRound) return false
  if (!save.stones.every(validStone)) return false
  const ids = new Set(save.stones.map((s) => s.id))
  if (ids.size !== save.stones.length || save.stones.some((s) => s.id >= save.nextId)) return false
  if (save.phase === IC.PHASE.AIM && save.stones.some((s) => s.vx !== 0 || s.vy !== 0)) return false
  if (save.phase === IC.PHASE.SLIDING && save.stones.length === 0) return false
  if (!Number.isFinite(save.ts) || save.ts <= 0) return false
  return true
}
