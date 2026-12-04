/**
 * 接水果（Fruit Catch）引擎 — 纯逻辑，无定时器，下落物移动 / 生成 / 碰撞 / 难度曲线由页面 rAF 调 tick(dt, input) 驱动。
 *
 * 玩法：控制底部篮子左右移动，接住从顶部下落的水果得分（连击有倍率、金色水果高分），
 *       接到炸弹扣命，漏接水果清零连击；生命为 0 结束。落速与生成频率随时间递增。
 *
 * 状态机：idle → playing ⇄ paused → over
 * 控制：指针 setBasketX(x) 直接跟随；键盘 tick 时传 {left, right} 匀速移动。
 */

export const FC = Object.freeze({
  W: 360,
  H: 480,
  BASKET_Y: 428,           // 篮子顶 y，也是接住判定线
  BASKET_H: 22,            // 篮子厚度
  ITEM_R: 13,              // 下落物半径
  MAX_ITEMS: 24,           // 同屏下落物上限（性能 + 存档体积）
  SPAWN_MIN: 380,          // 生成间隔下限（ms）
  FALL_MAX: 340,           // 落速上限（px/s）
  BOMB_PROB_CAP: 0.32,     // 炸弹概率上限
  GOLD_PROB: 0.08,         // 金色水果概率
  SCORE_FRUIT: 10,
  SCORE_GOLD: 50,
  COMBO_STEP: 3,           // 每 COMBO_STEP 连击 +5 分奖励
  COMBO_BONUS: 5,
  MAX_TICK_MS: 100,
  SAVE_KEY: 'game-fruit-catch-save-v1',
  BEST_KEY: 'game-fruit-catch-best-v1',
  STATS_KEY: 'game-fruit-catch-stats-v1',
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  POMODORO_MIN: 120,
  STATE: { IDLE: 'idle', PLAYING: 'playing', PAUSED: 'paused', OVER: 'over' },
  DIFFICULTIES: {
    easy: { label: '简单', fall: 90, spawn: 1250, bomb: 0.13, basketW: 82, basketSpeed: 340, lives: 4 },
    normal: { label: '普通', fall: 120, spawn: 1000, bomb: 0.20, basketW: 70, basketSpeed: 380, lives: 3 },
    hard: { label: '困难', fall: 160, spawn: 800, bomb: 0.27, basketW: 60, basketSpeed: 420, lives: 3 },
  },
})

const clamp01 = (v) => Math.min(Math.max(v, 0), 0.999999)
const rand = (rng, min, max) => min + (max - min) * clamp01(Number(rng()) || 0)

/**
 * 随用时递增的难度曲线：落速上升、生成间隔下降、炸弹概率微增，均有上限。
 * 导出供单测直接校验区间与单调性。
 */
export function curveFor(difficulty, elapsedSec) {
  const conf = FC.DIFFICULTIES[difficulty] || FC.DIFFICULTIES.normal
  const t = Math.max(0, Number(elapsedSec) || 0)
  const fallSpeed = Math.min(FC.FALL_MAX, conf.fall + t * 5)
  const spawnInterval = Math.max(FC.SPAWN_MIN, conf.spawn - t * 14)
  const bombProb = Math.min(FC.BOMB_PROB_CAP, conf.bomb + t * 0.002)
  return { fallSpeed, spawnInterval, bombProb }
}

function validItem(it) {
  if (!it || typeof it !== 'object') return false
  return Number.isInteger(it.id) && it.id > 0
    && Number.isFinite(it.x) && it.x >= -50 && it.x <= FC.W + 50
    && Number.isFinite(it.y) && it.y >= -FC.H && it.y <= FC.H + 60
    && Number.isFinite(it.vy) && it.vy > 0 && it.vy <= FC.FALL_MAX * 2
    && (it.kind === 'fruit' || it.kind === 'gold' || it.kind === 'bomb')
}

export default class FruitCatchEngine {
  constructor({ difficulty = 'normal', rng = Math.random, onState, onGameOver, onPause } = {}) {
    this.difficulty = FC.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this._rng = typeof rng === 'function' ? rng : Math.random
    this._state = FC.STATE.IDLE
    this._score = 0
    this._lives = this.conf.lives
    this._combo = 0
    this._maxCombo = 0
    this._fruitsCaught = 0
    this._bombsHit = 0
    this._basketX = FC.W / 2
    this._items = []
    this._spawnT = 0
    this._elapsed = 0
    this._idSeq = 0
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
  get fruitsCaught() { return this._fruitsCaught }
  get bombsHit() { return this._bombsHit }
  get elapsed() { return this._elapsed }
  get basketX() { return this._basketX }
  get items() { return this._items }
  get lastEvent() { return this._lastEvent }
  get conf() { return FC.DIFFICULTIES[this.difficulty] }
  get basketW() { return this.conf.basketW }

  _halfW() { return this.basketW / 2 }

  // ---------- 生命周期 ----------
  start() {
    this._score = 0
    this._lives = this.conf.lives
    this._combo = 0
    this._maxCombo = 0
    this._fruitsCaught = 0
    this._bombsHit = 0
    this._basketX = FC.W / 2
    this._items = []
    this._spawnT = 0
    this._elapsed = 0
    this._idSeq = 0
    this._lastEvent = null
    this._state = FC.STATE.PLAYING
    this._emit()
  }

  /** 页面每帧调用：input = { left, right } 驱动键盘移动；推进下落 / 生成 / 碰撞 / 漏接 */
  tick(dtMs, input) {
    if (this._state !== FC.STATE.PLAYING) return
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? Math.min(dtMs, FC.MAX_TICK_MS) : 0
    if (!dt) return
    const sec = dt / 1000
    this._elapsed += sec
    const conf = this.conf
    const curve = curveFor(this.difficulty, this._elapsed)

    // 键盘移动
    const dir = (input && input.right ? 1 : 0) - (input && input.left ? 1 : 0)
    if (dir !== 0) {
      this._basketX = this._clampX(this._basketX + dir * conf.basketSpeed * sec)
    }

    // 生成
    this._spawnT += dt
    if (this._spawnT >= curve.spawnInterval) {
      this._spawnT = 0
      this._spawn(curve)
    }

    // 推进与碰撞
    const half = this._halfW()
    const next = []
    for (const it of this._items) {
      const prevY = it.y
      it.y += it.vy * sec
      // 接住判定：本帧越过篮子顶线
      if (!it.caught && prevY < FC.BASKET_Y && it.y >= FC.BASKET_Y) {
        if (Math.abs(it.x - this._basketX) <= half + FC.ITEM_R * 0.4) {
          this._handleCatch(it)
          it.caught = true
          continue
        }
      }
      // 漏出底部
      if (it.y - FC.ITEM_R > FC.H) {
        if (!it.caught && it.kind !== 'bomb') this._miss()
        continue
      }
      next.push(it)
    }
    this._items = next

    if (this._state === FC.STATE.PLAYING) this._emit()
  }

  /** 指针控制：篮子直接跟随 x（夹紧） */
  setBasketX(x) {
    if (this._state !== FC.STATE.PLAYING) return false
    if (!Number.isFinite(x)) return false
    this._basketX = this._clampX(x)
    return true
  }

  pause() {
    if (this._state !== FC.STATE.PLAYING) return false
    this._state = FC.STATE.PAUSED
    this._emit()
    if (this.onPause) this.onPause({ reason: 'manual' })
    return true
  }

  resume() {
    if (this._state !== FC.STATE.PAUSED) return false
    this._state = FC.STATE.PLAYING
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
      basketX: this._basketX,
      items: this._items.map((it) => ({ id: it.id, x: it.x, y: it.y, vy: it.vy, kind: it.kind })),
      elapsed: this._elapsed,
      ts: Date.now(),
    }
  }

  /** 恢复存档：回到暂停态，下落物位置与篮子还原 */
  restore(save) {
    if (!validateFruitSave(save)) return false
    if (save.difficulty !== this.difficulty) return false
    this._score = save.score
    this._lives = save.lives
    this._combo = save.combo
    this._maxCombo = Math.max(save.maxCombo || save.combo, save.combo)
    this._basketX = this._clampX(save.basketX)
    this._items = save.items.map((it) => ({ ...it, caught: false }))
    this._idSeq = this._items.reduce((m, it) => Math.max(m, it.id), 0)
    this._elapsed = Math.max(0, Number(save.elapsed) || 0)
    this._spawnT = 0
    this._fruitsCaught = 0
    this._bombsHit = 0
    this._lastEvent = null
    this._state = FC.STATE.PAUSED
    this._emit()
    return true
  }

  // ---------- 内部 ----------
  _clampX(x) {
    const half = this._halfW()
    return Math.min(Math.max(x, half), FC.W - half)
  }

  _spawn(curve) {
    if (this._items.length >= FC.MAX_ITEMS) return
    const r = this._rng()
    let kind
    if (r < curve.bombProb) kind = 'bomb'
    else if (r < curve.bombProb + FC.GOLD_PROB) kind = 'gold'
    else kind = 'fruit'
    const x = rand(this._rng, FC.ITEM_R, FC.W - FC.ITEM_R)
    const vy = curve.fallSpeed * (0.85 + this._rng() * 0.3)
    this._items.push({ id: ++this._idSeq, x, y: -FC.ITEM_R, vy, kind, caught: false })
  }

  _handleCatch(it) {
    if (it.kind === 'bomb') {
      this._lives -= 1
      this._combo = 0
      this._bombsHit += 1
      this._lastEvent = { type: 'bomb', lives: this._lives }
      if (this._lives <= 0) this._end('bomb')
      return
    }
    this._combo += 1
    if (this._combo > this._maxCombo) this._maxCombo = this._combo
    const base = it.kind === 'gold' ? FC.SCORE_GOLD : FC.SCORE_FRUIT
    const bonus = Math.floor(this._combo / FC.COMBO_STEP) * FC.COMBO_BONUS
    const gain = base + bonus
    this._score += gain
    this._fruitsCaught += 1
    this._lastEvent = { type: 'catch', kind: it.kind, gain, combo: this._combo, score: this._score }
  }

  _miss() {
    if (this._combo > 0) {
      this._combo = 0
      this._lastEvent = { type: 'miss', combo: 0 }
    }
  }

  _end(reason) {
    if (this._state === FC.STATE.OVER) return
    this._state = FC.STATE.OVER
    this._emit()
    if (this.onGameOver) {
      this.onGameOver({
        reason,
        score: this._score,
        lives: 0,
        combo: this._combo,
        maxCombo: this._maxCombo,
        fruitsCaught: this._fruitsCaught,
        bombsHit: this._bombsHit,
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
      lives: this._lives,
      combo: this._combo,
      maxCombo: this._maxCombo,
      fruitsCaught: this._fruitsCaught,
      bombsHit: this._bombsHit,
      elapsed: this._elapsed,
      basketX: this._basketX,
      basketW: this.basketW,
      items: this._items.map((it) => ({ id: it.id, x: it.x, y: it.y, kind: it.kind })),
      lastEvent: this._lastEvent,
    })
  }
}

/** 存档校验：版本、难度、分数 / 生命 / 连击关系、篮子位置、物品几何 */
export function validateFruitSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  if (!FC.DIFFICULTIES[save.difficulty]) return false
  if (!Number.isInteger(save.score) || save.score < 0 || save.score > 999999) return false
  if (!Number.isInteger(save.lives) || save.lives < 0 || save.lives > 6) return false
  if (!Number.isInteger(save.combo) || save.combo < 0 || save.combo > 99999) return false
  if (!Number.isInteger(save.maxCombo) || save.maxCombo < save.combo) return false
  if (!Number.isFinite(save.basketX)) return false
  const half = FC.DIFFICULTIES[save.difficulty].basketW / 2
  if (save.basketX < half - 1 || save.basketX > FC.W - half + 1) return false
  if (!Array.isArray(save.items) || save.items.length > FC.MAX_ITEMS + 4) return false
  for (const it of save.items) {
    if (!validItem(it)) return false
  }
  if (!Number.isFinite(save.elapsed) || save.elapsed < 0 || save.elapsed > 86400) return false
  return true
}
