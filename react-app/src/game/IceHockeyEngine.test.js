import test from 'node:test'
import assert from 'node:assert/strict'
import IceHockeyEngine, {
  ICE,
  STATE,
  DIFFICULTIES,
  GOAL_TOP,
  GOAL_BOTTOM,
  validateIceHockeySave,
} from './IceHockeyEngine.js'

const NORMAL = DIFFICULTIES.normal

function makeSave(overrides = {}) {
  return {
    v: 1,
    difficulty: 'normal',
    puck: { x: 240, y: 135, vx: 0, vy: 0 },
    mallet: { x: 134, y: 135 },
    keeper: { x: 450, y: 135 },
    playerGoals: 0,
    conceded: 0,
    streak: 0,
    maxStreak: 0,
    shots: 0,
    saves: 0,
    score: 0,
    timeLeft: 60,
    elapsed: 5,
    serveLeft: 0,
    ts: Date.now(),
    ...overrides,
  }
}

function restoreAndPlay(save, options = {}) {
  const engine = new IceHockeyEngine({ difficulty: save.difficulty, ...options })
  assert.equal(engine.restore(save), true)
  assert.equal(engine.resume(), true)
  return engine
}

test('初始状态为 idle 且比分归零', () => {
  const engine = new IceHockeyEngine({ difficulty: 'normal' })
  assert.equal(engine.state, STATE.IDLE)
  assert.equal(engine.score, 0)
  assert.equal(engine.playerGoals, 0)
  assert.equal(engine.timeLeft, NORMAL.timeLimit)
})

test('start 重置局面并进入 playing，冰球处于开球倒计时', () => {
  const engine = new IceHockeyEngine({ difficulty: 'easy' })
  engine.start()
  assert.equal(engine.state, STATE.PLAYING)
  assert.equal(engine.score, 0)
  assert.equal(engine.shots, 0)
  assert.equal(engine.timeLeft, DIFFICULTIES.easy.timeLimit)
  assert.equal(engine.serveLeft, ICE.SERVE_DELAY)
  assert.equal(engine.puck.x, ICE.W / 2)
  assert.ok(engine.mallet.x <= ICE.W / 2 - 20)
})

test('tick 推进剩余时间与已用时长', () => {
  const engine = new IceHockeyEngine({ difficulty: 'normal' })
  engine.start()
  for (let i = 0; i < 10; i += 1) engine.tick(100)
  assert.ok(Math.abs(engine.timeLeft - (NORMAL.timeLimit - 1)) < 0.05)
  assert.ok(engine.elapsed > 0.95 && engine.elapsed < 1.05)
})

test('开球倒计时结束后冰球获得朝向玩家的速度', () => {
  const engine = new IceHockeyEngine({ difficulty: 'normal', rng: () => 0.5 })
  engine.start()
  for (let i = 0; i < 9; i += 1) engine.tick(100)
  assert.equal(engine.serveLeft, 0)
  assert.ok(engine.puck.vx < 0, `vx=${engine.puck.vx}`)
})

test('指针设定球杆目标并夹在左半场', () => {
  const engine = new IceHockeyEngine({ difficulty: 'normal' })
  engine.start()
  assert.equal(engine.setMallet(400, 20), true)
  for (let i = 0; i < 30; i += 1) engine.tick(100)
  assert.ok(engine.mallet.x <= ICE.W / 2 - 20 + 0.001)
  assert.ok(engine.mallet.y >= ICE.MALLET_R)
})

test('键盘方向驱动球杆移动', () => {
  const engine = new IceHockeyEngine({ difficulty: 'normal' })
  engine.start()
  const y0 = engine.mallet.y
  engine.setMalletDir(0, 1)
  for (let i = 0; i < 5; i += 1) engine.tick(100)
  assert.ok(engine.mallet.y > y0)
})

test('球杆推动冰球并计入推射次数', () => {
  const engine = restoreAndPlay(makeSave({
    puck: { x: 115, y: 135, vx: 0, vy: 0 },
    mallet: { x: 95, y: 135 },
  }))
  engine.setMalletDir(1, 0)
  for (let i = 0; i < 5; i += 1) engine.tick(100)
  assert.ok(engine.puck.vx > 100, `vx=${engine.puck.vx}`)
  assert.equal(engine.shots, 1)
})

test('冰球撞上壁反弹且速度衰减', () => {
  const engine = restoreAndPlay(makeSave({
    puck: { x: 240, y: 20, vx: 0, vy: -300 },
    keeper: { x: 440, y: 89 },
  }))
  for (let i = 0; i < 3; i += 1) engine.tick(100)
  assert.ok(engine.puck.vy > 0)
  assert.ok(Math.abs(engine.puck.vy) < 300)
  assert.ok(engine.puck.y >= ICE.PUCK_R - 0.01)
})

test('冰球撞下壁不穿透', () => {
  const engine = restoreAndPlay(makeSave({
    puck: { x: 240, y: 250, vx: 0, vy: 260 },
    keeper: { x: 440, y: 89 },
  }))
  for (let i = 0; i < 4; i += 1) engine.tick(100)
  assert.ok(engine.puck.y <= ICE.H - ICE.PUCK_R + 0.01)
  assert.ok(engine.puck.vy < 0)
})

test('冰球越过右门线进球并回到开球点', () => {
  const engine = restoreAndPlay(makeSave({
    puck: { x: 470, y: 160, vx: 420, vy: 0 },
    keeper: { x: 440, y: 89 },
  }))
  engine.tick(100)
  assert.equal(engine.playerGoals, 1)
  assert.equal(engine.score, ICE.GOAL_POINTS)
  assert.equal(engine.streak, 1)
  assert.equal(engine.puck.x, ICE.W / 2)
  assert.ok(engine.serveLeft > ICE.SERVE_DELAY - 0.1)
  assert.equal(engine.lastEvent.type, 'goal')
})

test('连续进球触发连击加成', () => {
  const engine = restoreAndPlay(makeSave({
    playerGoals: 1,
    streak: 1,
    maxStreak: 1,
    score: 100,
    puck: { x: 470, y: 160, vx: 420, vy: 0 },
    keeper: { x: 440, y: 89 },
  }))
  engine.tick(100)
  assert.equal(engine.playerGoals, 2)
  assert.equal(engine.score, 100 + ICE.GOAL_POINTS + ICE.STREAK_BONUS)
  assert.equal(engine.streak, 2)
})

test('失球使连击归零并扣分且不低于 0', () => {
  const engine = restoreAndPlay(makeSave({
    streak: 2,
    maxStreak: 2,
    score: 120,
    puck: { x: 10, y: 135, vx: -420, vy: 0 },
    mallet: { x: 200, y: 20 },
  }))
  engine.tick(100)
  assert.equal(engine.conceded, 1)
  assert.equal(engine.streak, 0)
  assert.equal(engine.score, 120 - ICE.CONCEDE_PENALTY)
  assert.equal(engine.lastEvent.type, 'concede')
})

test('失球达上限立即结束且判定失败', () => {
  const engine = restoreAndPlay(makeSave({
    conceded: NORMAL.maxConcede - 1,
    puck: { x: 10, y: 135, vx: -420, vy: 0 },
    mallet: { x: 200, y: 20 },
  }))
  engine.tick(100)
  assert.equal(engine.state, STATE.OVER)
  assert.equal(engine.reason, 'concede')
  assert.equal(engine.won, false)
})

test('进球达目标立即结束并追加剩余时间奖励', () => {
  let info = null
  const engine = restoreAndPlay(makeSave({
    playerGoals: NORMAL.targetGoals - 1,
    score: 300,
    timeLeft: 20,
    puck: { x: 470, y: 160, vx: 420, vy: 0 },
    keeper: { x: 440, y: 89 },
  }), { onGameOver: (i) => { info = i } })
  engine.tick(100)
  assert.equal(engine.state, STATE.OVER)
  assert.equal(engine.reason, 'target')
  assert.equal(engine.won, true)
  assert.equal(info.reason, 'target')
  assert.ok(engine.score > 300 + ICE.GOAL_POINTS)
})

test('非 playing 状态下指针与键盘输入被忽略', () => {
  const engine = restoreAndPlay(makeSave())
  engine.pause()
  const before = { x: engine.mallet.x, y: engine.mallet.y }
  assert.equal(engine.setMallet(200, 40), false)
  engine.setMalletDir(0, -1)
  engine.tick(200)
  assert.equal(engine.mallet.x, before.x)
  assert.equal(engine.mallet.y, before.y)
})

test('超时结束：进球未达标判定失败', () => {
  let info = null
  const engine = new IceHockeyEngine({ difficulty: 'easy', onGameOver: (i) => { info = i } })
  engine.start()
  for (let i = 0; i < 910; i += 1) engine.tick(100)
  assert.equal(engine.state, STATE.OVER)
  assert.equal(engine.reason, 'timeup')
  assert.equal(engine.won, false)
  assert.equal(info.reason, 'timeup')
})

test('守门员扑救计入扑救次数且不清零连击', () => {
  const engine = restoreAndPlay(makeSave({
    streak: 2,
    maxStreak: 2,
    score: 200,
    puck: { x: 428, y: 135, vx: 420, vy: 0 },
    keeper: { x: 455, y: 135 },
  }))
  engine.tick(100)
  assert.equal(engine.saves, 1)
  assert.equal(engine.playerGoals, 0)
  assert.equal(engine.streak, 2)
  assert.ok(engine.puck.vx < 0, `vx=${engine.puck.vx}`)
})

test('暂停冻结冰球与剩余时间', () => {
  const engine = restoreAndPlay(makeSave({ puck: { x: 240, y: 135, vx: 180, vy: 60 } }))
  assert.equal(engine.pause(), true)
  const before = { x: engine.puck.x, t: engine.timeLeft }
  engine.tick(500)
  assert.equal(engine.puck.x, before.x)
  assert.equal(engine.timeLeft, before.t)
  assert.equal(engine.resume(), true)
  engine.tick(100)
  assert.ok(engine.puck.x > before.x)
})

test('快照恢复还原比分、位置与埋点', () => {
  const engine = restoreAndPlay(makeSave({
    playerGoals: 2,
    streak: 2,
    maxStreak: 3,
    score: 260,
    shots: 9,
    saves: 4,
    conceded: 1,
    timeLeft: 33.5,
    elapsed: 26.5,
    puck: { x: 300, y: 90, vx: -120, vy: 40 },
    mallet: { x: 120, y: 200 },
    keeper: { x: 448, y: 120 },
  }))
  const snap = engine.getSnapshot()
  assert.equal(validateIceHockeySave(snap), true)
  const clone = new IceHockeyEngine({ difficulty: 'normal' })
  assert.equal(clone.restore(snap), true)
  assert.equal(clone.state, STATE.PAUSED)
  assert.equal(clone.playerGoals, 2)
  assert.equal(clone.score, 260)
  assert.equal(clone.shots, 9)
  assert.equal(clone.saves, 4)
  assert.equal(clone.maxStreak, 3)
  assert.ok(Math.abs(clone.timeLeft - 33.5) < 1e-9)
  assert.ok(Math.abs(clone.puck.x - 300) < 1e-9)
  clone.resume()
  assert.equal(clone.state, STATE.PLAYING)
})

test('难度不符时拒绝恢复存档', () => {
  const engine = new IceHockeyEngine({ difficulty: 'easy' })
  assert.equal(engine.restore(makeSave()), false)
  assert.equal(engine.state, STATE.IDLE)
})

test('坏档校验：版本、坐标与计数越界均拒绝', () => {
  assert.equal(validateIceHockeySave(null), false)
  assert.equal(validateIceHockeySave({ ...makeSave(), v: 2 }), false)
  assert.equal(validateIceHockeySave({ ...makeSave(), difficulty: 'insane' }), false)
  assert.equal(validateIceHockeySave({ ...makeSave(), mallet: { x: 400, y: 135 } }), false)
  assert.equal(validateIceHockeySave({ ...makeSave(), keeper: { x: 450, y: 10 } }), false)
  assert.equal(validateIceHockeySave({ ...makeSave(), puck: { x: 240, y: 135, vx: 4000, vy: 0 } }), false)
  assert.equal(validateIceHockeySave({ ...makeSave(), abandoned: {} }), true)
  assert.equal(validateIceHockeySave({ ...makeSave(), maxStreak: 0, streak: 2 }), false)
  assert.equal(validateIceHockeySave({ ...makeSave(), playerGoals: NORMAL.targetGoals }), false)
  assert.ok(GOAL_TOP < GOAL_BOTTOM)
})
