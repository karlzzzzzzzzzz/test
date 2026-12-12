/**
 * 弹球打靶（Pinball Target）引擎 — 纯逻辑，无定时器，弹球飞行 / 四壁与挡板反弹 / 靶块碰撞由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：挡板左右移动接球，弹球在墙壁与靶块之间反弹，击碎靶块得分；
 *       清空全部靶块进入下一关（球速提升），球落底扣命，命数归零或倒计时结束结算。
 *
 * 状态机：idle → playing ⇄ paused → over
 */

export const PT = Object.freeze({
  W: 360,
  H: 480,
  BALL_R: 6,
  PADDLE_Y: 432,
  PADDLE_H: 12,
  BRICK_TOP: 64,
  BRICK_COLS: 6,
  BRICK_GAP: 4,
  BRICK_SIDE: 16,
  BRICK_H: 18,
  MAX_BRICK_ROWS: 5,
  BASE_ROWS: 3,
  SPEED_STEP: 25,
  SPEED_CAP: 700,
  PADDLE_MIN_VX: 40,
  MAX_BRICK_BOUNCE: 60,      // 挡板反弹最大偏角（度）
  LAUNCH_DEG: 25,
  MAX_TICK_MS: 100,
  SAVE_KEY: 'game-pinball-target-save-v1',
  BEST_KEY: 'game-pinball-target-best-v1',
  STATS_KEY: 'game-pinball-target-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  LEVEL_BONUS: 50,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', paddleW: 96, speed: 280, lives: 3, limit: 150 },
    normal: { label: '普通', paddleW: 84, speed: 300, lives: 3, limit: 120 },
    hard: { label: '困难', paddleW: 74, speed: 330, lives: 3, limit: 90 },
  },
})

const clamp = (v, min, max) => Math.min(Math.max(v, min), max)

/** 靶块宽度由画布宽度与列数推导 */
export function brickWidth() {
  return (PT.W - PT.BRICK_SIDE * 2 - (PT.BRICK_COLS - 1) * PT.BRICK_GAP) / PT.BRICK_COLS
}

/** 关卡对应靶块行数：随关卡递增，上限 5 行 */
export function rowsForLevel(level) {
  return Math.min(PT.MAX_BRICK_ROWS, PT.BASE_ROWS + level - 1)
}

/** 单块靶块分值：越靠上越高 */
export function brickPoints(rows, row) {
  return 10 + (rows - 1 - row) * 5
}

function buildBricks(level) {
  const rows = rowsForLevel(level)
  const bw = brickWidth()
  const bricks = []
  let id = 0
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < PT.BRICK_COLS; c += 1) {
      bricks.push({
        id: ++id,
        row: r,
        col: c,
        x: PT.BRICK_SIDE + c * (bw + PT.BRICK_GAP),
        y: PT.BRICK_TOP + r * (PT.BRICK_H + PT.BRICK_GAP),
        w: bw,
        h: PT.BRICK_H,
      })
    }
  }
  return bricks
}

function validBrick(b) {
  if (!b || typeof b !== 'object') return false
  return Number.isInteger(b.id) && b.id > 0
    && Number.isInteger(b.row) && b.row >= 0 && b.row < PT.MAX_BRICK_ROWS
    && Number.isInteger(b.col) && b.col >= 0 && b.col < PT.BRICK_COLS
    && Number.isFinite(b.x) && b.x >= 0 && b.x <= PT.W
    && Number.isFinite(b.y) && b.y >= PT.BRICK_TOP - 1 && b.y <= PT.PADDLE_Y
    && Number.isFinite(b.w) && b.w > 10 && b.w <= PT.W
    && Number.isFinite(b.h) && b.h > 6 && b.h <= 40
}

export default class PinballTargetEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = PT.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = PT.STATE.IDLE
    this._score = 0
    this._level = 1
    this._lives = this.conf.lives
    this._remaining = this.conf.limit
    this._elapsed = 0
    this._speed = this.conf.speed
    this._paddleX = PT.W / 2
    this._ball = { x: PT.W / 2, y: PT.PADDLE_Y - PT.BALL_R - 1, vx: 0, vy: 0, attached: true }
    this._bricks = []
    this._bricksBroken = 0
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get score() { return this._score }
  get level() { return this._level }
  get lives() { return this._lives }
  get remaining() { return this._remaining }
  get elapsed() { return this._elapsed }
  get speed() { return this._speed }
  get paddleX() { return this._paddleX }
  get paddleW() { return this.conf.paddleW }
  get ball() { return this._ball }
  get bricks() { return this._bricks }
  get bricksBroken() { return this._bricksBroken }
  get brickRows() { return rowsForLevel(this._level) }
  get lastEvent() { return this._lastEvent }
  get conf() { return PT.DIFFICULTIES[this.difficulty] }

  // ---------- 生命周期 ----------
  start() {
    this._score = 0
    this._level = 1
    this._lives = this.conf.lives
    this._remaining = this.conf.limit
    this._elapsed = 0
    this._speed = this.conf.speed
    this._paddleX = PT.W / 2
    this._bricks = buildBricks(1)
    this._bricksBroken = 0
    this._lastEvent = null
    this._attachBall()
    this._state = PT.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：弹球物理、反弹、靶块碰撞、掉球、倒计时 */
  tick(dtMs) {
    if (this._state !== PT.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, PT.MAX_TICK_MS) : 0
    if (!dt) return
    const sec = dt / 1000
    this._elapsed += sec
    this._remaining = Math.max(0, this._remaining - sec)

    const ball = this._ball
    if (ball.attached) {
      ball.x = this._paddleX
      ball.y = PT.PADDLE_Y - PT.BALL_R - 1
    } else {
      const prevY = ball.y
      ball.x += ball.vx * sec
      ball.y += ball.vy * sec
      const r = PT.BALL_R

      // 左右墙与顶墙
      if (ball.x - r < 0) {
        ball.x = r
        ball.vx = Math.abs(ball.vx)
      } else if (ball.x + r > PT.W) {
        ball.x = PT.W - r
        ball.vx = -Math.abs(ball.vx)
      }
      if (ball.y - r < 0) {
        ball.y = r
        ball.vy = Math.abs(ball.vy)
      }

      // 挡板反弹
      const halfW = this.paddleW / 2
      if (ball.vy > 0
        && prevY + r <= PT.PADDLE_Y
        && ball.y + r >= PT.PADDLE_Y
        && Math.abs(ball.x - this._paddleX) <= halfW + r) {
        const offset = clamp((ball.x - this._paddleX) / halfW, -1, 1)
        const angle = (offset * PT.MAX_BRICK_BOUNCE * Math.PI) / 180
        let vx = Math.sin(angle) * this._speed
        if (Math.abs(vx) < PT.PADDLE_MIN_VX) {
          vx = (offset < 0 ? -1 : 1) * PT.PADDLE_MIN_VX
        }
        ball.vx = vx
        ball.vy = -Math.abs(Math.cos(angle) * this._speed)
        ball.y = PT.PADDLE_Y - r - 1
        this._lastEvent = { type: 'paddle' }
      }

      // 靶块碰撞（每帧最多碎一块，按最小穿透轴反弹）
      for (let i = 0; i < this._bricks.length; i += 1) {
        const b = this._bricks[i]
        if (ball.x + r <= b.x || ball.x - r >= b.x + b.w || ball.y + r <= b.y || ball.y - r >= b.y + b.h) continue
        const overlapX = Math.min(ball.x + r - b.x, b.x + b.w - (ball.x - r))
        const overlapY = Math.min(ball.y + r - b.y, b.y + b.h - (ball.y - r))
        if (overlapX < overlapY) {
          ball.vx = -ball.vx
          ball.x += ball.vx > 0 ? overlapX : -overlapX
        } else {
          ball.vy = -ball.vy
          ball.y += ball.vy > 0 ? overlapY : -overlapY
        }
        const points = brickPoints(this.brickRows, b.row)
        this._bricks.splice(i, 1)
        this._bricksBroken += 1
        this._score = Math.min(999999, this._score + points)
        this._lastEvent = { type: 'brick', points }
        break
      }

      // 掉球
      if (ball.y - r > PT.H) {
        this._lives -= 1
        this._lastEvent = { type: 'lost-ball' }
        if (this._lives <= 0) {
          this._lives = 0
          this._end('lives')
          return
        }
        this._attachBall()
      }
    }

    // 过关：靶块清空
    if (this._bricks.length === 0) {
      this._level += 1
      this._speed = Math.min(PT.SPEED_CAP, this._speed + PT.SPEED_STEP)
      this._score = Math.min(999999, this._score + PT.LEVEL_BONUS)
      this._bricks = buildBricks(this._level)
      this._attachBall()
      this._lastEvent = { type: 'level', level: this._level }
    }

    if (this._remaining <= 0) {
      this._end('time')
      return
    }
    this._emit()
  }

  /** 发射弹球：吸附状态下以 ±25° 向上飞出 */
  launch() {
    if (this._state !== PT.STATE.PLAYING) return false
    if (!this._ball.attached) return false
    const rad = (PT.LAUNCH_DEG * Math.PI) / 180
    const dir = this._rng() < 0.5 ? -1 : 1
    this._ball = {
      x: this._paddleX,
      y: PT.PADDLE_Y - PT.BALL_R - 1,
      vx: dir * Math.sin(rad) * this._speed,
      vy: -Math.cos(rad) * this._speed,
      attached: false,
    }
    this._lastEvent = { type: 'launch' }
    this._emit()
    return true
  }

  /** 指针 / 键盘移动挡板：中心夹紧在边界内，吸附球跟随 */
  setPaddleX(x) {
    if (this._state !== PT.STATE.PLAYING && this._state !== PT.STATE.PAUSED) return false
    if (!Number.isFinite(x)) return false
    const halfW = this.paddleW / 2
    this._paddleX = clamp(x, halfW + 4, PT.W - halfW - 4)
    if (this._ball.attached) {
      this._ball.x = this._paddleX
    }
    return true
  }

  pause() {
    if (this._state !== PT.STATE.PLAYING) return false
    this._state = PT.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== PT.STATE.PAUSED) return false
    this._state = PT.STATE.PLAYING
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
      level: this._level,
      lives: this._lives,
      remaining: this._remaining,
      elapsed: this._elapsed,
      speed: this._speed,
      paddleX: this._paddleX,
      ball: { x: this._ball.x, y: this._ball.y, vx: this._ball.vx, vy: this._ball.vy, attached: this._ball.attached },
      bricks: this._bricks.map((b) => ({ ...b })),
      bricksBroken: this._bricksBroken,
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，球 / 挡板 / 靶块 / 关卡还原 */
  restore(save) {
    if (!validatePinballSave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this._score = save.score
    this._level = save.level
    this._lives = save.lives
    this._remaining = save.remaining
    this._elapsed = save.elapsed
    this._speed = save.speed
    this._paddleX = save.paddleX
    this._ball = { ...save.ball }
    this._bricks = save.bricks.map((b) => ({ ...b }))
    this._bricksBroken = save.bricksBroken
    this._lastEvent = null
    this._state = PT.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _attachBall() {
    this._ball = {
      x: this._paddleX,
      y: PT.PADDLE_Y - PT.BALL_R - 1,
      vx: 0,
      vy: 0,
      attached: true,
    }
  }

  _end(reason) {
    if (this._state === PT.STATE.OVER) return
    this._state = PT.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        level: this._level,
        lives: this._lives,
        bricksBroken: this._bricksBroken,
        elapsed: this._elapsed,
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
      level: this._level,
      lives: this._lives,
      remaining: this._remaining,
      elapsed: this._elapsed,
      speed: this._speed,
      paddleX: this._paddleX,
      ball: { x: this._ball.x, y: this._ball.y, vx: this._ball.vx, vy: this._ball.vy, attached: this._ball.attached },
      bricks: this._bricks.map((b) => ({ ...b })),
      bricksBroken: this._bricksBroken,
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、计数关系、挡板与球的几何 */
export function validatePinballSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!PT.DIFFICULTIES[save.difficulty]) return false
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 999999) return false
  if (!Number.isInteger(save.level) || save.level < 1 || save.level > 99) return false
  if (!Number.isInteger(save.lives) || save.lives < 0 || save.lives > PT.DIFFICULTIES[save.difficulty].lives) return false
  if (!Number.isFinite(save.remaining) || save.remaining < 0 || save.remaining > PT.DIFFICULTIES[save.difficulty].limit + 0.001) return false
  if (!Number.isFinite(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!Number.isFinite(save.speed) || save.speed < 100 || save.speed > PT.SPEED_CAP + 1) return false
  if (!Number.isFinite(save.paddleX) || save.paddleX < 0 || save.paddleX > PT.W) return false
  const b = save.ball
  if (!b || typeof b !== 'object') return false
  if (!Number.isFinite(b.x) || b.x < -40 || b.x > PT.W + 40) return false
  if (!Number.isFinite(b.y) || b.y < -80 || b.y > PT.H + 80) return false
  if (!Number.isFinite(b.vx) || Math.abs(b.vx) > 1500) return false
  if (!Number.isFinite(b.vy) || Math.abs(b.vy) > 1500) return false
  if (typeof b.attached !== 'boolean') return false
  if (!Array.isArray(save.bricks) || save.bricks.length > PT.BRICK_COLS * PT.MAX_BRICK_ROWS) return false
  for (const brick of save.bricks) {
    if (!validBrick(brick)) return false
  }
  if (!Number.isInteger(save.bricksBroken) || save.bricksBroken < 0) return false
  return true
}
