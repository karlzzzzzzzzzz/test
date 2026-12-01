/**
 * 见缝插针（Pin Circle）引擎 — 纯逻辑，无定时器，圆盘旋转与飞针进度由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：圆盘匀速旋转（每关方向交替），点击 / 空格从底部向圆盘射针；
 *       针在 FLIGHT_MS 后钉在圆盘正下方位置，若与盘面已有针的夹角 < GAP 则判负；
 *       每关需插入 required 根针，插满过关，速度提升且方向反转，针永久留在盘面。
 *
 * 状态机：idle → playing ⇄ paused → over
 */

export const PIN = Object.freeze({
  W: 20,                            // 逻辑宽度
  H: 22,                            // 逻辑高度
  CX: 10,                           // 圆盘圆心 x
  CY: 9.2,                          // 圆盘圆心 y
  DISC_R: 6.3,                      // 圆盘半径
  PIN_LEN: 2.3,                     // 针露出圆盘的长度
  AIM_ANGLE: Math.PI / 2,           // 落针世界角度（屏幕 y 向下，π/2 = 正下方）
  GAP: (Math.PI * 2) / 28,          // 相邻针最小夹角，28 根均匀铺满一圈
  MAX_PINS: 28,                     // 盘面针数上限
  BASE_SPEED: 0.9,                  // 第 1 关角速度（弧度/秒）
  SPEED_STEP: 0.35,                 // 每关角速度增量
  MAX_SPEED: 3.2,                   // 角速度上限
  FLIGHT_MS: 180,                   // 飞针时长
  COOLDOWN_MS: 120,                 // 落针后的输入冷却
  MAX_TICK_MS: 50,                  // 单帧推进上限（防切回页面跳帧）
  SUBSTEP_MS: 16,                   // 子步长
  BASE_REQUIRED: 3,                 // 第 1 关需插针数
  MAX_REQUIRED: 7,                  // 每关需插针数上限
  MAX_LEVEL: 99,                    // 关卡上限（保险）
  SCORE_PIN: 10,                    // 每根针得分
  SCORE_LEVEL: 50,                  // 过关基础分
  SCORE_LEVEL_STEP: 10,             // 过关分随关卡递增
  SAVE_KEY: 'game-pin-circle-save-v1',
  BEST_KEY: 'game-pin-circle-best-v1',
  STATS_KEY: 'game-pin-circle-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
})

const TAU = Math.PI * 2

/** 角度归一化到 [0, 2π) */
export function normalizeAngle(a) {
  const r = a % TAU
  return r < 0 ? r + TAU : r
}

/** 两角度的最小夹角（0 ~ π） */
export function angleDiff(a, b) {
  const d = Math.abs(normalizeAngle(a) - normalizeAngle(b))
  return Math.min(d, TAU - d)
}

export default class PinCircleEngine {
  constructor({ onState, onGameOver, onPause } = {}) {
    this._state = PIN.STATE.IDLE
    this._level = 1
    this._score = 0
    this._pins = []          // 相对圆盘的针角度（rad，[0,2π)）
    this._inserted = 0       // 本关已插针数
    this._required = PIN.BASE_REQUIRED
    this._discAngle = 0      // 圆盘旋转角
    this._dir = 1            // 旋转方向（+1 顺时针 / -1 逆时针）
    this._flying = null      // { t } 飞针进度（ms）
    this._cooldown = 0       // 输入冷却剩余（ms）
    this._lastEvent = null   // { type: 'hit'|'level'|'collision', ... }
    this._resumeState = PIN.STATE.PLAYING

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get level() { return this._level }
  get score() { return this._score }
  get pins() { return this._pins }
  get discAngle() { return this._discAngle }
  get direction() { return this._dir }
  get inserted() { return this._inserted }
  get required() { return this._required }
  get remaining() { return Math.max(0, this._required - this._inserted) }
  get totalPins() { return this._pins.length }
  get isFlying() { return this._flying !== null }
  get flightProgress() { return this._flying ? Math.min(this._flying.t / PIN.FLIGHT_MS, 1) : 0 }
  get cooldown() { return this._cooldown }
  get lastEvent() { return this._lastEvent }
  get speed() { return Math.min(PIN.BASE_SPEED + (this._level - 1) * PIN.SPEED_STEP, PIN.MAX_SPEED) }
  get canShoot() {
    return this._state === PIN.STATE.PLAYING && !this._flying && this._cooldown <= 0 && this._inserted < this._required
  }

  // ---------- 生命周期 ----------
  start() {
    this._level = 1
    this._score = 0
    this._pins = []
    this._inserted = 0
    this._required = PIN.BASE_REQUIRED
    this._discAngle = 0
    this._dir = 1
    this._flying = null
    this._cooldown = 0
    this._lastEvent = null
    this._state = PIN.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：推进圆盘旋转与飞针进度 */
  tick(dtMs) {
    if (this._state !== PIN.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, PIN.MAX_TICK_MS) : 0
    if (!dt) return
    let rest = dt
    while (rest > 0) {
      const step = Math.min(rest, PIN.SUBSTEP_MS)
      rest -= step
      this._discAngle = normalizeAngle(this._discAngle + this._dir * this.speed * (step / 1000))
      if (this._cooldown > 0) this._cooldown = Math.max(0, this._cooldown - step)
      if (this._flying) {
        this._flying.t += step
        if (this._flying.t >= PIN.FLIGHT_MS) {
          this._flying = null
          this._land()
          if (this._state !== PIN.STATE.PLAYING) break
        }
      }
    }
    if (this._state === PIN.STATE.PLAYING) this._emit()
  }

  // ---------- 操作 ----------
  shoot() {
    if (!this.canShoot) return false
    this._flying = { t: 0 }
    this._emit()
    return true
  }

  pause() {
    if (this._state !== PIN.STATE.PLAYING) return false
    this._resumeState = PIN.STATE.PLAYING
    this._state = PIN.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== PIN.STATE.PAUSED) return false
    this._state = this._resumeState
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
      level: this._level,
      score: this._score,
      discAngle: Number(this._discAngle.toFixed(4)),
      pins: this._pins.map((a) => Number(a.toFixed(4))),
      inserted: this._inserted,
      required: this._required,
      dir: this._dir,
      ts: Date.now(),
    }
  }

  restore(save) {
    if (!validatePinSave(save)) return false
    this._level = save.level
    this._score = save.score
    this._discAngle = normalizeAngle(save.discAngle)
    this._pins = save.pins.map((a) => normalizeAngle(a))
    this._inserted = save.inserted
    this._required = save.required
    this._dir = save.dir
    this._flying = null
    this._cooldown = 0
    this._lastEvent = null
    this._state = PIN.STATE.PAUSED
    this._resumeState = PIN.STATE.PLAYING
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _requiredFor(level) {
    return Math.min(PIN.BASE_REQUIRED + (level - 1), PIN.MAX_REQUIRED)
  }

  /** 飞针落位：夹角冲突判负，否则插针/过关 */
  _land() {
    const rel = normalizeAngle(PIN.AIM_ANGLE - this._discAngle)
    if (this._pins.length >= PIN.MAX_PINS) {
      this._end('collision')
      return
    }
    for (const a of this._pins) {
      if (angleDiff(a, rel) < PIN.GAP) {
        this._end('collision')
        return
      }
    }
    this._pins.push(rel)
    this._inserted += 1
    this._score += PIN.SCORE_PIN

    if (this._inserted >= this._required) {
      const cleared = this._level
      this._score += PIN.SCORE_LEVEL + PIN.SCORE_LEVEL_STEP * cleared
      this._level = Math.min(cleared + 1, PIN.MAX_LEVEL)
      this._inserted = 0
      this._required = this._requiredFor(this._level)
      this._dir = -this._dir
      this._lastEvent = { type: 'level', level: cleared }
    } else {
      this._lastEvent = { type: 'hit' }
    }
    this._cooldown = PIN.COOLDOWN_MS
  }

  _end(reason) {
    this._state = PIN.STATE.OVER
    this._flying = null
    this._cooldown = 0
    this._lastEvent = { type: 'collision' }
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        level: this._level,
        pins: this._pins.length,
      })
    }
  }

  _emit() {
    if (!this.onState) return
    this.onState({
      state: this._state,
      level: this._level,
      score: this._score,
      inserted: this._inserted,
      required: this._required,
      remaining: this.remaining,
      pins: this._pins,
      totalPins: this._pins.length,
      discAngle: this._discAngle,
      speed: this.speed,
      direction: this._dir,
      flying: this._flying !== null,
      canShoot: this.canShoot,
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、关卡、分数、圆盘角度、针角度、本关进度 */
export function validatePinSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!Number.isInteger(save.level) || save.level < 1 || save.level > PIN.MAX_LEVEL) return false
  if (!Number.isInteger(save.score) || save.score < 0) return false
  if (typeof save.discAngle !== 'number' || !Number.isFinite(save.discAngle)) return false
  if (save.discAngle < 0 || save.discAngle >= TAU + 1e-6) return false
  if (!Array.isArray(save.pins) || save.pins.length > PIN.MAX_PINS) return false
  for (const a of save.pins) {
    if (typeof a !== 'number' || !Number.isFinite(a)) return false
    if (a < 0 || a >= TAU + 1e-6) return false
  }
  if (!Number.isInteger(save.required) || save.required < PIN.BASE_REQUIRED || save.required > PIN.MAX_REQUIRED) return false
  if (!Number.isInteger(save.inserted) || save.inserted < 0 || save.inserted >= save.required) return false
  if (save.dir !== 1 && save.dir !== -1) return false
  return true
}
