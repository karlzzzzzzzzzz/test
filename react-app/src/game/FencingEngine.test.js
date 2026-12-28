import test from 'node:test'
import assert from 'node:assert/strict'
import FencingEngine, {
  FENCE,
  STATE,
  PHASE,
  COUNTER,
  DIFFICULTIES,
  validateFencingSave,
} from './FencingEngine.js'

const NORMAL = DIFFICULTIES.normal

function makeSave(overrides = {}) {
  return {
    v: 1,
    difficulty: 'normal',
    state: 'playing',
    phase: PHASE.WINDUP,
    phaseTimer: NORMAL.readTime,
    opponentAction: 'thrust',
    round: 1,
    playerRounds: 0,
    opponentRounds: 0,
    playerTouches: 0,
    opponentTouches: 0,
    score: 0,
    touches: 0,
    opponentPoints: 0,
    exchanges: 1,
    streak: 0,
    maxStreak: 0,
    elapsed: 3,
    pendingEnd: null,
    ts: Date.now(),
    ...overrides,
  }
}

function restoreAndPlay(save, options = {}) {
  const engine = new FencingEngine({ difficulty: save.difficulty, ...options })
  assert.equal(engine.restore(save), true)
  assert.equal(engine.resume(), true)
  return engine
}

test('初始状态为 idle，阶段 ready，比分归零', () => {
  const engine = new FencingEngine({ difficulty: 'normal' })
  assert.equal(engine.state, STATE.IDLE)
  assert.equal(engine.phase, PHASE.READY)
  assert.equal(engine.score, 0)
  assert.equal(engine.round, 1)
  assert.equal(engine.playerRounds, 0)
  assert.equal(engine.opponentRounds, 0)
  assert.equal(engine.opponentAction, null)
  assert.equal(engine.canAct, false)
})

test('start 重置局面并进入 playing / ready', () => {
  const engine = new FencingEngine({ difficulty: 'easy' })
  engine.start()
  assert.equal(engine.state, STATE.PLAYING)
  assert.equal(engine.phase, PHASE.READY)
  assert.equal(engine.phaseTimer, DIFFICULTIES.easy.readyTime)
  assert.equal(engine.round, 1)
  assert.equal(engine.playerTouches, 0)
  assert.equal(engine.opponentTouches, 0)
  assert.equal(engine.exchanges, 0)
  assert.equal(engine.lastEvent, null)
})

test('ready 计时结束进入 windup 并产生 telegraph 事件', () => {
  const engine = new FencingEngine({ difficulty: 'normal', rng: () => 0.1 })
  engine.start()
  for (let i = 0; i < 7; i += 1) engine.tick(100)
  assert.equal(engine.phase, PHASE.WINDUP)
  assert.equal(engine.opponentAction, 'thrust')
  assert.equal(engine.exchanges, 1)
  assert.ok(Math.abs(engine.phaseTimer - NORMAL.readTime) < 0.2)
  assert.equal(engine.lastEvent.type, 'telegraph')
  assert.equal(engine.lastEvent.action, 'thrust')
  assert.equal(engine.canAct, true)
})

test('对手起手按 rng 分布映射到重刺与假动作', () => {
  const heavy = new FencingEngine({ difficulty: 'normal', rng: () => 0.5 })
  heavy.start()
  for (let i = 0; i < 7; i += 1) heavy.tick(100)
  assert.equal(heavy.opponentAction, 'lunge')
  const feint = new FencingEngine({ difficulty: 'normal', rng: () => 0.9 })
  feint.start()
  for (let i = 0; i < 7; i += 1) feint.tick(100)
  assert.equal(feint.opponentAction, 'feint')
})

test('反制正确加分、命中与连击增加并进入 resolve', () => {
  const engine = restoreAndPlay(makeSave({ phaseTimer: 0.7 }))
  assert.equal(engine.act('parry'), true)
  assert.equal(engine.playerTouches, 1)
  assert.equal(engine.touches, 1)
  assert.equal(engine.streak, 1)
  assert.equal(engine.maxStreak, 1)
  assert.equal(engine.score, FENCE.TOUCH_POINTS + Math.round((0.7 / NORMAL.readTime) * FENCE.MAX_SPEED_BONUS))
  assert.equal(engine.phase, PHASE.RESOLVE)
  assert.equal(engine.lastEvent.type, 'touch')
  assert.equal(engine.lastEvent.correct, true)
})

test('满窗口出手获得速度加成封顶 +50', () => {
  const engine = restoreAndPlay(makeSave({ phaseTimer: NORMAL.readTime }))
  engine.act('parry')
  assert.equal(engine.score, FENCE.TOUCH_POINTS + FENCE.MAX_SPEED_BONUS)
})

test('临近窗口结束出手速度加成很低', () => {
  const engine = restoreAndPlay(makeSave({ phaseTimer: 0.1 }))
  engine.act('parry')
  assert.equal(engine.score, FENCE.TOUCH_POINTS + 6)
})

test('反制错误使对手得分、连击清零且不加分', () => {
  const engine = restoreAndPlay(makeSave({
    opponentAction: 'thrust',
    streak: 3,
    maxStreak: 3,
    score: 200,
  }))
  assert.equal(engine.act('dodge'), true)
  assert.equal(engine.playerTouches, 0)
  assert.equal(engine.opponentTouches, 1)
  assert.equal(engine.opponentPoints, 1)
  assert.equal(engine.streak, 0)
  assert.equal(engine.maxStreak, 3)
  assert.equal(engine.score, 200)
  assert.equal(engine.lastEvent.type, 'hit')
})

test('三种起手的克制关系符合规则', () => {
  assert.equal(COUNTER.thrust, 'parry')
  assert.equal(COUNTER.lunge, 'dodge')
  assert.equal(COUNTER.feint, 'attack')
  const cases = [['thrust', 'parry'], ['lunge', 'dodge'], ['feint', 'attack']]
  for (const [opp, act] of cases) {
    const engine = restoreAndPlay(makeSave({ opponentAction: opp }))
    assert.equal(engine.act(act), true)
    assert.equal(engine.playerTouches, 1, `${opp} vs ${act}`)
  }
})

test('ready 与 resolve 阶段出手被忽略', () => {
  const engine = restoreAndPlay(makeSave({ phase: PHASE.READY, phaseTimer: 0.5, opponentAction: null }))
  assert.equal(engine.act('parry'), false)
  assert.equal(engine.playerTouches, 0)
  const engine2 = restoreAndPlay(makeSave({ phase: PHASE.RESOLVE, phaseTimer: 0.4, playerTouches: 1 }))
  assert.equal(engine2.act('parry'), false)
  assert.equal(engine2.playerTouches, 1)
})

test('同一次 windup 内第二次出手被忽略', () => {
  const engine = restoreAndPlay(makeSave())
  assert.equal(engine.act('parry'), true)
  assert.equal(engine.act('parry'), false)
  assert.equal(engine.playerTouches, 1)
  assert.equal(engine.phase, PHASE.RESOLVE)
})

test('非法动作名被拒绝且不消耗出手机会', () => {
  const engine = restoreAndPlay(makeSave())
  assert.equal(engine.act('jump'), false)
  assert.equal(engine.act(''), false)
  assert.equal(engine.phase, PHASE.WINDUP)
  assert.equal(engine.act('parry'), true)
})

test('windup 超时未出手判定对手得分', () => {
  const engine = restoreAndPlay(makeSave({ phaseTimer: 0.05 }))
  engine.tick(100)
  assert.equal(engine.playerTouches, 0)
  assert.equal(engine.opponentTouches, 1)
  assert.equal(engine.opponentPoints, 1)
  assert.equal(engine.phase, PHASE.RESOLVE)
  assert.equal(engine.lastEvent.type, 'miss')
})

test('回合点数达 2 时玩家赢下回合并加 300 分，resolve 后进入下一回合', () => {
  const engine = restoreAndPlay(makeSave({
    playerTouches: 1,
    playerRounds: 0,
    round: 1,
    score: 100,
  }))
  engine.act('parry')
  assert.equal(engine.playerTouches, 2)
  assert.equal(engine.playerRounds, 1)
  assert.equal(engine.score, 100 + 150 + FENCE.ROUND_BONUS)
  assert.equal(engine.lastEvent.type, 'round')
  assert.equal(engine.lastEvent.winner, 'player')
  assert.equal(engine.pendingEnd, null)
  for (let i = 0; i < 6; i += 1) engine.tick(100)
  assert.equal(engine.phase, PHASE.READY)
  assert.equal(engine.round, 2)
  assert.equal(engine.playerTouches, 0)
  assert.equal(engine.opponentTouches, 0)
  assert.equal(engine.opponentAction, null)
  assert.equal(engine.state, STATE.PLAYING)
})

test('赢下第 2 个回合立即锁定胜局并在 resolve 后结束', () => {
  let info = null
  const engine = restoreAndPlay(makeSave({
    opponentAction: 'feint',
    phaseTimer: NORMAL.readTime,
    playerTouches: 1,
    playerRounds: 1,
    round: 2,
    score: 200,
  }), { onGameOver: (i) => { info = i } })
  engine.act('attack')
  assert.equal(engine.playerRounds, 2)
  assert.equal(engine.pendingEnd, 'win')
  assert.equal(engine.score, 200 + 150 + FENCE.ROUND_BONUS + FENCE.MATCH_BONUS)
  assert.equal(engine.state, STATE.PLAYING)
  for (let i = 0; i < 6; i += 1) engine.tick(100)
  assert.equal(engine.state, STATE.OVER)
  assert.equal(engine.reason, 'win')
  assert.equal(engine.won, true)
  assert.equal(info.reason, 'win')
  assert.equal(info.won, true)
  assert.equal(info.score, engine.score)
  assert.equal(info.opponentTouches, 0)
})

test('对手赢下第 2 个回合则比赛失败', () => {
  let info = null
  const engine = restoreAndPlay(makeSave({
    opponentAction: 'lunge',
    opponentTouches: 1,
    opponentPoints: 3,
    playerRounds: 0,
    opponentRounds: 1,
    round: 2,
  }), { onGameOver: (i) => { info = i } })
  engine.act('attack')
  assert.equal(engine.opponentTouches, 2)
  assert.equal(engine.opponentRounds, 2)
  assert.equal(engine.opponentPoints, 4)
  assert.equal(engine.pendingEnd, 'lose')
  for (let i = 0; i < 6; i += 1) engine.tick(100)
  assert.equal(engine.state, STATE.OVER)
  assert.equal(engine.reason, 'lose')
  assert.equal(engine.won, false)
  assert.equal(info.won, false)
  assert.equal(info.opponentTouches, 4)
})

test('三回合制：前两回合各胜一场时进入第 3 回合', () => {
  const engine = restoreAndPlay(makeSave({
    round: 2,
    playerRounds: 1,
    opponentRounds: 0,
    playerTouches: 0,
    opponentTouches: 1,
    opponentAction: 'thrust',
  }))
  engine.act('dodge')
  assert.equal(engine.opponentRounds, 1)
  assert.equal(engine.pendingEnd, null)
  for (let i = 0; i < 6; i += 1) engine.tick(100)
  assert.equal(engine.round, 3)
  assert.equal(engine.phase, PHASE.READY)
  assert.equal(engine.playerTouches, 0)
  assert.equal(engine.opponentTouches, 0)
  assert.equal(engine.playerRounds, 1)
  assert.equal(engine.opponentRounds, 1)
})

test('暂停冻结阶段计时与出手入口', () => {
  const engine = restoreAndPlay(makeSave({ phaseTimer: 0.6 }))
  assert.equal(engine.pause(), true)
  assert.equal(engine.act('parry'), false)
  const timer = engine.phaseTimer
  engine.tick(500)
  assert.equal(engine.phaseTimer, timer)
  assert.equal(engine.state, STATE.PAUSED)
  assert.equal(engine.resume(), true)
  engine.tick(100)
  assert.ok(engine.phaseTimer < timer)
})

test('快照恢复还原阶段、计时、起手与比分，恢复后可继续出手', () => {
  const engine = restoreAndPlay(makeSave({
    phaseTimer: 0.5,
    opponentAction: 'lunge',
    round: 2,
    playerRounds: 1,
    opponentRounds: 0,
    playerTouches: 1,
    opponentTouches: 1,
    score: 480,
    touches: 3,
    opponentPoints: 2,
    exchanges: 6,
    streak: 2,
    maxStreak: 3,
  }))
  const snap = engine.getSnapshot()
  assert.equal(validateFencingSave(snap), true)
  const clone = new FencingEngine({ difficulty: 'normal' })
  assert.equal(clone.restore(snap), true)
  assert.equal(clone.state, STATE.PAUSED)
  assert.equal(clone.phase, PHASE.WINDUP)
  assert.equal(clone.opponentAction, 'lunge')
  assert.equal(clone.round, 2)
  assert.equal(clone.playerRounds, 1)
  assert.equal(clone.playerTouches, 1)
  assert.equal(clone.opponentTouches, 1)
  assert.equal(clone.score, 480)
  assert.equal(clone.touches, 3)
  assert.equal(clone.opponentPoints, 2)
  assert.equal(clone.maxStreak, 3)
  assert.ok(Math.abs(clone.phaseTimer - 0.5) < 1e-9)
  clone.resume()
  assert.equal(clone.act('dodge'), true)
  assert.equal(clone.playerTouches, 2)
  assert.equal(clone.playerRounds, 2)
  assert.equal(clone.pendingEnd, 'win')
})

test('存档落在 resolve 且回合已达标时，恢复后 resolve 结束能正确进入下一回合', () => {
  const engine = restoreAndPlay(makeSave({
    phase: PHASE.RESOLVE,
    phaseTimer: 0.3,
    playerTouches: 2,
    playerRounds: 1,
    round: 1,
    pendingEnd: null,
  }))
  for (let i = 0; i < 4; i += 1) engine.tick(100)
  assert.equal(engine.phase, PHASE.READY)
  assert.equal(engine.round, 2)
  assert.equal(engine.playerTouches, 0)
  assert.equal(engine.opponentTouches, 0)
})

test('存档落在 resolve 且 pendingEnd 已设置时，恢复后 resolve 结束判定胜负', () => {
  let info = null
  const engine = restoreAndPlay(makeSave({
    phase: PHASE.RESOLVE,
    phaseTimer: 0.2,
    playerTouches: 2,
    playerRounds: 2,
    round: 2,
    pendingEnd: 'win',
    score: 900,
  }), { onGameOver: (i) => { info = i } })
  for (let i = 0; i < 3; i += 1) engine.tick(100)
  assert.equal(engine.state, STATE.OVER)
  assert.equal(engine.reason, 'win')
  assert.equal(info.score, 900)
})

test('难度不符时拒绝恢复存档', () => {
  const engine = new FencingEngine({ difficulty: 'easy' })
  assert.equal(engine.restore(makeSave()), false)
  assert.equal(engine.state, STATE.IDLE)
})

test('坏档校验：版本、阶段、起手、计时与比分越界均拒绝', () => {
  assert.equal(validateFencingSave(null), false)
  assert.equal(validateFencingSave({ ...makeSave(), v: 2 }), false)
  assert.equal(validateFencingSave({ ...makeSave(), difficulty: 'insane' }), false)
  assert.equal(validateFencingSave({ ...makeSave(), phase: 'attack' }), false)
  assert.equal(validateFencingSave({ ...makeSave(), opponentAction: 'slash' }), false)
  assert.equal(validateFencingSave({ ...makeSave(), phase: PHASE.WINDUP, opponentAction: null }), false)
  assert.equal(validateFencingSave({ ...makeSave(), phaseTimer: 5 }), false)
  assert.equal(validateFencingSave({ ...makeSave(), round: 4 }), false)
  assert.equal(validateFencingSave({ ...makeSave(), playerRounds: 3 }), false)
  assert.equal(validateFencingSave({ ...makeSave(), playerTouches: 3 }), false)
  assert.equal(validateFencingSave({ ...makeSave(), maxStreak: 0, streak: 2 }), false)
  assert.equal(validateFencingSave({ ...makeSave(), pendingEnd: 'win' }), false)
  assert.equal(validateFencingSave({
    ...makeSave(),
    phase: PHASE.RESOLVE,
    phaseTimer: 0.3,
    pendingEnd: 'win',
  }), true)
})
