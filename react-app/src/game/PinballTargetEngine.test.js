import test from 'node:test'
import assert from 'node:assert/strict'
import PinballTargetEngine, {
  PT,
  brickWidth,
  rowsForLevel,
  brickPoints,
  validatePinballSave,
} from './PinballTargetEngine.js'

function advance(eng, ms, step = 16) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt)
    left -= dt
  }
}

function newEngine(extra = {}) {
  return new PinballTargetEngine({ difficulty: 'normal', rng: () => 0.5, ...extra })
}

function placeBall(eng, x, y, vx = 0, vy = 0) {
  eng._ball = { x, y, vx, vy, attached: false }
}

// 保留一块远离运动区域的靶块，避免空靶块触发过关重置
function keepFarBrick(eng) {
  eng._bricks = [{ id: 99, row: 0, col: 0, x: 300, y: PT.BRICK_TOP, w: 40, h: PT.BRICK_H }]
}

test('靶块几何推导：宽度、行数、行分值', () => {
  const bw = brickWidth()
  assert.ok(bw > 40 && bw < 60)
  assert.equal(rowsForLevel(1), PT.BASE_ROWS)
  assert.equal(rowsForLevel(3), PT.BASE_ROWS + 2)
  assert.equal(rowsForLevel(99), PT.MAX_BRICK_ROWS)
  assert.equal(brickPoints(3, 0), 20)
  assert.equal(brickPoints(3, 2), 10)
})

test('start 重置并进入 playing，球吸附挡板、靶块按关卡生成', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.state, PT.STATE.PLAYING)
  assert.equal(eng.level, 1)
  assert.equal(eng.lives, 3)
  assert.equal(eng.score, 0)
  assert.equal(eng.remaining, PT.DIFFICULTIES.normal.limit)
  assert.equal(eng.ball.attached, true)
  assert.equal(eng.paddleX, PT.W / 2)
  assert.equal(eng.bricks.length, PT.BRICK_COLS * PT.BASE_ROWS)
})

test('launch 发射球，重复发射无效', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.launch(), true)
  assert.equal(eng.ball.attached, false)
  assert.ok(eng.ball.vy < 0)
  assert.ok(Math.abs(eng.ball.vx) > 0)
  assert.equal(eng.launch(), false)
})

test('左右墙与顶墙按法线反弹并夹紧', () => {
  const eng = newEngine()
  eng.start()
  keepFarBrick(eng)
  placeBall(eng, 5, 200, -200, 0)
  advance(eng, 16)
  assert.ok(eng.ball.vx > 0)
  assert.ok(eng.ball.x >= PT.BALL_R)

  placeBall(eng, PT.W - 5, 200, 200, 0)
  advance(eng, 16)
  assert.ok(eng.ball.vx < 0)

  placeBall(eng, 180, 5, 0, -200)
  advance(eng, 16)
  assert.ok(eng.ball.vy > 0)
  assert.ok(eng.ball.y >= PT.BALL_R)
})

test('挡板反弹：击球点偏右则向右上方飞出', () => {
  const eng = newEngine()
  eng.start()
  keepFarBrick(eng)
  const x = eng.paddleX + eng.paddleW / 4
  placeBall(eng, x, PT.PADDLE_Y - PT.BALL_R - 1, 0, 200)
  advance(eng, 16)
  assert.ok(eng.ball.vy < 0)
  assert.ok(eng.ball.vx > 0)
  assert.equal(eng.lastEvent.type, 'paddle')
})

test('挡板反弹水平分量不低于下限', () => {
  const eng = newEngine()
  eng.start()
  keepFarBrick(eng)
  placeBall(eng, eng.paddleX, PT.PADDLE_Y - PT.BALL_R - 1, 0, 200)
  advance(eng, 16)
  assert.ok(Math.abs(eng.ball.vx) >= PT.PADDLE_MIN_VX)
})

test('击碎靶块得分并移除，按行加成', () => {
  const eng = newEngine()
  eng.start()
  const bw = brickWidth()
  eng._bricks = [
    { id: 1, row: 0, col: 0, x: 100, y: 90, w: bw, h: PT.BRICK_H },
    { id: 2, row: 0, col: 1, x: 200, y: 90, w: bw, h: PT.BRICK_H },
  ]
  placeBall(eng, 125, 99, 0, 0)
  advance(eng, 16)
  assert.equal(eng.bricks.length, 1)
  assert.equal(eng.bricksBroken, 1)
  assert.equal(eng.score, brickPoints(rowsForLevel(1), 0))
  assert.equal(eng.lastEvent.type, 'brick')
})

test('清空靶块进入下一关：球速提升、重建靶块、加分', () => {
  const eng = newEngine()
  eng.start()
  const bw = brickWidth()
  eng._bricks = [{ id: 1, row: 0, col: 0, x: 100, y: 90, w: bw, h: PT.BRICK_H }]
  placeBall(eng, 125, 99, 0, 0)
  advance(eng, 16)
  assert.equal(eng.level, 2)
  assert.equal(eng.speed, PT.DIFFICULTIES.normal.speed + PT.SPEED_STEP)
  assert.equal(eng.bricks.length, PT.BRICK_COLS * rowsForLevel(2))
  assert.equal(eng.ball.attached, true)
  assert.equal(eng.score, brickPoints(rowsForLevel(1), 0) + PT.LEVEL_BONUS)
  assert.equal(eng.lastEvent.type, 'level')
})

test('球落底扣命并重新吸附，命数归零结束', () => {
  const eng = newEngine()
  eng.start()
  placeBall(eng, 180, PT.H + 50, 0, 100)
  advance(eng, 16)
  assert.equal(eng.lives, 2)
  assert.equal(eng.ball.attached, true)
  assert.equal(eng.state, PT.STATE.PLAYING)

  const over = []
  const eng2 = newEngine({ onGameOver: (info) => over.push(info) })
  eng2.start()
  eng2._lives = 1
  placeBall(eng2, 180, PT.H + 50, 0, 100)
  advance(eng2, 16)
  assert.equal(eng2.state, PT.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'lives')
})

test('倒计时归零结束对局且只回调一次', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  eng._remaining = 0.01
  advance(eng, 100)
  assert.equal(eng.state, PT.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'time')
  advance(eng, 300)
  assert.equal(over.length, 1)
})

test('暂停冻结球与倒计时，暂停中不能发射', () => {
  const eng = newEngine()
  eng.start()
  eng.launch()
  advance(eng, 100)
  const x = eng.ball.x
  const y = eng.ball.y
  const remaining = eng.remaining
  assert.equal(eng.pause(), true)
  advance(eng, 1000)
  assert.equal(eng.ball.x, x)
  assert.equal(eng.ball.y, y)
  assert.equal(eng.remaining, remaining)
  assert.equal(eng.launch(), false)
  assert.equal(eng.resume(), true)
  advance(eng, 100)
  assert.notEqual(eng.ball.x, x)
})

test('setPaddleX 夹紧边界，吸附球跟随挡板', () => {
  const eng = newEngine()
  eng.start()
  const halfW = eng.paddleW / 2
  eng.setPaddleX(-100)
  assert.equal(eng.paddleX, halfW + 4)
  assert.equal(eng.ball.x, eng.paddleX)
  eng.setPaddleX(9999)
  assert.equal(eng.paddleX, PT.W - halfW - 4)
  eng.setPaddleX(180)
  assert.equal(eng.ball.x, 180)
})

test('快照保存回合，恢复后进入 paused 并还原状态', () => {
  const eng = newEngine()
  eng.start()
  eng.launch()
  advance(eng, 300)
  eng.setPaddleX(120)
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= PT.SAVE_MAX_CHARS)

  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, PT.STATE.PAUSED)
  assert.equal(next.score, snap.score)
  assert.equal(next.level, snap.level)
  assert.equal(next.lives, snap.lives)
  assert.equal(next.bricks.length, snap.bricks.length)
  assert.equal(next.ball.x, snap.ball.x)
  assert.equal(next.ball.attached, snap.ball.attached)
  assert.equal(next.resume(), true)
})

test('恢复时难度不符或数据损坏返回 false', () => {
  const eng = newEngine()
  eng.start()
  const snap = eng.getSnapshot()
  const easy = new PinballTargetEngine({ difficulty: 'easy' })
  assert.equal(easy.restore(snap), false)
  const bad = new PinballTargetEngine({ difficulty: 'normal' })
  assert.equal(bad.restore({ ...snap, difficulty: 'impossible' }), false)
})

test('validatePinballSave 拒绝坏档', () => {
  const eng = newEngine()
  eng.start()
  const base = eng.getSnapshot()
  assert.equal(validatePinballSave(base), true)
  assert.equal(validatePinballSave(null), false)
  assert.equal(validatePinballSave({ ...base, v: 2 }), false)
  assert.equal(validatePinballSave({ ...base, difficulty: 'nope' }), false)
  assert.equal(validatePinballSave({ ...base, score: -1 }), false)
  assert.equal(validatePinballSave({ ...base, level: 0 }), false)
  assert.equal(validatePinballSave({ ...base, lives: 9 }), false)
  assert.equal(validatePinballSave({ ...base, remaining: 9999 }), false)
  assert.equal(validatePinballSave({ ...base, speed: PT.SPEED_CAP + 50 }), false)
  assert.equal(validatePinballSave({ ...base, paddleX: -10 }), false)
  assert.equal(validatePinballSave({ ...base, ball: { ...base.ball, attached: 'yes' } }), false)
  assert.equal(validatePinballSave({ ...base, ball: { ...base.ball, vx: 9999 } }), false)
  assert.equal(validatePinballSave({ ...base, bricks: 'nope' }), false)
  assert.equal(validatePinballSave({ ...base, bricks: [{ id: 1, row: 0, col: 0, x: 100, y: 10, w: 50, h: 18 }] }), false)
  assert.equal(validatePinballSave({ ...base, bricksBroken: -1 }), false)
})
