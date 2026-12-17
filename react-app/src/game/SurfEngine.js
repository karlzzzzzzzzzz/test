/**
 * 冲浪（Surfing）引擎 — 纯逻辑，无定时器；浪道滚动、障碍生成、碰撞与穿门判定由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：浪道自上而下滚动，冲浪者横向移动避开礁石、穿过浪门。穿门累计连击并持续加速，
 *       撞礁石扣生命并打断连击，限时耗尽或生命归零结束。
 *
 * 状态机：idle → playing ⇄ paused → over。
 */

export const SURF = Object.freeze({
  W: 360,
  H: 540,
  PLAYER_Y: 452,
  PLAYER_R: 16,
  LATERAL_SPEED: 330,
  MAX_SPEED: 520,
  MAX_TICK_MS: 100,
  PHYSICS_STEP: 1 / 120,
  MAX_ITEMS: 40,
  MAX_COMBO: 9,
  ROCK_R: 20,
  BUOY_R: 10,
  SPAWN_Y: -40,
  HIT_SPEED_PENALTY: 24,
  GATE_SPEED_BONUS: 10,
  MAX_SPEED_BONUS: 120,
  GATE_BASE_POINTS: 60,
  DISTANCE_UNIT: 40,
  LIFE_BONUS: 120,
  SAVE_KEY: 'game-surfing-save-v1',
  BEST_KEY: 'game-surfing-best-v1',
  STATS_KEY: 'game-surfing-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', timeLimit: 60, speed: 150, growth: 1.8, rockGap: 320, gateGap: 820, lives: 3, gateHalf: 64, invuln: 1.4 },
    normal: { label: '普通', timeLimit: 75, speed: 185, growth: 2.4, rockGap: 280, gateGap: 720, lives: 3, gateHalf: 60, invuln: 1.4 },
    hard: { label: '困难', timeLimit: 90, speed: 220, growth: 3.0, rockGap: 240, gateGap: 640, lives: 2, gateHalf: 56, invuln: 1.2 },
  },
})

const clamp = (v, min, max) => Math.min(Math.max(v, min), max)
const isFiniteNum = (n) => typeof n === 'number' && Number.isFinite(n)

/** 冲浪者可移动的横向边界 */
export function playerBounds() {
  return { min: SURF.PLAYER_R + 6, max: SURF.W - SURF.PLAYER_R - 6 }
}

/** 障碍序列化：礁石 [0,x,y,r]，浪门 [1,x,y,half,scored] */
function packItem(it) {
  if (it.kind === 'rock') return [0, Math.round(it.x), Math.round(it.y), it.r]
  return [1, Math.round(it.x), Math.round(it.y), it.half, it.scored ? 1 : 0]
}

function unpackItem(raw) {
  if (!Array.isArray(raw) || raw.length < 4) return null
  const code = raw[0]
  if (code === 0) return { id: 0, kind: 'rock', x: raw[1], y: raw[2], r: raw[3] }
  if (code === 1) return { id: 0, kind: 'gate', x: raw[1], y: raw[2], half: raw[3], scored: raw[4] === 1 }
  return null
}

export default class SurfEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = SURF.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = SURF.STATE.IDLE
    this._score = 0
    this._lives = this.conf.lives
    this._combo = 0
    this._maxCombo = 0
    this._gates = 0
    this._rocks = 0
    this._elapsed = 0
    this._timeLeft = this.conf.timeLimit
    this._travelled = 0
    this._distScore = 0
    this._playerX = SURF.W / 2
    this._steer = 0
    this._speedBonus = 0
    this._invuln = 0
    this._items = []
    this._nextId = 1
    this._lastRockAt = 0
    this._lastGateAt = 0
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get score() { return this._score }
  get lives() { return this._lives }
  get combo() { return this._combo }
  get maxCombo() { return this._maxCombo }
  get gates() { return this._gates }
  get rocks() { return this._rocks }
  get elapsed() { return this._elapsed }
  get timeLeft() { return this._timeLeft }
  get travelled() { return this._travelled }
  get playerX() { return this._playerX }
  get speedBonus() { return this._speedBonus }
  get invuln() { return this._invuln }
  get items() { return this._items }
  get lastEvent() { return this._lastEvent }
  get conf() { return SURF.DIFFICULTIES[this.difficulty] }
  get speed() {
    return Math.min(SURF.MAX_SPEED, this.conf.speed + this.conf.growth * this._elapsed + this._speedBonus)
  }

  // ---------- 生命周期 ----------
  start() {
    this._score = 0
    this._lives = this.conf.lives
    this._combo = 0
    this._maxCombo = 0
    this._gates = 0
    this._rocks = 0
    this._elapsed = 0
    this._timeLeft = this.conf.timeLimit
    this._travelled = 0
    this._distScore = 0
    this._playerX = SURF.W / 2
    this._steer = 0
    this._speedBonus = 0
    this._invuln = 0
    this._items = []
    this._nextId = 1
    this._lastRockAt = 0
    this._lastGateAt = 0
    this._lastEvent = null
    this._state = SURF.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：内部按 ≤1/120s 子步推进，避免高速穿过障碍 */
  tick(dtMs) {
    if (this._state !== SURF.STATE.PLAYING) return
    const dt = isFiniteNum(dtMs) && dtMs > 0 ? Math.min(dtMs, SURF.MAX_TICK_MS) : 0
    if (!dt) return
    let left = dt / 1000
    while (left > 1e-9 && this._state === SURF.STATE.PLAYING) {
      const step = Math.min(SURF.PHYSICS_STEP, left)
      this._advance(step)
      left -= step
    }
    if (this._state === SURF.STATE.PLAYING) this._emit()
  }

  /** 指针 / 触控：直接定位冲浪者横向位置（夹紧在浪道内） */
  setPlayerX(x) {
    if (this._state !== SURF.STATE.PLAYING) return false
    if (!isFiniteNum(x)) return false
    const { min, max } = playerBounds()
    this._playerX = clamp(x, min, max)
    this._steer = 0
    return true
  }

  /** 键盘：-1 左 / 0 停 / 1 右，tick 内按固定横向速度连续移动 */
  steer(dir) {
    if (this._state !== SURF.STATE.PLAYING) return false
    if (!isFiniteNum(dir)) return false
    this._steer = clamp(dir, -1, 1)
    return true
  }

  pause() {
    if (this._state !== SURF.STATE.PLAYING) return false
    this._state = SURF.STATE.PAUSED
    this._steer = 0
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== SURF.STATE.PAUSED) return false
    this._state = SURF.STATE.PLAYING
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
      lives: this._lives,
      combo: this._combo,
      maxCombo: this._maxCombo,
      gates: this._gates,
      rocks: this._rocks,
      elapsed: this._elapsed,
      timeLeft: this._timeLeft,
      travelled: this._travelled,
      playerX: this._playerX,
      steer: this._steer,
      speedBonus: this._speedBonus,
      invuln: this._invuln,
      items: this._items.map(packItem),
      nextId: this._nextId,
      lastRockAt: this._lastRockAt,
      lastGateAt: this._lastGateAt,
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，计时、里程、位置与障碍完整还原 */
  restore(save) {
    if (!validateSurfSave(save) || save.difficulty !== this.difficulty) return false
    this._score = save.score
    this._lives = save.lives
    this._combo = save.combo
    this._maxCombo = save.maxCombo
    this._gates = save.gates
    this._rocks = save.rocks
    this._elapsed = save.elapsed
    this._timeLeft = save.timeLeft
    this._travelled = save.travelled
    this._distScore = Math.floor(save.travelled / SURF.DISTANCE_UNIT)
    this._playerX = save.playerX
    this._steer = 0
    this._speedBonus = save.speedBonus
    this._invuln = save.invuln
    this._items = save.items.map(unpackItem).filter(Boolean)
    this._items.forEach((it, i) => { it.id = i + 1 })
    this._nextId = save.nextId
    this._lastRockAt = save.lastRockAt
    this._lastGateAt = save.lastGateAt
    this._lastEvent = null
    this._state = SURF.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _advance(step) {
    this._elapsed += step
    this._timeLeft = Math.max(0, this._timeLeft - step)
    if (this._invuln > 0) this._invuln = Math.max(0, this._invuln - step)

    if (this._steer !== 0) {
      const { min, max } = playerBounds()
      this._playerX = clamp(this._playerX + this._steer * SURF.LATERAL_SPEED * step, min, max)
    }

    const delta = this.speed * step
    this._travelled += delta
    for (const it of this._items) it.y += delta
    this._items = this._items.filter((it) => it.y < SURF.H + 80)

    const distScore = Math.floor(this._travelled / SURF.DISTANCE_UNIT)
    if (distScore > this._distScore) {
      this._score += distScore - this._distScore
      this._distScore = distScore
    }

    if (this._travelled - this._lastRockAt >= this.conf.rockGap) this._trySpawnRock()
    if (this._travelled - this._lastGateAt >= this.conf.gateGap) this._trySpawnGate()

    this._resolveCollisions()

    if (this._state === SURF.STATE.PLAYING && this._timeLeft <= 0) this._end('timeup')
  }

  _pushItem(item) {
    if (this._items.length >= SURF.MAX_ITEMS) return false
    item.id = this._nextId
    this._nextId += 1
    this._items.push(item)
    return true
  }

  _trySpawnRock() {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const pad = SURF.ROCK_R + 16
      const x = pad + this._rng() * (SURF.W - pad * 2)
      const blocked = this._items.some((it) => (
        it.kind === 'gate' && Math.abs(it.y) < 200 && Math.abs(x - it.x) < it.half + SURF.ROCK_R + 18
      ))
      if (blocked) continue
      this._pushItem({ kind: 'rock', x, y: SURF.SPAWN_Y, r: SURF.ROCK_R })
      this._lastRockAt = this._travelled
      return true
    }
    return false
  }

  _trySpawnGate() {
    const nearRock = this._items.some((it) => it.kind === 'rock' && Math.abs(it.y) < 170)
    if (nearRock) return false
    const half = this.conf.gateHalf
    const pad = half + 36
    const x = pad + this._rng() * (SURF.W - pad * 2)
    this._pushItem({ kind: 'gate', x, y: SURF.SPAWN_Y, half, scored: false })
    this._lastGateAt = this._travelled
    return true
  }

  _resolveCollisions() {
    const px = this._playerX
    const py = SURF.PLAYER_Y
    const reach = SURF.BUOY_R + SURF.PLAYER_R
    for (const it of this._items) {
      if (this._state !== SURF.STATE.PLAYING) return
      if (it.kind === 'rock') {
        if (this._invuln <= 0 && Math.hypot(it.x - px, it.y - py) < it.r + SURF.PLAYER_R) this._hitRock()
        continue
      }
      if (it.scored) continue
      if (Math.abs(it.y - py) <= reach) {
        const left = Math.hypot(it.x - it.half - px, it.y - py)
        const right = Math.hypot(it.x + it.half - px, it.y - py)
        if (left < reach || right < reach) {
          it.scored = true
          if (this._invuln <= 0) this._hitRock()
          else this._lastEvent = { type: 'buoy' }
          continue
        }
      }
      if (it.y >= py) {
        it.scored = true
        if (Math.abs(px - it.x) <= it.half - 4) this._passGate()
        else this._missGate()
      }
    }
  }

  _hitRock() {
    this._lives -= 1
    this._rocks += 1
    this._combo = 0
    this._speedBonus = Math.max(0, this._speedBonus - SURF.HIT_SPEED_PENALTY)
    this._invuln = this.conf.invuln
    this._lastEvent = { type: 'hit', lives: this._lives }
    if (this._lives <= 0) this._end('wrecked')
  }

  _passGate() {
    this._combo = Math.min(SURF.MAX_COMBO, this._combo + 1)
    this._maxCombo = Math.max(this._maxCombo, this._combo)
    this._gates += 1
    const points = SURF.GATE_BASE_POINTS * this._combo
    this._score += points
    this._speedBonus = Math.min(SURF.MAX_SPEED_BONUS, this._speedBonus + SURF.GATE_SPEED_BONUS)
    this._lastEvent = { type: 'gate', combo: this._combo, points }
  }

  _missGate() {
    this._combo = 0
    this._lastEvent = { type: 'miss' }
  }

  _end(reason) {
    if (this._state === SURF.STATE.OVER) return
    const timeBonus = reason === 'timeup' ? this._lives * SURF.LIFE_BONUS : 0
    this._score += timeBonus
    this._state = SURF.STATE.OVER
    this._steer = 0
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        gates: this._gates,
        rocks: this._rocks,
        maxCombo: this._maxCombo,
        lives: this._lives,
        travelled: this._travelled,
        elapsed: this._elapsed,
        timeLeft: this._timeLeft,
        timeBonus,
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
      lives: this._lives,
      combo: this._combo,
      maxCombo: this._maxCombo,
      gates: this._gates,
      rocks: this._rocks,
      elapsed: this._elapsed,
      timeLeft: this._timeLeft,
      travelled: this._travelled,
      playerX: this._playerX,
      speed: this.speed,
      speedBonus: this._speedBonus,
      invuln: this._invuln,
      items: this._items.map((it) => ({ ...it })),
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、计数上下界、位置范围与障碍几何 */
export function validateSurfSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1 || !SURF.DIFFICULTIES[save.difficulty]) return false
  const conf = SURF.DIFFICULTIES[save.difficulty]
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 2000000) return false
  if (!Number.isInteger(save.lives) || save.lives < 1 || save.lives > conf.lives) return false
  if (!Number.isInteger(save.combo) || save.combo < 0 || save.combo > SURF.MAX_COMBO) return false
  if (!Number.isInteger(save.maxCombo) || save.maxCombo < save.combo || save.maxCombo > SURF.MAX_COMBO) return false
  if (!Number.isInteger(save.gates) || save.gates < 0 || save.gates > 10000) return false
  if (!Number.isInteger(save.rocks) || save.rocks < 0 || save.rocks > 10000) return false
  if (!isFiniteNum(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!isFiniteNum(save.timeLeft) || save.timeLeft < 0 || save.timeLeft > conf.timeLimit + 0.001) return false
  if (!isFiniteNum(save.travelled) || save.travelled < 0 || save.travelled > 2000000) return false
  const { min, max } = playerBounds()
  if (!isFiniteNum(save.playerX) || save.playerX < min - 0.001 || save.playerX > max + 0.001) return false
  if (!isFiniteNum(save.steer) || save.steer < -1 || save.steer > 1) return false
  if (!isFiniteNum(save.speedBonus) || save.speedBonus < 0 || save.speedBonus > SURF.MAX_SPEED_BONUS) return false
  if (!isFiniteNum(save.invuln) || save.invuln < 0 || save.invuln > conf.invuln + 0.001) return false
  if (!isFiniteNum(save.lastRockAt) || save.lastRockAt > save.travelled + 1) return false
  if (!isFiniteNum(save.lastGateAt) || save.lastGateAt > save.travelled + 1) return false
  if (!Array.isArray(save.items) || save.items.length > SURF.MAX_ITEMS) return false
  for (const raw of save.items) {
    if (!Array.isArray(raw) || (raw.length !== 4 && raw.length !== 5)) return false
    if (raw[0] !== 0 && raw[0] !== 1) return false
    if (!isFiniteNum(raw[1]) || raw[1] < 0 || raw[1] > SURF.W) return false
    if (!isFiniteNum(raw[2]) || raw[2] < -200 || raw[2] > SURF.H + 200) return false
    if (!isFiniteNum(raw[3]) || raw[3] <= 0 || raw[3] > 140) return false
    if (raw[0] === 1 && raw[4] !== 0 && raw[4] !== 1) return false
  }
  if (!Number.isInteger(save.nextId) || save.nextId < 1 || save.nextId > 100000) return false
  if (!isFiniteNum(save.ts) || save.ts <= 0) return false
  return true
}
