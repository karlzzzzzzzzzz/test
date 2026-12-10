import test from 'node:test'
import assert from 'node:assert/strict'
import BasketballShotEngine, { BS, validateBasketballSave } from './BasketballShotEngine.js'

function advance(eng, ms, step = 16) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt)
    left -= dt
  }
}

function newEngine(extra = {}) {
  return new BasketballShotEngine({ difficulty: 'normal', ...extra })
}

function injectAboveHoop(eng) {
  eng._ball = { x: eng.hoopX, y: BS.HOOP_Y - 1, vx: 0, vy: 200, active: true }
  eng._resolved = false
  eng._shots += 1
}

test('start 重置并进入 playing，剩余时间为难度限时', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.state, BS.STATE.PLAYING)
  assert.equal(eng.score, 0)
  assert.equal(eng.streak, 0)
  assert.equal(eng.shots, 0)
  assert.equal(eng.made, 0)
  assert.equal(eng.remaining, BS.DIFFICULTIES.normal.limit)
  assert.equal(eng.ball.active, false)
  assert.equal(eng.ball.x, BS.BALL_START_X)
})

test('篮筐随时间左右正弦移动', () => {
  const eng = newEngine()
  eng.start()
  const x0 = eng.hoopX
  advance(eng, 600)
  assert.notEqual(eng.hoopX, x0)
  assert.ok(eng.hoopX >= BS.HOOP_CX - BS.HOOP_AMP - 0.01)
  assert.ok(eng.hoopX <= BS.HOOP_CX + BS.HOOP_AMP + 0.01)
})

test('shoot 发射球并受重力加速', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.shoot(0, -600), true)
  assert.equal(eng.ball.active, true)
  assert.equal(eng.shots, 1)
  const vy0 = eng.ball.vy
  advance(eng, 100)
  assert.ok(eng.ball.vy > vy0)
  assert.equal(eng.shoot(0, -600), false)
})

test('自上而下穿过筐线记命中并加 2 分', () => {
  const eng = newEngine()
  eng.start()
  injectAboveHoop(eng)
  advance(eng, 32)
  assert.equal(eng.made, 1)
  assert.equal(eng.score, 2)
  assert.equal(eng.streak, 1)
  assert.equal(eng.maxStreak, 1)
  assert.equal(eng.lastEvent.type, 'basket')
})

test('连中加成递进并在第 4 球后封顶 +3', () => {
  const eng = newEngine()
  eng.start()
  const expect = [2, 3, 4, 5, 5]
  for (let i = 0; i < expect.length; i += 1) {
    injectAboveHoop(eng)
    advance(eng, 32)
    const before = eng.lastEvent.points
    assert.equal(before, expect[i])
  }
  assert.equal(eng.made, 5)
  assert.equal(eng.maxStreak, 5)
  assert.equal(eng.score, 2 + 3 + 4 + 5 + 5)
})

test('撞到筐沿按法线反弹', () => {
  const eng = newEngine()
  eng.start()
  eng._ball = {
    x: eng.hoopX + BS.HOOP_R - BS.BALL_R - 1,
    y: BS.HOOP_Y,
    vx: 120,
    vy: 0,
    active: true,
  }
  eng._resolved = false
  eng._shots += 1
  advance(eng, 16)
  assert.ok(eng.ball.vx < 0)
})

test('球出界记 miss、连中清零并回到起点', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  injectAboveHoop(eng)
  advance(eng, 32)
  assert.equal(eng.streak, 1)
  // 等命中后的球落出屏幕，球权自动回到起点
  advance(eng, 1500)
  assert.equal(eng.ball.active, false)
  assert.equal(eng.shoot(900, -200), true)
  advance(eng, 1200)
  assert.equal(eng.streak, 0)
  assert.equal(eng.lastEvent.type, 'miss')
  assert.equal(eng.ball.active, false)
  assert.equal(eng.ball.x, BS.BALL_START_X)
  assert.equal(over.length, 0)
})

test('出手速度幅值封顶', () => {
  const eng = newEngine()
  eng.start()
  eng.shoot(5000, 5000)
  const speed = Math.hypot(eng.ball.vx, eng.ball.vy)
  assert.ok(speed <= BS.MAX_SHOT_SPEED + 0.001)
})

test('键盘瞄准角度与力度夹紧在范围内', () => {
  const eng = newEngine()
  eng.start()
  eng.adjustAim(-100, -1000)
  assert.equal(eng.aim.angle, BS.ANGLE_MIN)
  assert.equal(eng.aim.power, BS.POWER_MIN)
  eng.adjustAim(100, 2000)
  assert.equal(eng.aim.angle, BS.ANGLE_MAX)
  assert.equal(eng.aim.power, BS.POWER_MAX)
})

test('shootAim 按当前角度力度发射', () => {
  const eng = newEngine()
  eng.start()
  eng.adjustAim(0, 0)
  assert.equal(eng.shootAim(), true)
  assert.ok(eng.ball.vx > 0)
  assert.ok(eng.ball.vy < 0)
})

test('倒计时归零结束对局且只回调一次', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  eng._remaining = 0.01
  advance(eng, 100)
  assert.equal(eng.state, BS.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'time')
  assert.equal(eng.shoot(0, -600), false)
  advance(eng, 300)
  assert.equal(over.length, 1)
})

test('暂停冻结球与篮筐，暂停中不能发射', () => {
  const eng = newEngine()
  eng.start()
  eng.shoot(100, -700)
  advance(eng, 100)
  const ballX = eng.ball.x
  const hoopX = eng.hoopX
  assert.equal(eng.pause(), true)
  advance(eng, 2000)
  assert.equal(eng.ball.x, ballX)
  assert.equal(eng.hoopX, hoopX)
  assert.equal(eng.shoot(0, -600), false)
  assert.equal(eng.resume(), true)
  advance(eng, 100)
  assert.notEqual(eng.ball.x, ballX)
})

test('快照保存回合，恢复后进入 paused 并还原状态', () => {
  const eng = newEngine()
  eng.start()
  injectAboveHoop(eng)
  advance(eng, 32)
  eng.shoot(100, -700)
  advance(eng, 100)
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= BS.SAVE_MAX_CHARS)

  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, BS.STATE.PAUSED)
  assert.equal(next.score, snap.score)
  assert.equal(next.made, snap.made)
  assert.equal(next.shots, snap.shots)
  assert.equal(next.ball.x, snap.ball.x)
  assert.equal(next.ball.y, snap.ball.y)
  assert.equal(next.ball.active, true)
  assert.equal(next.resume(), true)
})

test('恢复时难度不符或数据损坏返回 false', () => {
  const eng = newEngine()
  eng.start()
  const snap = eng.getSnapshot()
  const easy = new BasketballShotEngine({ difficulty: 'easy' })
  assert.equal(easy.restore(snap), false)
  const bad = new BasketballShotEngine({ difficulty: 'normal' })
  assert.equal(bad.restore({ ...snap, difficulty: 'impossible' }), false)
})

test('validateBasketballSave 拒绝坏档', () => {
  const base = {
    v: 1,
    difficulty: 'normal',
    score: 5,
    streak: 1,
    maxStreak: 2,
    shots: 3,
    made: 2,
    remaining: 100,
    ball: { x: 180, y: 410, vx: 0, vy: 0, active: false },
    hoopPhase: 1.2,
    aim: { angle: 55, power: 700 },
    elapsed: 20,
    ts: Date.now(),
  }
  assert.equal(validateBasketballSave(base), true)
  assert.equal(validateBasketballSave(null), false)
  assert.equal(validateBasketballSave({ ...base, v: 2 }), false)
  assert.equal(validateBasketballSave({ ...base, difficulty: 'nope' }), false)
  assert.equal(validateBasketballSave({ ...base, score: -1 }), false)
  assert.equal(validateBasketballSave({ ...base, made: 4 }), false)
  assert.equal(validateBasketballSave({ ...base, maxStreak: 0 }), false)
  assert.equal(validateBasketballSave({ ...base, remaining: 999 }), false)
  assert.equal(validateBasketballSave({ ...base, ball: { ...base.ball, x: 9999 } }), false)
  assert.equal(validateBasketballSave({ ...base, ball: { ...base.ball, active: 'yes' } }), false)
  assert.equal(validateBasketballSave({ ...base, aim: { angle: 90, power: 700 } }), false)
  assert.equal(validateBasketballSave({ ...base, elapsed: 999999 }), false)
})
