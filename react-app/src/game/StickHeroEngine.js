/**
 * 棍子英雄（Stick Hero）引擎 — 纯逻辑，无定时器，蓄力/旋转/行走/坠落由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：小人站在平台右缘，按住蓄力让木棍向上生长，松手后木棍旋转 90° 搭向右侧缺口；
 *       木棍尖端落在下一块平台范围内即可通行，越过则加分并生成新平台，否则掉进缺口结束。
 *       尖端越靠近平台中心越容易触发「完美」额外加分。
 *
 * 状态机：idle → playing ⇄ paused → over
 * 对局内阶段：aim → stretch → rotate → walk →（成功回到 aim / 失败进入 fall）→ over
 */

export const SH = Object.freeze({
  W: 360,
  H: 480,
  GROUND_Y: 330,          // 平台顶面 y
  PLATFORM_H: 20,         // 平台厚度
  HERO_H: 26,             // 小人高度
  HERO_MARGIN: 20,        // 小人距平台右缘
  ROTATE_MS: 170,         // 木棍放平时长
  FALL_MS: 620,           // 坠落动画时长
  FALL_GRAVITY: 1400,     // 坠落加速度（逻辑单位/秒²）
  FALL_INIT_V: 70,        // 坠落初速度
  MAX_STICK: 320,         // 木棍最大长度
  MAX_TICK_MS: 100,       // 单帧推进上限（防切回页面跳帧）
  PERFECT_RADIUS: 10,     // 落在平台中心 ±10 内判定完美
  FIRST_WIDTH: 110,       // 首块平台宽度
  SAVE_KEY: 'game-stick-hero-save-v1',
  BEST_KEY: 'game-stick-hero-best-v1',
  STATS_KEY: 'game-stick-hero-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  PHASE: { AIM: 'aim', STRETCH: 'stretch', ROTATE: 'rotate', WALK: 'walk', FALL: 'fall' },
  DIFFICULTIES: {
    easy: { label: '简单', gapMin: 60, gapMax: 105, widthMin: 72, widthMax: 110, growth: 150, walkSpeed: 140 },
    normal: { label: '普通', gapMin: 70, gapMax: 120, widthMin: 60, widthMax: 100, growth: 170, walkSpeed: 160 },
    hard: { label: '困难', gapMin: 80, gapMax: 135, widthMin: 52, widthMax: 92, growth: 190, walkSpeed: 180 },
  },
})

const clamp01 = (v) => Math.min(Math.max(v, 0), 0.999999)

const rand = (rng, min, max) => min + (max - min) * clamp01(Number(rng()) || 0)

/**
 * 随得分递增的平台难度区间：缺口变大、平台变窄，均有上限，避免不可通行。
 * 导出供单测直接校验区间。
 */
export function platformLimits(difficulty, score) {
  const conf = SH.DIFFICULTIES[difficulty] || SH.DIFFICULTIES.normal
  const k = Math.min(Math.max(0, Math.floor(Number(score) || 0)), 25)
  const gapMin = conf.gapMin + k * 0.8
  const gapMax = Math.min(conf.gapMax + k, conf.gapMax + 20)
  const widthMin = Math.max(44, conf.widthMin - k * 0.3)
  const widthMax = Math.max(widthMin + 10, conf.widthMax - k * 0.6)
  return { gapMin, gapMax, widthMin, widthMax }
}

function validPlatform(p) {
  if (!p || typeof p !== 'object') return false
  return Number.isFinite(p.x) && Number.isFinite(p.width) && p.x >= 0 && p.width >= 40 && p.width <= 160
}

export default class StickHeroEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = SH.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = SH.STATE.IDLE
    this._phase = SH.PHASE.AIM
    this._score = 0
    this._crossings = 0
    this._perfects = 0
    this._current = { x: 0, width: SH.FIRST_WIDTH }
    this._next = { x: 0, width: 0 }
    this._cameraX = 0
    this._stick = 0
    this._rotateT = 0
    this._walkTarget = 0
    this._landing = null
    this._heroX = 0
    this._heroY = SH.GROUND_Y
    this._fallT = 0
    this._fallV = 0
    this._lastEvent = null

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  // ---------- 只读状态 ----------
  get state() { return this._state }
  get phase() { return this._phase }
  get score() { return this._score }
  get crossings() { return this._crossings }
  get perfects() { return this._perfects }
  get current() { return this._current }
  get next() { return this._next }
  get cameraX() { return this._cameraX }
  get stickLength() { return this._stick }
  get heroX() { return this._heroX }
  get heroY() { return this._heroY }
  get lastEvent() { return this._lastEvent }
  get landing() { return this._landing }
  get pivotX() { return this._current.x + this._current.width }
  get conf() { return SH.DIFFICULTIES[this.difficulty] }
  get stickAngle() {
    if (this._phase === SH.PHASE.ROTATE) {
      return (Math.PI / 2) * (1 - Math.min(this._rotateT / SH.ROTATE_MS, 1))
    }
    if (this._phase === SH.PHASE.AIM || this._phase === SH.PHASE.STRETCH) return Math.PI / 2
    return 0
  }

  // ---------- 生命周期 ----------
  start() {
    this._score = 0
    this._crossings = 0
    this._perfects = 0
    this._current = { x: 0, width: SH.FIRST_WIDTH }
    this._next = this._spawnNext()
    this._cameraX = 0
    this._stick = 0
    this._rotateT = 0
    this._walkTarget = 0
    this._landing = null
    this._heroX = this._current.x + this._current.width - SH.HERO_MARGIN
    this._heroY = SH.GROUND_Y
    this._fallT = 0
    this._fallV = 0
    this._lastEvent = null
    this._phase = SH.PHASE.AIM
    this._state = SH.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：推进蓄力 / 旋转 / 行走 / 坠落与镜头 */
  tick(dtMs) {
    if (this._state !== SH.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, SH.MAX_TICK_MS) : 0
    if (!dt) return
    const sec = dt / 1000
    const conf = this.conf

    if (this._phase === SH.PHASE.STRETCH) {
      this._stick = Math.min(this._stick + conf.growth * sec, SH.MAX_STICK)
    } else if (this._phase === SH.PHASE.ROTATE) {
      this._rotateT += dt
      if (this._rotateT >= SH.ROTATE_MS) this._startWalk()
    } else if (this._phase === SH.PHASE.WALK) {
      this._heroX += conf.walkSpeed * sec
      if (this._heroX >= this._walkTarget) {
        this._heroX = this._walkTarget
        this._finishWalk()
      }
    } else if (this._phase === SH.PHASE.FALL) {
      this._fallT += dt
      this._fallV += SH.FALL_GRAVITY * sec
      this._heroY += this._fallV * sec
      if (this._fallT >= SH.FALL_MS) {
        this._end(this._landing ? this._landing.reason : 'short')
        return
      }
    }

    const follow = Math.min(1, dt / 140)
    this._cameraX += (this._current.x - this._cameraX) * follow
    if (this._cameraX < 0) this._cameraX = 0

    if (this._state === SH.STATE.PLAYING) this._emit()
  }

  // ---------- 操作 ----------
  /** 按住开始蓄力（仅 aim 阶段有效） */
  pressStart() {
    if (this._state !== SH.STATE.PLAYING || this._phase !== SH.PHASE.AIM) return false
    this._stick = 0
    this._phase = SH.PHASE.STRETCH
    this._emit()
    return true
  }

  /** 松手放棍（仅 stretch 阶段有效） */
  pressEnd() {
    if (this._state !== SH.STATE.PLAYING || this._phase !== SH.PHASE.STRETCH) return false
    this._phase = SH.PHASE.ROTATE
    this._rotateT = 0
    this._emit()
    return true
  }

  pause() {
    if (this._state !== SH.STATE.PLAYING) return false
    this._state = SH.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== SH.STATE.PAUSED) return false
    this._state = SH.STATE.PLAYING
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
      crossings: this._crossings,
      perfects: this._perfects,
      current: { x: this._current.x, width: this._current.width },
      next: { x: this._next.x, width: this._next.width },
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到本回合蓄力前，进入 paused 等玩家继续 */
  restore(save) {
    if (!validateStickSave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this._score = save.score
    this._crossings = save.crossings
    this._perfects = save.perfects
    this._current = { x: save.current.x, width: save.current.width }
    this._next = { x: save.next.x, width: save.next.width }
    this._cameraX = this._current.x
    this._stick = 0
    this._rotateT = 0
    this._walkTarget = 0
    this._landing = null
    this._heroX = this._current.x + this._current.width - SH.HERO_MARGIN
    this._heroY = SH.GROUND_Y
    this._fallT = 0
    this._fallV = 0
    this._lastEvent = null
    this._phase = SH.PHASE.AIM
    this._state = SH.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _spawnNext() {
    const lim = platformLimits(this.difficulty, this._score)
    const gap = rand(this._rng, lim.gapMin, lim.gapMax)
    const width = rand(this._rng, lim.widthMin, lim.widthMax)
    return { x: this._current.x + this._current.width + gap, width }
  }

  /** 旋转结束：判定落点，开始沿木棍行走（成功则走到新平台落脚点） */
  _startWalk() {
    const tip = this.pivotX + this._stick
    const p = this._next
    const onPlatform = tip >= p.x && tip <= p.x + p.width
    const perfect = onPlatform && Math.abs(tip - (p.x + p.width / 2)) <= SH.PERFECT_RADIUS
    const reason = tip < p.x ? 'short' : 'long'
    this._landing = { tip, onPlatform, perfect, reason }
    this._walkTarget = onPlatform
      ? Math.max(tip, p.x + p.width - SH.HERO_MARGIN)
      : tip
    this._phase = SH.PHASE.WALK
  }

  /** 行走结束：成功进入下一回合，失败进入坠落动画 */
  _finishWalk() {
    if (this._landing && this._landing.onPlatform) {
      const gain = this._landing.perfect ? 2 : 1
      this._score += gain
      this._crossings += 1
      if (this._landing.perfect) this._perfects += 1
      this._lastEvent = { type: 'cross', gain, perfect: this._landing.perfect, score: this._score }
      this._current = this._next
      this._next = this._spawnNext()
      this._stick = 0
      this._rotateT = 0
      this._landing = null
      this._phase = SH.PHASE.AIM
      this._heroX = this._current.x + this._current.width - SH.HERO_MARGIN
      this._heroY = SH.GROUND_Y
    } else {
      this._phase = SH.PHASE.FALL
      this._fallT = 0
      this._fallV = SH.FALL_INIT_V
      this._lastEvent = { type: 'fall', reason: this._landing ? this._landing.reason : 'short' }
    }
  }

  _end(reason) {
    if (this._state === SH.STATE.OVER) return
    this._state = SH.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        crossings: this._crossings,
        perfects: this._perfects,
        difficulty: this.difficulty,
      })
    }
  }

  _emit() {
    if (!this.onState) return
    this.onState({
      state: this._state,
      phase: this._phase,
      difficulty: this.difficulty,
      score: this._score,
      crossings: this._crossings,
      perfects: this._perfects,
      current: this._current,
      next: this._next,
      cameraX: this._cameraX,
      pivotX: this.pivotX,
      stickLength: this._stick,
      stickAngle: this.stickAngle,
      heroX: this._heroX,
      heroY: this._heroY,
      landing: this._landing,
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、分数关系、两块平台几何与缺口 */
export function validateStickSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!SH.DIFFICULTIES[save.difficulty]) return false
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 999999) return false
  if (!Number.isInteger(save.crossings) || save.crossings < 0 || save.crossings > save.score) return false
  if (!Number.isInteger(save.perfects) || save.perfects < 0 || save.perfects > save.crossings) return false
  if (!validPlatform(save.current) || !validPlatform(save.next)) return false
  const gap = save.next.x - (save.current.x + save.current.width)
  return gap >= 20 && gap <= 400
}
