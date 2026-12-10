/**
 * 节奏大师（Rhythm Tap）引擎 — 纯逻辑，无定时器，曲谱按难度确定性生成，音符位置由 elapsed 与 hitTime 计算。
 * 页面 rAF 调 tick(dt) 推进时间与自动 Miss，键盘 / 触控调 tap(lane) 做判定。
 *
 * 玩法：4 轨音符下落，在判定线附近按下对应轨道键，按时间差分档 Perfect / Good / Miss，
 *       连击与准确率驱动结算。曲终即结束。
 *
 * 状态机：idle → playing ⇄ paused → over
 */

export const RT = Object.freeze({
  W: 360,
  H: 480,
  LANES: 4,
  LANE_W: 90,
  JUDGE_Y: 380,
  LEAD_IN: 1.2,             // 首音前奏（秒）
  OUTRO: 1.5,               // 曲终缓冲（秒）
  MAX_TICK_MS: 100,
  SCORE_PERFECT: 300,
  SCORE_GOOD: 150,
  SAVE_KEY: 'game-rhythm-tap-save-v1',
  BEST_KEY: 'game-rhythm-tap-best-v1',
  STATS_KEY: 'game-rhythm-tap-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', bpm: 90, beats: 180, speed: 280, perfectMs: 18, goodMs: 45 },
    normal: { label: '普通', bpm: 110, beats: 220, speed: 340, perfectMs: 15, goodMs: 38 },
    hard: { label: '困难', bpm: 130, beats: 260, speed: 400, perfectMs: 12, goodMs: 32 },
  },
})

// 16 拍固定轨道循环，保证曲谱确定性
const LANE_PATTERN = [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 1, 0, 2, 3, 1, 2]

/** 按难度生成曲谱：每拍一个音符，hitTime 严格递增 */
export function buildChart(difficulty) {
  const conf = RT.DIFFICULTIES[difficulty] || RT.DIFFICULTIES.normal
  const beat = 60 / conf.bpm
  const notes = []
  for (let i = 0; i < conf.beats; i += 1) {
    notes.push({
      id: i + 1,
      lane: LANE_PATTERN[i % LANE_PATTERN.length],
      hitTime: RT.LEAD_IN + i * beat,
    })
  }
  return notes
}

/** 音符在 t 时刻的屏幕 y（判定线处为 JUDGE_Y） */
export function yFor(note, elapsed, speed) {
  return RT.JUDGE_Y + (elapsed - note.hitTime) * speed
}

export default class RhythmTapEngine {
  constructor({ difficulty = 'normal', onState, onGameOver, onPause } = {}) {
    this.difficulty = RT.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._state = RT.STATE.IDLE
    this._elapsed = 0
    this._score = 0
    this._combo = 0
    this._maxCombo = 0
    this._perfect = 0
    this._good = 0
    this._miss = 0
    this._tapMiss = 0
    this._notes = []
    this._total = 0
    this._lastTime = 0
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get elapsed() { return this._elapsed }
  get score() { return this._score }
  get combo() { return this._combo }
  get maxCombo() { return this._maxCombo }
  get perfect() { return this._perfect }
  get good() { return this._good }
  get miss() { return this._miss }
  get tapMiss() { return this._tapMiss }
  get notes() { return this._notes }
  get total() { return this._total }
  get lastEvent() { return this._lastEvent }
  get conf() { return RT.DIFFICULTIES[this.difficulty] }

  /** 准确率：Perfect 100 分、Good 60 分，按已判定数加权；无判定时为 100 */
  get accuracy() {
    const judged = this._perfect + this._good + this._miss
    if (judged <= 0) return 100
    return Math.round((this._perfect * 100 + this._good * 60) / judged)
  }

  /** 已判定音符数（含 Miss），用于进度显示 */
  get judged() { return this._perfect + this._good + this._miss }

  // ---------- 生命周期 ----------
  start() {
    this._elapsed = 0
    this._score = 0
    this._combo = 0
    this._maxCombo = 0
    this._perfect = 0
    this._good = 0
    this._miss = 0
    this._tapMiss = 0
    this._notes = buildChart(this.difficulty)
    this._total = this._notes.length
    this._lastTime = this._notes.length ? this._notes[this._notes.length - 1].hitTime : 0
    this._lastEvent = null
    this._state = RT.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：推进时间、自动 Miss、曲终判定 */
  tick(dtMs) {
    if (this._state !== RT.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, RT.MAX_TICK_MS) : 0
    if (!dt) return
    this._elapsed += dt / 1000
    const goodSec = this.conf.goodMs / 1000

    const kept = []
    for (const n of this._notes) {
      if (this._elapsed - n.hitTime > goodSec) {
        this._miss += 1
        this._combo = 0
        this._lastEvent = { type: 'miss', lane: n.lane, id: n.id }
      } else {
        kept.push(n)
      }
    }
    this._notes = kept

    if (this._elapsed > this._lastTime + RT.OUTRO) {
      this._end('finish')
      return
    }
    this._emit()
  }

  /** 轨道判定：取该轨时间差最小的音符，按窗口给出 Perfect / Good / Miss */
  tap(lane) {
    if (this._state !== RT.STATE.PLAYING) return null
    const laneIdx = Math.floor(Number(lane))
    if (!Number.isInteger(laneIdx) || laneIdx < 0 || laneIdx >= RT.LANES) return null
    const goodSec = this.conf.goodMs / 1000
    const perfectSec = this.conf.perfectMs / 1000

    let bestIdx = -1
    let bestAbs = Infinity
    let bestDelta = 0
    for (let i = 0; i < this._notes.length; i += 1) {
      const n = this._notes[i]
      if (n.lane !== laneIdx) continue
      const delta = this._elapsed - n.hitTime
      const abs = Math.abs(delta)
      if (abs < bestAbs) {
        bestAbs = abs
        bestIdx = i
        bestDelta = delta
      }
    }

    if (bestIdx < 0) {
      this._tapMiss += 1
      this._combo = 0
      this._lastEvent = { type: 'tap-miss', lane: laneIdx }
      this._emit()
      return { result: 'empty', points: 0 }
    }
    if (bestDelta < -goodSec) {
      this._tapMiss += 1
      this._combo = 0
      this._lastEvent = { type: 'tap-miss', lane: laneIdx }
      this._emit()
      return { result: 'early', points: 0 }
    }
    if (bestDelta > goodSec) {
      this._notes.splice(bestIdx, 1)
      this._miss += 1
      this._combo = 0
      this._lastEvent = { type: 'miss', lane: laneIdx }
      this._emit()
      return { result: 'miss', points: 0 }
    }

    this._notes.splice(bestIdx, 1)
    if (bestAbs <= perfectSec) {
      this._perfect += 1
      this._score = Math.min(999999, this._score + RT.SCORE_PERFECT)
      this._lastEvent = { type: 'judge', result: 'perfect', lane: laneIdx }
    } else {
      this._good += 1
      this._score = Math.min(999999, this._score + RT.SCORE_GOOD)
      this._lastEvent = { type: 'judge', result: 'good', lane: laneIdx }
    }
    this._combo += 1
    if (this._combo > this._maxCombo) this._maxCombo = this._combo
    this._emit()
    return {
      result: bestAbs <= perfectSec ? 'perfect' : 'good',
      points: bestAbs <= perfectSec ? RT.SCORE_PERFECT : RT.SCORE_GOOD,
    }
  }

  pause() {
    if (this._state !== RT.STATE.PLAYING) return false
    this._state = RT.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== RT.STATE.PAUSED) return false
    this._state = RT.STATE.PLAYING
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
      elapsed: this._elapsed,
      score: this._score,
      combo: this._combo,
      maxCombo: this._maxCombo,
      perfect: this._perfect,
      good: this._good,
      miss: this._miss,
      tapMiss: this._tapMiss,
      ts: Date.now(),
    }
  }

  /** 恢复存档：重建曲谱并过滤已越过判定窗口的音符，回到暂停态 */
  restore(save) {
    if (!validateRhythmSave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this._elapsed = save.elapsed
    this._score = save.score
    this._combo = save.combo
    this._maxCombo = Math.max(save.maxCombo, save.combo)
    this._perfect = save.perfect
    this._good = save.good
    this._miss = save.miss
    this._tapMiss = save.tapMiss
    const chart = buildChart(this.difficulty)
    const goodSec = this.conf.goodMs / 1000
    this._notes = chart.filter((n) => this._elapsed - n.hitTime <= goodSec)
    this._total = chart.length
    this._lastTime = chart.length ? chart[chart.length - 1].hitTime : 0
    this._lastEvent = null
    this._state = RT.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _end(reason) {
    if (this._state === RT.STATE.OVER) return
    this._state = RT.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        accuracy: this.accuracy,
        perfect: this._perfect,
        good: this._good,
        miss: this._miss,
        maxCombo: this._maxCombo,
        elapsed: this._elapsed,
        total: this._total,
        difficulty: this.difficulty,
      })
    }
  }

  _emit() {
    if (!this.onState) return
    this.onState({
      state: this._state,
      difficulty: this.difficulty,
      elapsed: this._elapsed,
      score: this._score,
      combo: this._combo,
      maxCombo: this._maxCombo,
      perfect: this._perfect,
      good: this._good,
      miss: this._miss,
      accuracy: this.accuracy,
      judged: this.judged,
      total: this._total,
      notes: this._notes.map((n) => ({ id: n.id, lane: n.lane, hitTime: n.hitTime })),
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、计数关系与时长 */
export function validateRhythmSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  const conf = RT.DIFFICULTIES[save.difficulty]
  if (!conf) return false
  if (!Number.isFinite(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 999999) return false
  if (!Number.isInteger(save.combo) || save.combo < 0) return false
  if (!Number.isInteger(save.maxCombo) || save.maxCombo < save.combo) return false
  if (!Number.isInteger(save.perfect) || save.perfect < 0) return false
  if (!Number.isInteger(save.good) || save.good < 0) return false
  if (!Number.isInteger(save.miss) || save.miss < 0) return false
  if (!Number.isInteger(save.tapMiss) || save.tapMiss < 0) return false
  const judged = save.perfect + save.good + save.miss
  if (judged > conf.beats) return false
  const maxScore = save.perfect * RT.SCORE_PERFECT + save.good * RT.SCORE_GOOD
  if (save.score > maxScore) return false
  return true
}
