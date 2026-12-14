import test from 'node:test'
import assert from 'node:assert/strict'
import ArcheryEngine, { AR, ringScore, validateArcherySave } from './ArcheryEngine.js'

function advance(eng, ms, step = 16) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt)
    left -= dt
  }
}

// rng 恒为 0.5：靶点在 (180, 145)、风向恒为 0，物理完全确定
function newEngine(extra = {}) {
  return new ArcheryEngine({ difficulty: 'normal', rng: () => 0.5, ...extra })
}

test('ringScore 环带阈值', () => {
  const r = AR.DIFFICULTIES.normal.targetR // 42
  assert.equal(ringScore(0, r), 10)
  assert.equal(ringScore(0.18 * r, r), 10)
  assert.equal(ringScore(0.18 * r + 0.1, r), 8)
  assert.equal(ringScore(0.38 * r + 0.1, r), 6)
  assert.equal(ringScore(0.6 * r + 0.1, r), 4)
  assert.equal(ringScore(0.8 * r + 0.1, r), 2)
  assert.equal(ringScore(r + 0.1, r), 0)
  assert.equal(ringScore(-1, r), 0)
  assert.equal(ringScore(NaN, r), 0)
  assert.equal(ringScore(10, 0), 0)
})

test('start 重置并进入 playing，靶点与准星一致', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.state, AR.STATE.PLAYING)
  assert.equal(eng.score, 0)
  assert.equal(eng.streak, 0)
  assert.equal(eng.bestStreak, 0)
  assert.equal(eng.arrows, 0)
  assert.equal(eng.hits, 0)
  assert.equal(eng.bullseyes, 0)
  assert.equal(eng.remaining, AR.DIFFICULTIES.normal.limit)
  assert.equal(eng.target.x, 180)
  assert.equal(eng.target.y, 145)
  assert.equal(eng.aim.x, 180)
  assert.equal(eng.aim.y, 145)
  assert.equal(eng.wind, 0)
  assert.equal(eng.cooldown, 0)
  assert.equal(eng.arrow, null)
})

test('无风对准靶心射箭命中 10 环', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.shoot(eng.target.x, eng.target.y), true)
  assert.equal(eng.arrows, 1)
  assert.equal(eng.wind, 0)
  assert.ok(eng.arrow)
  advance(eng, 900)
  assert.equal(eng.arrow, null)
  assert.equal(eng.score, 10)
  assert.equal(eng.hits, 1)
  assert.equal(eng.bullseyes, 1)
  assert.equal(eng.streak, 1)
  assert.equal(eng.lastEvent.type, 'hit')
  assert.equal(eng.lastEvent.points, 10)
})

test('飞行中不能重复射箭，冷却结束后可再射', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.shoot(), true)
  assert.equal(eng.shoot(), false)
  advance(eng, 200)
  assert.equal(eng.shoot(), false)
  advance(eng, 700) // 命中并进入 0.45s 冷却
  assert.equal(eng.shoot(), false) // 冷却中
  advance(eng, 600)
  assert.equal(eng.shoot(), true)
})

test('有风时箭矢被横向推偏导致失手', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.shoot(eng.target.x, eng.target.y), true)
  eng._wind = 0.8 // 覆盖本次风向，模拟强侧风
  advance(eng, 900)
  assert.equal(eng.score, 0)
  assert.equal(eng.hits, 0)
  assert.equal(eng.streak, 0)
  assert.equal(eng.lastEvent.type, 'miss')
})

test('箭矢飞出边界判失手', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.shoot(AR.W - 10, AR.ORIGIN_Y - 40), true)
  advance(eng, 1500)
  assert.equal(eng.arrow, null)
  assert.equal(eng.score, 0)
  assert.equal(eng.arrows, 1)
  assert.equal(eng.lastEvent.type, 'miss')
})

test('连续三次命中触发连击 +5 奖励', () => {
  const eng = newEngine()
  eng.start()
  for (let i = 0; i < 3; i += 1) {
    assert.equal(eng.shoot(eng.target.x, eng.target.y), true)
    advance(eng, 1400)
  }
  assert.equal(eng.streak, 3)
  assert.equal(eng.bestStreak, 3)
  assert.equal(eng.hits, 3)
  assert.equal(eng.score, 10 * 3 + AR.STREAK_BONUS)
  assert.equal(eng.lastEvent.bonus, AR.STREAK_BONUS)
})

test('失手立即断连', () => {
  const eng = newEngine()
  eng.start()
  eng.shoot(eng.target.x, eng.target.y)
  advance(eng, 1400)
  assert.equal(eng.streak, 1)
  eng.shoot(eng.target.x, eng.target.y)
  eng._wind = 0.9
  advance(eng, 1400)
  assert.equal(eng.streak, 0)
  assert.equal(eng.hits, 1)
})

test('每次结算后靶点重新定位', () => {
  const values = [0.2, 0.2, 0.5, 0.9, 0.9]
  let i = 0
  const eng = new ArcheryEngine({
    difficulty: 'normal',
    rng: () => values[Math.min(i++, values.length - 1)],
  })
  eng.start()
  const t0 = { ...eng.target }
  assert.equal(t0.x, 108)
  assert.equal(t0.y, 112)
  eng.shoot(t0.x, t0.y)
  advance(eng, 1200)
  assert.notDeepEqual({ ...eng.target }, t0)
})

test('暂停冻结箭矢与倒计时，暂停中不能射箭', () => {
  const eng = newEngine()
  eng.start()
  eng.shoot(eng.target.x, eng.target.y)
  advance(eng, 200)
  const y = eng.arrow.y
  const rem = eng.remaining
  assert.equal(eng.pause(), true)
  advance(eng, 1000)
  assert.equal(eng.arrow.y, y)
  assert.equal(eng.remaining, rem)
  assert.equal(eng.shoot(), false)
  assert.equal(eng.resume(), true)
  advance(eng, 100)
  assert.ok(eng.arrow.y !== y)
})

test('setAim 夹紧在可瞄准区域', () => {
  const eng = newEngine()
  eng.start()
  eng.setAim(-100, -100)
  assert.equal(eng.aim.x, AR.AIM_PAD_X)
  assert.equal(eng.aim.y, AR.AIM_MIN_Y)
  eng.setAim(9999, 9999)
  assert.equal(eng.aim.x, AR.W - AR.AIM_PAD_X)
  assert.equal(eng.aim.y, AR.ORIGIN_Y - AR.AIM_MAX_LIFT)
  eng.setAim(120, 80)
  assert.equal(eng.aim.x, 120)
  assert.equal(eng.aim.y, 80)
})

test('非 playing 状态下 shoot 与 setAim 无效', () => {
  const eng = newEngine()
  assert.equal(eng.shoot(), false)
  assert.equal(eng.setAim(100, 100), false)
  eng.start()
  eng.pause()
  assert.equal(eng.shoot(), false)
  assert.equal(eng.setAim(100, 100), false)
})

test('倒计时归零结束且只回调一次', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  eng._remaining = 0.01
  advance(eng, 100)
  assert.equal(eng.state, AR.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'time')
  advance(eng, 300)
  assert.equal(over.length, 1)
})

test('快照保存回合，恢复后进入 paused 并还原状态', () => {
  const eng = newEngine()
  eng.start()
  eng.shoot(eng.target.x, eng.target.y)
  advance(eng, 200)
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= AR.SAVE_MAX_CHARS)

  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, AR.STATE.PAUSED)
  assert.equal(next.score, snap.score)
  assert.equal(next.arrows, snap.arrows)
  assert.equal(next.hits, snap.hits)
  assert.equal(next.remaining, snap.remaining)
  assert.deepEqual({ ...next.target }, snap.target)
  assert.deepEqual({ ...next.aim }, snap.aim)
  assert.ok(next.arrow)
  assert.equal(next.resume(), true)
})

test('恢复时难度不符或坏档返回 false', () => {
  const eng = newEngine()
  eng.start()
  const snap = eng.getSnapshot()
  const easy = new ArcheryEngine({ difficulty: 'easy' })
  assert.equal(easy.restore(snap), false)
  const bad = newEngine()
  assert.equal(bad.restore({ ...snap, difficulty: 'impossible' }), false)
})

test('validateArcherySave 拒绝坏档', () => {
  const eng = newEngine()
  eng.start()
  const base = eng.getSnapshot()
  assert.equal(validateArcherySave(base), true)
  assert.equal(validateArcherySave(null), false)
  assert.equal(validateArcherySave({ ...base, v: 2 }), false)
  assert.equal(validateArcherySave({ ...base, difficulty: 'nope' }), false)
  assert.equal(validateArcherySave({ ...base, score: -1 }), false)
  assert.equal(validateArcherySave({ ...base, score: 1.5 }), false)
  assert.equal(validateArcherySave({ ...base, streak: -1 }), false)
  assert.equal(validateArcherySave({ ...base, streak: 3, bestStreak: 2 }), false)
  assert.equal(validateArcherySave({ ...base, arrows: -1 }), false)
  assert.equal(validateArcherySave({ ...base, arrows: 1, hits: 2 }), false)
  assert.equal(validateArcherySave({ ...base, arrows: 2, hits: 2, bullseyes: 3 }), false)
  assert.equal(validateArcherySave({ ...base, remaining: 9999 }), false)
  assert.equal(validateArcherySave({ ...base, elapsed: -1 }), false)
  assert.equal(validateArcherySave({ ...base, target: null }), false)
  assert.equal(validateArcherySave({ ...base, target: { x: -5, y: 100 } }), false)
  assert.equal(validateArcherySave({ ...base, wind: 2 }), false)
  assert.equal(validateArcherySave({ ...base, aim: null }), false)
  assert.equal(validateArcherySave({ ...base, cooldown: 9 }), false)
  assert.equal(validateArcherySave({ ...base, arrow: { x: 180, y: 300 } }), false)
  assert.equal(validateArcherySave({ ...base, arrow: { x: 180, y: 300, vx: 0, vy: -360 } }), true)
})
