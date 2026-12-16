import test from 'node:test'
import assert from 'node:assert/strict'
import JigsawPuzzleEngine, { JP, isSolved, validateJigsawSave } from './JigsawPuzzleEngine.js'

function advance(eng, ms, step = 100) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt)
    left -= dt
  }
}

function newEngine(extra = {}) {
  // rng 恒为 0：洗牌结果完全确定，便于断言
  return new JigsawPuzzleEngine({ difficulty: 'normal', rng: () => 0, ...extra })
}

function range(n) {
  const a = []
  for (let i = 0; i < n; i += 1) a.push(i)
  return a
}

test('isSolved 判定', () => {
  assert.equal(isSolved([]), false)
  assert.equal(isSolved([0, 1, 2]), true)
  assert.equal(isSolved([1, 0, 2]), false)
  assert.equal(isSolved([0, 0]), false)
  assert.equal(isSolved(null), false)
})

test('start 生成合法排列且非已解，重置计数', () => {
  const eng = newEngine()
  eng.start()
  const n = eng.conf.size ** 2
  assert.equal(eng.state, JP.STATE.PLAYING)
  assert.equal(eng.pieces.length, n)
  assert.deepEqual([...eng.pieces].sort((a, b) => a - b), range(n))
  assert.equal(isSolved(eng.pieces), false)
  assert.equal(eng.moves, 0)
  assert.equal(eng.elapsed, 0)
  assert.equal(eng.selected, -1)
})

test('连选两块交换，步数 +1 并清除选中', () => {
  const eng = newEngine()
  eng.start()
  const before = [...eng.pieces]
  assert.equal(eng.select(0), true)
  assert.equal(eng.selected, 0)
  assert.equal(eng.select(1), true)
  assert.equal(eng.selected, -1)
  assert.equal(eng.moves, 1)
  assert.equal(eng.pieces[0], before[1])
  assert.equal(eng.pieces[1], before[0])
})

test('点同一块取消选中', () => {
  const eng = newEngine()
  eng.start()
  eng.select(2)
  assert.equal(eng.selected, 2)
  assert.equal(eng.select(2), true)
  assert.equal(eng.selected, -1)
  assert.equal(eng.moves, 0)
})

test('swap 直接交换两块', () => {
  const eng = newEngine()
  eng.start()
  const before = [...eng.pieces]
  assert.equal(eng.swap(3, 7), true)
  assert.equal(eng.moves, 1)
  assert.equal(eng.pieces[3], before[7])
  assert.equal(eng.pieces[7], before[3])
})

test('swap 同一块视为取消选中且不增加步数', () => {
  const eng = newEngine()
  eng.start()
  eng.select(1)
  assert.equal(eng.swap(1, 1), true)
  assert.equal(eng.moves, 0)
  assert.equal(eng.selected, -1)
})

test('最后一次交换还原即结束且只回调一次', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  const n = eng.conf.size ** 2
  // 摆成只差最后两块交换即可还原
  eng._pieces = [...range(n - 2), n - 1, n - 2]
  assert.equal(eng.swap(n - 2, n - 1), true)
  assert.equal(eng.state, JP.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'solved')
  assert.equal(over[0].size, eng.conf.size)
  assert.ok(over[0].score >= JP.MIN_SCORE)
  advance(eng, 500)
  assert.equal(over.length, 1)
})

test('暂停冻结用时并屏蔽 select / swap', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 1000)
  const t = eng.elapsed
  assert.equal(eng.pause(), true)
  advance(eng, 2000)
  assert.equal(eng.elapsed, t)
  assert.equal(eng.select(0), false)
  assert.equal(eng.swap(0, 1), false)
  assert.equal(eng.resume(), true)
  advance(eng, 1000)
  assert.ok(eng.elapsed > t)
})

test('非 playing 状态 tick 不推进用时', () => {
  const eng = newEngine()
  eng.tick(1000)
  assert.equal(eng.elapsed, 0)
  eng.start()
  eng.pause()
  const t = eng.elapsed
  eng.tick(1000)
  assert.equal(eng.elapsed, t)
})

test('得分公式：步数与用时线性惩罚，有下限', () => {
  const eng = newEngine({ difficulty: 'easy' })
  eng.start()
  eng._moves = 10
  eng._elapsed = 5
  // 800 - 10*12 - 5*3 = 665
  assert.equal(eng._computeScore(), 665)
  eng._moves = 200
  eng._elapsed = 1000
  assert.equal(eng._computeScore(), JP.MIN_SCORE)
})

test('快照保存布局与计数，恢复后进入 paused', () => {
  const eng = newEngine()
  eng.start()
  eng.swap(0, 1)
  eng.select(2)
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= JP.SAVE_MAX_CHARS)
  assert.equal(validateJigsawSave(snap), true)

  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, JP.STATE.PAUSED)
  assert.deepEqual(next.pieces, snap.pieces)
  assert.equal(next.moves, snap.moves)
  assert.equal(next.elapsed, snap.elapsed)
  assert.equal(next.selected, snap.selected)
  assert.equal(next.resume(), true)
})

test('恢复时难度不符或坏档返回 false', () => {
  const eng = newEngine()
  eng.start()
  const snap = eng.getSnapshot()
  const easy = new JigsawPuzzleEngine({ difficulty: 'easy' })
  assert.equal(easy.restore(snap), false)
  assert.equal(newEngine().restore({ ...snap, difficulty: 'nope' }), false)
})

test('validateJigsawSave 拒绝非法存档', () => {
  const eng = newEngine()
  eng.start()
  const base = eng.getSnapshot()
  const n = eng.conf.size ** 2
  assert.equal(validateJigsawSave(base), true)
  assert.equal(validateJigsawSave(null), false)
  assert.equal(validateJigsawSave({ ...base, v: 2 }), false)
  assert.equal(validateJigsawSave({ ...base, difficulty: 'nope' }), false)
  assert.equal(validateJigsawSave({ ...base, pieces: base.pieces.slice(1) }), false)
  assert.equal(validateJigsawSave({ ...base, pieces: base.pieces.map((p) => (p === 0 ? 1 : p)) }), false)
  assert.equal(validateJigsawSave({ ...base, pieces: base.pieces.concat([n]) }), false)
  assert.equal(validateJigsawSave({ ...base, moves: -1 }), false)
  assert.equal(validateJigsawSave({ ...base, moves: 1.5 }), false)
  assert.equal(validateJigsawSave({ ...base, elapsed: -1 }), false)
  assert.equal(validateJigsawSave({ ...base, elapsed: NaN }), false)
  assert.equal(validateJigsawSave({ ...base, selected: -2 }), false)
  assert.equal(validateJigsawSave({ ...base, selected: n }), false)
  assert.equal(validateJigsawSave({ ...base, ts: 0 }), false)
  assert.equal(validateJigsawSave({ ...base, pieces: range(n) }), false) // 已解不算存档
})
