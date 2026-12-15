import test from 'node:test'
import assert from 'node:assert/strict'
import IceCurlEngine, { IC, aimPower, houseScore, validateIceCurlSave } from './IceCurlEngine.js'

function advance(eng, ms, step = 16) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt)
    left -= dt
  }
}

function settle(eng) {
  let guard = 0
  while (eng.state === IC.STATE.PLAYING && eng.phase === IC.PHASE.SLIDING && guard < 1000) {
    eng.tick(16)
    guard += 1
  }
  assert.ok(guard < 1000, '壶石应在限定步数内停稳')
}

// rng 恒为 0.5：随机弧线为 0，运动轨迹完全确定
function newEngine(extra = {}) {
  return new IceCurlEngine({ difficulty: 'normal', rng: () => 0.5, ...extra })
}

test('houseScore 五环带阈值与坏输入', () => {
  assert.equal(houseScore(0), 5)
  assert.equal(houseScore(10), 5)
  assert.equal(houseScore(10.1), 4)
  assert.equal(houseScore(26.1), 3)
  assert.equal(houseScore(48.1), 2)
  assert.equal(houseScore(70.1), 1)
  assert.equal(houseScore(95.1), 0)
  assert.equal(houseScore(-1), 0)
  assert.equal(houseScore(NaN), 0)
})

test('start 重置并进入 playing / aim', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.state, IC.STATE.PLAYING)
  assert.equal(eng.phase, IC.PHASE.AIM)
  assert.equal(eng.score, 0)
  assert.equal(eng.round, 1)
  assert.equal(eng.throwsInRound, 0)
  assert.equal(eng.totalThrows, 0)
  assert.equal(eng.centers, 0)
  assert.deepEqual(eng.roundScores, [])
  assert.deepEqual(eng.stones, [])
  assert.equal(eng.aim.x, IC.HOUSE_X)
  assert.equal(eng.aim.y, IC.HOUSE_Y)
  assert.equal(eng.canThrow, true)
  assert.equal(eng.nextId, 1)
})

test('aimPower 按拖动距离映射并夹紧', () => {
  assert.equal(aimPower({ x: IC.ORIGIN_X, y: IC.ORIGIN_Y }), 0)
  assert.equal(aimPower({ x: IC.ORIGIN_X, y: IC.ORIGIN_Y - 150 }), 0.5)
  assert.equal(aimPower({ x: IC.ORIGIN_X, y: IC.ORIGIN_Y - 999 }), 1)
  assert.equal(aimPower(null), 0)
})

test('无弧线对准圆心投壶，减速后进入中心环', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.throwStone(), true)
  assert.equal(eng.phase, IC.PHASE.SLIDING)
  assert.equal(eng.totalThrows, 1)
  assert.equal(eng.throwsInRound, 1)
  assert.equal(eng.stones.length, 1)
  assert.equal(eng.stones[0].curl, 0)
  assert.ok(eng.stones[0].vy < 0)
  settle(eng)
  assert.equal(eng.phase, IC.PHASE.AIM)
  assert.equal(eng.stones.length, 1)
  assert.equal(eng.stones[0].vx, 0)
  assert.equal(eng.stones[0].vy, 0)
  const s = eng.stones[0]
  const distance = Math.hypot(s.x - IC.HOUSE_X, s.y - IC.HOUSE_Y)
  assert.ok(distance <= IC.RINGS[0].radius + 1, `圆心距 ${distance}`)
  assert.equal(eng.lastEvent.type, 'ready')
  assert.equal(eng.lastEvent.ringPoints, 5)
  assert.equal(eng.score, 0, '回合未结束不提前计分')
})

test('滑行中不能改瞄准或重复投壶', () => {
  const eng = newEngine()
  eng.start()
  eng.throwStone()
  const before = { ...eng.aim }
  assert.equal(eng.throwStone(), false)
  assert.equal(eng.setAim(50, 80), false)
  assert.deepEqual(eng.aim, before)
  assert.equal(eng.totalThrows, 1)
  settle(eng)
  assert.equal(eng.setAim(50, 80), true)
  assert.equal(eng.throwStone(), true)
  assert.equal(eng.totalThrows, 2)
})

test('setAim 夹紧在可瞄准区域', () => {
  const eng = newEngine()
  eng.start()
  eng.setAim(-100, -100)
  assert.equal(eng.aim.x, IC.AIM_PAD_X)
  assert.equal(eng.aim.y, IC.AIM_MIN_Y)
  eng.setAim(9999, 9999)
  assert.equal(eng.aim.x, IC.W - IC.AIM_PAD_X)
  assert.equal(eng.aim.y, IC.ORIGIN_Y - IC.MIN_THROW_DIST)
  eng.setAim(120, 180)
  assert.equal(eng.aim.x, 120)
  assert.equal(eng.aim.y, 180)
})

test('随机弧线产生横向加速度', () => {
  const eng = newEngine({ rng: () => 1 })
  eng.start()
  eng.throwStone()
  advance(eng, 200)
  assert.equal(eng.stones[0].curl, eng.conf.curl)
  assert.ok(eng.stones[0].vx > 0)
})

test('壶石碰撞可推动已停稳壶石且坐标有限', () => {
  const eng = newEngine()
  eng.start()
  eng._stones = [
    { id: 1, x: 180, y: 200, vx: 0, vy: -180, curl: 0 },
    { id: 2, x: 180, y: 165, vx: 0, vy: 0, curl: 0 },
  ]
  eng._nextId = 3
  eng._throwsInRound = 1
  eng._totalThrows = 1
  eng._phase = IC.PHASE.SLIDING
  advance(eng, 250)
  assert.ok(eng.stones[1].vy < 0, '被碰壶石应向上运动')
  for (const s of eng.stones) {
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y))
    assert.ok(Number.isFinite(s.vx) && Number.isFinite(s.vy))
  }
})

test('左右边墙反弹并衰减横向速度', () => {
  const eng = newEngine()
  eng.start()
  eng._stones = [{ id: 1, x: 12, y: 240, vx: -100, vy: -60, curl: 0 }]
  eng._nextId = 2
  eng._throwsInRound = 1
  eng._totalThrows = 1
  eng._phase = IC.PHASE.SLIDING
  eng.tick(32)
  assert.ok(eng.stones[0].x >= IC.STONE_R)
  assert.ok(eng.stones[0].vx > 0)
  assert.ok(eng.stones[0].vx <= 100 * IC.WALL_RESTITUTION)
})

test('回合投完统一计分，等待后清场进入下一回合', () => {
  const eng = newEngine()
  eng.start()
  for (let i = 0; i < eng.conf.stones; i += 1) {
    assert.equal(eng.throwStone(), true)
    settle(eng)
  }
  assert.equal(eng.phase, IC.PHASE.ROUND_END)
  assert.equal(eng.round, 1)
  assert.equal(eng.throwsInRound, eng.conf.stones)
  assert.equal(eng.roundScores.length, 1)
  assert.equal(eng.score, eng.roundScores[0])
  assert.equal(eng.lastEvent.type, 'round')
  assert.equal(eng.throwStone(), false)
  advance(eng, 1700)
  assert.equal(eng.round, 2)
  assert.equal(eng.phase, IC.PHASE.AIM)
  assert.equal(eng.throwsInRound, 0)
  assert.deepEqual(eng.stones, [])
})

test('完整对局结束且只回调一次', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  let guard = 0
  while (eng.state !== IC.STATE.OVER && guard < 100) {
    if (eng.phase === IC.PHASE.AIM) eng.throwStone()
    settle(eng)
    if (eng.phase === IC.PHASE.ROUND_END) advance(eng, 1700)
    guard += 1
  }
  assert.equal(eng.state, IC.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'completed')
  assert.equal(over[0].throws, eng.conf.ends * eng.conf.stones)
  assert.equal(over[0].roundScores.length, eng.conf.ends)
  assert.equal(over[0].score, over[0].roundScores.reduce((a, b) => a + b, 0))
  assert.equal(eng.throwStone(), false)
  advance(eng, 500)
  assert.equal(over.length, 1)
})

test('暂停冻结滑行、阶段与总用时', () => {
  const eng = newEngine()
  eng.start()
  eng.throwStone()
  advance(eng, 200)
  const snapshot = eng.getSnapshot()
  assert.equal(eng.pause(), true)
  advance(eng, 1000)
  assert.deepEqual(eng.stones, snapshot.stones)
  assert.equal(eng.elapsed, snapshot.elapsed)
  assert.equal(eng.roundDelay, snapshot.roundDelay)
  assert.equal(eng.throwStone(), false)
  assert.equal(eng.setAim(100, 100), false)
  assert.equal(eng.resume(), true)
  advance(eng, 100)
  assert.notDeepEqual(eng.stones, snapshot.stones)
})

test('非 playing 状态不能投壶或瞄准', () => {
  const eng = newEngine()
  assert.equal(eng.throwStone(), false)
  assert.equal(eng.setAim(100, 100), false)
  eng.start()
  eng.pause()
  assert.equal(eng.throwStone(), false)
  assert.equal(eng.setAim(100, 100), false)
})

test('快照保存滑行回合，恢复后进入 paused 并完整还原', () => {
  const eng = newEngine()
  eng.start()
  eng.throwStone()
  advance(eng, 200)
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= IC.SAVE_MAX_CHARS)
  assert.equal(validateIceCurlSave(snap), true)

  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, IC.STATE.PAUSED)
  assert.equal(next.phase, snap.phase)
  assert.equal(next.score, snap.score)
  assert.equal(next.round, snap.round)
  assert.equal(next.totalThrows, snap.totalThrows)
  assert.deepEqual(next.stones, snap.stones)
  assert.deepEqual(next.aim, snap.aim)
  assert.equal(next.resume(), true)
  advance(next, 100)
  assert.notDeepEqual(next.stones, snap.stones)
})

test('回合等待存档同样可以恢复', () => {
  const eng = newEngine()
  eng.start()
  for (let i = 0; i < eng.conf.stones; i += 1) {
    eng.throwStone()
    settle(eng)
  }
  const snap = eng.getSnapshot()
  assert.equal(snap.phase, IC.PHASE.ROUND_END)
  assert.equal(validateIceCurlSave(snap), true)
  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.roundDelay, snap.roundDelay)
  assert.deepEqual(next.roundScores, snap.roundScores)
  next.resume()
  advance(next, 1700)
  assert.equal(next.round, 2)
  assert.equal(next.phase, IC.PHASE.AIM)
})

test('恢复时难度不符或坏档返回 false', () => {
  const eng = newEngine()
  eng.start()
  eng.throwStone()
  const snap = eng.getSnapshot()
  const easy = new IceCurlEngine({ difficulty: 'easy' })
  assert.equal(easy.restore(snap), false)
  assert.equal(newEngine().restore({ ...snap, difficulty: 'impossible' }), false)
})

test('validateIceCurlSave 拒绝计数、几何与阶段坏档', () => {
  const eng = newEngine()
  eng.start()
  eng.throwStone()
  advance(eng, 100)
  const base = eng.getSnapshot()
  assert.equal(validateIceCurlSave(base), true)
  assert.equal(validateIceCurlSave(null), false)
  assert.equal(validateIceCurlSave({ ...base, v: 2 }), false)
  assert.equal(validateIceCurlSave({ ...base, difficulty: 'nope' }), false)
  assert.equal(validateIceCurlSave({ ...base, score: -1 }), false)
  assert.equal(validateIceCurlSave({ ...base, round: 0 }), false)
  assert.equal(validateIceCurlSave({ ...base, totalThrows: 9 }), false)
  assert.equal(validateIceCurlSave({ ...base, nextId: 9 }), false)
  assert.equal(validateIceCurlSave({ ...base, centers: -1 }), false)
  assert.equal(validateIceCurlSave({ ...base, roundScores: [3] }), false)
  assert.equal(validateIceCurlSave({ ...base, phase: 'bad' }), false)
  assert.equal(validateIceCurlSave({ ...base, roundDelay: 1 }), false)
  assert.equal(validateIceCurlSave({ ...base, aim: null }), false)
  assert.equal(validateIceCurlSave({ ...base, stones: [{ ...base.stones[0], x: NaN }] }), false)
  assert.equal(validateIceCurlSave({ ...base, stones: [] }), false)
  assert.equal(validateIceCurlSave({ ...base, elapsed: -1 }), false)
  assert.equal(validateIceCurlSave({ ...base, ts: 0 }), false)
})
