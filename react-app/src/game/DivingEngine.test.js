import test from 'node:test'
import assert from 'node:assert/strict'
import DivingEngine, { DIVE, STATE, DIFFICULTIES, validateDivingSave } from './DivingEngine.js'

const NORMAL = DIFFICULTIES.normal

function makeSave(overrides = {}) {
  return {
    v: 1,
    difficulty: 'normal',
    state: 'playing',
    x: 240,
    oxygen: 80,
    depth: 40,
    score: 200,
    pearls: 2,
    combo: 0,
    maxCombo: 2,
    hits: 1,
    bubbles: 1,
    invuln: 0,
    elapsed: 6,
    spawnTimer: 2.9,
    nextId: 5,
    obstacles: [],
    ts: Date.now(),
    ...overrides,
  }
}

function restoreAndPlay(save, options = {}) {
  const engine = new DivingEngine({ difficulty: save.difficulty, ...options })
  assert.equal(engine.restore(save), true)
  assert.equal(engine.resume(), true)
  return engine
}

test('初始状态为 idle 且氧气满、深度归零', () => {
  const engine = new DivingEngine({ difficulty: 'normal' })
  assert.equal(engine.state, STATE.IDLE)
  assert.equal(engine.oxygen, NORMAL.oxygen)
  assert.equal(engine.depth, 0)
  assert.equal(engine.score, 0)
  assert.equal(engine.obstacles.length, 0)
})

test('start 重置局面并进入 playing', () => {
  const engine = new DivingEngine({ difficulty: 'easy' })
  engine.start()
  assert.equal(engine.state, STATE.PLAYING)
  assert.equal(engine.x, DIVE.W / 2)
  assert.equal(engine.oxygen, DIFFICULTIES.easy.oxygen)
  assert.equal(engine.depth, 0)
  assert.equal(engine.pearls, 0)
  assert.equal(engine.hits, 0)
  assert.equal(engine.spawnTimer, 0.6)
  assert.equal(engine.obstacles.length, 0)
})

test('tick 推进深度并消耗氧气', () => {
  const engine = restoreAndPlay(makeSave())
  for (let i = 0; i < 10; i += 1) engine.tick(100)
  assert.ok(engine.depth > 50 && engine.depth < 52, `depth=${engine.depth}`)
  assert.ok(engine.oxygen < 78 && engine.oxygen > 76, `oxygen=${engine.oxygen}`)
  assert.ok(engine.elapsed > 6.95)
})

test('指针设定目标横坐标并夹在边界内', () => {
  const engine = restoreAndPlay(makeSave())
  assert.equal(engine.setTargetX(999), true)
  for (let i = 0; i < 12; i += 1) engine.tick(100)
  assert.equal(engine.x, DIVE.DIVER_MAX_X)
  assert.equal(engine.setTargetX(0), true)
  for (let i = 0; i < 22; i += 1) engine.tick(100)
  assert.equal(engine.x, DIVE.DIVER_MIN_X)
})

test('键盘方向驱动潜水员横向移动', () => {
  const engine = restoreAndPlay(makeSave())
  engine.setMove(1)
  for (let i = 0; i < 5; i += 1) engine.tick(100)
  assert.ok(Math.abs(engine.x - (240 + 110)) < 0.01, `x=${engine.x}`)
  engine.setMove(0)
  engine.tick(100)
  assert.ok(Math.abs(engine.x - 350) < 0.01)
  engine.setMove(-1)
  for (let i = 0; i < 5; i += 1) engine.tick(100)
  assert.ok(Math.abs(engine.x - 240) < 0.01)
})

test('收集珍珠加分、连击 +1 并触发事件', () => {
  const engine = restoreAndPlay(makeSave({
    combo: 0,
    score: 200,
    obstacles: [{ id: 1, type: 'pearl', x: 240, y: 96, r: DIVE.PEARL_R }],
  }))
  engine.tick(100)
  assert.equal(engine.pearls, 3)
  assert.equal(engine.combo, 1)
  assert.equal(engine.score, 250)
  assert.equal(engine.lastEvent.type, 'pearl')
  assert.equal(engine.obstacles.length, 0)
})

test('连续珍珠按连击叠加奖励分', () => {
  const engine = restoreAndPlay(makeSave({
    combo: 1,
    maxCombo: 1,
    obstacles: [{ id: 1, type: 'pearl', x: 240, y: 96, r: DIVE.PEARL_R }],
  }))
  engine.tick(100)
  assert.equal(engine.combo, 2)
  assert.equal(engine.maxCombo, 2)
  assert.equal(engine.score, 200 + 60)
})

test('珍珠连击奖励封顶为 +50', () => {
  const engine = restoreAndPlay(makeSave({
    combo: 7,
    maxCombo: 7,
    pearls: 7,
    obstacles: [{ id: 1, type: 'pearl', x: 240, y: 96, r: DIVE.PEARL_R }],
  }))
  engine.tick(100)
  assert.equal(engine.combo, 8)
  assert.equal(engine.score, 200 + 100)
})

test('碰到岩石扣氧、连击清零并进入无敌帧', () => {
  const engine = restoreAndPlay(makeSave({
    oxygen: 80,
    combo: 3,
    maxCombo: 3,
    invuln: 0,
    obstacles: [{ id: 1, type: 'rock', x: 240, y: 94, r: DIVE.ROCK_R }],
  }))
  engine.tick(100)
  assert.equal(engine.hits, 2)
  assert.equal(engine.combo, 0)
  assert.ok(engine.oxygen > 54 && engine.oxygen <= 55, `oxygen=${engine.oxygen}`)
  assert.ok(engine.invuln > 0.8 && engine.invuln <= DIVE.INVULN_TIME)
  assert.equal(engine.lastEvent.type, 'hit')
})

test('无敌帧内再碰岩石不扣氧且不重置连击', () => {
  const engine = restoreAndPlay(makeSave({
    oxygen: 80,
    combo: 3,
    maxCombo: 3,
    invuln: 0.5,
    obstacles: [{ id: 1, type: 'rock', x: 240, y: 94, r: DIVE.ROCK_R }],
  }))
  engine.tick(100)
  assert.equal(engine.hits, 1)
  assert.ok(engine.oxygen > 79 && engine.oxygen <= 80, `oxygen=${engine.oxygen}`)
  assert.equal(engine.combo, 3)
  assert.equal(engine.obstacles.length, 0)
})

test('气泡补充氧气并封顶 100', () => {
  const engine = restoreAndPlay(makeSave({
    oxygen: 95,
    obstacles: [{ id: 1, type: 'bubble', x: 240, y: 96, r: DIVE.BUBBLE_R }],
  }))
  engine.tick(100)
  assert.equal(engine.bubbles, 2)
  assert.ok(engine.oxygen >= 99.5 && engine.oxygen <= 100, `oxygen=${engine.oxygen}`)
  assert.equal(engine.lastEvent.type, 'bubble')
})

test('满氧时吃气泡仍计数', () => {
  const engine = restoreAndPlay(makeSave({
    oxygen: 100,
    obstacles: [{ id: 1, type: 'bubble', x: 240, y: 96, r: DIVE.BUBBLE_R }],
  }))
  engine.tick(100)
  assert.equal(engine.bubbles, 2)
  assert.ok(engine.oxygen <= 100)
})

test('氧气耗尽立即结束且判定失败', () => {
  let info = null
  const engine = restoreAndPlay(makeSave({ oxygen: 0.5 }), { onGameOver: (i) => { info = i } })
  for (let i = 0; i < 5; i += 1) engine.tick(100)
  assert.equal(engine.state, STATE.OVER)
  assert.equal(engine.reason, 'oxygen')
  assert.equal(engine.won, false)
  assert.equal(info.reason, 'oxygen')
  assert.equal(info.won, false)
})

test('抵达目标深度立即结束并追加氧气奖励', () => {
  let info = null
  const engine = restoreAndPlay(makeSave({
    depth: NORMAL.goalDepth - 1,
    oxygen: 50,
    score: 100,
  }), { onGameOver: (i) => { info = i } })
  engine.tick(100)
  assert.equal(engine.state, STATE.OVER)
  assert.equal(engine.reason, 'finish')
  assert.equal(engine.won, true)
  assert.equal(engine.depth, NORMAL.goalDepth)
  assert.equal(engine.score, 100 + Math.floor(engine.oxygen) * DIVE.FINISH_OXYGEN_POINTS)
  assert.equal(info.reason, 'finish')
  assert.equal(info.won, true)
})

test('障碍随深度上移，升出顶部后被清理', () => {
  const engine = restoreAndPlay(makeSave({
    obstacles: [{ id: 1, type: 'pearl', x: 40, y: -28, r: DIVE.PEARL_R }],
  }))
  engine.tick(100)
  assert.equal(engine.obstacles.length, 0)
})

test('生成计时器会持续产出障碍且类型符合权重', () => {
  const engine = new DivingEngine({ difficulty: 'easy', rng: () => 0.1 })
  engine.start()
  for (let i = 0; i < 16; i += 1) engine.tick(100)
  assert.ok(engine.obstacles.length >= 2, `count=${engine.obstacles.length}`)
  for (const ob of engine.obstacles) {
    assert.equal(ob.type, 'rock')
    assert.ok(ob.x >= 24 && ob.x <= DIVE.W - 24)
  }
})

test('暂停冻结深度、氧气与障碍位置', () => {
  const engine = restoreAndPlay(makeSave({
    obstacles: [{ id: 1, type: 'pearl', x: 40, y: 200, r: DIVE.PEARL_R }],
  }))
  assert.equal(engine.pause(), true)
  const before = { depth: engine.depth, oxygen: engine.oxygen, y: engine.obstacles[0].y, x: engine.x }
  engine.setMove(1)
  engine.tick(500)
  assert.equal(engine.depth, before.depth)
  assert.equal(engine.oxygen, before.oxygen)
  assert.equal(engine.obstacles[0].y, before.y)
  assert.equal(engine.x, before.x)
  assert.equal(engine.resume(), true)
  engine.tick(100)
  assert.ok(engine.depth > before.depth)
})

test('非 playing 状态下指针与方向输入被忽略', () => {
  const engine = restoreAndPlay(makeSave())
  engine.pause()
  assert.equal(engine.setTargetX(100), false)
  assert.equal(engine.setMove(1), false)
  assert.equal(engine.setTargetX(Number.NaN), false)
  const engine2 = new DivingEngine({ difficulty: 'normal' })
  assert.equal(engine2.setMove(1), false)
  assert.equal(engine2.tick(100), false)
})

test('快照恢复还原深度、氧气、连击与障碍列表', () => {
  const engine = restoreAndPlay(makeSave({
    x: 300,
    oxygen: 66.5,
    depth: 123.4,
    score: 480,
    pearls: 5,
    combo: 3,
    maxCombo: 4,
    hits: 2,
    bubbles: 1,
    invuln: 0.4,
    elapsed: 18.2,
    spawnTimer: 0.3,
    nextId: 9,
    obstacles: [
      { id: 6, type: 'rock', x: 120, y: 200, r: DIVE.ROCK_R },
      { id: 7, type: 'pearl', x: 360, y: 150, r: DIVE.PEARL_R },
      { id: 8, type: 'bubble', x: 240, y: 60, r: DIVE.BUBBLE_R },
    ],
  }))
  const snap = engine.getSnapshot()
  assert.equal(validateDivingSave(snap), true)
  const clone = new DivingEngine({ difficulty: 'normal' })
  assert.equal(clone.restore(snap), true)
  assert.equal(clone.state, STATE.PAUSED)
  assert.equal(clone.x, 300)
  assert.equal(clone.oxygen, 66.5)
  assert.equal(clone.depth, 123.4)
  assert.equal(clone.score, 480)
  assert.equal(clone.pearls, 5)
  assert.equal(clone.combo, 3)
  assert.equal(clone.maxCombo, 4)
  assert.equal(clone.hits, 2)
  assert.equal(clone.bubbles, 1)
  assert.equal(clone.obstacles.length, 3)
  assert.equal(clone.obstacles[1].type, 'pearl')
  assert.equal(clone.resume(), true)
  assert.equal(clone.state, STATE.PLAYING)
})

test('难度不符时拒绝恢复存档', () => {
  const engine = new DivingEngine({ difficulty: 'easy' })
  assert.equal(engine.restore(makeSave()), false)
  assert.equal(engine.state, STATE.IDLE)
})

test('坏档校验：版本、氧气/深度越界与障碍字段非法均拒绝', () => {
  assert.equal(validateDivingSave(null), false)
  assert.equal(validateDivingSave({ ...makeSave(), v: 2 }), false)
  assert.equal(validateDivingSave({ ...makeSave(), difficulty: 'insane' }), false)
  assert.equal(validateDivingSave({ ...makeSave(), oxygen: 0 }), false)
  assert.equal(validateDivingSave({ ...makeSave(), oxygen: 101 }), false)
  assert.equal(validateDivingSave({ ...makeSave(), depth: NORMAL.goalDepth }), false)
  assert.equal(validateDivingSave({ ...makeSave(), x: 5 }), false)
  assert.equal(validateDivingSave({ ...makeSave(), maxCombo: 0, combo: 2 }), false)
  assert.equal(validateDivingSave({ ...makeSave(), invuln: 5 }), false)
  assert.equal(validateDivingSave({
    ...makeSave(),
    obstacles: [{ id: 1, type: 'shark', x: 100, y: 100, r: 10 }],
  }), false)
  assert.equal(validateDivingSave({
    ...makeSave(),
    obstacles: [{ id: 1, type: 'rock', x: 520, y: 100, r: 13 }],
  }), false)
  assert.equal(validateDivingSave({
    ...makeSave(),
    obstacles: [{ id: 1, type: 'pearl', x: 100, y: 100, r: DIVE.PEARL_R }],
  }), true)
})
