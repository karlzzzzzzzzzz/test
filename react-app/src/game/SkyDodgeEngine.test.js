import test from 'node:test'
import assert from 'node:assert/strict'
import SkyDodgeEngine, { SD, curveFor, validateSkySave } from './SkyDodgeEngine.js'

function advance(eng, ms, input = {}, step = 16) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt, input)
    left -= dt
  }
}

function newEngine(extra = {}) {
  return new SkyDodgeEngine({ difficulty: 'normal', rng: () => 0.5, ...extra })
}

test('curveFor 随用时递增落速、收窄生成间隔且封顶/保底', () => {
  const c0 = curveFor('normal', 0)
  const c10 = curveFor('normal', 10)
  const c100 = curveFor('normal', 100)
  assert.ok(c10.fallSpeed > c0.fallSpeed)
  assert.ok(c100.fallSpeed <= SD.FALL_MAX)
  assert.ok(c10.spawnInterval < c0.spawnInterval)
  assert.ok(c100.spawnInterval >= SD.SPAWN_MIN)
  assert.ok(c0.spawnInterval <= SD.DIFFICULTIES.normal.spawn)
})

test('start 重置并进入 playing，飞船居中且无护盾', () => {
  const seen = []
  const eng = newEngine({ onState: (s) => seen.push(s) })
  eng.start()
  assert.equal(eng.state, SD.STATE.PLAYING)
  assert.equal(eng.score, 0)
  assert.equal(eng.shields, 0)
  assert.equal(eng.shipX, SD.W / 2)
  assert.deepEqual(eng.meteors, [])
  assert.deepEqual(eng.pickups, [])
  assert.equal(seen.at(-1).state, SD.STATE.PLAYING)
})

test('setShipX 夹紧到画布内，仅 playing 有效', () => {
  const eng = newEngine()
  assert.equal(eng.setShipX(10), false)
  eng.start()
  assert.equal(eng.setShipX(9999), true)
  assert.equal(eng.shipX, SD.W - SD.SHIP_W / 2)
  eng.setShipX(-100)
  assert.equal(eng.shipX, SD.SHIP_W / 2)
  eng.pause()
  assert.equal(eng.setShipX(200), false)
})

test('键盘方向键驱动飞船匀速移动', () => {
  const eng = newEngine()
  eng.start()
  const startX = eng.shipX
  advance(eng, 200, { right: true })
  assert.ok(eng.shipX > startX)
  const moved = eng.shipX
  advance(eng, 200, { left: true })
  assert.ok(eng.shipX < moved)
  advance(eng, 200, { left: true })
  assert.ok(eng.shipX < startX)
})

test('生存计分按难度速率累计，拾取护盾额外 +30', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 2000)
  const survival = Math.floor(eng.elapsed * SD.DIFFICULTIES.normal.scoreRate)
  assert.equal(eng.score, survival)
  eng._pickups.push({ id: 999, x: eng.shipX, y: SD.SHIP_Y + 4, r: SD.SHIELD_R, vy: SD.SHIELD_FALL })
  advance(eng, 50)
  assert.equal(eng.shieldsPicked, 1)
  assert.equal(eng.score, Math.floor(eng.elapsed * SD.DIFFICULTIES.normal.scoreRate) + SD.SCORE_SHIELD)
})

test('陨石生成并落出底部计为躲过一颗', () => {
  const eng = newEngine()
  eng.start()
  eng.setShipX(SD.W - SD.SHIP_W / 2)
  advance(eng, 8000)
  assert.ok(eng.meteorsDodged >= 1)
  assert.equal(eng.state, SD.STATE.PLAYING)
})

test('无护盾被陨石撞击立即结束，且只回调一次', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  advance(eng, 8000)
  assert.equal(eng.state, SD.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'meteor')
  assert.ok(over[0].score >= 0)
  advance(eng, 3000)
  assert.equal(over.length, 1)
})

test('有护盾时撞击扣护盾并进入无敌帧，无敌帧内免伤', () => {
  const eng = newEngine()
  eng.start()
  eng._shields = 1
  eng._meteors.push({ id: 900, x: eng.shipX, y: SD.SHIP_Y + 6, r: 12, vy: 130 })
  advance(eng, 32)
  assert.equal(eng.state, SD.STATE.PLAYING)
  assert.equal(eng.shields, 0)
  assert.equal(eng.invulnerable, true)
  assert.equal(eng.lastEvent.type, 'shield-break')
  eng._meteors.push({ id: 901, x: eng.shipX, y: SD.SHIP_Y + 6, r: 12, vy: 130 })
  advance(eng, 32)
  assert.equal(eng.state, SD.STATE.PLAYING)
  assert.equal(eng.shields, 0)
})

test('护盾道具拾取上限为 2，满护盾仍计拾取次数', () => {
  const eng = newEngine()
  eng.start()
  for (let i = 0; i < 3; i += 1) {
    eng._pickups.push({ id: 800 + i, x: eng.shipX, y: SD.SHIP_Y + 4, r: SD.SHIELD_R, vy: SD.SHIELD_FALL })
    advance(eng, 32)
  }
  assert.equal(eng.shields, SD.MAX_SHIELDS)
  assert.equal(eng.shieldsPicked, 3)
})

test('暂停冻结陨石与用时，恢复后继续', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 1000)
  const frozen = eng.meteors.map((m) => m.y)
  const score0 = eng.score
  assert.equal(eng.pause(), true)
  assert.equal(eng.state, SD.STATE.PAUSED)
  advance(eng, 2000)
  assert.deepEqual(eng.meteors.map((m) => m.y), frozen)
  assert.equal(eng.score, score0)
  assert.equal(eng.setShipX(120), false)
  assert.equal(eng.resume(), true)
  advance(eng, 500)
  assert.ok(eng.elapsed > 1.4)
})

test('快照保存回合，恢复后进入 paused 并还原位置', () => {
  const eng = newEngine({ rng: () => 0.2 })
  eng.start()
  advance(eng, 5000)
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= SD.SAVE_MAX_CHARS)
  assert.ok(snap.meteors.length <= SD.MAX_METEORS)

  const next = newEngine({ rng: () => 0.2 })
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, SD.STATE.PAUSED)
  assert.equal(next.score, snap.score)
  assert.equal(next.shipX, snap.shipX)
  assert.equal(next.meteors.length, snap.meteors.length)
  assert.equal(next.pickups.length, snap.pickups.length)
  assert.equal(next.resume(), true)
})

test('恢复时难度不符或数据损坏返回 false', () => {
  const eng = newEngine()
  eng.start()
  const snap = eng.getSnapshot()
  const easy = new SkyDodgeEngine({ difficulty: 'easy', rng: () => 0.5 })
  assert.equal(easy.restore(snap), false)
  const bad = new SkyDodgeEngine({ difficulty: 'normal', rng: () => 0.5 })
  assert.equal(bad.restore({ ...snap, difficulty: 'impossible' }), false)
})

test('validateSkySave 拒绝坏档', () => {
  const base = {
    v: 1,
    difficulty: 'normal',
    score: 28,
    shields: 1,
    shieldsPicked: 1,
    shipX: 180,
    meteors: [{ id: 1, x: 100, y: 50, r: 12, vy: 130 }],
    pickups: [{ id: 2, x: 120, y: 40, vy: 85 }],
    elapsed: 2,
    ts: Date.now(),
  }
  assert.equal(validateSkySave(base), true)
  assert.equal(validateSkySave(null), false)
  assert.equal(validateSkySave({ ...base, v: 2 }), false)
  assert.equal(validateSkySave({ ...base, difficulty: 'nope' }), false)
  assert.equal(validateSkySave({ ...base, score: -1 }), false)
  assert.equal(validateSkySave({ ...base, shields: 9 }), false)
  assert.equal(validateSkySave({ ...base, shipX: -50 }), false)
  assert.equal(validateSkySave({ ...base, meteors: 'nope' }), false)
  assert.equal(validateSkySave({ ...base, meteors: [{ id: 1, x: 100, y: 50, r: 2, vy: 130 }] }), false)
  assert.equal(validateSkySave({ ...base, meteors: [{ id: 1, x: 100, y: 50, r: 12, vy: -5 }] }), false)
  assert.equal(validateSkySave({ ...base, pickups: [{ id: 2, x: 120, y: 40, vy: 0 }] }), false)
  assert.equal(validateSkySave({ ...base, elapsed: 999999 }), false)
})

test('同屏陨石数不超过上限', () => {
  const eng = new SkyDodgeEngine({ difficulty: 'hard', rng: () => 0.5 })
  eng.start()
  eng.setShipX(SD.SHIP_W / 2)
  advance(eng, 30000)
  assert.ok(eng.meteors.length <= SD.MAX_METEORS)
})
