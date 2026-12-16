/**
 * 拼图（Jigsaw Puzzle）引擎 — 纯逻辑，无定时器，交换碎片与用时累计由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：size×size 网格中的图片碎片被打乱，玩家通过「点选两块交换」或「拖拽一块到另一块」还原原图；
 *       还原时按步数与用时结算得分，三档难度对应 3×3 / 4×4 / 5×5。
 *
 * 状态机：idle → playing ⇄ paused → over
 */

export const JP = Object.freeze({
  MAX_TICK_MS: 100,
  MIN_SCORE: 100,
  SAVE_KEY: 'game-jigsaw-puzzle-save-v1',
  BEST_KEY: 'game-jigsaw-puzzle-best-v1',
  STATS_KEY: 'game-jigsaw-puzzle-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', size: 3, base: 800, movePenalty: 12, timePenalty: 3 },
    normal: { label: '普通', size: 4, base: 1200, movePenalty: 12, timePenalty: 3 },
    hard: { label: '困难', size: 5, base: 1800, movePenalty: 12, timePenalty: 3 },
  },
  THEMES: ['sunset', 'forest', 'ocean'],
})

const isFiniteNum = (n) => typeof n === 'number' && Number.isFinite(n)

/** 当前碎片布局是否已还原（每个位置的碎片 id 等于其位置索引） */
export function isSolved(pieces) {
  if (!Array.isArray(pieces) || pieces.length === 0) return false
  for (let i = 0; i < pieces.length; i += 1) {
    if (pieces[i] !== i) return false
  }
  return true
}

/** 校验 pieces 是 0..n-1 的一个排列 */
function validPermutation(pieces, n) {
  if (!Array.isArray(pieces) || pieces.length !== n) return false
  const seen = new Set()
  for (const p of pieces) {
    if (!Number.isInteger(p) || p < 0 || p >= n || seen.has(p)) return false
    seen.add(p)
  }
  return true
}

export default class JigsawPuzzleEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = JP.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = JP.STATE.IDLE
    this._score = 0
    this._moves = 0
    this._elapsed = 0
    this._pieces = []
    this._selected = -1
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get score() { return this._score }
  get moves() { return this._moves }
  get elapsed() { return this._elapsed }
  get pieces() { return this._pieces }
  get selected() { return this._selected }
  get lastEvent() { return this._lastEvent }
  get size() { return this.conf.size }
  get conf() { return JP.DIFFICULTIES[this.difficulty] }

  // ---------- 生命周期 ----------
  start() {
    const n = this.conf.size * this.conf.size
    this._pieces = []
    for (let i = 0; i < n; i += 1) this._pieces.push(i)
    // Fisher–Yates 洗牌；任何排列都可通过两两交换还原，天然可解
    for (let i = n - 1; i > 0; i -= 1) {
      const j = Math.floor(this._rng() * (i + 1))
      const tmp = this._pieces[i]
      this._pieces[i] = this._pieces[j]
      this._pieces[j] = tmp
    }
    // 极小概率洗成已还原：强制交换前两块，保证开局非已解
    if (isSolved(this._pieces) && n >= 2) {
      const t = this._pieces[0]
      this._pieces[0] = this._pieces[1]
      this._pieces[1] = t
    }
    this._score = 0
    this._moves = 0
    this._elapsed = 0
    this._selected = -1
    this._lastEvent = null
    this._state = JP.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：仅推进用时 */
  tick(dtMs) {
    if (this._state !== JP.STATE.PLAYING) return
    const dt = isFiniteNum(dtMs) && dtMs > 0 ? Math.min(dtMs, JP.MAX_TICK_MS) : 0
    if (!dt) return
    this._elapsed += dt / 1000
    this._emit()
  }

  /** 点选：选中一块后再点另一块即交换；点同一块取消选中 */
  select(idx) {
    if (this._state !== JP.STATE.PLAYING) return false
    if (!Number.isInteger(idx) || idx < 0 || idx >= this._pieces.length) return false
    if (this._selected === -1) {
      this._selected = idx
      this._lastEvent = { type: 'select', idx }
    } else if (this._selected === idx) {
      this._selected = -1
      this._lastEvent = { type: 'deselect' }
    } else {
      const a = this._selected
      this._selected = -1
      return this._doSwap(a, idx)
    }
    this._emit()
    return true
  }

  /** 拖拽：把 a 位置的碎片与 b 位置交换 */
  swap(a, b) {
    if (this._state !== JP.STATE.PLAYING) return false
    if (!Number.isInteger(a) || !Number.isInteger(b)) return false
    if (a < 0 || b < 0 || a >= this._pieces.length || b >= this._pieces.length) return false
    if (a === b) {
      this._selected = -1
      this._lastEvent = { type: 'deselect' }
      this._emit()
      return true
    }
    this._selected = -1
    return this._doSwap(a, b)
  }

  pause() {
    if (this._state !== JP.STATE.PLAYING) return false
    this._state = JP.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== JP.STATE.PAUSED) return false
    this._state = JP.STATE.PLAYING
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
      pieces: [...this._pieces],
      moves: this._moves,
      elapsed: this._elapsed,
      selected: this._selected,
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，碎片布局、步数、用时与选中态还原 */
  restore(save) {
    if (!validateJigsawSave(save) || save.difficulty !== this.difficulty) return false
    this._pieces = [...save.pieces]
    this._moves = save.moves
    this._elapsed = save.elapsed
    this._selected = save.selected
    this._score = 0
    this._lastEvent = null
    this._state = JP.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _doSwap(a, b) {
    const tmp = this._pieces[a]
    this._pieces[a] = this._pieces[b]
    this._pieces[b] = tmp
    this._moves += 1
    if (isSolved(this._pieces)) {
      this._end('solved')
      return true
    }
    this._lastEvent = { type: 'swap', from: a, to: b, moves: this._moves }
    this._emit()
    return true
  }

  _computeScore() {
    const c = this.conf
    const penalty = this._moves * c.movePenalty + Math.floor(this._elapsed) * c.timePenalty
    return Math.max(JP.MIN_SCORE, Math.round(c.base - penalty))
  }

  _end(reason) {
    if (this._state === JP.STATE.OVER) return
    this._score = this._computeScore()
    this._state = JP.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        moves: this._moves,
        elapsed: this._elapsed,
        difficulty: this.difficulty,
        size: this.conf.size,
      })
    }
  }

  _emit() {
    if (!this.onState) return
    this.onState({
      state: this._state,
      difficulty: this.difficulty,
      size: this.conf.size,
      pieces: [...this._pieces],
      moves: this._moves,
      elapsed: this._elapsed,
      selected: this._selected,
      score: this._score,
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、排列合法性、步数/用时范围与选中态 */
export function validateJigsawSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1 || !JP.DIFFICULTIES[save.difficulty]) return false
  const n = JP.DIFFICULTIES[save.difficulty].size ** 2
  if (!validPermutation(save.pieces, n)) return false
  if (!Number.isInteger(save.moves) || save.moves < 0 || save.moves > 100000) return false
  if (!isFiniteNum(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!Number.isInteger(save.selected) || save.selected < -1 || save.selected >= n) return false
  if (!isFiniteNum(save.ts) || save.ts <= 0) return false
  // 已还原的局面不应出现在未完成存档里
  if (isSolved(save.pieces)) return false
  return true
}
