import test from 'node:test'
import assert from 'node:assert/strict'
import StickHeroEngine, { SH, platformLimits, validateStickSave } from './StickHeroEngine.js'

const midRng = () => 0.5

function advance(eng, ms, step = 16) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt)
    left -= dt
  }
}

/** rng=0.5 时首块平台 0~110，缺口 82.5、下一块宽 91 → x=192.5 */
function newEngine(extra = {}) {
  return new StickHeroEngine({ difficulty: 'easy', rng: midRng, ...extra })
}

test('platformLimits 随得分递增缺口、收窄平台且不越界', () => {
  const easy0 = platformLimits('easy', 0)
  assert.equal(easy0.gapMin, 60)
  assert.equal(easy0.gapMax, 105)
  const easy25 = platformLimits('easy', 25)
  assert.ok(easy25.gapMin > easy0.gapMin)
  assert.ok(easy25.gapMax <= easy0.gapMax + 20)
  assert.ok(easy25.widthMax < easy0.widthMax)
  assert.ok(easy25.widthMin >= 44)
  const hard = platformLimits('hard', 60)
  assert.ok(hard.gapMax <= 155)
  assert.ok(hard.widthMin >= 44)
  assert.ok(hard.widthMax >= hard.widthMin + 10)
})

test('start 重置回合并进入 playing/aim', () => {
  const seen = []
  const eng = newEngine({ onState: (s) => seen.push(s) })
  eng.start()
  assert.equal(eng.state, SH.STATE.PLAYING)
  assert.equal(eng.phase, SH.PHASE.AIM)
  assert.equal(eng.score, 0)
  assert.deepEqual(eng.current, { x: 0, width: 110 })
  assert.equal(eng.next.x, 192.5)
  assert.equal(eng.next.width, 91)
  assert.equal(eng.heroX, 90)
  assert.equal(seen.at(-1).phase, SH.PHASE.AIM)
})

test('蓄力增长木棍，松手进入旋转', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.pressStart(), true)
  advance(eng, 320)
  assert.equal(eng.phase, SH.PHASE.STRETCH)
  assert.ok(Math.abs(eng.stickLength - 48) < 0.01)
  assert.equal(eng.pressEnd(), true)
  assert.equal(eng.phase, SH.PHASE.ROTATE)
  assert.equal(eng.pressStart(), false)
})

test('落点在平台中心附近判定完美，得 2 分并进入下一回合', () => {
  let over = null
  const eng = newEngine({ onGameOver: (info) => { over = info } })
  eng.start()
  eng.pressStart()
  advance(eng, 864)
  eng.pressEnd()
  advance(eng, 200)
  assert.equal(eng.phase, SH.PHASE.WALK)
  advance(eng, 1400)
  assert.equal(eng.score, 2)
  assert.equal(eng.perfects, 1)
  assert.equal(eng.crossings, 1)
  assert.equal(eng.phase, SH.PHASE.AIM)
  assert.equal(eng.heroX, eng.current.x + eng.current.width - SH.HERO_MARGIN)
  assert.equal(over, null)
})

test('落在平台边缘非中心得 1 分', () => {
  const eng = newEngine()
  eng.start()
  eng.pressStart()
  advance(eng, 560)
  eng.pressEnd()
  advance(eng, 200)
  advance(eng, 1400)
  assert.equal(eng.score, 1)
  assert.equal(eng.perfects, 0)
})

test('木棍太短掉进缺口，判定 short 并回调一次', () => {
  const reasons = []
  const eng = newEngine({ onGameOver: (info) => reasons.push(info.reason) })
  eng.start()
  eng.pressStart()
  advance(eng, 320)
  eng.pressEnd()
  advance(eng, 2000)
  assert.equal(eng.state, SH.STATE.OVER)
  assert.deepEqual(reasons, ['short'])
  assert.equal(eng.score, 0)
  advance(eng, 1000)
  assert.deepEqual(reasons, ['short'])
})

test('木棍过长越过平台右侧，判定 long', () => {
  const reasons = []
  const eng = newEngine({ onGameOver: (info) => reasons.push(info.reason) })
  eng.start()
  eng.pressStart()
  advance(eng, 1600)
  eng.pressEnd()
  advance(eng, 4000)
  assert.equal(eng.state, SH.STATE.OVER)
  assert.deepEqual(reasons, ['long'])
})

test('暂停冻结蓄力与镜头，恢复后继续', () => {
  const eng = newEngine()
  eng.start()
  eng.pressStart()
  advance(eng, 160)
  const frozen = eng.stickLength
  assert.equal(eng.pause(), true)
  assert.equal(eng.state, SH.STATE.PAUSED)
  advance(eng, 500)
  assert.equal(eng.stickLength, frozen)
  assert.equal(eng.pressEnd(), false)
  assert.equal(eng.resume(), true)
  advance(eng, 160)
  assert.ok(eng.stickLength > frozen)
})

test('非 aim 阶段忽略蓄力，非 stretch 阶段忽略松手', () => {
  const eng = newEngine()
  assert.equal(eng.pressStart(), false)
  eng.start()
  assert.equal(eng.pressEnd(), false)
  assert.equal(eng.pressStart(), true)
  assert.equal(eng.pressStart(), false)
  assert.equal(eng.pressEnd(), true)
  assert.equal(eng.pressEnd(), false)
})

test('快照保存回合与分数，恢复后进入 paused/aim', () => {
  const eng = newEngine()
  eng.start()
  eng.pressStart()
  advance(eng, 864)
  eng.pressEnd()
  advance(eng, 200)
  advance(eng, 1400)
  assert.equal(eng.score, 2)
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= SH.SAVE_MAX_CHARS)

  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, SH.STATE.PAUSED)
  assert.equal(next.phase, SH.PHASE.AIM)
  assert.equal(next.score, 2)
  assert.deepEqual(next.current, snap.current)
  assert.deepEqual(next.next, snap.next)
  assert.equal(next.resume(), true)
  assert.equal(next.pressStart(), true)
})

test('恢复时难度不符或数据损坏返回 false', () => {
  const eng = newEngine()
  eng.start()
  const snap = eng.getSnapshot()
  const normal = new StickHeroEngine({ difficulty: 'normal', rng: midRng })
  assert.equal(normal.restore(snap), false)
  const hard = new StickHeroEngine({ difficulty: 'hard', rng: midRng })
  assert.equal(hard.restore({ ...snap, difficulty: 'impossible' }), false)
})

test('validateStickSave 拒绝坏档', () => {
  const base = {
    v: 1,
    difficulty: 'easy',
    score: 3,
    crossings: 2,
    perfects: 1,
    current: { x: 0, width: 110 },
    next: { x: 192.5, width: 91 },
    ts: Date.now(),
  }
  assert.equal(validateStickSave(base), true)
  assert.equal(validateStickSave(null), false)
  assert.equal(validateStickSave({ ...base, v: 2 }), false)
  assert.equal(validateStickSave({ ...base, difficulty: 'impossible' }), false)
  assert.equal(validateStickSave({ ...base, score: -1 }), false)
  assert.equal(validateStickSave({ ...base, crossings: 4 }), false)
  assert.equal(validateStickSave({ ...base, perfects: 3 }), false)
  assert.equal(validateStickSave({ ...base, current: null }), false)
  assert.equal(validateStickSave({ ...base, next: { x: 100, width: 91 } }), false)
  assert.equal(validateStickSave({ ...base, next: { x: 192.5, width: 10 } }), false)
})

test('平台生成落在当前难度区间内', () => {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const lo = new StickHeroEngine({ difficulty, rng: () => 0 })
    lo.start()
    const lim = platformLimits(difficulty, 0)
    const gapLo = lo.next.x - (lo.current.x + lo.current.width)
    assert.ok(gapLo >= lim.gapMin - 1e-6 && gapLo <= lim.gapMax + 1e-6)
    assert.ok(lo.next.width >= lim.widthMin - 1e-6 && lo.next.width <= lim.widthMax + 1e-6)

    const hi = new StickHeroEngine({ difficulty, rng: () => 0.999999 })
    hi.start()
    const gapHi = hi.next.x - (hi.current.x + hi.current.width)
    assert.ok(gapHi >= lim.gapMin - 1e-6 && gapHi <= lim.gapMax + 1e-6)
    assert.ok(hi.next.width >= lim.widthMin - 1e-6 && hi.next.width <= lim.widthMax + 1e-6)
  }
})
