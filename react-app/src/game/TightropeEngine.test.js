import test from 'node:test'
import assert from 'node:assert/strict'
import TightropeEngine, { TROPE, validateTightropeSave } from './TightropeEngine.js'

const NORMAL = TROPE.DIFFICULTIES.normal

function makeSave(over = {}) {
  return {
    v: 1,
    difficulty: 'normal',
    balance: 0,
    lean: 0,
    wind: 0,
    windTarget: 0,
    windTimer: 1.5,
    steps: 0,
    distance: 0,
    score: 0,
    steadySteps: 0,
    timeLeft: NORMAL.timeLimit - 5,
    elapsed: 5,
    undosLeft: NORMAL.undos,
    undos: 0,
    lastStepAt: -1,
    undoStack: [],
    ts: Date.now(),
    ...over,
  }
}

function restoreAndPlay(save, rng = () => 0.5) {
  const overs = []
  const engine = new TightropeEngine({ difficulty: save.difficulty, rng, onGameOver: (info) => overs.push(info) })
  assert.equal(engine.restore(save), true)
  assert.equal(engine.state, TROPE.STATE.PAUSED)
  engine.resume()
  assert.equal(engine.state, TROPE.STATE.PLAYING)
  return { engine, overs }
}

test('初始状态为 idle，计数与撤销次数取难度配置', () => {
  const engine = new TightropeEngine({ difficulty: 'easy' })
  assert.equal(engine.state, TROPE.STATE.IDLE)
  assert.equal(engine.score, 0)
  assert.equal(engine.steps, 0)
  assert.equal(engine.timeLeft, TROPE.DIFFICULTIES.easy.timeLimit)
  assert.equal(engine.undosLeft, TROPE.DIFFICULTIES.easy.undos)
})

test('start 重置重心、步数与时间', () => {
  const engine = new TightropeEngine({ difficulty: 'normal', rng: () => 0.5 })
  engine.start()
  assert.equal(engine.state, TROPE.STATE.PLAYING)
  assert.ok(Math.abs(engine.balance) <= 0.1)
  assert.equal(engine.steps, 0)
  assert.equal(engine.distance, 0)
  assert.equal(engine.score, 0)
  assert.equal(engine.timeLeft, NORMAL.timeLimit)
  assert.equal(engine.goal, NORMAL.goal)
})

test('tick 推进已用时间与剩余时间', () => {
  const engine = new TightropeEngine({ difficulty: 'normal' })
  engine.start()
  engine.tick(1000)
  assert.ok(Math.abs(engine.elapsed - 0.1) < 0.005)
  assert.ok(Math.abs(engine.timeLeft - (NORMAL.timeLimit - 0.1)) < 0.005)
})

test('风力推动重心偏移', () => {
  const { engine } = restoreAndPlay(makeSave({
    balance: 0,
    wind: NORMAL.wind,
    windTarget: NORMAL.wind,
  }))
  for (let i = 0; i < 10; i += 1) engine.tick(100)
  assert.ok(engine.balance > 0.05, `balance=${engine.balance}`)
})

test('压杆可以把重心拉回', () => {
  const { engine } = restoreAndPlay(makeSave({ balance: 0.5 }))
  assert.equal(engine.setLean(-1), true)
  engine.tick(100)
  assert.ok(engine.balance < 0.5)
})

test('迈步累加步数、距离与得分（稳定额外加成）', () => {
  const { engine } = restoreAndPlay(makeSave())
  assert.equal(engine.step(), true)
  assert.equal(engine.steps, 1)
  assert.ok(Math.abs(engine.distance - TROPE.STRIDE) < 1e-9)
  assert.equal(engine.score, TROPE.STEP_POINTS + TROPE.STEADY_POINTS)
  assert.equal(engine.steadySteps, 1)
})

test('迈步节流：0.35s 内连续迈步无效', () => {
  const { engine } = restoreAndPlay(makeSave())
  assert.equal(engine.step(), true)
  assert.equal(engine.step(), false)
  assert.equal(engine.steps, 1)
  for (let i = 0; i < 4; i += 1) engine.tick(100)
  assert.equal(engine.step(), true)
  assert.equal(engine.steps, 2)
})

test('重心不稳时无法迈步', () => {
  const { engine } = restoreAndPlay(makeSave({ balance: 0.8 }))
  assert.equal(engine.step(), false)
  assert.equal(engine.steps, 0)
})

test('非稳定重心迈步只拿基础分', () => {
  const { engine } = restoreAndPlay(makeSave({ balance: 0.5 }))
  assert.equal(engine.step(), true)
  assert.equal(engine.score, TROPE.STEP_POINTS)
  assert.equal(engine.steadySteps, 0)
})

test('到达目标步数立即完成并追加速度奖励', () => {
  const { engine, overs } = restoreAndPlay(makeSave({
    steps: NORMAL.goal - 1,
    distance: (NORMAL.goal - 1) * TROPE.STRIDE,
    score: 1000,
    timeLeft: 40,
  }))
  assert.equal(engine.step(), true)
  assert.equal(engine.won, true)
  assert.equal(engine.state, TROPE.STATE.OVER)
  assert.equal(overs.length, 1)
  assert.equal(overs[0].reason, 'finish')
  const expected = 1000 + TROPE.STEP_POINTS + TROPE.STEADY_POINTS + 40 * TROPE.FINISH_TIME_POINTS
  assert.equal(overs[0].score, expected)
})

test('撤销回退步数、得分与重心', () => {
  const { engine } = restoreAndPlay(makeSave({ balance: 0.1 }))
  assert.equal(engine.step(), true)
  assert.equal(engine.steps, 1)
  assert.equal(engine.undo(), true)
  assert.equal(engine.steps, 0)
  assert.equal(engine.score, 0)
  assert.equal(engine.distance, 0)
  assert.ok(Math.abs(engine.balance - 0.1) < 1e-9)
  assert.equal(engine.undosLeft, NORMAL.undos - 1)
  assert.equal(engine.undos, 1)
})

test('撤销余量为 0 或栈为空时不生效', () => {
  const { engine } = restoreAndPlay(makeSave({ undosLeft: 0 }))
  engine.step()
  assert.equal(engine.undo(), false)
  const second = restoreAndPlay(makeSave()).engine
  assert.equal(second.undo(), false)
})

test('重心越界立即掉落结束且只回调一次', () => {
  const { engine, overs } = restoreAndPlay(makeSave({ balance: 0.99, wind: NORMAL.wind, windTarget: NORMAL.wind }))
  engine.tick(16)
  assert.equal(engine.state, TROPE.STATE.OVER)
  assert.equal(overs.length, 1)
  assert.equal(overs[0].reason, 'fall')
  engine.tick(16)
  assert.equal(overs.length, 1)
})

test('剩余时间耗尽结束', () => {
  const { engine, overs } = restoreAndPlay(makeSave({ timeLeft: 0.02 }))
  engine.tick(50)
  assert.equal(engine.state, TROPE.STATE.OVER)
  assert.equal(overs.length, 1)
  assert.equal(overs[0].reason, 'timeup')
})

test('暂停冻结重心与计时，非 playing 输入无效', () => {
  const engine = new TightropeEngine({ difficulty: 'normal', rng: () => 1 })
  engine.start()
  for (let i = 0; i < 5; i += 1) engine.tick(100)
  const balance = engine.balance
  const timeLeft = engine.timeLeft
  engine.pause()
  assert.equal(engine.state, TROPE.STATE.PAUSED)
  assert.equal(engine.setLean(1), false)
  assert.equal(engine.step(), false)
  engine.tick(100)
  assert.equal(engine.balance, balance)
  assert.equal(engine.timeLeft, timeLeft)
  engine.resume()
  engine.tick(100)
  assert.notEqual(engine.balance, balance)
})

test('快照恢复还原重心、风力、步数与撤销栈', () => {
  const engine = new TightropeEngine({ difficulty: 'hard', rng: () => 0.5 })
  engine.start()
  for (let i = 0; i < 6; i += 1) engine.tick(100)
  engine.setLean(-1)
  engine.step()
  const snap = engine.getSnapshot()
  assert.equal(validateTightropeSave(snap), true)

  const clone = new TightropeEngine({ difficulty: 'hard' })
  assert.equal(clone.restore(snap), true)
  assert.equal(clone.state, TROPE.STATE.PAUSED)
  assert.equal(clone.steps, engine.steps)
  assert.equal(clone.score, engine.score)
  assert.equal(clone.steadySteps, engine.steadySteps)
  assert.ok(Math.abs(clone.balance - engine.balance) < 1e-9)
  assert.ok(Math.abs(clone.timeLeft - engine.timeLeft) < 1e-9)
  assert.equal(clone.undosLeft, engine.undosLeft)
  clone.resume()
  assert.equal(clone.undo(), true)
})

test('难度不符时拒绝恢复存档', () => {
  const engine = new TightropeEngine({ difficulty: 'easy' })
  assert.equal(engine.restore(makeSave()), false)
  assert.equal(engine.state, TROPE.STATE.IDLE)
})

test('validateTightropeSave 拒绝坏档', () => {
  assert.equal(validateTightropeSave(null), false)
  assert.equal(validateTightropeSave(makeSave({ v: 2 })), false)
  assert.equal(validateTightropeSave(makeSave({ difficulty: 'insane' })), false)
  assert.equal(validateTightropeSave(makeSave({ balance: 1.4 })), false)
  assert.equal(validateTightropeSave(makeSave({ wind: 9 })), false)
  assert.equal(validateTightropeSave(makeSave({ steps: NORMAL.goal + 1 })), false)
  assert.equal(validateTightropeSave(makeSave({ steadySteps: 3, steps: 1 })), false)
  assert.equal(validateTightropeSave(makeSave({ undosLeft: 99 })), false)
  assert.equal(validateTightropeSave(makeSave({ lastStepAt: 99 })), false)
  assert.equal(validateTightropeSave(makeSave({ undoStack: [[1, 1.2, 100, 0]] })), false)
  assert.equal(validateTightropeSave(makeSave({ undoStack: [[1, 1.2, 100, 0.2, 1]] })), true)
  assert.equal(validateTightropeSave(makeSave()), true)
})
