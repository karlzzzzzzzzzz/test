import test from 'node:test'
import assert from 'node:assert/strict'
import BalloonPopEngine, { BP, curveFor, validateBalloonSave } from './BalloonPopEngine.js'

function advance(eng, ms, step = 16) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt)
    left -= dt
  }
}

function newEngine(extra = {}) {
  return new BalloonPopEngine({ difficulty: 'normal', rng: () => 0.5, ...extra })
}

function balloon(id, x, y, kind = 'normal') {
  return { id, x, y, r: BP.BALLOON_R, vx: 0, vy: 50, kind }
}

test('curveFor 收紧生成间隔、提升上升速度并封顶', () => {
  const c0 = curveFor('normal', 0)
  const c30 = curveFor('normal', 30)
  const c500 = curveFor('normal', 500)
  assert.equal(c0.spawnInterval, BP.DIFFICULTIES.normal.spawn)
  assert.ok(c30.spawnInterval < c0.spawnInterval)
  assert.ok(c500.spawnInterval >= BP.SPAWN_MIN)
  assert.ok(c30.riseSpeed > c0.riseSpeed)
  assert.ok(c500.riseSpeed <= BP.RISE_MAX)
})

test('start 重置并进入 playing，剩余时间为难度限时', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.state, BP.STATE.PLAYING)
  assert.equal(eng.score, 0)
  assert.equal(eng.combo, 0)
  assert.equal(eng.remaining, BP.DIFFICULTIES.normal.limit)
  assert.deepEqual(eng.balloons, [])
})

test('tick 生成气球并驱动上升', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 1000)
  assert.ok(eng.balloons.length >= 1)
  const b = eng.balloons[0]
  assert.ok(b.y < BP.H + BP.BALLOON_R)
  const before = b.y
  eng.tick(100)
  assert.ok(eng.balloons[0].y < before)
})

test('点击普通气球得分并累计连击', () => {
  const eng = newEngine()
  eng.start()
  eng._balloons = [balloon(1, 100, 100)]
  const res = eng.shoot(100, 100)
  assert.equal(res.hit, true)
  assert.equal(res.kind, 'normal')
  assert.equal(res.points, 10)
  assert.equal(eng.score, 10)
  assert.equal(eng.combo, 1)
  assert.equal(eng.hits, 1)
  assert.equal(eng.balloons.length, 0)
  assert.equal(eng.lastEvent.type, 'pop')
})

test('连续命中每个气球获得连击加成（封顶 +10）', () => {
  const eng = newEngine()
  eng.start()
  eng._balloons = [balloon(1, 80, 100), balloon(2, 200, 100)]
  const r1 = eng.shoot(80, 100)
  const r2 = eng.shoot(200, 100)
  assert.equal(r1.points, 10)
  assert.equal(r2.points, 11)
  assert.equal(eng.score, 21)
  assert.equal(eng.maxCombo, 2)
})

test('金色气球高分加时，且不超过难度限时', () => {
  const eng = newEngine()
  eng.start()
  eng._remaining = BP.DIFFICULTIES.normal.limit - 1
  eng._balloons = [balloon(1, 120, 120, 'gold')]
  const res = eng.shoot(120, 120)
  assert.equal(res.kind, 'gold')
  assert.equal(res.points, BP.SCORE_GOLD)
  assert.equal(eng.golds, 1)
  assert.equal(eng.remaining, BP.DIFFICULTIES.normal.limit)
  eng._remaining = BP.DIFFICULTIES.normal.limit
  eng._balloons = [balloon(2, 120, 120, 'gold')]
  eng.shoot(120, 120)
  assert.equal(eng.remaining, BP.DIFFICULTIES.normal.limit)
})

test('炸弹气球扣分且清空连击，不结束对局', () => {
  const eng = newEngine()
  eng.start()
  eng._balloons = [balloon(1, 100, 100)]
  eng.shoot(100, 100)
  assert.equal(eng.score, 10)
  assert.equal(eng.combo, 1)
  eng._balloons = [balloon(2, 200, 200, 'bomb')]
  const res = eng.shoot(200, 200)
  assert.equal(res.kind, 'bomb')
  assert.equal(eng.score, 0)
  assert.equal(eng.combo, 0)
  assert.equal(eng.bombs, 1)
  assert.equal(eng.state, BP.STATE.PLAYING)
})

test('空枪不得分不扣分并记录事件', () => {
  const eng = newEngine()
  eng.start()
  const res = eng.shoot(5, 5)
  assert.equal(res.hit, false)
  assert.equal(eng.score, 0)
  assert.equal(eng.lastEvent.type, 'miss-shot')
})

test('连击在 2.5s 无命中后清零', () => {
  const eng = newEngine()
  eng.start()
  eng._balloons = [balloon(1, 100, 100)]
  eng.shoot(100, 100)
  assert.equal(eng.combo, 1)
  advance(eng, 3000)
  assert.equal(eng.combo, 0)
})

test('倒计时归零结束对局且只回调一次', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  eng._remaining = 0.01
  advance(eng, 100)
  assert.equal(eng.state, BP.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'time')
  assert.equal(eng.shoot(10, 10), null)
  advance(eng, 500)
  assert.equal(over.length, 1)
})

test('暂停冻结倒计时与气球位置，暂停中不能射击', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 800)
  const remaining = eng.remaining
  const ys = eng.balloons.map((b) => b.y)
  assert.equal(eng.pause(), true)
  advance(eng, 2000)
  assert.equal(eng.remaining, remaining)
  assert.deepEqual(eng.balloons.map((b) => b.y), ys)
  assert.equal(eng.shoot(10, 10), null)
  assert.equal(eng.resume(), true)
  advance(eng, 200)
  assert.ok(eng.remaining < remaining)
})

test('气球飘出顶部后移除', () => {
  const eng = newEngine()
  eng.start()
  eng._balloons = [balloon(1, 100, -20)]
  advance(eng, 32)
  assert.equal(eng.balloons.length, 0)
})

test('快照保存回合，恢复后进入 paused 并还原气球', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 1000)
  eng._balloons.push(balloon(99, 120, 120, 'gold'))
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= BP.SAVE_MAX_CHARS)

  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, BP.STATE.PAUSED)
  assert.equal(next.score, snap.score)
  assert.equal(next.remaining, snap.remaining)
  assert.equal(next.combo, snap.combo)
  assert.equal(next.balloons.length, snap.balloons.length)
  assert.equal(next.resume(), true)
})

test('恢复时难度不符或数据损坏返回 false', () => {
  const eng = newEngine()
  eng.start()
  const snap = eng.getSnapshot()
  const easy = new BalloonPopEngine({ difficulty: 'easy' })
  assert.equal(easy.restore(snap), false)
  const bad = new BalloonPopEngine({ difficulty: 'normal' })
  assert.equal(bad.restore({ ...snap, difficulty: 'impossible' }), false)
})

test('validateBalloonSave 拒绝坏档', () => {
  const base = {
    v: 1,
    difficulty: 'normal',
    score: 30,
    remaining: 100,
    combo: 2,
    maxCombo: 2,
    hits: 2,
    golds: 1,
    bombs: 0,
    elapsed: 10,
    balloons: [balloon(1, 100, 200, 'normal')],
    ts: Date.now(),
  }
  assert.equal(validateBalloonSave(base), true)
  assert.equal(validateBalloonSave(null), false)
  assert.equal(validateBalloonSave({ ...base, v: 2 }), false)
  assert.equal(validateBalloonSave({ ...base, difficulty: 'nope' }), false)
  assert.equal(validateBalloonSave({ ...base, score: -1 }), false)
  assert.equal(validateBalloonSave({ ...base, remaining: 999 }), false)
  assert.equal(validateBalloonSave({ ...base, combo: 3, maxCombo: 1 }), false)
  assert.equal(validateBalloonSave({ ...base, golds: 5 }), false)
  assert.equal(validateBalloonSave({ ...base, balloons: 'nope' }), false)
  assert.equal(validateBalloonSave({ ...base, balloons: [{ ...balloon(1, 100, 200), vy: -5 }] }), false)
  assert.equal(validateBalloonSave({ ...base, balloons: [{ ...balloon(1, 100, 200), kind: 'big' }] }), false)
  assert.equal(validateBalloonSave({ ...base, elapsed: 999999 }), false)
})
