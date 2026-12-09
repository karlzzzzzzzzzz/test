/**
 * Flappy 小鸟（Flappy Bird）引擎 — 纯逻辑，无定时器，重力 / 管道移动 / 生成 / 碰撞判定由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：小鸟受重力下落，点击或空格扇翅上升，穿过管道间隙得分，撞到管道或地面即结束。
 *
 * 状态机：idle → playing ⇄ paused → over
 * 控制：点击画布或空格调用 flap()，小鸟 vy 立即向上。
 */

export const FB = Object.freeze({
  W: 360,
  H: 480,
  BIRD_X: 80,              // 小鸟固定 x 坐标
  BIRD_R: 12,              // 小鸟碰撞半径
  PIPE_W: 60,              // 管道宽度
  GROUND_H: 40,            // 地面高度
  MAX_PIPES: 6,            // 同屏管道上限
  TERMINAL_VY: 600,        // 终端速度（px/s）
  MAX_TICK_MS: 100,
  SAVE_KEY: 'game-flappy-bird-save-v1',
  BEST_KEY: 'game-flappy-bird-best-v1',
  STATS_KEY: 'game-flappy-bird-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', gravity: 500, flap: 300, speed: 100, gap: 150, spawn: 1800 },
    normal: { label: '普通', gravity: 600, flap: 340, speed: 130, gap: 130, spawn: 1600 },
    hard: { label: '困难', gravity: 700, flap: 380, speed: 160, gap: 110, spawn: 1400 },
  },
})

const clamp01 = (v) => Math.min(Math.max(v, 0), 0.999999)
const rand = (rng, min, max) => min + (max - min) * clamp01(Number(rng()) || 0)

function validPipe(p) {
  if (!p || typeof p !== 'object') return false
  return Number.isInteger(p.id) && p.id > 0
    && Number.isFinite(p.x) && p.x >= -FB.PIPE_W - 40 && p.x <= FB.W + 40
    && Number.isFinite(p.gapY) && p.gapY >= 50 && p.gapY <= FB.H - FB.GROUND_H - 50
    && Number.isFinite(p.gapH) && p.gapH >= 80 && p.gapH <= 200
    && typeof p.scored === 'boolean'
}

/** 圆形与矩形的碰撞检测（最近点距离） */
function circleRectHit(cx, cy, r, rx, ry, rw, rh) {
  const nx = Math.min(Math.max(cx, rx), rx + rw)
  const ny = Math.min(Math.max(cy, ry), ry + rh)
  const dx = cx - nx
  const dy = cy - ny
  return dx * dx + dy * dy <= r * r
}

export default class FlappyBirdEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = FB.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = FB.STATE.IDLE
    this._birdY = FB.H / 2
    this._birdVy = 0
    this._pipes = []
    this._score = 0
    this._elapsed = 0
    this._spawnT = 0
    this._idSeq = 0
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get birdY() { return this._birdY }
  get birdVy() { return this._birdVy }
  get pipes() { return this._pipes }
  get score() { return this._score }
  get elapsed() { return this._elapsed }
  get lastEvent() { return this._lastEvent }
  get conf() { return FB.DIFFICULTIES[this.difficulty] }

  // ---------- 生命周期 ----------
  start() {
    this._birdY = FB.H / 2
    this._birdVy = 0
    this._pipes = []
    this._score = 0
    this._elapsed = 0
    this._spawnT = 0
    this._idSeq = 0
    this._lastEvent = null
    this._state = FB.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：推进重力、管道移动、生成、碰撞与计分 */
  tick(dtMs) {
    if (this._state !== FB.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, FB.MAX_TICK_MS) : 0
    if (!dt) return
    const sec = dt / 1000
    this._elapsed += sec
    const conf = this.conf
    const groundY = FB.H - FB.GROUND_H

    // 小鸟物理
    this._birdVy = Math.min(this._birdVy + conf.gravity * sec, FB.TERMINAL_VY)
    this._birdY += this._birdVy * sec
    // 触顶不结束，夹紧
    if (this._birdY < FB.BIRD_R) {
      this._birdY = FB.BIRD_R
      this._birdVy = 0
    }
    // 触地结束
    if (this._birdY >= groundY - FB.BIRD_R) {
      this._birdY = groundY - FB.BIRD_R
      this._lastEvent = { type: 'hit', reason: 'ground' }
      this._end('ground')
      return
    }

    // 管道移动
    for (const p of this._pipes) {
      p.x -= conf.speed * sec
    }

    // 生成新管道
    this._spawnT += dt
    if (this._spawnT >= conf.spawn) {
      this._spawnT = 0
      this._spawnPipe()
    }

    // 移除出界管道
    this._pipes = this._pipes.filter((p) => p.x + FB.PIPE_W > 0)

    // 碰撞判定：小鸟圆 vs 上下管道矩形
    for (const p of this._pipes) {
      const topRect = { x: p.x, y: 0, w: FB.PIPE_W, h: p.gapY }
      const botY = p.gapY + p.gapH
      const botRect = { x: p.x, y: botY, w: FB.PIPE_W, h: groundY - botY }
      if (
        circleRectHit(FB.BIRD_X, this._birdY, FB.BIRD_R, topRect.x, topRect.y, topRect.w, topRect.h)
        || circleRectHit(FB.BIRD_X, this._birdY, FB.BIRD_R, botRect.x, botRect.y, botRect.w, botRect.h)
      ) {
        this._lastEvent = { type: 'hit', reason: 'pipe' }
        this._end('pipe')
        return
      }
    }

    // 通过计分：管道右边缘越过小鸟 x 坐标
    for (const p of this._pipes) {
      if (!p.scored && p.x + FB.PIPE_W < FB.BIRD_X - FB.BIRD_R) {
        p.scored = true
        this._score += 1
        this._lastEvent = { type: 'score', score: this._score }
      }
    }

    this._emit()
  }

  /** 扇翅：小鸟 vy 立即向上 */
  flap() {
    if (this._state !== FB.STATE.PLAYING) return false
    this._birdVy = -this.conf.flap
    this._lastEvent = { type: 'flap' }
    this._emit()
    return true
  }

  pause() {
    if (this._state !== FB.STATE.PLAYING) return false
    this._state = FB.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== FB.STATE.PAUSED) return false
    this._state = FB.STATE.PLAYING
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
      birdY: this._birdY,
      birdVy: this._birdVy,
      pipes: this._pipes.map((p) => ({ id: p.id, x: p.x, gapY: p.gapY, gapH: p.gapH, scored: p.scored })),
      elapsed: this._elapsed,
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，小鸟与管道位置还原 */
  restore(save) {
    if (!validateFlappySave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this._score = save.score
    this._birdY = save.birdY
    this._birdVy = save.birdVy
    this._pipes = save.pipes.map((p) => ({ ...p }))
    this._elapsed = Math.max(0, Number(save.elapsed) || 0)
    this._idSeq = this._pipes.reduce((mx, p) => Math.max(mx, p.id), 0)
    this._spawnT = 0
    this._lastEvent = null
    this._state = FB.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _spawnPipe() {
    if (this._pipes.length >= FB.MAX_PIPES) return
    const gapH = this.conf.gap
    const minY = 50
    const maxY = FB.H - FB.GROUND_H - 50 - gapH
    const gapY = rand(this._rng, minY, maxY)
    this._pipes.push({ id: ++this._idSeq, x: FB.W, gapY, gapH, scored: false })
  }

  _end(reason) {
    if (this._state === FB.STATE.OVER) return
    this._state = FB.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        elapsed: this._elapsed,
        pipesPassed: this._score,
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
      birdY: this._birdY,
      birdVy: this._birdVy,
      elapsed: this._elapsed,
      pipes: this._pipes.map((p) => ({ id: p.id, x: p.x, gapY: p.gapY, gapH: p.gapH, scored: p.scored })),
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、分数、小鸟位置、管道几何 */
export function validateFlappySave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!FB.DIFFICULTIES[save.difficulty]) return false
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 999999) return false
  if (!Number.isFinite(save.birdY) || save.birdY < 0 || save.birdY > FB.H) return false
  if (!Number.isFinite(save.birdVy) || Math.abs(save.birdVy) > FB.TERMINAL_VY * 2) return false
  if (!Array.isArray(save.pipes) || save.pipes.length > FB.MAX_PIPES + 2) return false
  for (const p of save.pipes) {
    if (!validPipe(p)) return false
  }
  if (!Number.isFinite(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  return true
}
