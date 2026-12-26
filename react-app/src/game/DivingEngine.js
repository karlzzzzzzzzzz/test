/**
 * 潜水引擎（纯逻辑，无定时器）
 * 状态机：idle → playing ⇄ paused → over
 * 潜水员持续下潜：障碍从底部升起，珍珠加分、气泡补氧、岩石扣氧；
 * 氧气耗尽或抵达目标深度结束。tick(dt) 由页面 rAF 驱动，内部 ≤1/120s 子步。
 */

export const STATE = {
  IDLE: 'idle',
  PLAYING: 'playing',
  PAUSED: 'paused',
  OVER: 'over',
}

export const DIVE = {
  W: 480,
  H: 270,
  DIVER_Y: 78,
  DIVER_R: 11,
  DIVER_MIN_X: 15,
  DIVER_MAX_X: 465,
  MOVE_SPEED: 220,
  MAX_TICK_MS: 100,
  PHYSICS_STEP: 1 / 120,
  OXYGEN_MAX: 100,
  BUBBLE_OXYGEN: 22,
  PEARL_POINTS: 50,
  COMBO_STEP: 10,
  COMBO_CAP: 5,
  INVULN_TIME: 0.9,
  FINISH_OXYGEN_POINTS: 10,
  DEPTH_SCALE: 0.1,
  SPEED_PER_DEPTH: 0.12,
  SPEED_BONUS_CAP: 60,
  SPAWN_MIN: 0.35,
  SPAWN_DEPTH_DECAY: 0.0004,
  MAX_SPAWNS_PER_STEP: 4,
  MAX_OBSTACLES: 40,
  ROCK_R: 13,
  PEARL_R: 7,
  BUBBLE_R: 9,
  SPAWN_Y_MIN: 300,
  SPAWN_Y_SPAN: 40,
  DESPAWN_Y: -30,
  MAX_COMBO: 99,
  SAVE_KEY: 'game-diving-save-v1',
  BEST_KEY: 'game-diving-best-v1',
  STATS_KEY: 'game-diving-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 24 * 60 * 60 * 1000,
  POMODORO_MIN: 120,
}

export const DIFFICULTIES = {
  easy: { label: '简单', oxygen: 100, drain: 1.9, speed: 85, spawn: 0.95, goalDepth: 220, rockDamage: 20 },
  normal: { label: '普通', oxygen: 100, drain: 2.5, speed: 105, spawn: 0.8, goalDepth: 320, rockDamage: 25 },
  hard: { label: '困难', oxygen: 100, drain: 3.1, speed: 125, spawn: 0.65, goalDepth: 420, rockDamage: 30 },
}

const OBSTACLE_TYPES = ['rock', 'pearl', 'bubble']
const RADIUS = { rock: DIVE.ROCK_R, pearl: DIVE.PEARL_R, bubble: DIVE.BUBBLE_R }

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
const fin = (v) => typeof v === 'number' && Number.isFinite(v)

export function validateDivingSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!DIFFICULTIES[save.difficulty]) return false
  const conf = DIFFICULTIES[save.difficulty]
  if (!fin(save.x) || save.x < DIVE.DIVER_MIN_X || save.x > DIVE.DIVER_MAX_X) return false
  if (!fin(save.oxygen) || save.oxygen <= 0 || save.oxygen > DIVE.OXYGEN_MAX) return false
  if (!fin(save.depth) || save.depth < 0 || save.depth >= conf.goalDepth) return false
  if (!fin(save.score) || save.score < 0 || save.score > 999999) return false
  if (!Number.isInteger(save.pearls) || save.pearls < 0) return false
  if (!Number.isInteger(save.combo) || save.combo < 0 || save.combo > DIVE.MAX_COMBO) return false
  if (!Number.isInteger(save.maxCombo) || save.maxCombo < save.combo || save.maxCombo > DIVE.MAX_COMBO) return false
  if (!Number.isInteger(save.hits) || save.hits < 0) return false
  if (!Number.isInteger(save.bubbles) || save.bubbles < 0) return false
  if (!fin(save.invuln) || save.invuln < 0 || save.invuln > DIVE.INVULN_TIME) return false
  if (!fin(save.elapsed) || save.elapsed < 0) return false
  if (!fin(save.spawnTimer) || save.spawnTimer < 0 || save.spawnTimer > 3) return false
  if (!Number.isInteger(save.nextId) || save.nextId < 0) return false
  if (!Array.isArray(save.obstacles) || save.obstacles.length > DIVE.MAX_OBSTACLES) return false
  for (const ob of save.obstacles) {
    if (!ob || typeof ob !== 'object') return false
    if (!Number.isInteger(ob.id) || ob.id < 0) return false
    if (!OBSTACLE_TYPES.includes(ob.type)) return false
    if (!fin(ob.x) || ob.x < 0 || ob.x > DIVE.W) return false
    if (!fin(ob.y) || ob.y < DIVE.DESPAWN_Y - 10 || ob.y > DIVE.H + 100) return false
    if (!fin(ob.r) || ob.r <= 0 || ob.r > 20) return false
  }
  return true
}

export default class DivingEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.conf = DIFFICULTIES[difficulty] ? DIFFICULTIES[difficulty] : DIFFICULTIES.normal
    this.difficulty = DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this.rng = typeof rng === 'function' ? rng : Math.random
    this.onState = onState
    this.onGameOver = onGameOver
    this.onPause = onPause

    this.state = STATE.IDLE
    this.x = DIVE.W / 2
    this.oxygen = this.conf.oxygen
    this.depth = 0
    this.score = 0
    this.pearls = 0
    this.combo = 0
    this.maxCombo = 0
    this.hits = 0
    this.bubbles = 0
    this.invuln = 0
    this.elapsed = 0
    this.spawnTimer = 0.6
    this.nextId = 1
    this.obstacles = []
    this.won = false
    this.reason = ''
    this.lastEvent = null
    this._targetX = null
    this._dir = 0
    this._eventSeq = 0
  }

  get goalDepth() { return this.conf.goalDepth }
  get speed() {
    const bonus = Math.min(DIVE.SPEED_BONUS_CAP, this.depth * DIVE.SPEED_PER_DEPTH)
    return this.conf.speed + bonus
  }

  _emit(type, data = {}) {
    this._eventSeq += 1
    this.lastEvent = { type, seq: this._eventSeq, ...data }
  }

  _setState(next) {
    if (this.state === next) return
    this.state = next
    if (typeof this.onState === 'function') this.onState(this.getSnapshot())
  }

  start() {
    this.x = DIVE.W / 2
    this.oxygen = this.conf.oxygen
    this.depth = 0
    this.score = 0
    this.pearls = 0
    this.combo = 0
    this.maxCombo = 0
    this.hits = 0
    this.bubbles = 0
    this.invuln = 0
    this.elapsed = 0
    this.spawnTimer = 0.6
    this.nextId = 1
    this.obstacles = []
    this.won = false
    this.reason = ''
    this.lastEvent = null
    this._eventSeq = 0
    this._targetX = null
    this._dir = 0
    this._setState(STATE.PLAYING)
    return true
  }

  /** 指针：设定潜水员目标横坐标 */
  setTargetX(x) {
    if (!fin(x)) return false
    if (this.state !== STATE.PLAYING) return false
    this._targetX = clamp(x, DIVE.DIVER_MIN_X, DIVE.DIVER_MAX_X)
    this._dir = 0
    return true
  }

  /** 键盘：方向驱动，-1 左 / 1 右 */
  setMove(dir) {
    if (!fin(dir)) return false
    if (this.state !== STATE.PLAYING) return false
    this._dir = clamp(dir, -1, 1)
    this._targetX = null
    return true
  }

  tick(dt) {
    if (this.state !== STATE.PLAYING) return false
    if (!fin(dt) || dt <= 0) return false
    let remain = Math.min(dt, DIVE.MAX_TICK_MS) / 1000
    while (remain > 0 && this.state === STATE.PLAYING) {
      const step = Math.min(remain, DIVE.PHYSICS_STEP)
      this._advance(step)
      remain -= step
    }
    return true
  }

  _advance(step) {
    this._moveDiver(step)
    if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - step)

    this.elapsed += step
    const speed = this.speed
    this.depth += speed * step * DIVE.DEPTH_SCALE

    const drain = this.conf.drain * (1 + (this.depth / this.conf.goalDepth) * 0.25)
    this.oxygen = Math.max(0, this.oxygen - drain * step)
    if (this.oxygen <= 0) {
      this._end('oxygen')
      return
    }

    this._spawn(step)
    this._moveObstacles(step, speed)

    if (this.depth >= this.conf.goalDepth) {
      this.depth = this.conf.goalDepth
      this.score += Math.floor(this.oxygen) * DIVE.FINISH_OXYGEN_POINTS
      this._end('finish')
    }
  }

  _moveDiver(step) {
    const speed = DIVE.MOVE_SPEED
    if (this._dir !== 0) {
      this.x = clamp(this.x + this._dir * speed * step, DIVE.DIVER_MIN_X, DIVE.DIVER_MAX_X)
    } else if (this._targetX !== null) {
      const dx = this._targetX - this.x
      const maxStep = speed * step
      if (Math.abs(dx) <= maxStep) this.x = this._targetX
      else this.x += Math.sign(dx) * maxStep
      this.x = clamp(this.x, DIVE.DIVER_MIN_X, DIVE.DIVER_MAX_X)
    }
  }

  _spawn(step) {
    this.spawnTimer -= step
    let count = 0
    while (this.spawnTimer <= 0 && count < DIVE.MAX_SPAWNS_PER_STEP && this.obstacles.length < DIVE.MAX_OBSTACLES) {
      this.obstacles.push(this._makeObstacle())
      const interval = Math.max(DIVE.SPAWN_MIN, this.conf.spawn - this.depth * DIVE.SPAWN_DEPTH_DECAY)
      this.spawnTimer += interval
      count += 1
    }
  }

  _makeObstacle() {
    const roll = this.rng()
    const type = roll < 0.44 ? 'rock' : roll < 0.78 ? 'pearl' : 'bubble'
    const x = 24 + this.rng() * (DIVE.W - 48)
    const y = DIVE.SPAWN_Y_MIN + this.rng() * DIVE.SPAWN_Y_SPAN
    const ob = { id: this.nextId, type, x, y, r: RADIUS[type] }
    this.nextId += 1
    return ob
  }

  _moveObstacles(step, speed) {
    const list = this.obstacles
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const ob = list[i]
      ob.y -= speed * step
      if (ob.y < DIVE.DESPAWN_Y) {
        list.splice(i, 1)
        continue
      }
      const dx = ob.x - this.x
      const dy = ob.y - DIVE.DIVER_Y
      const reach = ob.r + DIVE.DIVER_R
      if (dx * dx + dy * dy <= reach * reach) {
        list.splice(i, 1)
        if (ob.type === 'rock') this._hitRock()
        else if (ob.type === 'pearl') this._collectPearl()
        else this._collectBubble()
        if (this.state !== STATE.PLAYING) return
      }
    }
  }

  _hitRock() {
    if (this.invuln > 0) return
    this.oxygen = Math.max(0, this.oxygen - this.conf.rockDamage)
    this.combo = 0
    this.hits += 1
    this.invuln = DIVE.INVULN_TIME
    this._emit('hit', { hits: this.hits, oxygen: this.oxygen })
    if (this.oxygen <= 0) this._end('oxygen')
  }

  _collectPearl() {
    this.pearls += 1
    this.combo = Math.min(DIVE.MAX_COMBO, this.combo + 1)
    this.maxCombo = Math.max(this.maxCombo, this.combo)
    const gain = DIVE.PEARL_POINTS + Math.min(this.combo - 1, DIVE.COMBO_CAP) * DIVE.COMBO_STEP
    this.score += gain
    this._emit('pearl', { pearls: this.pearls, combo: this.combo, gain })
  }

  _collectBubble() {
    this.bubbles += 1
    this.oxygen = Math.min(DIVE.OXYGEN_MAX, this.oxygen + DIVE.BUBBLE_OXYGEN)
    this._emit('bubble', { bubbles: this.bubbles, oxygen: Math.round(this.oxygen) })
  }

  _end(reason) {
    if (this.state === STATE.OVER) return
    this.reason = reason
    this.won = reason === 'finish'
    this._setState(STATE.OVER)
    if (typeof this.onGameOver === 'function') {
      this.onGameOver({
        score: Math.round(this.score),
        depth: Math.round(this.depth * 10) / 10,
        oxygen: Math.max(0, Math.round(this.oxygen * 10) / 10),
        pearls: this.pearls,
        combo: this.combo,
        maxCombo: this.maxCombo,
        hits: this.hits,
        bubbles: this.bubbles,
        elapsed: Math.round(this.elapsed * 10) / 10,
        reason,
        won: this.won,
        difficulty: this.difficulty,
      })
    }
  }

  pause() {
    if (this.state !== STATE.PLAYING) return false
    this._setState(STATE.PAUSED)
    if (typeof this.onPause === 'function') this.onPause()
    return true
  }

  resume() {
    if (this.state !== STATE.PAUSED) return false
    this._setState(STATE.PLAYING)
    return true
  }

  dispose() {
    this._targetX = null
    this._dir = 0
  }

  getSnapshot() {
    return {
      v: 1,
      difficulty: this.difficulty,
      state: this.state,
      x: this.x,
      oxygen: this.oxygen,
      depth: this.depth,
      score: Math.round(this.score),
      pearls: this.pearls,
      combo: this.combo,
      maxCombo: Math.max(this.maxCombo, this.combo),
      hits: this.hits,
      bubbles: this.bubbles,
      invuln: this.invuln,
      elapsed: this.elapsed,
      spawnTimer: this.spawnTimer,
      nextId: this.nextId,
      obstacles: this.obstacles.map((o) => ({ id: o.id, type: o.type, x: o.x, y: o.y, r: o.r })),
      ts: Date.now(),
    }
  }

  restore(save) {
    if (!validateDivingSave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this.conf = DIFFICULTIES[save.difficulty]
    this.x = save.x
    this.oxygen = save.oxygen
    this.depth = save.depth
    this.score = save.score
    this.pearls = save.pearls
    this.combo = save.combo
    this.maxCombo = Math.max(save.maxCombo, save.combo)
    this.hits = save.hits
    this.bubbles = save.bubbles
    this.invuln = save.invuln
    this.elapsed = save.elapsed
    this.spawnTimer = save.spawnTimer
    this.nextId = save.nextId
    this.obstacles = save.obstacles.map((o) => ({ id: o.id, type: o.type, x: o.x, y: o.y, r: o.r }))
    this.won = false
    this.reason = ''
    this.lastEvent = null
    this._eventSeq = 0
    this._targetX = null
    this._dir = 0
    this.state = STATE.PAUSED
    if (typeof this.onState === 'function') this.onState(this.getSnapshot())
    return true
  }
}
