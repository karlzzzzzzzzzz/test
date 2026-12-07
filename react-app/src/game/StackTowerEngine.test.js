import test from 'node:test'
import assert from 'node:assert/strict'
import StackTowerEngine, { ST, speedFor, validateStackSave } from './StackTowerEngine.js'

function advance(eng, ms, step = 16) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt)
    left -= dt
  }
}

function newEngine(extra = {}) {
  return new StackTowerEngine({ difficulty: 'normal', ...extra })
}

test('speedFor 随层数递增并封顶', () => {
  assert.equal(speedFor('normal', 0), ST.DIFFICULTIES.normal.speed)
  assert.ok(speedFor('normal', 10) > speedFor('normal', 0))
  assert.equal(speedFor('normal', 99999), ST.SPEED_MAX)
  assert.equal(speedFor('easy', 0), ST.DIFFICULTIES.easy.speed)
})

test('start 重置并进入 playing，基座与摆动方块同宽', () => {
  const seen = []
  const eng = newEngine({ onState: (s) => seen.push(s) })
  eng.start()
  assert.equal(eng.state, ST.STATE.PLAYING)
  assert.equal(eng.score, 0)
  assert.equal(eng.placed, 0)
  assert.equal(eng.blocks.length, 1)
  assert.equal(eng.blocks[0].w, ST.BASE_W)
  assert.equal(eng.current.w, ST.BASE_W)
  assert.equal(eng.current.x, 0)
  assert.equal(eng.current.dir, 1)
  assert.equal(seen.at(-1).state, ST.STATE.PLAYING)
})

test('tick 驱动摆动并在左右边界反向', () => {
  const eng = newEngine()
  eng.start()
  const x0 = eng.current.x
  advance(eng, 300)
  assert.ok(eng.current.x > x0)
  // 逼近右边界后反向
  eng.current.x = ST.W - eng.current.w - 1
  eng.tick(100)
  assert.equal(eng.current.x, ST.W - eng.current.w)
  assert.equal(eng.current.dir, -1)
  // 逼近左边界后反向
  eng.current.x = 1
  eng.tick(100)
  assert.equal(eng.current.x, 0)
  assert.equal(eng.current.dir, 1)
})

test('完全对齐落下判定完美，额外加分并累计连击', () => {
  const eng = newEngine()
  eng.start()
  eng.current.x = eng.blocks[0].x
  const res = eng.drop()
  assert.equal(res.ok, true)
  assert.equal(res.perfect, true)
  assert.equal(res.width, ST.BASE_W)
  assert.equal(eng.score, 1 + ST.PERFECT_BONUS)
  assert.equal(eng.placed, 1)
  assert.equal(eng.combo, 1)
  assert.equal(eng.perfects, 1)
  assert.equal(eng.blocks.length, 2)
  assert.equal(eng.current.w, ST.BASE_W)
  assert.equal(eng.current.dir, -1)
  assert.equal(eng.current.x, ST.W - ST.BASE_W)
})

test('部分重叠裁切新宽度，悬空部分丢弃', () => {
  const eng = newEngine()
  eng.start()
  eng.current.x = 40
  const res = eng.drop()
  assert.equal(res.ok, true)
  assert.equal(res.perfect, false)
  assert.equal(res.width, 40)
  assert.equal(eng.blocks.at(-1).w, 40)
  assert.equal(eng.score, 1)
  assert.equal(eng.combo, 0)
  assert.equal(eng.current.w, 40)
  assert.equal(eng.current.x, ST.W - 40)
})

test('完全错开落下结束对局并只回调一次', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  eng.current.x = 0
  const res = eng.drop()
  assert.equal(res.ok, false)
  assert.equal(eng.state, ST.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'miss')
  assert.equal(eng.drop(), null)
  advance(eng, 1000)
  assert.equal(over.length, 1)
})

test('连续完美堆叠提升层数、连击与摆动速度', () => {
  const eng = newEngine()
  eng.start()
  const speed0 = eng.current.speed
  for (let i = 0; i < 3; i += 1) {
    eng.current.x = eng.blocks.at(-1).x
    eng.drop()
  }
  assert.equal(eng.placed, 3)
  assert.equal(eng.score, 3 * (1 + ST.PERFECT_BONUS))
  assert.equal(eng.maxCombo, 3)
  assert.ok(eng.current.speed > speed0)
})

test('暂停冻结摆动位置，暂停中不能落下', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 300)
  const frozen = eng.current.x
  assert.equal(eng.pause(), true)
  assert.equal(eng.state, ST.STATE.PAUSED)
  advance(eng, 2000)
  assert.equal(eng.current.x, frozen)
  assert.equal(eng.drop(), null)
  assert.equal(eng.resume(), true)
  advance(eng, 200)
  assert.notEqual(eng.current.x, frozen)
})

test('快照保存回合，恢复后进入 paused 并还原塔身', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 300)
  eng.current.x = eng.blocks[0].x
  eng.drop()
  advance(eng, 300)
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= ST.SAVE_MAX_CHARS)

  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, ST.STATE.PAUSED)
  assert.equal(next.score, snap.score)
  assert.equal(next.placed, snap.placed)
  assert.equal(next.blocks.length, snap.blocks.length)
  assert.equal(next.current.w, snap.current.w)
  assert.equal(next.current.x, snap.current.x)
  assert.equal(next.resume(), true)
})

test('恢复时难度不符或数据损坏返回 false', () => {
  const eng = newEngine()
  eng.start()
  const snap = eng.getSnapshot()
  const easy = new StackTowerEngine({ difficulty: 'easy' })
  assert.equal(easy.restore(snap), false)
  const bad = new StackTowerEngine({ difficulty: 'normal' })
  assert.equal(bad.restore({ ...snap, difficulty: 'impossible' }), false)
})

test('validateStackSave 拒绝坏档', () => {
  const base = {
    v: 1,
    difficulty: 'normal',
    score: 5,
    placed: 1,
    perfects: 1,
    combo: 1,
    maxCombo: 1,
    blocks: [{ x: 120, w: 120 }, { x: 120, w: 120 }],
    current: { x: 0, w: 120, dir: 1 },
    elapsed: 12,
    ts: Date.now(),
  }
  assert.equal(validateStackSave(base), true)
  assert.equal(validateStackSave(null), false)
  assert.equal(validateStackSave({ ...base, v: 2 }), false)
  assert.equal(validateStackSave({ ...base, difficulty: 'nope' }), false)
  assert.equal(validateStackSave({ ...base, score: -1 }), false)
  assert.equal(validateStackSave({ ...base, perfects: 2 }), false)
  assert.equal(validateStackSave({ ...base, blocks: [] }), false)
  assert.equal(validateStackSave({ ...base, blocks: [{ x: 120, w: 0 }] }), false)
  assert.equal(validateStackSave({ ...base, blocks: [{ x: 300, w: 120 }] }), false)
  assert.equal(validateStackSave({ ...base, current: { x: 0, w: 120, dir: 0 } }), false)
  assert.equal(validateStackSave({ ...base, current: { x: 999, w: 120, dir: 1 } }), false)
  assert.equal(validateStackSave({ ...base, elapsed: 999999 }), false)
})

test('塔身超过保留层数时折叠早期楼层，分数与层数不受影响', () => {
  const eng = newEngine()
  eng.start()
  for (let i = 0; i < ST.KEEP_BLOCKS + 8; i += 1) {
    eng.current.x = eng.blocks.at(-1).x
    eng.drop()
  }
  assert.equal(eng.placed, ST.KEEP_BLOCKS + 8)
  assert.equal(eng.blocks.length, ST.KEEP_BLOCKS)
  assert.equal(eng.score, (ST.KEEP_BLOCKS + 8) * (1 + ST.PERFECT_BONUS))
})
