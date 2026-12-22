/**
 * 滑板（Skateboard）引擎 — 纯逻辑，无定时器；蓄力跳物理、赛道物件与特技结算由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：滑道持续左移，玩家左右走位躲开路障、蓄力起跳跨越沟壑；空中按翻板键累计旋转，
 *       落地角度为整圈即特技成功加分并累积连击，否则摔倒掉命；掉进沟壑立即结束。
 *
 * 状态机：idle → playing ⇄ paused → over。
 */

export const SK8 = Object.freeze({
  W: 480,
  H: 270,
  GROUND_Y: 208,
  PLAYER_R: 12,
  PLAYER_W: 22,
  PLAYER_H: 26,
  MOVE_SPEED: 260,
  GRAVITY: 1500,
  JUMP_BASE: 420,
  JUMP_CHARGE: 300,
  CHARGE_TIME: 0.7,
  MAX_TICK_MS: 100,
  PHYSICS_STEP: 1 / 120,
  MAX_ITEMS: 30,
  SAFE_GAP: 120,
  SPIN_STEP: 180,
  MAX_SPIN: 720,
  TRICK_POINTS: 200,
  COIN_POINTS: 50,
  DIST_UNIT: 50,
  INVULN: 1.2,
  MAX_COMBO: 5,
  SPAWN_X: 520,
  SAVE_KEY: 'game-skateboard-save-v1',
  BEST_KEY: 'game-skateboard-best-v1',
  STATS_KEY: 'game-skateboard-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  ITEM: { HURDLE: 0, GAP: 1, COIN: 2 },
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', timeLimit: 45, speed: 240, maxSpeed: 420, gapEvery: 1700, gapW: [70, 95], hurdleEvery: 1100, coinEvery: 700, lives: 3 },
    normal: { label: '普通', timeLimit: 55, speed: 280, maxSpeed: 480, gapEvery: 1500, gapW: [80, 110], hurdleEvery: 950, coinEvery: 620, lives: 3 },
    hard: { label: '困难', timeLimit: 65, speed: 330, maxSpeed: 560, gapEvery: 1300, gapW: [90, 120], hurdleEvery: 820, coinEvery: 560, lives: 2 },
  },
})

const clamp = (v, min, max) => Math.min(Math.max(v, min), max)
const isFiniteNum = (n) => typeof n === 'number' && Number.isFinite(n)

export function playerBounds() {
  return { min: SK8.PLAYER_R + 8, max: SK8.W - SK8.PLAYER_R - 8 }
}

function packItem(it) {
  return [it.kind, Math.round(it.x), Math.round(it.y), Math.round(it.w), Math.round(it.h)]
}

function unpackItem(raw) {
  if (!Array.isArray(raw) || raw.length !== 5) return null
  return { id: 0, kind: raw[0], x: raw[1], y: raw[2], w: raw[3], h: raw[4] }
}

export default class SkateEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = SK8.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = SK8.STATE.IDLE
    this._score = 0
    this._lives = this.conf.lives
    this._combo = 0
    this._maxCombo = 0
    this._flips = 0
    this._tricks = 0
    this._coins = 0
    this._distance = 0
    this._elapsed = 0
    this._timeLeft = this.conf.timeLimit
    this._playerX = SK8.W / 2
    this._playerY = SK8.GROUND_Y
    this._vy = 0
    this._onGround = true
    this._charge = 0
    this._charging = false
    this._move = 0
    this._spinAngle = 0
    this._invuln = 0
    this._items = []
    this._nextId = 1
    this._lastGapAt = 0
    this._lastHurdleAt = 0
    this._lastCoinAt = 0
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get baseScore() { return this._score }
  get score() { return this._score + Math.floor(this._distance / SK8.DIST_UNIT) }
  get lives() { return this._lives }
  get combo() { return this._combo }
  get maxCombo() { return this._maxCombo }
  get flips() { return this._flips }
  get tricks() { return this._tricks }
  get coins() { return this._coins }
  get distance() { return this._distance }
  get elapsed() { return this._elapsed }
  get timeLeft() { return this._timeLeft }
  get playerX() { return this._playerX }
  get playerY() { return this._playerY }
  get vy() { return this._vy }
  get onGround() { return this._onGround }
  get charge() { return this._charge }
  get charging() { return this._charging }
  get spinAngle() { return this._spinAngle }
  get invuln() { return this._invuln }
  get items() { return this._items }
  get lastEvent() { return this._lastEvent }
  get conf() { return SK8.DIFFICULTIES[this.difficulty] }
  get speed() {
    return Math.min(this.conf.maxSpeed, this.conf.speed + this._distance / 40)
  }

  // ---------- 生命周期 ----------
  start() {
    this._score = 0
    this._lives = this.conf.lives
    this._combo = 0
    this._maxCombo = 0
    this._flips = 0
    this._tricks = 0
    this._coins = 0
    this._distance = 0
    this._elapsed = 0
    this._timeLeft = this.conf.timeLimit
    this._playerX = SK8.W / 2
    this._playerY = SK8.GROUND_Y
    this._vy = 0
    this._onGround = true
    this._charge = 0
    this._charging = false
    this._move = 0
    this._spinAngle = 0
    this._invuln = 0
    this._items = []
    this._nextId = 1
    this._lastGapAt = 0
    this._lastHurdleAt = 0
    this._lastCoinAt = 0
    this._lastEvent = null
    this._state = SK8.STATE.PLAYING
    this._emit()
  }

  tick(dtMs) {
    if (this._state !== SK8.STATE.PLAYING) return
    const dt = isFiniteNum(dtMs) && dtMs > 0 ? Math.min(dtMs, SK8.MAX_TICK_MS) : 0
    if (!dt) return
    let left = dt / 1000
    while (left > 1e-9 && this._state === SK8.STATE.PLAYING) {
      const step = Math.min(SK8.PHYSICS_STEP, left)
      this._advance(step)
      left -= step
    }
    if (this._state === SK8.STATE.PLAYING) this._emit()
  }

  /** 键盘 / 指针横向走位：-1 左 / 0 停 / 1 右 */
  setMove(dir) {
    if (this._state !== SK8.STATE.PLAYING) return false
    if (!isFiniteNum(dir)) return false
    this._move = clamp(dir, -1, 1)
    return true
  }

  /** 指针直接定位（夹紧在滑道内） */
  setPlayerX(x) {
    if (this._state !== SK8.STATE.PLAYING) return false
    if (!isFiniteNum(x)) return false
    const { min, max } = playerBounds()
    this._playerX = clamp(x, min, max)
    return true
  }

  /** 按住蓄力：仅地面生效 */
  chargeStart() {
    if (this._state !== SK8.STATE.PLAYING) return false
    if (!this._onGround) return false
    this._charging = true
    return true
  }

  /** 松开起跳：蓄力越久跳得越高 */
  chargeRelease() {
    if (this._state !== SK8.STATE.PLAYING) return false
    if (!this._charging || !this._onGround) {
      this._charging = false
      return false
    }
    const power = this._charge
    this._charging = false
    this._charge = 0
    this._onGround = false
    this._vy = -(SK8.JUMP_BASE + SK8.JUMP_CHARGE * power)
    this._lastEvent = { type: 'jump', power }
    return true
  }

  /** 空中翻板：每次 +180° */
  spin() {
    if (this._state !== SK8.STATE.PLAYING) return false
    if (this._onGround) return false
    if (this._spinAngle >= SK8.MAX_SPIN) return false
    this._spinAngle = Math.min(SK8.MAX_SPIN, this._spinAngle + SK8.SPIN_STEP)
    this._lastEvent = { type: 'spin', angle: this._spinAngle }
    return true
  }

  pause() {
    if (this._state !== SK8.STATE.PLAYING) return false
    this._state = SK8.STATE.PAUSED
    this._move = 0
    this._charging = false
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== SK8.STATE.PAUSED) return false
    this._state = SK8.STATE.PLAYING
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
      flips: this._flips,
      tricks: this._tricks,
      coins: this._coins,
      distance: this._distance,
      elapsed: this._elapsed,
      timeLeft: this._timeLeft,
      playerX: this._playerX,
      playerY: this._playerY,
      vy: this._vy,
      onGround: this._onGround,
      charge: this._charge,
      charging: this._charging,
      spinAngle: this._spinAngle,
      invuln: this._invuln,
      obstacles: this._items.map(packItem),
      nextId: this._nextId,
      lastGapAt: this._lastGapAt,
      lastHurdleAt: this._lastHurdleAt,
      lastCoinAt: this._lastCoinAt,
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，物理状态与赛道物件完整还原 */
  restore(save) {
    if (!validateSkateSave(save) || save.difficulty !== this.difficulty) return false
    this._score = save.score
    this._lives = save.lives
    this._combo = save.combo
    this._maxCombo = save.maxCombo
    this._flips = save.flips
    this._tricks = save.tricks
    this._coins = save.coins
    this._distance = save.distance
    this._elapsed = save.elapsed
    this._timeLeft = save.timeLeft
    this._playerX = save.playerX
    this._playerY = save.playerY
    this._vy = save.vy
    this._onGround = save.onGround
    this._charge = save.charge
    this._charging = false
    this._move = 0
    this._spinAngle = save.spinAngle
    this._invuln = save.invuln
    this._items = save.obstacles.map(unpackItem).filter(Boolean)
    this._items.forEach((it, i) => { it.id = i + 1 })
    this._nextId = save.nextId
    this._lastGapAt = save.lastGapAt
    this._lastHurdleAt = save.lastHurdleAt
    this._lastCoinAt = save.lastCoinAt
    this._lastEvent = null
    this._state = SK8.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _advance(step) {
    this._elapsed += step
    this._timeLeft = Math.max(0, this._timeLeft - step)
    if (this._invuln > 0) this._invuln = Math.max(0, this._invuln - step)

    if (this._move !== 0) {
      const { min, max } = playerBounds()
      this._playerX = clamp(this._playerX + this._move * SK8.MOVE_SPEED * step, min, max)
    }

    if (this._charging && this._onGround) {
      this._charge = Math.min(1, this._charge + step / SK8.CHARGE_TIME)
    }

    const speed = this.speed
    const delta = speed * step
    this._distance += delta
    for (const it of this._items) it.x -= delta

    if (!this._onGround) {
      this._vy += SK8.GRAVITY * step
      this._playerY += this._vy * step
      if (this._playerY >= SK8.GROUND_Y) {
        this._playerY = SK8.GROUND_Y
        this._vy = 0
        this._onGround = true
        this._resolveLanding()
        if (this._state !== SK8.STATE.PLAYING) return
      }
    }

    this._spawnIfNeeded()
    this._items = this._items.filter((it) => it.x + it.w > -80)
    this._resolveCollisions()
    if (this._state !== SK8.STATE.PLAYING) return

    if (this._timeLeft <= 0) this._end('timeup')
  }

  _spawnIfNeeded() {
    const conf = this.conf
    if (this._distance - this._lastGapAt >= conf.gapEvery) {
      if (this._spawnGap()) this._lastGapAt = this._distance
    }
    if (this._distance - this._lastHurdleAt >= conf.hurdleEvery) {
      if (this._spawnHurdle()) this._lastHurdleAt = this._distance
    }
    if (this._distance - this._lastCoinAt >= conf.coinEvery) {
      if (this._spawnCoin()) this._lastCoinAt = this._distance
    }
  }

  _canSpawn() {
    if (this._items.length >= SK8.MAX_ITEMS) return false
    return !this._items.some((it) => it.x > SK8.W + 40 - SK8.SAFE_GAP)
  }

  _pushItem(item) {
    item.id = this._nextId
    this._nextId += 1
    this._items.push(item)
    return true
  }

  _spawnGap() {
    if (!this._canSpawn()) return false
    const [minW, maxW] = this.conf.gapW
    const w = Math.round(minW + this._rng() * (maxW - minW))
    return this._pushItem({ kind: SK8.ITEM.GAP, x: SK8.SPAWN_X, y: SK8.GROUND_Y, w, h: 0 })
  }

  _spawnHurdle() {
    if (!this._canSpawn()) return false
    const h = 26 + Math.round(this._rng() * 14)
    return this._pushItem({ kind: SK8.ITEM.HURDLE, x: SK8.SPAWN_X, y: SK8.GROUND_Y - h, w: 26, h })
  }

  _spawnCoin() {
    if (!this._canSpawn()) return false
    return this._pushItem({ kind: SK8.ITEM.COIN, x: SK8.SPAWN_X, y: SK8.GROUND_Y - 52, w: 16, h: 16 })
  }

  _playerBox() {
    return {
      x: this._playerX - SK8.PLAYER_W / 2,
      y: this._playerY - SK8.PLAYER_H,
      w: SK8.PLAYER_W,
      h: SK8.PLAYER_H,
    }
  }

  _resolveLanding() {
    const angle = this._spinAngle
    if (angle >= 360 && angle % 360 === 0) {
      const flips = angle / 360
      const mult = Math.min(SK8.MAX_COMBO, this._combo + 1)
      const points = SK8.TRICK_POINTS * flips * mult
      this._score += points
      this._combo = Math.min(SK8.MAX_COMBO, this._combo + 1)
      this._maxCombo = Math.max(this._maxCombo, this._combo)
      this._flips += flips
      this._tricks += 1
      this._lastEvent = { type: 'trick', flips, points, combo: this._combo }
    } else if (angle > 0) {
      this._lives -= 1
      this._combo = 0
      this._invuln = SK8.INVULN
      this._lastEvent = { type: 'bail', angle, lives: this._lives }
      if (this._lives <= 0) {
        this._spinAngle = 0
        this._end('wrecked')
        return
      }
    }
    this._spinAngle = 0
  }

  _resolveCollisions() {
    const box = this._playerBox()
    for (let i = this._items.length - 1; i >= 0; i -= 1) {
      const it = this._items[i]
      if (it.kind === SK8.ITEM.GAP) {
        if (this._onGround && this._playerX > it.x - 4 && this._playerX < it.x + it.w + 4) {
          this._end('fall')
          return
        }
        continue
      }
      const hit = box.x < it.x + it.w && box.x + box.w > it.x
        && box.y < it.y + it.h && box.y + box.h > it.y
      if (!hit) continue
      if (it.kind === SK8.ITEM.COIN) {
        this._coins += 1
        this._score += SK8.COIN_POINTS
        this._items.splice(i, 1)
        this._lastEvent = { type: 'coin', coins: this._coins }
        continue
      }
      if (this._invuln > 0) continue
      this._lives -= 1
      this._combo = 0
      this._invuln = SK8.INVULN
      this._lastEvent = { type: 'hit', lives: this._lives }
      if (this._lives <= 0) {
        this._end('wrecked')
        return
      }
    }
  }

  _end(reason) {
    if (this._state === SK8.STATE.OVER) return
    this._state = SK8.STATE.OVER
    this._move = 0
    this._charging = false
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this.score,
        distance: this._distance,
        flips: this._flips,
        tricks: this._tricks,
        coins: this._coins,
        lives: this._lives,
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
      score: this.score,
      lives: this._lives,
      combo: this._combo,
      maxCombo: this._maxCombo,
      flips: this._flips,
      tricks: this._tricks,
      coins: this._coins,
      distance: this._distance,
      timeLeft: this._timeLeft,
      elapsed: this._elapsed,
      playerX: this._playerX,
      playerY: this._playerY,
      vy: this._vy,
      onGround: this._onGround,
      charge: this._charge,
      charging: this._charging,
      spinAngle: this._spinAngle,
      invuln: this._invuln,
      speed: this.speed,
      items: this._items.map((it) => ({ ...it })),
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、物理量范围与物件几何 */
export function validateSkateSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1 || !SK8.DIFFICULTIES[save.difficulty]) return false
  const conf = SK8.DIFFICULTIES[save.difficulty]
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 2000000) return false
  if (!Number.isInteger(save.lives) || save.lives < 1 || save.lives > conf.lives) return false
  if (!Number.isInteger(save.combo) || save.combo < 0 || save.combo > SK8.MAX_COMBO) return false
  if (!Number.isInteger(save.maxCombo) || save.maxCombo < save.combo || save.maxCombo > SK8.MAX_COMBO) return false
  for (const key of ['flips', 'tricks', 'coins']) {
    if (!Number.isInteger(save[key]) || save[key] < 0 || save[key] > 100000) return false
  }
  if (!isFiniteNum(save.distance) || save.distance < 0 || save.distance > 2000000) return false
  if (!isFiniteNum(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!isFiniteNum(save.timeLeft) || save.timeLeft < 0 || save.timeLeft > conf.timeLimit + 0.001) return false
  const { min, max } = playerBounds()
  if (!isFiniteNum(save.playerX) || save.playerX < min - 0.001 || save.playerX > max + 0.001) return false
  if (!isFiniteNum(save.playerY) || save.playerY < SK8.GROUND_Y - 400 || save.playerY > SK8.GROUND_Y + 0.001) return false
  if (!isFiniteNum(save.vy) || save.vy < -2000 || save.vy > 2000) return false
  if (typeof save.onGround !== 'boolean') return false
  if (!isFiniteNum(save.charge) || save.charge < 0 || save.charge > 1) return false
  if (typeof save.charging !== 'boolean') return false
  if (!isFiniteNum(save.spinAngle) || save.spinAngle < 0 || save.spinAngle > SK8.MAX_SPIN) return false
  if (!isFiniteNum(save.invuln) || save.invuln < 0 || save.invuln > SK8.INVULN + 0.001) return false
  if (!Array.isArray(save.obstacles) || save.obstacles.length > SK8.MAX_ITEMS) return false
  for (const raw of save.obstacles) {
    if (!Array.isArray(raw) || raw.length !== 5) return false
    if (raw[0] !== 0 && raw[0] !== 1 && raw[0] !== 2) return false
    if (![1, 2, 3, 4].every((i) => isFiniteNum(raw[i]))) return false
    if (raw[1] < -200 || raw[1] > SK8.W + 400) return false
    if (raw[2] < 0 || raw[2] > SK8.H) return false
    if (raw[3] < 0 || raw[3] > 240) return false
    if (raw[4] < 0 || raw[4] > 240) return false
  }
  if (!Number.isInteger(save.nextId) || save.nextId < 1 || save.nextId > 100000) return false
  for (const key of ['lastGapAt', 'lastHurdleAt', 'lastCoinAt']) {
    if (!isFiniteNum(save[key]) || save[key] > save.distance + 1) return false
  }
  if (!isFiniteNum(save.ts) || save.ts <= 0) return false
  return true
}
