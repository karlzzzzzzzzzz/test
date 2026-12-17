import test from 'node:test'
import assert from 'node:assert/strict'
import SurfEngine, { SURF, validateSurfSave, playerBounds } from './SurfEngine.js'

const NORMAL = SURF.DIFFICULTIES.normal

function makeSave(over = {}) {
  return {
    v: 1,
    difficulty: 'normal',
    score: 0,
    lives: NORMAL.lives,
    combo: 0,
    maxCombo: 0,
    gates: 0,
    rocks: 0,
    elapsed: 10,
    timeLeft: NORMAL.timeLimit - 10,
    travelled: 1000,
    playerX: 180,
    steer: 0,
    speedBonus: 0,
    invuln: 0,
    items: [],
    nextId: 1,
    lastRockAt: 1000,
    lastGateAt: 1000,
    ts: Date.now(),
    ...over,
  }
}

/** 用存档构造精确局面，再恢复并继续对局 */
function restoreAndPlay(save) {
  const overs = []
  const engine = new SurfEngine({ difficulty: save.difficulty, onGameOver: (info) => overs.push(info) })
  assert.equal(engine.restore(save), true)
  assert.equal(engine.state, SURF.STATE.PAUSED)
  engine.resume()
  assert.equal(engine.state, SURF.STATE.PLAYING)
  return { engine, overs }
}

test('初始状态为 idle，计数与生命取难度配置', () => {
  const engine = new SurfEngine({ difficulty: 'easy' })
  assert.equal(engine.state, SURF.STATE.IDLE)
  assert.equal(engine.score, 0)
  assert.equal(engine.lives, SURF.DIFFICULTIES.easy.lives)
  assert.equal(engine.timeLeft, SURF.DIFFICULTIES.easy.timeLimit)
  assert.deepEqual(engine.items, [])
})

test('start 重置局面并进入 playing', () => {
  const engine = new SurfEngine({ difficulty: 'normal' })
  engine.start()
  assert.equal(engine.state, SURF.STATE.PLAYING)
  assert.equal(engine.score, 0)
  assert.equal(engine.combo, 0)
  assert.equal(engine.travelled, 0)
  assert.equal(engine.lives, NORMAL.lives)
  assert.equal(engine.timeLeft, NORMAL.timeLimit)
  assert.equal(engine.playerX, SURF.W / 2)
})

test('tick 推进已用时间与剩余时间，单帧上限 100ms', () => {
  const engine = new SurfEngine({ difficulty: 'easy' })
  engine.start()
  engine.tick(1000)
  assert.ok(Math.abs(engine.elapsed - 0.1) < 0.005)
  for (let i = 0; i < 9; i += 1) engine.tick(100)
  assert.ok(Math.abs(engine.elapsed - 1) < 0.02)
  assert.ok(Math.abs(engine.timeLeft - (SURF.DIFFICULTIES.easy.timeLimit - 1)) < 0.02)
  assert.ok(engine.travelled > 100)
})

test('setPlayerX 夹紧到浪道边界，非 playing 态拒绝', () => {
  const engine = new SurfEngine({ difficulty: 'normal' })
  assert.equal(engine.setPlayerX(100), false)
  engine.start()
  const { min, max } = playerBounds()
  engine.setPlayerX(-500)
  assert.equal(engine.playerX, min)
  engine.setPlayerX(9999)
  assert.equal(engine.playerX, max)
  engine.setPlayerX(200)
  assert.equal(engine.playerX, 200)
  engine.pause()
  assert.equal(engine.setPlayerX(120), false)
})

test('steer 按固定横向速度连续移动', () => {
  const engine = new SurfEngine({ difficulty: 'normal' })
  engine.start()
  const start = engine.playerX
  engine.steer(1)
  engine.tick(100)
  assert.ok(Math.abs(engine.playerX - (start + SURF.LATERAL_SPEED * 0.1)) < 0.5)
  engine.steer(0)
  engine.tick(100)
  assert.ok(Math.abs(engine.playerX - (start + SURF.LATERAL_SPEED * 0.1)) < 0.5)
})

test('撞礁石扣生命、清零连击、降低加速层并进入无敌帧', () => {
  const save = makeSave({
    score: 400,
    combo: 5,
    maxCombo: 5,
    speedBonus: SURF.MAX_SPEED_BONUS,
    items: [[0, 180, SURF.PLAYER_Y, SURF.ROCK_R]],
  })
  const { engine } = restoreAndPlay(save)
  engine.tick(16)
  assert.equal(engine.lives, NORMAL.lives - 1)
  assert.equal(engine.combo, 0)
  assert.equal(engine.maxCombo, 5)
  assert.equal(engine.speedBonus, SURF.MAX_SPEED_BONUS - SURF.HIT_SPEED_PENALTY)
  assert.ok(engine.invuln > 0)
})

test('无敌帧内重复接触不重复扣血', () => {
  const save = makeSave({ items: [[0, 180, SURF.PLAYER_Y, SURF.ROCK_R]] })
  const { engine } = restoreAndPlay(save)
  engine.tick(16)
  const afterFirst = engine.lives
  engine.tick(16)
  engine.tick(16)
  assert.equal(engine.lives, afterFirst)
})

test('穿越浪门开口加分、连击 +1、加速层 +10', () => {
  const save = makeSave({
    items: [[1, 180, SURF.PLAYER_Y - 2, 60, 0]],
  })
  const { engine } = restoreAndPlay(save)
  engine.tick(16)
  assert.equal(engine.combo, 1)
  assert.equal(engine.maxCombo, 1)
  assert.equal(engine.gates, 1)
  assert.equal(engine.score, SURF.GATE_BASE_POINTS)
  assert.equal(engine.speedBonus, SURF.GATE_SPEED_BONUS)
})

test('连击提高单次穿门得分', () => {
  const save = makeSave({
    score: 100,
    combo: 4,
    maxCombo: 4,
    items: [[1, 180, SURF.PLAYER_Y - 2, 60, 0]],
  })
  const { engine } = restoreAndPlay(save)
  engine.tick(16)
  assert.equal(engine.combo, 5)
  assert.equal(engine.score, 100 + SURF.GATE_BASE_POINTS * 5)
})

test('从浪门开口外通过判为错过，连击清零且不加分', () => {
  const save = makeSave({
    score: 300,
    combo: 3,
    maxCombo: 3,
    items: [[1, 180 + 120, SURF.PLAYER_Y - 2, 60, 0]],
  })
  const { engine } = restoreAndPlay(save)
  engine.tick(16)
  assert.equal(engine.combo, 0)
  assert.equal(engine.score, 300)
  assert.equal(engine.gates, 0)
})

test('生命归零立即结束，onGameOver 只回调一次', () => {
  const save = makeSave({ lives: 1, items: [[0, 180, SURF.PLAYER_Y, SURF.ROCK_R]] })
  const { engine, overs } = restoreAndPlay(save)
  engine.tick(16)
  assert.equal(engine.state, SURF.STATE.OVER)
  assert.equal(overs.length, 1)
  assert.equal(overs[0].reason, 'wrecked')
  assert.equal(overs[0].lives, 0)
  engine.tick(16)
  assert.equal(overs.length, 1)
})

test('限时耗尽结束并结算剩余生命奖励', () => {
  const save = makeSave({ score: 500, lives: 2, timeLeft: 0.02 })
  const { engine, overs } = restoreAndPlay(save)
  engine.tick(50)
  assert.equal(engine.state, SURF.STATE.OVER)
  assert.equal(overs.length, 1)
  assert.equal(overs[0].reason, 'timeup')
  assert.equal(overs[0].timeBonus, 2 * SURF.LIFE_BONUS)
  assert.equal(engine.score, 500 + 2 * SURF.LIFE_BONUS)
})

test('暂停冻结计时与位置，非 playing 的 tick 无效', () => {
  const engine = new SurfEngine({ difficulty: 'normal' })
  engine.start()
  engine.tick(100)
  const elapsed = engine.elapsed
  const travelled = engine.travelled
  engine.pause()
  assert.equal(engine.state, SURF.STATE.PAUSED)
  assert.equal(engine.steer(1), false)
  engine.tick(100)
  assert.equal(engine.elapsed, elapsed)
  assert.equal(engine.travelled, travelled)
  engine.resume()
  engine.tick(100)
  assert.ok(engine.elapsed > elapsed)
})

test('快照恢复还原计时、位置、连击与障碍', () => {
  const engine = new SurfEngine({ difficulty: 'hard', rng: () => 0.4 })
  engine.start()
  engine.steer(1)
  engine.tick(600)
  const snap = engine.getSnapshot()
  assert.equal(validateSurfSave(snap), true)

  const clone = new SurfEngine({ difficulty: 'hard' })
  assert.equal(clone.restore(snap), true)
  assert.equal(clone.state, SURF.STATE.PAUSED)
  assert.equal(clone.score, engine.score)
  assert.equal(clone.lives, engine.lives)
  assert.equal(clone.combo, engine.combo)
  assert.equal(clone.timeLeft, engine.timeLeft)
  assert.equal(clone.travelled, engine.travelled)
  assert.ok(Math.abs(clone.playerX - engine.playerX) < 1)
  assert.equal(clone.items.length, engine.items.length)
})

test('难度不符时拒绝恢复存档', () => {
  const save = makeSave()
  const engine = new SurfEngine({ difficulty: 'easy' })
  assert.equal(engine.restore(save), false)
  assert.equal(engine.state, SURF.STATE.IDLE)
})

test('validateSurfSave 拒绝坏档', () => {
  assert.equal(validateSurfSave(null), false)
  assert.equal(validateSurfSave(makeSave({ v: 2 })), false)
  assert.equal(validateSurfSave(makeSave({ difficulty: 'insane' })), false)
  assert.equal(validateSurfSave(makeSave({ lives: 0 })), false)
  assert.equal(validateSurfSave(makeSave({ lives: NORMAL.lives + 1 })), false)
  assert.equal(validateSurfSave(makeSave({ combo: -1 })), false)
  assert.equal(validateSurfSave(makeSave({ maxCombo: 1, combo: 3 })), false)
  assert.equal(validateSurfSave(makeSave({ playerX: 9999 })), false)
  assert.equal(validateSurfSave(makeSave({ timeLeft: -1 })), false)
  assert.equal(validateSurfSave(makeSave({ items: [[2, 100, 100, 20]] })), false)
  assert.equal(validateSurfSave(makeSave({ items: [[1, 100, 100, 60]] })), false)
  assert.equal(validateSurfSave(makeSave({ nextId: 0 })), false)
  assert.equal(validateSurfSave(makeSave()), true)
})
