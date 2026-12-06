/**
 * 飞行躲避（Sky Dodge）引擎 — 纯逻辑，无定时器，陨石 / 护盾 / 碰撞 / 难度曲线由页面 rAF 调 tick(dt, input) 驱动。
 *
 * 玩法：操控底部飞船左右穿梭，躲避从顶部落下的陨石；拾取护盾可抵挡一次撞击并进入短暂无敌帧。
 *       存活时间越长陨石越快越密，得分 = 生存时长 × 难度速率 + 护盾拾取奖励。
 *
 * 状态机：idle → playing ⇄ paused → over
 * 控制：指针 setShipX(x) 直接跟随；键盘 tick 时传 {left, right} 匀速移动。
 */

export const SD = Object.freeze({
  W: 360,
  H: 480,
  SHIP_Y: 420,             // 飞船顶 y
  SHIP_W: 32,              // 飞船宽（碰撞矩形）
  SHIP_H: 26,              // 飞船高
  METEOR_R_MIN: 9,
  METEOR_R_MAX: 17,
  SHIELD_R: 10,
  MAX_METEORS: 22,
  MAX_PICKUPS: 4,
  SPAWN_MIN: 300,          // 陨石生成间隔下限（ms）
  FALL_MAX: 460,           // 陨石落速上限（px/s）
  SHIELD_FALL: 85,         // 护盾道具下落速度（px/s）
  SHIELD_FIRST_MIN: 6000,  // 首个护盾生成时间区间（ms）
  SHIELD_FIRST_SPREAD: 4000,
  SHIELD_NEXT_MIN: 8000,
  SHIELD_NEXT_SPREAD: 5000,
  MAX_SHIELDS: 2,
  INVULN_MS: 900,
  SCORE_SHIELD: 30,
  MAX_TICK_MS: 100,
  SAVE_KEY: 'game-sky-dodge-save-v1',
  BEST_KEY: 'game-sky-dodge-best-v1',
  STATS_KEY: 'game-sky-dodge-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', fall: 95, spawn: 1100, shipSpeed: 330, scoreRate: 10 },
    normal: { label: '普通', fall: 130, spawn: 900, shipSpeed: 370, scoreRate: 14 },
    hard: { label: '困难', fall: 170, spawn: 720, shipSpeed: 410, scoreRate: 18 },
  },
})

const clamp01 = (v) => Math.min(Math.max(v, 0), 0.999999)
const rand = (rng, min, max) => min + (max - min) * clamp01(Number(rng()) || 0)

/**
 * 随用时递增的难度曲线：落速上升、生成间隔下降，均有上限/下限。
 * 导出供单测直接校验区间与单调性。
 */
export function curveFor(difficulty, elapsedSec) {
  const conf = SD.DIFFICULTIES[difficulty] || SD.DIFFICULTIES.normal
  const t = Math.max(0, Number(elapsedSec) || 0)
  const fallSpeed = Math.min(SD.FALL_MAX, conf.fall + t * 6)
  const spawnInterval = Math.max(SD.SPAWN_MIN, conf.spawn - t * 18)
  return { fallSpeed, spawnInterval }
}

function validMeteor(it) {
  if (!it || typeof it !== 'object') return false
  return Number.isInteger(it.id) && it.id > 0
    && Number.isFinite(it.x) && it.x >= -50 && it.x <= SD.W + 50
    && Number.isFinite(it.y) && it.y >= -SD.H && it.y <= SD.H + 60
    && Number.isFinite(it.r) && it.r >= SD.METEOR_R_MIN && it.r <= SD.METEOR_R_MAX
    && Number.isFinite(it.vy) && it.vy > 0 && it.vy <= SD.FALL_MAX * 2
}

function validPickup(it) {
  if (!it || typeof it !== 'object') return false
  return Number.isInteger(it.id) && it.id > 0
    && Number.isFinite(it.x) && it.x >= -50 && it.x <= SD.W + 50
    && Number.isFinite(it.y) && it.y >= -SD.H && it.y <= SD.H + 60
    && Number.isFinite(it.vy) && it.vy > 0 && it.vy <= 300
}

export default class SkyDodgeEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = SD.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = SD.STATE.IDLE
    this._elapsed = 0
    this._shields = 0
    this._shieldsPicked = 0
    this._meteorsDodged = 0
    this._shipX = SD.W / 2
    this._meteors = []
    this._pickups = []
    this._spawnT = 0
    this._shieldT = 0
    this._nextShieldAt = 0
    this._invulnMs = 0
    this._idSeq = 0
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get elapsed() { return this._elapsed }
  get shields() { return this._shields }
  get shieldsPicked() { return this._shieldsPicked }
  get meteorsDodged() { return this._meteorsDodged }
  get shipX() { return this._shipX }
  get meteors() { return this._meteors }
  get pickups() { return this._pickups }
  get invulnerable() { return this._invulnMs > 0 }
  get lastEvent() { return this._lastEvent }
  get conf() { return SD.DIFFICULTIES[this.difficulty] }

  /** 生存计分：按难度速率累计生存秒数，拾取护盾每个 +30，取整避免浮点抖动 */
  get score() {
    return Math.floor(this._elapsed * this.conf.scoreRate) + this._shieldsPicked * SD.SCORE_SHIELD
  }

  _halfW() { return SD.SHIP_W / 2 }

  // ---------- 生命周期 ----------
  start() {
    this._elapsed = 0
    this._shields = 0
    this._shieldsPicked = 0
    this._meteorsDodged = 0
    this._shipX = SD.W / 2
    this._meteors = []
    this._pickups = []
    this._spawnT = 0
    this._shieldT = 0
    this._nextShieldAt = SD.SHIELD_FIRST_MIN + this._rng() * SD.SHIELD_FIRST_SPREAD
    this._invulnMs = 0
    this._idSeq = 0
    this._lastEvent = null
    this._state = SD.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：input = { left, right } 驱动键盘移动；推进陨石 / 护盾 / 碰撞 / 生成 */
  tick(dtMs, input) {
    if (this._state !== SD.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, SD.MAX_TICK_MS) : 0
    if (!dt) return
    const sec = dt / 1000
    this._elapsed += sec
    const conf = this.conf
    const curve = curveFor(this.difficulty, this._elapsed)

    // 键盘移动
    const dir = (input && input.right ? 1 : 0) - (input && input.left ? 1 : 0)
    if (dir !== 0) {
      this._shipX = this._clampX(this._shipX + dir * conf.shipSpeed * sec)
    }

    if (this._invulnMs > 0) this._invulnMs = Math.max(0, this._invulnMs - dt)

    // 陨石生成
    this._spawnT += dt
    if (this._spawnT >= curve.spawnInterval) {
      this._spawnT = 0
      this._spawnMeteor(curve)
    }

    // 护盾生成
    this._shieldT += dt
    if (this._shieldT >= this._nextShieldAt) {
      this._shieldT = 0
      this._nextShieldAt = SD.SHIELD_NEXT_MIN + this._rng() * SD.SHIELD_NEXT_SPREAD
      this._spawnPickup()
    }

    // 陨石推进与撞击
    const next = []
    for (const m of this._meteors) {
      m.y += m.vy * sec
      if (m.y - m.r > SD.H) {
        this._meteorsDodged += 1
        continue
      }
      if (this._state === SD.STATE.PLAYING && this._invulnMs <= 0 && this._overlapShip(m.x, m.y, m.r)) {
        this._hitMeteor(m)
        continue
      }
      next.push(m)
    }
    this._meteors = next

    // 护盾道具推进与拾取
    const kept = []
    for (const p of this._pickups) {
      p.y += p.vy * sec
      if (p.y - SD.SHIELD_R > SD.H) continue
      if (this._state === SD.STATE.PLAYING && this._overlapShip(p.x, p.y, SD.SHIELD_R)) {
        this._collectPickup(p)
        continue
      }
      kept.push(p)
    }
    this._pickups = kept

    if (this._state === SD.STATE.PLAYING) this._emit()
  }

  /** 指针控制：飞船直接跟随 x（夹紧） */
  setShipX(x) {
    if (this._state !== SD.STATE.PLAYING) return false
    if (!Number.isFinite(x)) return false
    this._shipX = this._clampX(x)
    return true
  }

  pause() {
    if (this._state !== SD.STATE.PLAYING) return false
    this._state = SD.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== SD.STATE.PAUSED) return false
    this._state = SD.STATE.PLAYING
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
      shields: this._shields,
      shieldsPicked: this._shieldsPicked,
      shipX: this._shipX,
      meteors: this._meteors.map((m) => ({ id: m.id, x: m.x, y: m.y, r: m.r, vy: m.vy })),
      pickups: this._pickups.map((p) => ({ id: p.id, x: p.x, y: p.y, vy: p.vy })),
      elapsed: this._elapsed,
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，陨石 / 道具与飞船位置还原 */
  restore(save) {
    if (!validateSkySave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this._elapsed = Math.max(0, Number(save.elapsed) || 0)
    this._shields = save.shields
    this._shieldsPicked = save.shieldsPicked
    this._shipX = this._clampX(save.shipX)
    this._meteors = save.meteors.map((m) => ({ ...m }))
    this._pickups = save.pickups.map((p) => ({ ...p, r: SD.SHIELD_R }))
    this._idSeq = [...this._meteors, ...this._pickups].reduce((mx, it) => Math.max(mx, it.id), 0)
    this._spawnT = 0
    this._shieldT = 0
    this._nextShieldAt = SD.SHIELD_NEXT_MIN + this._rng() * SD.SHIELD_NEXT_SPREAD
    this._invulnMs = 0
    this._meteorsDodged = 0
    this._lastEvent = null
    this._state = SD.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _clampX(x) {
    const half = this._halfW()
    return Math.min(Math.max(x, half), SD.W - half)
  }

  _spawnMeteor(curve) {
    if (this._meteors.length >= SD.MAX_METEORS) return
    const r = rand(this._rng, SD.METEOR_R_MIN, SD.METEOR_R_MAX)
    const x = rand(this._rng, r, SD.W - r)
    const vy = curve.fallSpeed * (0.85 + this._rng() * 0.35)
    this._meteors.push({ id: ++this._idSeq, x, y: -r, r, vy })
  }

  _spawnPickup() {
    if (this._pickups.length >= SD.MAX_PICKUPS) return
    const x = rand(this._rng, SD.SHIELD_R + 4, SD.W - SD.SHIELD_R - 4)
    this._pickups.push({ id: ++this._idSeq, x, y: -SD.SHIELD_R, r: SD.SHIELD_R, vy: SD.SHIELD_FALL })
  }

  /** 圆形（陨石 / 道具）与飞船矩形的最近点距离判定 */
  _overlapShip(cx, cy, r) {
    const half = this._halfW()
    const left = this._shipX - half
    const right = this._shipX + half
    const top = SD.SHIP_Y
    const bottom = SD.SHIP_Y + SD.SHIP_H
    const nx = Math.min(Math.max(cx, left), right)
    const ny = Math.min(Math.max(cy, top), bottom)
    const dx = cx - nx
    const dy = cy - ny
    return dx * dx + dy * dy <= r * r
  }

  _hitMeteor() {
    if (this._shields > 0) {
      this._shields -= 1
      this._invulnMs = SD.INVULN_MS
      this._lastEvent = { type: 'shield-break', shields: this._shields }
      return
    }
    this._lastEvent = { type: 'hit' }
    this._end('meteor')
  }

  _collectPickup() {
    if (this._shields < SD.MAX_SHIELDS) this._shields += 1
    this._shieldsPicked += 1
    this._lastEvent = { type: 'shield-pick', shields: this._shields }
  }

  _end(reason) {
    if (this._state === SD.STATE.OVER) return
    this._state = SD.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this.score,
        elapsed: this._elapsed,
        shields: this._shields,
        shieldsPicked: this._shieldsPicked,
        meteorsDodged: this._meteorsDodged,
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
      shields: this._shields,
      shieldsPicked: this._shieldsPicked,
      meteorsDodged: this._meteorsDodged,
      elapsed: this._elapsed,
      shipX: this._shipX,
      invulnerable: this._invulnMs > 0,
      meteors: this._meteors.map((m) => ({ id: m.id, x: m.x, y: m.y, r: m.r })),
      pickups: this._pickups.map((p) => ({ id: p.id, x: p.x, y: p.y })),
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、分数 / 护盾 / 用时关系、飞船位置、陨石与道具几何 */
export function validateSkySave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!SD.DIFFICULTIES[save.difficulty]) return false
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 999999) return false
  if (!Number.isInteger(save.shields) || save.shields < 0 || save.shields > SD.MAX_SHIELDS) return false
  if (!Number.isInteger(save.shieldsPicked) || save.shieldsPicked < 0 || save.shieldsPicked > 9999) return false
  if (!Number.isFinite(save.shipX)) return false
  const half = SD.SHIP_W / 2
  if (save.shipX < half - 1 || save.shipX > SD.W - half + 1) return false
  if (!Number.isFinite(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!Array.isArray(save.meteors) || save.meteors.length > SD.MAX_METEORS + 4) return false
  for (const m of save.meteors) {
    if (!validMeteor(m)) return false
  }
  if (!Array.isArray(save.pickups) || save.pickups.length > SD.MAX_PICKUPS + 2) return false
  for (const p of save.pickups) {
    if (!validPickup(p)) return false
  }
  return true
}
