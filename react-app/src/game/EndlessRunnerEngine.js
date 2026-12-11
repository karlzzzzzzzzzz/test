/**
 * 跑酷（Endless Runner）引擎 — 纯逻辑，无定时器，角色自动奔跑，跳跃 / 重力 / 障碍 / 碰撞由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：角色固定在左侧地面，点击或空格跳跃（可二段跳），躲开地面尖刺与低空飞鸟；
 *       速度随时间递增，距离即得分，撞到障碍即结束。
 *
 * 状态机：idle → playing ⇄ paused → over
 */

export const ER = Object.freeze({
  W: 360,
  H: 480,
  GROUND_Y: 420,            // 地面线（角色脚底）
  PLAYER_X: 80,             // 角色中心 x
  PLAYER_W: 22,
  PLAYER_H: 34,
  MAX_JUMPS: 2,             // 二段跳
  SPEED_CAP: 520,           // 速度上限（px/s）
  MAX_OBSTACLES: 8,
  MAX_TICK_MS: 100,
  SAVE_KEY: 'game-endless-runner-save-v1',
  BEST_KEY: 'game-endless-runner-best-v1',
  STATS_KEY: 'game-endless-runner-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', speed: 160, ramp: 4, jump: 600, gravity: 1700, spawn: 1.6, minGap: 0.85 },
    normal: { label: '普通', speed: 180, ramp: 6, jump: 620, gravity: 1800, spawn: 1.45, minGap: 0.72 },
    hard: { label: '困难', speed: 210, ramp: 8, jump: 640, gravity: 1900, spawn: 1.3, minGap: 0.62 },
  },
})

/** 当前速度与障碍生成间隔曲线，导出供单测校验区间与单调性 */
export function curveFor(difficulty, elapsedSec) {
  const conf = ER.DIFFICULTIES[difficulty] || ER.DIFFICULTIES.normal
  const t = Math.max(0, Number(elapsedSec) || 0)
  const speed = Math.min(ER.SPEED_CAP, conf.speed + t * conf.ramp)
  const spawnInterval = Math.max(conf.minGap, conf.spawn - t * 0.008)
  return { speed, spawnInterval }
}

export function playerRect(playerY) {
  return {
    x: ER.PLAYER_X - ER.PLAYER_W / 2,
    y: playerY - ER.PLAYER_H,
    w: ER.PLAYER_W,
    h: ER.PLAYER_H,
  }
}

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function validObstacle(o) {
  if (!o || typeof o !== 'object') return false
  return Number.isInteger(o.id) && o.id > 0
    && Number.isFinite(o.x) && o.x >= -120 && o.x <= ER.W + 120
    && Number.isFinite(o.y) && o.y >= 200 && o.y <= ER.GROUND_Y
    && Number.isFinite(o.w) && o.w >= 10 && o.w <= 40
    && Number.isFinite(o.h) && o.h >= 12 && o.h <= 44
    && (o.kind === 'spike' || o.kind === 'bird')
    && typeof o.dodged === 'boolean'
}

export default class EndlessRunnerEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = ER.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = ER.STATE.IDLE
    this._distance = 0
    this._elapsed = 0
    this._speed = this.conf.speed
    this._maxSpeed = this.conf.speed
    this._playerY = ER.GROUND_Y
    this._playerVy = 0
    this._jumpsUsed = 0
    this._obstacles = []
    this._dodged = 0
    this._spawnT = 0
    this._idSeq = 0
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get distance() { return this._distance }
  get score() { return Math.min(999999, Math.floor(this._distance / 10)) }
  get elapsed() { return this._elapsed }
  get speed() { return this._speed }
  get maxSpeed() { return this._maxSpeed }
  get playerY() { return this._playerY }
  get playerVy() { return this._playerVy }
  get jumpsUsed() { return this._jumpsUsed }
  get obstacles() { return this._obstacles }
  get dodged() { return this._dodged }
  get lastEvent() { return this._lastEvent }
  get conf() { return ER.DIFFICULTIES[this.difficulty] }

  // ---------- 生命周期 ----------
  start() {
    this._distance = 0
    this._elapsed = 0
    this._speed = this.conf.speed
    this._maxSpeed = this.conf.speed
    this._playerY = ER.GROUND_Y
    this._playerVy = 0
    this._jumpsUsed = 0
    this._obstacles = []
    this._dodged = 0
    this._spawnT = 0
    this._idSeq = 0
    this._lastEvent = null
    this._state = ER.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：加速、距离、角色重力、障碍移动生成、碰撞与越过判定 */
  tick(dtMs) {
    if (this._state !== ER.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, ER.MAX_TICK_MS) : 0
    if (!dt) return
    const sec = dt / 1000
    this._elapsed += sec
    const curve = curveFor(this.difficulty, this._elapsed)
    this._speed = curve.speed
    if (this._speed > this._maxSpeed) this._maxSpeed = this._speed
    this._distance += this._speed * sec

    // 角色重力
    if (this._playerY < ER.GROUND_Y || this._playerVy < 0) {
      this._playerVy += this.conf.gravity * sec
      this._playerY += this._playerVy * sec
      if (this._playerY >= ER.GROUND_Y) {
        this._playerY = ER.GROUND_Y
        this._playerVy = 0
        this._jumpsUsed = 0
      }
    }

    // 障碍移动
    for (const o of this._obstacles) {
      o.x -= this._speed * sec
    }
    this._obstacles = this._obstacles.filter((o) => o.x + o.w > -40)

    // 生成
    this._spawnT += dt
    if (this._spawnT >= curve.spawnInterval * 1000) {
      this._spawnT = 0
      this._spawn()
    }

    // 越过判定
    for (const o of this._obstacles) {
      if (!o.dodged && o.x + o.w < ER.PLAYER_X - ER.PLAYER_W / 2) {
        o.dodged = true
        this._dodged += 1
        this._lastEvent = { type: 'pass' }
      }
    }

    // 碰撞
    const rect = playerRect(this._playerY)
    for (const o of this._obstacles) {
      if (overlap(rect, o)) {
        this._lastEvent = { type: 'hit', kind: o.kind }
        this._end('hit')
        return
      }
    }

    this._emit()
  }

  /** 跳跃：地面起跳或空中二段跳，落地重置；非 playing 忽略 */
  jump() {
    if (this._state !== ER.STATE.PLAYING) return false
    if (this._jumpsUsed >= ER.MAX_JUMPS) return false
    const second = this._jumpsUsed >= 1
    this._playerVy = -this.conf.jump * (second ? 0.92 : 1)
    this._jumpsUsed += 1
    this._lastEvent = { type: second ? 'double-jump' : 'jump' }
    this._emit()
    return true
  }

  pause() {
    if (this._state !== ER.STATE.PLAYING) return false
    this._state = ER.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== ER.STATE.PAUSED) return false
    this._state = ER.STATE.PLAYING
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
      score: this.score,
      distance: this._distance,
      elapsed: this._elapsed,
      speed: this._speed,
      maxSpeed: this._maxSpeed,
      playerY: this._playerY,
      playerVy: this._playerVy,
      jumpsUsed: this._jumpsUsed,
      dodged: this._dodged,
      obstacles: this._obstacles.map((o) => ({ ...o })),
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，角色 / 障碍 / 距离还原 */
  restore(save) {
    if (!validateRunnerSave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this._distance = save.distance
    this._elapsed = save.elapsed
    this._speed = save.speed
    this._maxSpeed = Math.max(save.maxSpeed || save.speed, save.speed)
    this._playerY = save.playerY
    this._playerVy = save.playerVy
    this._jumpsUsed = save.jumpsUsed
    this._dodged = save.dodged
    this._obstacles = save.obstacles.map((o) => ({ ...o }))
    this._idSeq = this._obstacles.reduce((mx, o) => Math.max(mx, o.id), 0)
    this._spawnT = 0
    this._lastEvent = null
    this._state = ER.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _spawn() {
    if (this._obstacles.length >= ER.MAX_OBSTACLES) return
    const id = ++this._idSeq
    if (this._rng() < 0.35) {
      const w = 30
      const h = 22
      const gap = 70 + this._rng() * 20
      this._obstacles.push({ id, x: ER.W + 20, y: ER.GROUND_Y - gap - h, w, h, kind: 'bird', dodged: false })
    } else {
      const w = 20 + this._rng() * 10
      const h = 24 + this._rng() * 16
      this._obstacles.push({ id, x: ER.W + 20, y: ER.GROUND_Y - h, w, h, kind: 'spike', dodged: false })
    }
  }

  _end(reason) {
    if (this._state === ER.STATE.OVER) return
    this._state = ER.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this.score,
        distance: Math.floor(this._distance),
        elapsed: this._elapsed,
        dodged: this._dodged,
        maxSpeed: this._maxSpeed,
        difficulty: this.difficulty,
      })
    }
  }

  _emit() {
    if (!this.onState) return
    this.onState({
      state: this._state,
      difficulty: this.difficulty,
      distance: this._distance,
      score: this.score,
      elapsed: this._elapsed,
      speed: this._speed,
      maxSpeed: this._maxSpeed,
      playerY: this._playerY,
      playerVy: this._playerVy,
      jumpsUsed: this._jumpsUsed,
      dodged: this._dodged,
      obstacles: this._obstacles.map((o) => ({ id: o.id, x: o.x, y: o.y, w: o.w, h: o.h, kind: o.kind, dodged: o.dodged })),
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、距离 / 速度 / 角色位置、障碍几何 */
export function validateRunnerSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!ER.DIFFICULTIES[save.difficulty]) return false
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 999999) return false
  if (!Number.isFinite(save.distance) || save.distance < 0 || save.distance > 1000000) return false
  if (!Number.isFinite(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!Number.isFinite(save.speed) || save.speed < 0 || save.speed > ER.SPEED_CAP + 1) return false
  if (!Number.isFinite(save.playerY) || save.playerY < ER.GROUND_Y - 220 || save.playerY > ER.GROUND_Y) return false
  if (!Number.isFinite(save.playerVy) || Math.abs(save.playerVy) > 1400) return false
  if (!Number.isInteger(save.jumpsUsed) || save.jumpsUsed < 0 || save.jumpsUsed > ER.MAX_JUMPS) return false
  if (!Number.isInteger(save.dodged) || save.dodged < 0) return false
  if (!Array.isArray(save.obstacles) || save.obstacles.length > ER.MAX_OBSTACLES + 2) return false
  for (const o of save.obstacles) {
    if (!validObstacle(o)) return false
  }
  return true
}
