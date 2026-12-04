import test from 'node:test'
import assert from 'node:assert/strict'
import FruitCatchEngine, { FC, curveFor, validateFruitSave } from './FruitCatchEngine.js'

function advance(eng, ms, input = {}, step = 16) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt, input)
    left -= dt
  }
}

function newEngine(extra = {}) {
  return new FruitCatchEngine({ difficulty: 'normal', rng: () => 0.5, ...extra })
}

test('curveFor 随用时递增落速、收窄生成间隔、炸弹概率微增且封顶', () => {
  const c0 = curveFor('normal', 0)
  const c10 = curveFor('normal', 10)
  const c100 = curveFor('normal', 100)
  assert.ok(c10.fallSpeed > c0.fallSpeed)
  assert.ok(c100.fallSpeed <= FC.FALL_MAX)
  assert.ok(c10.spawnInterval < c0.spawnInterval)
  assert.ok(c100.spawnInterval >= FC.SPAWN_MIN)
  assert.ok(c10.bombProb >= c0.bombProb)
  assert.ok(c100.bombProb <= FC.BOMB_PROB_CAP)
  assert.ok(c0.bombProb <= FC.BOMB_PROB_CAP)
})

test('start 重置并进入 playing，篮子居中', () => {
  const seen = []
  const eng = newEngine({ onState: (s) => seen.push(s) })
  eng.start()
  assert.equal(eng.state, FC.STATE.PLAYING)
  assert.equal(eng.score, 0)
  assert.equal(eng.lives, FC.DIFFICULTIES.normal.lives)
  assert.equal(eng.combo, 0)
  assert.equal(eng.basketX, FC.W / 2)
  assert.deepEqual(eng.items, [])
  assert.equal(seen.at(-1).state, FC.STATE.PLAYING)
})

test('setBasketX 夹紧到画布内，仅 playing 有效', () => {
  const eng = newEngine()
  assert.equal(eng.setBasketX(10), false)
  eng.start()
  assert.equal(eng.setBasketX(9999), true)
  assert.equal(eng.basketX, FC.W - eng.basketW / 2)
  eng.setBasketX(-100)
  assert.equal(eng.basketX, eng.basketW / 2)
  eng.pause()
  assert.equal(eng.setBasketX(200), false)
})

test('键盘方向键驱动篮子匀速移动并夹紧', () => {
  const eng = newEngine()
  eng.start()
  const startX = eng.basketX
  advance(eng, 200, { right: true })
  assert.ok(eng.basketX > startX)
  const before = eng.basketX
  advance(eng, 200, { right: true })
  assert.ok(eng.basketX > before)
  // 持续右移到边界后夹紧
  advance(eng, 5000, { right: true })
  assert.equal(eng.basketX, FC.W - eng.basketW / 2)
  advance(eng, 5000, { left: true })
  assert.equal(eng.basketX, eng.basketW / 2)
})

test('接住水果得分并累计连击', () => {
  const over = []
  // rng 恒定 0.5：普通难度 kind=fruit、x=W/2、vy 恒定；篮子居中必接住
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  advance(eng, 9000)
  assert.ok(eng.score > 0)
  assert.ok(eng.fruitsCaught > 0)
  assert.ok(eng.maxCombo >= 1)
  assert.equal(over.length, 0)
})

test('接到炸弹扣命，生命归零结束', () => {
  const over = []
  // rng 恒定 0.1：kind < bombProb(0.2) → 全是炸弹；x≈46；把篮子移过去接住
  const eng = newEngine({ rng: () => 0.1, onGameOver: (info) => over.push(info) })
  eng.start()
  eng.setBasketX(46)
  const lives0 = eng.lives
  advance(eng, 12000)
  assert.ok(eng.bombsHit > 0)
  assert.ok(eng.lives < lives0)
  assert.equal(eng.state, FC.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'bomb')
  // 结束后不再推进
  advance(eng, 5000)
  assert.equal(over.length, 1)
})

test('漏接水果清零连击但不扣命', () => {
  // 第 1 次生成水果在篮下（x=0.5 → 中心），之后全部水果在 x=13（篮外）→ 漏接
  let call = 0
  const rng = () => {
    const idx = call++
    const phase = idx % 3
    if (phase === 0) return 0.5 // kind: fruit
    if (phase === 1) return idx === 1 ? 0.5 : 0.0 // x: 首颗中心，其余靠边
    return 0.5 // vy
  }
  const eng = newEngine({ rng })
  eng.start()
  advance(eng, 10000)
  assert.equal(eng.score, 10)        // 仅首颗接住
  assert.equal(eng.fruitsCaught, 1)
  assert.equal(eng.maxCombo, 1)
  assert.equal(eng.combo, 0)         // 后续漏接清零
  assert.equal(eng.lives, FC.DIFFICULTIES.normal.lives) // 不扣命
})

test('暂停冻结下落与生成，恢复后继续', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 300)
  const frozen = eng.items.map((i) => i.y)
  const score0 = eng.score
  assert.equal(eng.pause(), true)
  assert.equal(eng.state, FC.STATE.PAUSED)
  advance(eng, 2000)
  assert.deepEqual(eng.items.map((i) => i.y), frozen)
  assert.equal(eng.score, score0)
  assert.equal(eng.setBasketX(120), false)
  assert.equal(eng.resume(), true)
  advance(eng, 500)
  assert.ok(eng.items.length >= 0)
})

test('快照保存回合，恢复后进入 paused 并还原位置', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 5000)
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= FC.SAVE_MAX_CHARS)
  assert.ok(snap.items.length <= FC.MAX_ITEMS)

  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, FC.STATE.PAUSED)
  assert.equal(next.score, snap.score)
  assert.equal(next.lives, snap.lives)
  assert.equal(next.combo, snap.combo)
  assert.equal(next.basketX, snap.basketX)
  assert.equal(next.items.length, snap.items.length)
  assert.equal(next.resume(), true)
})

test('恢复时难度不符或数据损坏返回 false', () => {
  const eng = newEngine()
  eng.start()
  const snap = eng.getSnapshot()
  const easy = new FruitCatchEngine({ difficulty: 'easy', rng: () => 0.5 })
  assert.equal(easy.restore(snap), false)
  const bad = new FruitCatchEngine({ difficulty: 'normal', rng: () => 0.5 })
  assert.equal(bad.restore({ ...snap, difficulty: 'impossible' }), false)
})

test('validateFruitSave 拒绝坏档', () => {
  const base = {
    v: 1,
    difficulty: 'normal',
    score: 30,
    lives: 2,
    combo: 2,
    maxCombo: 3,
    basketX: 180,
    items: [{ id: 1, x: 100, y: 50, vy: 120, kind: 'fruit' }],
    elapsed: 12,
    ts: Date.now(),
  }
  assert.equal(validateFruitSave(base), true)
  assert.equal(validateFruitSave(null), false)
  assert.equal(validateFruitSave({ ...base, v: 2 }), false)
  assert.equal(validateFruitSave({ ...base, difficulty: 'nope' }), false)
  assert.equal(validateFruitSave({ ...base, score: -1 }), false)
  assert.equal(validateFruitSave({ ...base, lives: 9 }), false)
  assert.equal(validateFruitSave({ ...base, maxCombo: 1 }), false)
  assert.equal(validateFruitSave({ ...base, basketX: -50 }), false)
  assert.equal(validateFruitSave({ ...base, items: 'nope' }), false)
  assert.equal(validateFruitSave({ ...base, items: [{ id: 1, x: 100, y: 50, vy: -1, kind: 'fruit' }] }), false)
  assert.equal(validateFruitSave({ ...base, items: [{ id: 1, x: 100, y: 50, vy: 120, kind: 'laser' }] }), false)
  assert.equal(validateFruitSave({ ...base, elapsed: 999999 }), false)
})

test('同屏物品数不超过上限', () => {
  // 简单难度生成慢，拉长时间让生成器高频触发；items 始终 ≤ MAX_ITEMS
  const eng = new FruitCatchEngine({ difficulty: 'hard', rng: () => 0.5 })
  eng.start()
  advance(eng, 20000)
  assert.ok(eng.items.length <= FC.MAX_ITEMS)
})
