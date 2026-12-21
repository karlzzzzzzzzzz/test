/**
 * 攀岩（Rock Climbing）引擎 — 纯逻辑，无定时器；岩壁生成、落点判定、撤销与限时结算由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：岩壁为「行 × 列」网格，每行只有少数稳固抓手。玩家在下一行的 ±1 列范围内向上换手，
 *       踩到松动石块或空缺会滑坠掉命并扣时；限时内登顶或按最高高度结算，另有有限次数「撤销上一步」。
 *
 * 状态机：idle → playing ⇄ paused → over。
 */

export const RC = Object.freeze({
  COLS: 5,
  MAX_TICK_MS: 100,
  BASE_POINTS: 100,
  WIN_BONUS: 500,
  TIME_POINTS: 10,
  PENALTY_TIME: 2,
  MAX_HISTORY: 64,
  GEN_ATTEMPTS: 20,
  FALLBACK_COL: 2,
  SAVE_KEY: 'game-rock-climbing-save-v1',
  BEST_KEY: 'game-rock-climbing-best-v1',
  STATS_KEY: 'game-rock-climbing-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  CELL: { EMPTY: 0, HOLD: 1, LOOSE: 2 },
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', timeLimit: 70, rows: 8, lives: 3, undos: 3, looseRatio: 0.15 },
    normal: { label: '普通', timeLimit: 60, rows: 9, lives: 3, undos: 3, looseRatio: 0.22 },
    hard: { label: '困难', timeLimit: 50, rows: 10, lives: 2, undos: 2, looseRatio: 0.3 },
  },
})

const isFiniteNum = (n) => typeof n === 'number' && Number.isFinite(n)

/**
 * 可达性校验：只允许走到下一行且列差 ≤1 的稳固抓手，判断能否从起点到达顶行。
 * 开局生成与单测共用。
 */
export function isReachable(grid, startCol) {
  if (!Array.isArray(grid) || grid.length === 0) return false
  const cols = grid[0].length
  if (!Number.isInteger(startCol) || startCol < 0 || startCol >= cols) return false
  if (grid[0][startCol] !== RC.CELL.HOLD) return false
  let frontier = [startCol]
  for (let r = 0; r < grid.length - 1; r += 1) {
    const next = new Set()
    for (const c of frontier) {
      for (const d of [-1, 0, 1]) {
        const nc = c + d
        if (nc >= 0 && nc < cols && grid[r + 1][nc] === RC.CELL.HOLD) next.add(nc)
      }
    }
    if (next.size === 0) return false
    frontier = [...next]
  }
  return true
}

/** 统计岩壁中所有可作为底行起点的列 */
export function startCandidates(grid) {
  if (!Array.isArray(grid) || grid.length === 0) return []
  return grid[0].map((v, c) => (v === RC.CELL.HOLD ? c : -1)).filter((c) => c >= 0)
}

export default class RockClimbEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = RC.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = RC.STATE.IDLE
    this._grid = []
    this._player = { row: 0, col: 0 }
    this._maxRow = 0
    this._lives = this.conf.lives
    this._timeLeft = this.conf.timeLimit
    this._elapsed = 0
    this._undosLeft = this.conf.undos
    this._undos = 0
    this._slips = 0
    this._climbs = 0
    this._history = []
    this._won = false
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get grid() { return this._grid }
  get player() { return this._player }
  get maxRow() { return this._maxRow }
  get lives() { return this._lives }
  get timeLeft() { return this._timeLeft }
  get elapsed() { return this._elapsed }
  get undosLeft() { return this._undosLeft }
  get undos() { return this._undos }
  get slips() { return this._slips }
  get climbs() { return this._climbs }
  get won() { return this._won }
  get history() { return this._history }
  get score() { return this._maxRow * RC.BASE_POINTS }
  get lastEvent() { return this._lastEvent }
  get conf() { return RC.DIFFICULTIES[this.difficulty] }
  get rows() { return this.conf.rows }

  // ---------- 生命周期 ----------
  start() {
    const { grid, start } = this._generate()
    this._grid = grid
    this._player = { row: 0, col: start }
    this._maxRow = 0
    this._lives = this.conf.lives
    this._timeLeft = this.conf.timeLimit
    this._elapsed = 0
    this._undosLeft = this.conf.undos
    this._undos = 0
    this._slips = 0
    this._climbs = 0
    this._history = []
    this._won = false
    this._lastEvent = null
    this._state = RC.STATE.PLAYING
    this._emit()
  }

  tick(dtMs) {
    if (this._state !== RC.STATE.PLAYING) return
    const dt = isFiniteNum(dtMs) && dtMs > 0 ? Math.min(dtMs, RC.MAX_TICK_MS) : 0
    if (!dt) return
    const sec = dt / 1000
    this._elapsed += sec
    this._timeLeft = Math.max(0, this._timeLeft - sec)
    if (this._timeLeft <= 0) {
      this._end('timeup')
      return
    }
    this._emit()
  }

  /** 向上换手：dx ∈ {-1,0,1} 表示下一行的列偏移 */
  move(dx) {
    if (this._state !== RC.STATE.PLAYING) return false
    if (dx !== -1 && dx !== 0 && dx !== 1) return false
    const nextRow = this._player.row + 1
    const nextCol = this._player.col + dx
    if (nextRow > this.rows - 1) return false
    if (nextCol < 0 || nextCol >= RC.COLS) {
      this._fall('slip')
      return false
    }
    const kind = this._grid[nextRow][nextCol]
    if (kind === RC.CELL.HOLD) {
      this._history.push({ row: this._player.row, col: this._player.col })
      if (this._history.length > RC.MAX_HISTORY) this._history.shift()
      this._player = { row: nextRow, col: nextCol }
      this._maxRow = Math.max(this._maxRow, nextRow)
      this._climbs += 1
      this._lastEvent = { type: 'climb', row: nextRow, col: nextCol, height: nextRow }
      if (nextRow === this.rows - 1) {
        this._won = true
        this._end('summit')
        return true
      }
      this._emit()
      return true
    }
    if (kind === RC.CELL.LOOSE) {
      this._grid[nextRow][nextCol] = RC.CELL.EMPTY
      this._fall('loose')
      return false
    }
    this._fall('slip')
    return false
  }

  /** 撤销上一步：只回退位置，不回退最高高度与已扣生命 */
  undo() {
    if (this._state !== RC.STATE.PLAYING) return false
    if (this._undosLeft <= 0 || this._history.length === 0) return false
    const prev = this._history.pop()
    this._player = { row: prev.row, col: prev.col }
    this._undosLeft -= 1
    this._undos += 1
    this._lastEvent = { type: 'undo', row: prev.row, col: prev.col, left: this._undosLeft }
    this._emit()
    return true
  }

  pause() {
    if (this._state !== RC.STATE.PLAYING) return false
    this._state = RC.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== RC.STATE.PAUSED) return false
    this._state = RC.STATE.PLAYING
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
      grid: this._grid.map((row) => [...row]),
      player: { row: this._player.row, col: this._player.col },
      maxRow: this._maxRow,
      lives: this._lives,
      timeLeft: this._timeLeft,
      elapsed: this._elapsed,
      undosLeft: this._undosLeft,
      undos: this._undos,
      slips: this._slips,
      climbs: this._climbs,
      history: this._history.map((h) => ({ row: h.row, col: h.col })),
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，岩壁、位置、生命、高度与撤销栈完整还原 */
  restore(save) {
    if (!validateRockClimbSave(save) || save.difficulty !== this.difficulty) return false
    this._grid = save.grid.map((row) => [...row])
    this._player = { row: save.player.row, col: save.player.col }
    this._maxRow = save.maxRow
    this._lives = save.lives
    this._timeLeft = save.timeLeft
    this._elapsed = save.elapsed
    this._undosLeft = save.undosLeft
    this._undos = save.undos
    this._slips = save.slips
    this._climbs = save.climbs
    this._history = save.history.map((h) => ({ row: h.row, col: h.col }))
    this._won = false
    this._lastEvent = null
    this._state = RC.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _pickCols(count) {
    const cols = []
    for (let i = 0; i < RC.COLS; i += 1) cols.push(i)
    for (let i = cols.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this._rng() * (i + 1))
      const tmp = cols[i]
      cols[i] = cols[j]
      cols[j] = tmp
    }
    return cols.slice(0, count).sort((a, b) => a - b)
  }

  _generate() {
    const rows = this.rows
    for (let attempt = 0; attempt < RC.GEN_ATTEMPTS; attempt += 1) {
      const grid = []
      for (let r = 0; r < rows; r += 1) {
        const row = new Array(RC.COLS).fill(RC.CELL.EMPTY)
        const count = 2 + Math.floor(this._rng() * 2)
        for (const c of this._pickCols(count)) {
          row[c] = this._rng() < this.conf.looseRatio ? RC.CELL.LOOSE : RC.CELL.HOLD
        }
        grid.push(row)
      }
      if (!grid[rows - 1].some((v) => v === RC.CELL.HOLD)) continue
      const candidates = startCandidates(grid)
      if (candidates.length === 0) continue
      const order = candidates.slice()
      for (let i = order.length - 1; i > 0; i -= 1) {
        const j = Math.floor(this._rng() * (i + 1))
        const tmp = order[i]
        order[i] = order[j]
        order[j] = tmp
      }
      for (const start of order) {
        if (isReachable(grid, start)) return { grid, start }
      }
    }
    // 保底：固定列每行都有稳固抓手，保证一定可解
    const grid = []
    for (let r = 0; r < rows; r += 1) {
      const row = new Array(RC.COLS).fill(RC.CELL.EMPTY)
      row[RC.FALLBACK_COL] = RC.CELL.HOLD
      const extra = (RC.FALLBACK_COL + 1 + (r % 2)) % RC.COLS
      if (extra !== RC.FALLBACK_COL) row[extra] = RC.CELL.HOLD
      grid.push(row)
    }
    return { grid, start: RC.FALLBACK_COL }
  }

  _fall(reason) {
    this._lives -= 1
    this._slips += 1
    this._timeLeft = Math.max(0, this._timeLeft - RC.PENALTY_TIME)
    this._lastEvent = { type: reason, lives: this._lives, row: this._player.row, col: this._player.col }
    if (this._lives <= 0) {
      this._end('fell')
      return
    }
    if (this._timeLeft <= 0) {
      this._end('timeup')
      return
    }
    this._emit()
  }

  _end(reason) {
    if (this._state === RC.STATE.OVER) return
    const timeBonus = Math.floor(this._timeLeft) * RC.TIME_POINTS
    const summitBonus = this._won ? RC.WIN_BONUS : 0
    const finalScore = this.score + timeBonus + summitBonus
    this._state = RC.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        won: this._won,
        score: finalScore,
        height: this._maxRow,
        maxRow: this._maxRow,
        lives: this._lives,
        undos: this._undos,
        slips: this._slips,
        climbs: this._climbs,
        elapsed: this._elapsed,
        timeLeft: this._timeLeft,
        timeBonus,
        summitBonus,
        difficulty: this.difficulty,
      })
    }
  }

  _emit() {
    if (!this.onState) return
    this.onState({
      state: this._state,
      difficulty: this.difficulty,
      grid: this._grid,
      player: this._player,
      maxRow: this._maxRow,
      rows: this.rows,
      lives: this._lives,
      timeLeft: this._timeLeft,
      elapsed: this._elapsed,
      undosLeft: this._undosLeft,
      undos: this._undos,
      slips: this._slips,
      climbs: this._climbs,
      score: this.score,
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、网格尺寸与取值、坐标范围、撤销栈与计数上下界 */
export function validateRockClimbSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1 || !RC.DIFFICULTIES[save.difficulty]) return false
  const conf = RC.DIFFICULTIES[save.difficulty]
  if (!Array.isArray(save.grid) || save.grid.length !== conf.rows) return false
  for (const row of save.grid) {
    if (!Array.isArray(row) || row.length !== RC.COLS) return false
    for (const v of row) {
      if (v !== RC.CELL.EMPTY && v !== RC.CELL.HOLD && v !== RC.CELL.LOOSE) return false
    }
  }
  const p = save.player
  if (!p || typeof p !== 'object') return false
  if (!Number.isInteger(p.row) || p.row < 0 || p.row > conf.rows - 1) return false
  if (!Number.isInteger(p.col) || p.col < 0 || p.col > RC.COLS - 1) return false
  if (save.grid[p.row][p.col] !== RC.CELL.HOLD) return false
  if (!Number.isInteger(save.maxRow) || save.maxRow < p.row || save.maxRow > conf.rows - 1) return false
  if (!Number.isInteger(save.lives) || save.lives < 1 || save.lives > conf.lives) return false
  if (!isFiniteNum(save.timeLeft) || save.timeLeft < 0 || save.timeLeft > conf.timeLimit + 0.001) return false
  if (!isFiniteNum(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!Number.isInteger(save.undosLeft) || save.undosLeft < 0 || save.undosLeft > conf.undos) return false
  if (!Number.isInteger(save.undos) || save.undos < 0 || save.undos > 10000) return false
  if (!Number.isInteger(save.slips) || save.slips < 0 || save.slips > 10000) return false
  if (!Number.isInteger(save.climbs) || save.climbs < 0 || save.climbs > 10000) return false
  if (!Array.isArray(save.history) || save.history.length > RC.MAX_HISTORY) return false
  for (const h of save.history) {
    if (!h || typeof h !== 'object') return false
    if (!Number.isInteger(h.row) || h.row < 0 || h.row > conf.rows - 1) return false
    if (!Number.isInteger(h.col) || h.col < 0 || h.col > RC.COLS - 1) return false
  }
  if (!isFiniteNum(save.ts) || save.ts <= 0) return false
  return true
}
