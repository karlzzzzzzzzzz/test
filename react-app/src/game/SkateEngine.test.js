import test from 'node:test'
import assert from 'node:assert/strict'
import SkateEngine, { SK8, validateSkateSave, playerBounds } from './SkateEngine.js'

const NORMAL = SK8.DIFFICULTIES.normal

function makeSave(over = {}) {
  return {
    v: 1,
    difficulty: 'normal',
    score: 0,
    lives: NORMAL.lives,
    combo: 0,
    maxCombo: 0,
    flips: 0,
    tricks: 0,
    coins: 0,
    distance: 1000,
    elapsed: 10,
    timeLeft: NORMAL.timeLimit - 10,
    playerX: 240,
    playerY: SK8.GROUND_Y,
    vy: 0,
    onGround: true,
    charge: 0,
    charging: false,
    spinAngle: 0,
    invuln: 0,
    obstacles: [],
    nextId: 1,
    lastGapAt: 1000,
    lastHurdleAt: 1000,
    lastCoinAt: 1000,
    ts: Date.now(),
    ...over,
  }
}

function restoreAndPlay(save) {
  const overs = []
  const engine = new SkateEngine({ difficulty: save.difficulty, rng: () => 0.5, onGameOver: (info) => overs.push(info) })
  assert.equal(engine.restore(save), true)
  assert.equal(engine.state, SK8.STATE.PAUSED)
  engine.resume()
  assert.equal(engine.state, SK8.STATE.PLAYING)
  return { engine, overs }
}

/** 让滞空结束回到地面（最多 2s） */
function land(engine) {
  for (let i = 0; i < 40 && !engine.onGround; i += 1) engine.tick(50)
}

test('初始状态为 idle，计数与生命取难度配置', () => {
  const engine = new SkateEngine({ difficulty: 'easy' })
  assert.equal(engine.state, SK8.STATE.IDLE)
  assert.equal(engine.score, 0)
  assert.equal(engine.lives, SK8.DIFFICULTIES.easy.lives)
  assert.equal(engine.timeLeft, SK8.DIFFICULTIES.easy.timeLimit)
  assert.equal(engine.onGround, true)
})

test('start 重置物理与计数', () => {
  const engine = new SkateEngine({ difficulty: 'normal' })
  engine.start()
  assert.equal(engine.state, SK8.STATE.PLAYING)
  assert.equal(engine.distance, 0)
  assert.equal(engine.playerY, SK8.GROUND_Y)
  assert.equal(engine.onGround, true)
  assert.equal(engine.charge, 0)
  assert.equal(engine.score, 0)
  assert.deepEqual(engine.items, [])
})

test('tick 推进距离与剩余时间，单帧上限 100ms', () => {
  const engine = new SkateEngine({ difficulty: 'normal' })
  engine.start()
  engine.tick(1000)
  assert.ok(engine.distance > 20 && engine.distance < 40)
  assert.ok(Math.abs(engine.timeLeft - (NORMAL.timeLimit - 0.1)) < 0.005)
})

test('蓄力随时间增长并封顶在 1', () => {
  const { engine } = restoreAndPlay(makeSave())
  assert.equal(engine.chargeStart(), true)
  for (let i = 0; i < 3; i += 1) engine.tick(100)
  engine.tick(50)
  assert.ok(Math.abs(engine.charge - 0.5) < 0.02)
  for (let i = 0; i < 10; i += 1) engine.tick(100)
  assert.equal(engine.charge, 1)
})

test('松开蓄力起跳，滞空后回到地面', () => {
  const { engine } = restoreAndPlay(makeSave())
  engine.chargeStart()
  engine.tick(300)
  assert.equal(engine.chargeRelease(), true)
  assert.equal(engine.onGround, false)
  assert.ok(engine.vy < 0)
  land(engine)
  assert.equal(engine.onGround, true)
  assert.equal(engine.playerY, SK8.GROUND_Y)
})

test('空中每 180° 翻板，落地整圈判定为特技并加分', () => {
  const { engine } = restoreAndPlay(makeSave())
  engine.chargeStart()
  engine.tick(100)
  engine.chargeRelease()
  assert.equal(engine.spin(), true)
  assert.equal(engine.spin(), true)
  assert.equal(engine.spinAngle, 360)
  land(engine)
  assert.equal(engine.flips, 1)
  assert.equal(engine.tricks, 1)
  assert.equal(engine.combo, 1)
  assert.equal(engine.baseScore, SK8.TRICK_POINTS)
})

test('落地角度非整圈判摔倒：扣命、清连击、进入无敌帧', () => {
  const { engine } = restoreAndPlay(makeSave({ combo: 2, maxCombo: 2 }))
  engine.chargeStart()
  engine.tick(100)
  engine.chargeRelease()
  engine.spin()
  assert.equal(engine.spinAngle, 180)
  land(engine)
  assert.equal(engine.lives, NORMAL.lives - 1)
  assert.equal(engine.combo, 0)
  assert.equal(engine.maxCombo, 2)
  assert.ok(engine.invuln > 0)
  assert.equal(engine.lastEvent.type, 'bail')
})

test('地面不能翻板，空中不能蓄力', () => {
  const { engine } = restoreAndPlay(makeSave())
  assert.equal(engine.spin(), false)
  engine.chargeStart()
  engine.tick(100)
  engine.chargeRelease()
  assert.equal(engine.chargeStart(), false)
  land(engine)
  assert.equal(engine.chargeStart(), true)
})

test('撞上路障扣命并进入无敌帧', () => {
  const { engine } = restoreAndPlay(makeSave({
    combo: 3,
    maxCombo: 3,
    obstacles: [[SK8.ITEM.HURDLE, 235, SK8.GROUND_Y - 30, 26, 30]],
  }))
  engine.tick(16)
  assert.equal(engine.lives, NORMAL.lives - 1)
  assert.equal(engine.combo, 0)
  assert.ok(engine.invuln > 0)
  assert.equal(engine.lastEvent.type, 'hit')
})

test('无敌帧内重复接触路障不重复扣血', () => {
  const { engine } = restoreAndPlay(makeSave({
    obstacles: [[SK8.ITEM.HURDLE, 235, SK8.GROUND_Y - 30, 26, 30]],
  }))
  engine.tick(16)
  const lives = engine.lives
  engine.tick(16)
  engine.tick(16)
  assert.equal(engine.lives, lives)
})

test('金币收集加分并移除', () => {
  const { engine } = restoreAndPlay(makeSave({
    obstacles: [[SK8.ITEM.COIN, 233, SK8.GROUND_Y - 30, 16, 16]],
  }))
  engine.tick(16)
  assert.equal(engine.coins, 1)
  assert.equal(engine.baseScore, SK8.COIN_POINTS)
  assert.equal(engine.items.length, 0)
})

test('触地时落在沟壑区间立即结束', () => {
  const { engine, overs } = restoreAndPlay(makeSave({
    obstacles: [[SK8.ITEM.GAP, 230, SK8.GROUND_Y, 60, 0]],
  }))
  engine.tick(16)
  assert.equal(engine.state, SK8.STATE.OVER)
  assert.equal(overs.length, 1)
  assert.equal(overs[0].reason, 'fall')
  engine.tick(16)
  assert.equal(overs.length, 1)
})

test('生命归零立即结束且只回调一次', () => {
  const { engine, overs } = restoreAndPlay(makeSave({
    lives: 1,
    obstacles: [[SK8.ITEM.HURDLE, 235, SK8.GROUND_Y - 30, 26, 30]],
  }))
  engine.tick(16)
  assert.equal(engine.state, SK8.STATE.OVER)
  assert.equal(overs.length, 1)
  assert.equal(overs[0].reason, 'wrecked')
})

test('限时耗尽结束', () => {
  const { engine, overs } = restoreAndPlay(makeSave({ timeLeft: 0.02 }))
  engine.tick(50)
  assert.equal(engine.state, SK8.STATE.OVER)
  assert.equal(overs.length, 1)
  assert.equal(overs[0].reason, 'timeup')
})

test('暂停冻结物理与计时，非 playing 输入无效', () => {
  const engine = new SkateEngine({ difficulty: 'normal' })
  engine.start()
  engine.tick(100)
  const distance = engine.distance
  const timeLeft = engine.timeLeft
  engine.pause()
  assert.equal(engine.state, SK8.STATE.PAUSED)
  assert.equal(engine.setMove(1), false)
  assert.equal(engine.chargeStart(), false)
  engine.tick(100)
  assert.equal(engine.distance, distance)
  assert.equal(engine.timeLeft, timeLeft)
  engine.resume()
  engine.tick(100)
  assert.ok(engine.distance > distance)
})

test('快照恢复还原物理状态与物件', () => {
  const engine = new SkateEngine({ difficulty: 'hard', rng: () => 0.4 })
  engine.start()
  engine.setMove(1)
  engine.tick(600)
  engine.chargeStart()
  engine.tick(300)
  engine.chargeRelease()
  engine.spin()
  engine.tick(50)
  const snap = engine.getSnapshot()
  assert.equal(validateSkateSave(snap), true)

  const clone = new SkateEngine({ difficulty: 'hard' })
  assert.equal(clone.restore(snap), true)
  assert.equal(clone.state, SK8.STATE.PAUSED)
  assert.equal(clone.baseScore, engine.baseScore)
  assert.equal(clone.lives, engine.lives)
  assert.equal(clone.distance, engine.distance)
  assert.ok(Math.abs(clone.playerX - engine.playerX) < 1e-9)
  assert.ok(Math.abs(clone.playerY - engine.playerY) < 1e-6)
  assert.equal(clone.onGround, engine.onGround)
  assert.equal(clone.spinAngle, engine.spinAngle)
  assert.equal(clone.items.length, engine.items.length)
})

test('难度不符时拒绝恢复存档', () => {
  const engine = new SkateEngine({ difficulty: 'easy' })
  assert.equal(engine.restore(makeSave()), false)
  assert.equal(engine.state, SK8.STATE.IDLE)
})

test('validateSkateSave 拒绝坏档', () => {
  assert.equal(validateSkateSave(null), false)
  assert.equal(validateSkateSave(makeSave({ v: 2 })), false)
  assert.equal(validateSkateSave(makeSave({ difficulty: 'insane' })), false)
  assert.equal(validateSkateSave(makeSave({ lives: 0 })), false)
  assert.equal(validateSkateSave(makeSave({ combo: 9 })), false)
  assert.equal(validateSkateSave(makeSave({ playerX: 9999 })), false)
  assert.equal(validateSkateSave(makeSave({ playerY: 9999 })), false)
  assert.equal(validateSkateSave(makeSave({ onGround: 'yes' })), false)
  assert.equal(validateSkateSave(makeSave({ charge: 2 })), false)
  assert.equal(validateSkateSave(makeSave({ spinAngle: 900 })), false)
  assert.equal(validateSkateSave(makeSave({ obstacles: [[0, 100, 100, 26]] })), false)
  assert.equal(validateSkateSave(makeSave({ obstacles: [[9, 100, 100, 26, 30]] })), false)
  assert.equal(validateSkateSave(makeSave({ lastGapAt: 99999 })), false)
  assert.equal(validateSkateSave(makeSave()), true)
  assert.equal(validateSkateSave(makeSave({ obstacles: [[0, 235, SK8.GROUND_Y - 30, 26, 30]] })), true)
})

test('玩家横向位置夹紧在滑道内', () => {
  const { engine } = restoreAndPlay(makeSave())
  const { min, max } = playerBounds()
  engine.setPlayerX(-100)
  assert.equal(engine.playerX, min)
  engine.setPlayerX(9999)
  assert.equal(engine.playerX, max)
})
