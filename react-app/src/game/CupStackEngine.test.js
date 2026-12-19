import test from 'node:test'
import assert from 'node:assert/strict'
import CupStackEngine, { CUP, validateCupStackSave, pyramidRow } from './CupStackEngine.js'

const NORMAL = CUP.DIFFICULTIES.normal

function makeSave(over = {}) {
  return {
    v: 1,
    difficulty: 'normal',
    score: 0,
    combo: 0,
    maxCombo: 0,
    cups: 0,
    layers: 0,
    perfects: 0,
    misses: 0,
    timeLeft: NORMAL.timeLimit - 5,
    elapsed: 5,
    cursor: 0.5,
    dir: 1,
    zoneCenter: 0.5,
    speedMul: 1,
    cooldown: 0,
    ts: Date.now(),
    ...over,
  }
}

/** 用存档构造精确局面，再恢复并继续对局 */
function restoreAndPlay(save, rng = () => 0.5) {
  const overs = []
  const engine = new CupStackEngine({ difficulty: save.difficulty, rng, onGameOver: (info) => overs.push(info) })
  assert.equal(engine.restore(save), true)
  assert.equal(engine.state, CUP.STATE.PAUSED)
  engine.resume()
  assert.equal(engine.state, CUP.STATE.PLAYING)
  return { engine, overs }
}

test('初始状态为 idle，计数与剩余时间取难度配置', () => {
  const engine = new CupStackEngine({ difficulty: 'easy' })
  assert.equal(engine.state, CUP.STATE.IDLE)
  assert.equal(engine.score, 0)
  assert.equal(engine.cups, 0)
  assert.equal(engine.timeLeft, CUP.DIFFICULTIES.easy.timeLimit)
  assert.equal(engine.cursor, 0)
})

test('start 重置局面并随机目标区', () => {
  const engine = new CupStackEngine({ difficulty: 'normal', rng: () => 0.5 })
  engine.start()
  assert.equal(engine.state, CUP.STATE.PLAYING)
  assert.equal(engine.score, 0)
  assert.equal(engine.combo, 0)
  assert.equal(engine.layers, 0)
  assert.equal(engine.cursor, 0)
  assert.equal(engine.dir, 1)
  assert.equal(engine.timeLeft, NORMAL.timeLimit)
  assert.ok(engine.zoneCenter >= 0 && engine.zoneCenter <= 1)
})

test('tick 推进指针与剩余时间', () => {
  const engine = new CupStackEngine({ difficulty: 'normal' })
  engine.start()
  engine.tick(100)
  assert.ok(Math.abs(engine.cursor - NORMAL.speed * 0.1) < 1e-6)
  assert.ok(Math.abs(engine.timeLeft - (NORMAL.timeLimit - 0.1)) < 1e-6)
})

test('指针到达两端反向且不越界', () => {
  const save = makeSave({ cursor: 0.99, dir: 1 })
  const { engine } = restoreAndPlay(save)
  engine.tick(100)
  assert.ok(engine.cursor <= 1 && engine.cursor >= 0)
  assert.equal(engine.dir, -1)
  assert.ok(Math.abs(engine.cursor - (2 - (0.99 + NORMAL.speed * 0.1))) < 1e-6)
})

test('冷却期内点击不判定、不加分也不扣时间', () => {
  const { engine } = restoreAndPlay(makeSave())
  assert.equal(engine.tap(), true)
  const scoreAfter = engine.score
  const timeAfter = engine.timeLeft
  assert.equal(engine.tap(), false)
  assert.equal(engine.score, scoreAfter)
  assert.equal(engine.timeLeft, timeAfter)
})

test('落在目标区内命中：连击 +1、杯数 +1、得分 100', () => {
  const save = makeSave({ cursor: 0.5, zoneCenter: 0.5 + NORMAL.zoneHalf * 0.7 })
  const { engine } = restoreAndPlay(save)
  engine.tap()
  assert.equal(engine.combo, 1)
  assert.equal(engine.cups, 1)
  assert.equal(engine.score, CUP.BASE_POINTS)
  assert.equal(engine.perfects, 0)
  assert.ok(engine.cooldown > 0)
  assert.notEqual(engine.zoneCenter, save.zoneCenter)
})

test('落在目标区中心 35% 内为完美，额外 +60', () => {
  const { engine } = restoreAndPlay(makeSave())
  engine.tap()
  assert.equal(engine.score, CUP.BASE_POINTS + CUP.PERFECT_BONUS)
  assert.equal(engine.perfects, 1)
  assert.equal(engine.lastEvent.perfect, true)
})

test('连击提高单次命中得分', () => {
  const save = makeSave({ combo: 4, maxCombo: 4, cursor: 0.5, zoneCenter: 0.5 + NORMAL.zoneHalf * 0.7 })
  const { engine } = restoreAndPlay(save)
  engine.tap()
  assert.equal(engine.combo, 5)
  assert.equal(engine.score, CUP.BASE_POINTS + CUP.COMBO_STEP * 4)
})

test('落在目标区外失误：连击清零、失误 +1、扣 1.5s', () => {
  const save = makeSave({ combo: 3, maxCombo: 3, cursor: 0.2, zoneCenter: 0.8, timeLeft: 30 })
  const { engine } = restoreAndPlay(save)
  engine.tap()
  assert.equal(engine.combo, 0)
  assert.equal(engine.misses, 1)
  assert.equal(engine.cups, 0)
  assert.ok(Math.abs(engine.timeLeft - (30 - CUP.MISS_PENALTY)) < 1e-6)
  assert.equal(engine.zoneCenter, 0.8)
})

test('叠满 10 杯完成一层：层数 +1、+200 分、时间 +5s、速度 ×1.08、杯数归零', () => {
  const save = makeSave({ cups: 9, timeLeft: 40, speedMul: 1 })
  const { engine } = restoreAndPlay(save)
  engine.tap()
  assert.equal(engine.layers, 1)
  assert.equal(engine.cups, 0)
  assert.equal(engine.score, CUP.BASE_POINTS + CUP.PERFECT_BONUS + CUP.LAYER_BONUS)
  assert.ok(Math.abs(engine.timeLeft - 45) < 1e-6)
  assert.ok(Math.abs(engine.speedMul - CUP.SPEED_STEP) < 1e-9)
})

test('剩余时间自然耗尽结束，onGameOver 只回调一次', () => {
  const save = makeSave({ score: 300, timeLeft: 0.02 })
  const { engine, overs } = restoreAndPlay(save)
  engine.tick(50)
  assert.equal(engine.state, CUP.STATE.OVER)
  assert.equal(overs.length, 1)
  assert.equal(overs[0].reason, 'timeup')
  assert.equal(overs[0].score, 300)
  engine.tick(50)
  assert.equal(overs.length, 1)
})

test('失误扣时归零时立即结束', () => {
  const save = makeSave({ timeLeft: 1, cursor: 0.1, zoneCenter: 0.9 })
  const { engine, overs } = restoreAndPlay(save)
  engine.tap()
  assert.equal(engine.state, CUP.STATE.OVER)
  assert.equal(engine.timeLeft, 0)
  assert.equal(overs.length, 1)
  assert.equal(overs[0].reason, 'timeup')
})

test('暂停冻结指针与计时，非 playing 点击无效', () => {
  const engine = new CupStackEngine({ difficulty: 'normal' })
  engine.start()
  engine.tick(100)
  const cursor = engine.cursor
  const timeLeft = engine.timeLeft
  engine.pause()
  assert.equal(engine.state, CUP.STATE.PAUSED)
  assert.equal(engine.tap(), false)
  engine.tick(100)
  assert.equal(engine.cursor, cursor)
  assert.equal(engine.timeLeft, timeLeft)
  engine.resume()
  engine.tick(100)
  assert.notEqual(engine.cursor, cursor)
})

test('快照恢复还原指针、目标区、连击与计时', () => {
  const engine = new CupStackEngine({ difficulty: 'hard', rng: () => 0.4 })
  engine.start()
  engine.tick(600)
  engine.tap()
  engine.tick(200)
  const snap = engine.getSnapshot()
  assert.equal(validateCupStackSave(snap), true)

  const clone = new CupStackEngine({ difficulty: 'hard' })
  assert.equal(clone.restore(snap), true)
  assert.equal(clone.state, CUP.STATE.PAUSED)
  assert.equal(clone.score, engine.score)
  assert.equal(clone.combo, engine.combo)
  assert.equal(clone.cups, engine.cups)
  assert.ok(Math.abs(clone.cursor - engine.cursor) < 1e-9)
  assert.ok(Math.abs(clone.zoneCenter - engine.zoneCenter) < 1e-9)
  assert.ok(Math.abs(clone.timeLeft - engine.timeLeft) < 1e-9)
})

test('难度不符时拒绝恢复存档', () => {
  const engine = new CupStackEngine({ difficulty: 'easy' })
  assert.equal(engine.restore(makeSave()), false)
  assert.equal(engine.state, CUP.STATE.IDLE)
})

test('validateCupStackSave 拒绝坏档', () => {
  assert.equal(validateCupStackSave(null), false)
  assert.equal(validateCupStackSave(makeSave({ v: 2 })), false)
  assert.equal(validateCupStackSave(makeSave({ difficulty: 'insane' })), false)
  assert.equal(validateCupStackSave(makeSave({ cups: CUP.LAYER_CUPS })), false)
  assert.equal(validateCupStackSave(makeSave({ combo: 10 })), false)
  assert.equal(validateCupStackSave(makeSave({ maxCombo: 2, combo: 5 })), false)
  assert.equal(validateCupStackSave(makeSave({ cursor: 1.4 })), false)
  assert.equal(validateCupStackSave(makeSave({ dir: 0 })), false)
  assert.equal(validateCupStackSave(makeSave({ zoneCenter: -0.2 })), false)
  assert.equal(validateCupStackSave(makeSave({ speedMul: 0.5 })), false)
  assert.equal(validateCupStackSave(makeSave({ timeLeft: NORMAL.timeLimit + 5 })), false)
  assert.equal(validateCupStackSave(makeSave()), true)
})

test('金字塔行号按 4-3-2-1 分配', () => {
  assert.equal(pyramidRow(0), 0)
  assert.equal(pyramidRow(3), 0)
  assert.equal(pyramidRow(4), 1)
  assert.equal(pyramidRow(6), 1)
  assert.equal(pyramidRow(7), 2)
  assert.equal(pyramidRow(9), 3)
})
