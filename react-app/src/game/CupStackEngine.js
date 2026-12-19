/**
 * 叠杯子（Cup Stack）引擎 — 纯逻辑，无定时器；节奏指针往返、目标区判定与叠层计分由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：指针在节奏条上来回扫动，在指针进入随机目标区的瞬间「叠杯」。每命中一杯连击 +1、得分递增；
 *       每叠满 10 杯完成一层金字塔（4-3-2-1），层奖励 + 时间 + 指针加速；失误扣时并清零连击。
 *
 * 状态机：idle → playing ⇄ paused → over。
 */

export const CUP = Object.freeze({
  W: 360,
  H: 480,
  PYRAMID: [4, 3, 2, 1],
  LAYER_CUPS: 10,
  MAX_TICK_MS: 100,
  MAX_COMBO: 9,
  BASE_POINTS: 100,
  COMBO_STEP: 20,
  PERFECT_BONUS: 60,
  PERFECT_RATIO: 0.35,
  LAYER_BONUS: 200,
  LAYER_TIME_BONUS: 5,
  MISS_PENALTY: 1.5,
  COOLDOWN: 0.35,
  SPEED_STEP: 1.08,
  MAX_SPEED_MUL: 2.2,
  ZONE_MIN_GAP: 0.08,
  ZONE_PAD: 0.06,
  SAVE_KEY: 'game-cup-stack-save-v1',
  BEST_KEY: 'game-cup-stack-best-v1',
  STATS_KEY: 'game-cup-stack-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', timeLimit: 70, speed: 0.55, zoneHalf: 0.14 },
    normal: { label: '普通', timeLimit: 60, speed: 0.72, zoneHalf: 0.11 },
    hard: { label: '困难', timeLimit: 50, speed: 0.9, zoneHalf: 0.085 },
  },
})

const isFiniteNum = (n) => typeof n === 'number' && Number.isFinite(n)

/** 当前层需要叠的杯子序号对应的行（0 为最底层行） */
export function pyramidRow(cups) {
  let acc = 0
  for (let i = 0; i < CUP.PYRAMID.length; i += 1) {
    acc += CUP.PYRAMID[i]
    if (cups < acc) return i
  }
  return CUP.PYRAMID.length - 1
}

export default class CupStackEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = CUP.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = CUP.STATE.IDLE
    this._score = 0
    this._combo = 0
    this._maxCombo = 0
    this._cups = 0
    this._layers = 0
    this._perfects = 0
    this._misses = 0
    this._timeLeft = this.conf.timeLimit
    this._elapsed = 0
    this._cursor = 0
    this._dir = 1
    this._zoneCenter = 0.5
    this._speedMul = 1
    this._cooldown = 0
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
  get cups() { return this._cups }
  get layers() { return this._layers }
  get perfects() { return this._perfects }
  get misses() { return this._misses }
  get timeLeft() { return this._timeLeft }
  get elapsed() { return this._elapsed }
  get cursor() { return this._cursor }
  get dir() { return this._dir }
  get zoneCenter() { return this._zoneCenter }
  get zoneHalf() { return this.conf.zoneHalf }
  get speedMul() { return this._speedMul }
  get cooldown() { return this._cooldown }
  get speed() { return this.conf.speed * this._speedMul }
  get lastEvent() { return this._lastEvent }
  get conf() { return CUP.DIFFICULTIES[this.difficulty] }
  get canTap() { return this._state === CUP.STATE.PLAYING && this._cooldown <= 0 }

  // ---------- 生命周期 ----------
  start() {
    this._score = 0
    this._combo = 0
    this._maxCombo = 0
    this._cups = 0
    this._layers = 0
    this._perfects = 0
    this._misses = 0
    this._timeLeft = this.conf.timeLimit
    this._elapsed = 0
    this._cursor = 0
    this._dir = 1
    this._speedMul = 1
    this._cooldown = 0
    this._lastEvent = null
    this._rollZone()
    this._state = CUP.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：推进指针往返、冷却与剩余时间 */
  tick(dtMs) {
    if (this._state !== CUP.STATE.PLAYING) return
    const dt = isFiniteNum(dtMs) && dtMs > 0 ? Math.min(dtMs, CUP.MAX_TICK_MS) : 0
    if (!dt) return
    const sec = dt / 1000
    this._elapsed += sec
    this._timeLeft = Math.max(0, this._timeLeft - sec)
    if (this._cooldown > 0) this._cooldown = Math.max(0, this._cooldown - sec)
    this._advanceCursor(sec)
    if (this._timeLeft <= 0) {
      this._end('timeup')
      return
    }
    this._emit()
  }

  /** 叠杯：冷却中直接忽略；落在目标区内命中，否则失误 */
  tap() {
    if (this._state !== CUP.STATE.PLAYING) return false
    if (this._cooldown > 0) return false
    this._cooldown = CUP.COOLDOWN
    const delta = Math.abs(this._cursor - this._zoneCenter)
    if (delta <= this.zoneHalf) this._hit(delta)
    else this._miss()
    if (this._state === CUP.STATE.PLAYING) this._emit()
    return true
  }

  pause() {
    if (this._state !== CUP.STATE.PLAYING) return false
    this._state = CUP.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== CUP.STATE.PAUSED) return false
    this._state = CUP.STATE.PLAYING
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
      combo: this._combo,
      maxCombo: this._maxCombo,
      cups: this._cups,
      layers: this._layers,
      perfects: this._perfects,
      misses: this._misses,
      timeLeft: this._timeLeft,
      elapsed: this._elapsed,
      cursor: this._cursor,
      dir: this._dir,
      zoneCenter: this._zoneCenter,
      speedMul: this._speedMul,
      cooldown: this._cooldown,
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，指针、目标区、连击与计时完整还原 */
  restore(save) {
    if (!validateCupStackSave(save) || save.difficulty !== this.difficulty) return false
    this._score = save.score
    this._combo = save.combo
    this._maxCombo = save.maxCombo
    this._cups = save.cups
    this._layers = save.layers
    this._perfects = save.perfects
    this._misses = save.misses
    this._timeLeft = save.timeLeft
    this._elapsed = save.elapsed
    this._cursor = save.cursor
    this._dir = save.dir
    this._zoneCenter = save.zoneCenter
    this._speedMul = save.speedMul
    this._cooldown = save.cooldown
    this._lastEvent = null
    this._state = CUP.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _advanceCursor(sec) {
    this._cursor += this._dir * this.speed * sec
    while (this._cursor > 1) {
      this._cursor = 2 - this._cursor
      this._dir = -1
    }
    while (this._cursor < 0) {
      this._cursor = -this._cursor
      this._dir = 1
    }
  }

  _rollZone() {
    const half = this.zoneHalf
    const min = half + CUP.ZONE_PAD
    const max = 1 - half - CUP.ZONE_PAD
    for (let i = 0; i < 8; i += 1) {
      const c = min + this._rng() * (max - min)
      if (Math.abs(c - this._cursor) >= CUP.ZONE_MIN_GAP) {
        this._zoneCenter = c
        return
      }
    }
    this._zoneCenter = this._cursor > 0.5 ? min : max
  }

  _hit(delta) {
    this._combo = Math.min(CUP.MAX_COMBO, this._combo + 1)
    this._maxCombo = Math.max(this._maxCombo, this._combo)
    this._cups += 1
    const perfect = delta <= this.zoneHalf * CUP.PERFECT_RATIO
    let points = CUP.BASE_POINTS + CUP.COMBO_STEP * (this._combo - 1)
    if (perfect) {
      points += CUP.PERFECT_BONUS
      this._perfects += 1
    }
    this._score += points
    this._lastEvent = { type: 'hit', perfect, combo: this._combo, points, cups: this._cups }
    if (this._cups >= CUP.LAYER_CUPS) this._completeLayer()
    else this._rollZone()
  }

  _completeLayer() {
    this._layers += 1
    this._cups = 0
    this._score += CUP.LAYER_BONUS
    this._timeLeft = Math.min(this.conf.timeLimit, this._timeLeft + CUP.LAYER_TIME_BONUS)
    this._speedMul = Math.min(CUP.MAX_SPEED_MUL, this._speedMul * CUP.SPEED_STEP)
    this._lastEvent = { type: 'layer', layers: this._layers, bonus: CUP.LAYER_BONUS }
    this._rollZone()
  }

  _miss() {
    this._combo = 0
    this._misses += 1
    this._timeLeft = Math.max(0, this._timeLeft - CUP.MISS_PENALTY)
    this._lastEvent = { type: 'miss', misses: this._misses, penalty: CUP.MISS_PENALTY }
    if (this._timeLeft <= 0) this._end('timeup')
  }

  _end(reason) {
    if (this._state === CUP.STATE.OVER) return
    this._state = CUP.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        layers: this._layers,
        cups: this._cups,
        perfects: this._perfects,
        misses: this._misses,
        maxCombo: this._maxCombo,
        elapsed: this._elapsed,
        timeLeft: this._timeLeft,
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
      cups: this._cups,
      layers: this._layers,
      perfects: this._perfects,
      misses: this._misses,
      timeLeft: this._timeLeft,
      elapsed: this._elapsed,
      cursor: this._cursor,
      dir: this._dir,
      zoneCenter: this._zoneCenter,
      zoneHalf: this.zoneHalf,
      speedMul: this._speedMul,
      cooldown: this._cooldown,
      canTap: this.canTap,
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、计数上下界、指针与目标区范围 */
export function validateCupStackSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1 || !CUP.DIFFICULTIES[save.difficulty]) return false
  const conf = CUP.DIFFICULTIES[save.difficulty]
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 2000000) return false
  if (!Number.isInteger(save.combo) || save.combo < 0 || save.combo > CUP.MAX_COMBO) return false
  if (!Number.isInteger(save.maxCombo) || save.maxCombo < save.combo || save.maxCombo > CUP.MAX_COMBO) return false
  if (!Number.isInteger(save.cups) || save.cups < 0 || save.cups >= CUP.LAYER_CUPS) return false
  if (!Number.isInteger(save.layers) || save.layers < 0 || save.layers > 10000) return false
  if (!Number.isInteger(save.perfects) || save.perfects < 0 || save.perfects > 100000) return false
  if (!Number.isInteger(save.misses) || save.misses < 0 || save.misses > 100000) return false
  if (!isFiniteNum(save.timeLeft) || save.timeLeft < 0 || save.timeLeft > conf.timeLimit + 0.001) return false
  if (!isFiniteNum(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!isFiniteNum(save.cursor) || save.cursor < 0 || save.cursor > 1) return false
  if (save.dir !== 1 && save.dir !== -1) return false
  if (!isFiniteNum(save.zoneCenter) || save.zoneCenter < 0 || save.zoneCenter > 1) return false
  if (!isFiniteNum(save.speedMul) || save.speedMul < 1 || save.speedMul > CUP.MAX_SPEED_MUL + 0.001) return false
  if (!isFiniteNum(save.cooldown) || save.cooldown < 0 || save.cooldown > CUP.COOLDOWN + 0.001) return false
  if (!isFiniteNum(save.ts) || save.ts <= 0) return false
  return true
}
