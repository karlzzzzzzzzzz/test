import test from 'node:test'
import assert from 'node:assert/strict'
import EndlessRunnerEngine, { ER, curveFor, playerRect, validateRunnerSave } from './EndlessRunnerEngine.js'

function advance(eng, ms, step = 16) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt)
    left -= dt
  }
}

function newEngine(extra = {}) {
  return new EndlessRunnerEngine({ difficulty: 'normal', rng: () => 0.5, ...extra })
}

test('curveFor 速度递增并封顶，生成间隔收窄且有下限', () => {
  const c0 = curveFor('normal', 0)
  const c30 = curveFor('normal', 30)
  const c500 = curveFor('normal', 500)
  assert.equal(c0.speed, ER.DIFFICULTIES.normal.speed)
  assert.ok(c30.speed > c0.speed)
  assert.ok(c500.speed <= ER.SPEED_CAP)
  assert.ok(c30.spawnInterval < c0.spawnInterval)
  assert.ok(c500.spawnInterval >= ER.DIFFICULTIES.normal.minGap)
})

test('start 重置并进入 playing，站地、距离为 0', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.state, ER.STATE.PLAYING)
  assert.equal(eng.distance, 0)
  assert.equal(eng.score, 0)
  assert.equal(eng.playerY, ER.GROUND_Y)
  assert.equal(eng.jumpsUsed, 0)
  assert.deepEqual(eng.obstacles, [])
  assert.equal(eng.speed, ER.DIFFICULTIES.normal.speed)
})

test('tick 累加距离并按距离计分', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 1000)
  assert.ok(eng.distance > 170)
  assert.ok(eng.speed > ER.DIFFICULTIES.normal.speed)
  assert.equal(eng.score, Math.floor(eng.distance / 10))
})

test('跳跃后受重力落地，跳跃次数重置', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.jump(), true)
  assert.ok(eng.playerVy < 0)
  assert.equal(eng.jumpsUsed, 1)
  advance(eng, 200)
  assert.ok(eng.playerY < ER.GROUND_Y)
  advance(eng, 1000)
  assert.equal(eng.playerY, ER.GROUND_Y)
  assert.equal(eng.playerVy, 0)
  assert.equal(eng.jumpsUsed, 0)
})

test('二段跳可用，第三次无效', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.jump(), true)
  advance(eng, 100)
  assert.equal(eng.jump(), true)
  assert.equal(eng.jumpsUsed, 2)
  assert.equal(eng.jump(), false)
  advance(eng, 1200)
  assert.equal(eng.jumpsUsed, 0)
  assert.equal(eng.jump(), true)
})

test('暂停中不能跳跃，冻结距离与障碍', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 500)
  const distance = eng.distance
  assert.equal(eng.pause(), true)
  advance(eng, 1000)
  assert.equal(eng.distance, distance)
  assert.equal(eng.jump(), false)
  assert.equal(eng.resume(), true)
  advance(eng, 200)
  assert.ok(eng.distance > distance)
})

test('按间隔生成障碍并向左移动', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 1600)
  assert.ok(eng.obstacles.length >= 1)
  const o = eng.obstacles[0]
  assert.ok(o.x < ER.W + 20)
  assert.equal(o.dodged, false)
})

test('地面尖刺碰撞结束对局且只回调一次', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  eng._obstacles.push({ id: 1, x: ER.PLAYER_X - 11, y: ER.GROUND_Y - 30, w: 22, h: 30, kind: 'spike', dodged: false })
  advance(eng, 16)
  assert.equal(eng.state, ER.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'hit')
  advance(eng, 300)
  assert.equal(over.length, 1)
})

test('低空飞鸟站着不撞、跳起会撞', () => {
  const eng = newEngine()
  eng.start()
  const bird = { id: 1, x: ER.PLAYER_X - 15, y: ER.GROUND_Y - 92 - 22, w: 30, h: 22, kind: 'bird', dodged: false }
  eng._obstacles.push({ ...bird })
  advance(eng, 16)
  assert.equal(eng.state, ER.STATE.PLAYING)

  const eng2 = newEngine()
  eng2.start()
  eng2._obstacles.push({ ...bird, x: ER.PLAYER_X - 15 })
  eng2._playerY = ER.GROUND_Y - 80
  advance(eng2, 16)
  assert.equal(eng2.state, ER.STATE.OVER)
})

test('障碍越过左侧记一次，重复 tick 不重复计数', () => {
  const eng = newEngine()
  eng.start()
  eng._obstacles.push({ id: 1, x: 30, y: ER.GROUND_Y - 30, w: 20, h: 30, kind: 'spike', dodged: true })
  eng._dodged = 1
  eng._obstacles.push({ id: 2, x: 30, y: ER.GROUND_Y - 30, w: 20, h: 30, kind: 'spike', dodged: false })
  advance(eng, 16)
  assert.equal(eng.dodged, 2)
  assert.equal(eng.lastEvent.type, 'pass')
  advance(eng, 16)
  assert.equal(eng.dodged, 2)
})

test('速度达到上限后不再增长', () => {
  const eng = newEngine()
  eng.start()
  eng._elapsed = 400
  advance(eng, 100)
  assert.equal(eng.speed, ER.SPEED_CAP)
  const distance = eng.distance
  advance(eng, 100)
  assert.ok(eng.distance > distance)
})

test('playerRect 按脚底位置生成碰撞矩形', () => {
  const rect = playerRect(ER.GROUND_Y)
  assert.equal(rect.y + rect.h, ER.GROUND_Y)
  assert.equal(rect.x + rect.w / 2, ER.PLAYER_X)
})

test('快照保存回合，恢复后进入 paused 并还原状态', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 1200)
  eng.jump()
  advance(eng, 200)
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= ER.SAVE_MAX_CHARS)

  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, ER.STATE.PAUSED)
  assert.equal(next.score, snap.score)
  assert.ok(Math.abs(next.distance - snap.distance) < 1e-9)
  assert.equal(next.playerY, snap.playerY)
  assert.equal(next.obstacles.length, snap.obstacles.length)
  assert.equal(next.resume(), true)
})

test('恢复时难度不符或数据损坏返回 false', () => {
  const eng = newEngine()
  eng.start()
  const snap = eng.getSnapshot()
  const easy = new EndlessRunnerEngine({ difficulty: 'easy' })
  assert.equal(easy.restore(snap), false)
  const bad = new EndlessRunnerEngine({ difficulty: 'normal' })
  assert.equal(bad.restore({ ...snap, difficulty: 'impossible' }), false)
})

test('validateRunnerSave 拒绝坏档', () => {
  const base = {
    v: 1,
    difficulty: 'normal',
    score: 42,
    distance: 420,
    elapsed: 10,
    speed: 240,
    maxSpeed: 240,
    playerY: ER.GROUND_Y,
    playerVy: 0,
    jumpsUsed: 0,
    dodged: 3,
    obstacles: [{ id: 1, x: 300, y: ER.GROUND_Y - 30, w: 22, h: 30, kind: 'spike', dodged: false }],
    ts: Date.now(),
  }
  assert.equal(validateRunnerSave(base), true)
  assert.equal(validateRunnerSave(null), false)
  assert.equal(validateRunnerSave({ ...base, v: 2 }), false)
  assert.equal(validateRunnerSave({ ...base, difficulty: 'nope' }), false)
  assert.equal(validateRunnerSave({ ...base, score: -1 }), false)
  assert.equal(validateRunnerSave({ ...base, distance: -1 }), false)
  assert.equal(validateRunnerSave({ ...base, speed: ER.SPEED_CAP + 10 }), false)
  assert.equal(validateRunnerSave({ ...base, playerY: 100 }), false)
  assert.equal(validateRunnerSave({ ...base, jumpsUsed: 3 }), false)
  assert.equal(validateRunnerSave({ ...base, obstacles: 'nope' }), false)
  assert.equal(validateRunnerSave({ ...base, obstacles: [{ id: 1, x: 300, y: 400, w: 5, h: 30, kind: 'spike', dodged: false }] }), false)
  assert.equal(validateRunnerSave({ ...base, obstacles: [{ id: 1, x: 300, y: 400, w: 22, h: 30, kind: 'rock', dodged: false }] }), false)
})
