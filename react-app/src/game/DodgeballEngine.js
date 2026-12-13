/**
 * 躲避球（Dodgeball）引擎 — 纯逻辑，无定时器，敌方球生成 / 飞行 / 碰撞 / 反击 / 过关由页面 rAF 调 tick(dt) 驱动。
 *
 * 玩法：玩家在底部左右移动躲避从顶部斜向飞来的敌方球；冷却就绪时可发射反击球，
 *       反击球击中来球得分。每波球全部生成并清空后进入下一关，球速提升、生成更密。
 *       被敌方球击中扣命（短暂无敌），命数归零或倒计时结束结算。
 *
 * 状态机：idle → playing ⇄ paused → over
 */

export const DB = Object.freeze({
  W: 360,
  H: 480,
  PLAYER_Y: 436,
  PLAYER_R: 14,
  PLAYER_SPEED: 380,
  ENEMY_R: 9,
  SHOT_R: 6,
  SHOT_SPEED: 540,
  SHOT_COOLDOWN: 0.5,
  INVINCIBLE: 0.8,
  BASE_ENEMIES: 8,
  ENEMIES_PER_LEVEL: 2,
  MIN_SPAWN: 0.35,
  SPAWN_STEP: 0.06,
  SPEED_STEP: 30,
  WAVE_BREAK: 0.6,
  FIRST_SPAWN_DELAY: 0.4,
  LEVEL_BONUS: 50,
  HIT_POINTS: 15,
  MAX_TICK_MS: 100,
  SAVE_KEY: 'game-dodgeball-save-v1',
  BEST_KEY: 'game-dodgeball-best-v1',
  STATS_KEY: 'game-dodgeball-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', speed: 180, interval: 1.15, limit: 150, lives: 3 },
    normal: { label: '普通', speed: 220, interval: 0.95, limit: 120, lives: 3 },
    hard: { label: '困难', speed: 270, interval: 0.7, limit: 90, lives: 3 },
  },
})

const clamp = (v, min, max) => Math.min(Math.max(v, min), max)

/** 每关生成数：随关卡递增 */
export function enemiesPerLevel(level) {
  return DB.BASE_ENEMIES + (level - 1) * DB.ENEMIES_PER_LEVEL
}

/** 生成间隔：随关卡递减，下限 0.35s */
export function spawnInterval(conf, level) {
  return Math.max(DB.MIN_SPAWN, conf.interval - (level - 1) * DB.SPAWN_STEP)
}

/** 圆形碰撞：两圆心距 ≤ 半径和 */
function circleHit(ax, ay, ar, bx, by, br) {
  const dx = ax - bx
  const dy = ay - by
  const r = ar + br
  return dx * dx + dy * dy <= r * r
}

function validEnemy(e) {
  if (!e || typeof e !== 'object') return false
  if (!Number.isInteger(e.id) || e.id <= 0) return false
  if (!Number.isFinite(e.x) || e.x < -60 || e.x > DB.W + 60) return false
  if (!Number.isFinite(e.y) || e.y < -120 || e.y > DB.H + 120) return false
  if (!Number.isFinite(e.vx) || Math.abs(e.vx) > 1200) return false
  if (!Number.isFinite(e.vy) || e.vy < 0 || e.vy > 1600) return false
  return true
}

function validShot(s) {
  if (!s || typeof s !== 'object') return false
  if (!Number.isInteger(s.id) || s.id <= 0) return false
  if (!Number.isFinite(s.x) || s.x < -60 || s.x > DB.W + 60) return false
  if (!Number.isFinite(s.y) || s.y < -120 || s.y > DB.H + 120) return false
  return true
}

export default class DodgeballEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = DB.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = DB.STATE.IDLE
    this._score = 0
    this._level = 1
    this._lives = this.conf.lives
    this._remaining = this.conf.limit
    this._elapsed = 0
    this._speed = this.conf.speed
    this._playerX = DB.W / 2
    this._invincible = 0
    this._cooldown = 0
    this._toSpawn = 0
    this._spawnTimer = 0
    this._enemies = []
    this._shots = []
    this._hits = 0
    this._lastEvent = null
    this._nextId = 1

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
  get playerX() { return this._playerX }
  get invincible() { return this._invincible }
  get cooldown() { return this._cooldown }
  get toSpawn() { return this._toSpawn }
  get spawnTimer() { return this._spawnTimer }
  get enemies() { return this._enemies }
  get shots() { return this._shots }
  get hits() { return this._hits }
  get lastEvent() { return this._lastEvent }
  get conf() { return DB.DIFFICULTIES[this.difficulty] }

  // ---------- 生命周期 ----------
  start() {
    this._score = 0
    this._level = 1
    this._lives = this.conf.lives
    this._remaining = this.conf.limit
    this._elapsed = 0
    this._speed = this.conf.speed
    this._playerX = DB.W / 2
    this._invincible = 0
    this._cooldown = 0
    this._toSpawn = enemiesPerLevel(1)
    this._spawnTimer = DB.FIRST_SPAWN_DELAY
    this._enemies = []
    this._shots = []
    this._hits = 0
    this._lastEvent = null
    this._state = DB.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：生成、飞行、碰撞、过关、倒计时 */
  tick(dtMs) {
    if (this._state !== DB.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, DB.MAX_TICK_MS) : 0
    if (!dt) return
    const sec = dt / 1000
    this._elapsed += sec
    this._remaining = Math.max(0, this._remaining - sec)
    this._invincible = Math.max(0, this._invincible - sec)
    this._cooldown = Math.max(0, this._cooldown - sec)

    // 波次生成
    this._spawnTimer -= sec
    while (this._toSpawn > 0 && this._spawnTimer <= 0) {
      this._spawnEnemy()
      this._toSpawn -= 1
      this._spawnTimer += spawnInterval(this.conf, this._level)
    }

    // 敌方球飞行 + 左右墙反弹
    for (const e of this._enemies) {
      e.x += e.vx * sec
      e.y += e.vy * sec
      if (e.x - DB.ENEMY_R < 0) { e.x = DB.ENEMY_R; e.vx = Math.abs(e.vx) }
      else if (e.x + DB.ENEMY_R > DB.W) { e.x = DB.W - DB.ENEMY_R; e.vx = -Math.abs(e.vx) }
    }

    // 反击球上升
    for (const s of this._shots) {
      s.y -= DB.SHOT_SPEED * sec
    }

    const deadEnemies = new Set()
    const deadShots = new Set()

    // 反击球击中敌方球（每帧最多结算一对）
    outer:
    for (const s of this._shots) {
      if (deadShots.has(s.id)) continue
      for (const e of this._enemies) {
        if (deadEnemies.has(e.id)) continue
        if (circleHit(s.x, s.y, DB.SHOT_R, e.x, e.y, DB.ENEMY_R)) {
          deadShots.add(s.id)
          deadEnemies.add(e.id)
          this._score = Math.min(999999, this._score + DB.HIT_POINTS)
          this._hits += 1
          this._lastEvent = { type: 'hit', points: DB.HIT_POINTS }
          break outer
        }
      }
    }

    // 玩家被击中（无敌期间忽略）
    if (this._invincible <= 0) {
      for (const e of this._enemies) {
        if (deadEnemies.has(e.id)) continue
        if (circleHit(this._playerX, DB.PLAYER_Y, DB.PLAYER_R, e.x, e.y, DB.ENEMY_R)) {
          deadEnemies.add(e.id)
          this._lives -= 1
          this._invincible = DB.INVINCIBLE
          this._lastEvent = { type: 'hit-player' }
          break
        }
      }
    }

    // 清理：飞出边界的球 + 碰撞死亡的球
    if (deadEnemies.size || this._enemies.some((e) => e.y - DB.ENEMY_R > DB.H)) {
      this._enemies = this._enemies.filter((e) => !deadEnemies.has(e.id) && e.y - DB.ENEMY_R <= DB.H)
    }
    if (deadShots.size || this._shots.some((s) => s.y + DB.SHOT_R < 0)) {
      this._shots = this._shots.filter((s) => !deadShots.has(s.id) && s.y + DB.SHOT_R >= 0)
    }

    // 命数归零
    if (this._lives <= 0) {
      this._lives = 0
      this._end('lives')
      return
    }

    // 过关：本波生成完毕且场上清空
    if (this._toSpawn === 0 && this._enemies.length === 0) {
      this._level += 1
      this._speed += DB.SPEED_STEP
      this._score = Math.min(999999, this._score + DB.LEVEL_BONUS)
      this._toSpawn = enemiesPerLevel(this._level)
      this._spawnTimer = DB.WAVE_BREAK
      this._lastEvent = { type: 'level', level: this._level }
    }

    if (this._remaining <= 0) {
      this._end('time')
      return
    }
    this._emit()
  }

  /** 发射反击球：冷却就绪时从玩家位置向上飞出 */
  fire() {
    if (this._state !== DB.STATE.PLAYING) return false
    if (this._cooldown > 0) return false
    this._shots.push({
      id: this._nextId += 1,
      x: this._playerX,
      y: DB.PLAYER_Y - DB.PLAYER_R - DB.SHOT_R,
    })
    this._cooldown = DB.SHOT_COOLDOWN
    this._lastEvent = { type: 'fire' }
    this._emit()
    return true
  }

  /** 指针 / 键盘移动玩家：中心夹紧在边界内 */
  setPlayerX(x) {
    if (this._state !== DB.STATE.PLAYING && this._state !== DB.STATE.PAUSED) return false
    if (!Number.isFinite(x)) return false
    this._playerX = clamp(x, DB.PLAYER_R + 4, DB.W - DB.PLAYER_R - 4)
    return true
  }

  pause() {
    if (this._state !== DB.STATE.PLAYING) return false
    this._state = DB.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== DB.STATE.PAUSED) return false
    this._state = DB.STATE.PLAYING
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
      playerX: this._playerX,
      invincible: this._invincible,
      cooldown: this._cooldown,
      toSpawn: this._toSpawn,
      spawnTimer: this._spawnTimer,
      enemies: this._enemies.map((e) => ({ ...e })),
      shots: this._shots.map((s) => ({ ...s })),
      hits: this._hits,
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，玩家 / 球 / 波次 / 关卡还原 */
  restore(save) {
    if (!validateDodgeballSave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this._score = save.score
    this._level = save.level
    this._lives = save.lives
    this._remaining = save.remaining
    this._elapsed = save.elapsed
    this._speed = save.speed
    this._playerX = save.playerX
    this._invincible = save.invincible
    this._cooldown = save.cooldown
    this._toSpawn = save.toSpawn
    this._spawnTimer = save.spawnTimer
    this._enemies = save.enemies.map((e) => ({ ...e }))
    this._shots = save.shots.map((s) => ({ ...s }))
    this._hits = save.hits
    this._nextId = Math.max(
      this._nextId,
      ...save.enemies.map((e) => e.id),
      ...save.shots.map((s) => s.id),
    ) + 1
    this._lastEvent = null
    this._state = DB.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _spawnEnemy() {
    const r = DB.ENEMY_R
    const x = r + this._rng() * (DB.W - 2 * r)
    const vx = (this._rng() * 2 - 1) * (this._speed * 0.6)
    this._enemies.push({
      id: (this._nextId += 1),
      x,
      y: -r,
      vx,
      vy: this._speed,
    })
  }

  _end(reason) {
    if (this._state === DB.STATE.OVER) return
    this._state = DB.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        level: this._level,
        lives: this._lives,
        hits: this._hits,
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
      playerX: this._playerX,
      invincible: this._invincible,
      cooldown: this._cooldown,
      toSpawn: this._toSpawn,
      spawnTimer: this._spawnTimer,
      enemies: this._enemies.map((e) => ({ ...e })),
      shots: this._shots.map((s) => ({ ...s })),
      hits: this._hits,
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、计数关系、玩家与球的几何、波次字段 */
export function validateDodgeballSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!DB.DIFFICULTIES[save.difficulty]) return false
  const conf = DB.DIFFICULTIES[save.difficulty]
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 999999) return false
  if (!Number.isInteger(save.level) || save.level < 1 || save.level > 99) return false
  if (!Number.isInteger(save.lives) || save.lives < 0 || save.lives > conf.lives) return false
  if (!Number.isFinite(save.remaining) || save.remaining < 0 || save.remaining > conf.limit + 0.001) return false
  if (!Number.isFinite(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  if (!Number.isFinite(save.speed) || save.speed < 100 || save.speed > 2000) return false
  if (!Number.isFinite(save.playerX) || save.playerX < 0 || save.playerX > DB.W) return false
  if (!Number.isFinite(save.invincible) || save.invincible < 0 || save.invincible > 5) return false
  if (!Number.isFinite(save.cooldown) || save.cooldown < 0 || save.cooldown > 5) return false
  if (!Number.isInteger(save.toSpawn) || save.toSpawn < 0 || save.toSpawn > 200) return false
  if (!Number.isFinite(save.spawnTimer) || save.spawnTimer < -1 || save.spawnTimer > 10) return false
  if (!Array.isArray(save.enemies) || save.enemies.length > 60) return false
  for (const e of save.enemies) {
    if (!validEnemy(e)) return false
  }
  if (!Array.isArray(save.shots) || save.shots.length > 10) return false
  for (const s of save.shots) {
    if (!validShot(s)) return false
  }
  if (!Number.isInteger(save.hits) || save.hits < 0) return false
  return true
}
