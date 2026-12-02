/**
 * 猜数字（Bulls & Cows）引擎 — 纯逻辑，页面 rAF 驱动用时显示。
 *
 * 谜底：length 位互不重复的数字串（首位可为 0）。
 * 反馈：A = 数字与位置全对；B = 数字正确但位置错。
 * 判负：步数用尽仍未猜中；判胜优先于判负。
 */

export const BC = Object.freeze({
  DIFFICULTIES: {
    easy: { label: '简单', length: 4, maxGuesses: 12 },
    normal: { label: '中等', length: 4, maxGuesses: 10 },
    hard: { label: '困难', length: 5, maxGuesses: 12 },
  },
  STATE: {
    IDLE: 'idle',
    PLAYING: 'playing',
    PAUSED: 'paused',
    WON: 'won',
    LOST: 'lost',
  },
  MAX_HISTORY: 24,
  SAVE_MAX_CHARS: 4096,
  SAVE_TTL_MS: 86400000,
  SAVE_KEY: 'game-bulls-cows-save-v1',
  BEST_KEY: 'game-bulls-cows-best-v1',
  STATS_KEY: 'game-bulls-cows-stats-v1',
  POMODORO_MIN: 120,
})

const DIGITS = '0123456789'

/** 数字串是否为 length 位且互不重复 */
export function isValidSecret(str, length) {
  if (typeof str !== 'string' || str.length !== length) return false
  for (const ch of str) if (!DIGITS.includes(ch)) return false
  return new Set(str).size === str.length
}

/** 校验玩家输入，返回 { ok, value, reason } */
export function validateGuessInput(text, length) {
  const raw = String(text == null ? '' : text).trim()
  if (!raw) return { ok: false, reason: 'empty' }
  if (raw.length !== length) return { ok: false, reason: 'length' }
  if (![...raw].every((ch) => DIGITS.includes(ch))) return { ok: false, reason: 'digits' }
  if (new Set(raw).size !== raw.length) return { ok: false, reason: 'repeat' }
  return { ok: true, value: raw }
}

/** 计算 A / B 反馈（入参需为合法数字串） */
export function evaluateGuess(secret, guess) {
  let a = 0
  let b = 0
  for (let i = 0; i < secret.length; i++) {
    if (secret[i] === guess[i]) a++
    else if (secret.includes(guess[i])) b++
  }
  return { a, b }
}

/** 生成 length 位互不重复的数字串 */
export function generateSecret(length, rng = Math.random) {
  const pool = DIGITS.split('')
  const picked = []
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(rng() * pool.length)
    picked.push(pool.splice(Math.min(idx, pool.length - 1), 1)[0])
  }
  return picked.join('')
}

export default class BullsCowsEngine {
  constructor({ difficulty = 'normal', secret = '', onState, onGameOver, onPause } = {}) {
    const key = BC.DIFFICULTIES[difficulty] ? difficulty : 'normal'
    this.difficulty = key
    this.length = BC.DIFFICULTIES[key].length
    this.maxGuesses = BC.DIFFICULTIES[key].maxGuesses
    this._fixedSecret = isValidSecret(secret, this.length) ? secret : ''
    this._secret = this._fixedSecret
    this._guesses = []
    this._state = BC.STATE.IDLE

    this.onState = onState || null
    this.onGameOver = onGameOver || null
    this.onPause = onPause || null
  }

  get state() { return this._state }
  get guesses() { return this._guesses }
  get secret() { return this._secret }
  get steps() { return this._guesses.length }
  get remaining() { return Math.max(0, this.maxGuesses - this._guesses.length) }

  /** 开局：重置历史并生成谜底 */
  start() {
    this._secret = this._fixedSecret || generateSecret(this.length)
    this._guesses = []
    this._state = BC.STATE.PLAYING
    this._emitState()
  }

  /** 提交一次猜测 */
  submit(text) {
    if (this._state !== BC.STATE.PLAYING) return { ok: false, reason: 'not-playing' }
    const check = validateGuessInput(text, this.length)
    if (!check.ok) return { ok: false, reason: check.reason }
    if (this._guesses.some((g) => g.digits === check.value)) {
      return { ok: false, reason: 'duplicate' }
    }

    const { a, b } = evaluateGuess(this._secret, check.value)
    this._guesses.push({ digits: check.value, a, b })
    if (this._guesses.length > BC.MAX_HISTORY) this._guesses.shift()

    const won = a === this.length
    const ended = won || this._guesses.length >= this.maxGuesses
    const result = {
      ok: true,
      digits: check.value,
      a,
      b,
      won,
      ended,
      steps: this._guesses.length,
      remaining: this.remaining,
    }
    if (ended) this._end(won ? BC.STATE.WON : BC.STATE.LOST)
    else this._emitState()
    return result
  }

  _end(state) {
    this._state = state
    this._emitState()
    if (this.onGameOver) {
      this.onGameOver({
        won: state === BC.STATE.WON,
        secret: this._secret,
        steps: this._guesses.length,
        maxGuesses: this.maxGuesses,
        difficulty: this.difficulty,
      })
    }
  }

  pause() {
    if (this._state === BC.STATE.PLAYING) {
      this._state = BC.STATE.PAUSED
      this._emitState()
      if (this.onPause) this.onPause({ reason: 'manual' })
    }
  }

  resume() {
    if (this._state === BC.STATE.PAUSED) {
      this._state = BC.STATE.PLAYING
      this._emitState()
    }
  }

  _emitState() {
    if (this.onState) {
      this.onState({
        state: this._state,
        steps: this._guesses.length,
        remaining: this.remaining,
        guesses: this._guesses,
      })
    }
  }

  dispose() {
    this.onState = null
    this.onGameOver = null
    this.onPause = null
  }

  /** 存档序列化（只存数字串，恢复时重算 A/B） */
  getSnapshot() {
    return {
      v: 1,
      difficulty: this.difficulty,
      length: this.length,
      maxGuesses: this.maxGuesses,
      secret: this._secret,
      guesses: this._guesses.map((g) => g.digits),
      ts: Date.now(),
    }
  }

  /** 恢复存档：成功后进入 paused，等待玩家继续 */
  restore(save) {
    if (!validateBullsCowsSave(save)) return false
    if (save.length !== this.length || save.maxGuesses !== this.maxGuesses) return false
    if (save.difficulty !== this.difficulty) return false
    this._secret = save.secret
    this._guesses = save.guesses.map((digits) => ({
      digits,
      ...evaluateGuess(this._secret, digits),
    }))
    this._state = BC.STATE.PAUSED
    this._emitState()
    return true
  }
}

/** 存档校验器 */
export function validateBullsCowsSave(save) {
  if (!save || typeof save !== 'object') return false
  if (save.v !== 1) return false
  const conf = BC.DIFFICULTIES[save.difficulty]
  if (!conf) return false
  if (save.length !== conf.length || save.maxGuesses !== conf.maxGuesses) return false
  if (!isValidSecret(save.secret, conf.length)) return false
  if (!Array.isArray(save.guesses)) return false
  if (save.guesses.length > conf.maxGuesses) return false
  if (!save.guesses.every((g) => isValidSecret(g, conf.length))) return false
  if (new Set(save.guesses).size !== save.guesses.length) return false
  return true
}
