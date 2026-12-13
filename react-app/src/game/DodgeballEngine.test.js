import test from 'node:test'
import assert from 'node:assert/strict'
import DodgeballEngine, {
  DB,
  enemiesPerLevel,
  spawnInterval,
  validateDodgeballSave,
} from './DodgeballEngine.js'

function advance(eng, ms, step = 16) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt)
    left -= dt
  }
}

function newEngine(extra = {}) {
  return new DodgeballEngine({ difficulty: 'normal', rng: () => 0.5, ...extra })
}

test('几何推导：每关生成数与生成间隔', () => {
  assert.equal(enemiesPerLevel(1), DB.BASE_ENEMIES)
  assert.equal(enemiesPerLevel(3), DB.BASE_ENEMIES + 2 * DB.ENEMIES_PER_LEVEL)
  const conf = DB.DIFFICULTIES.normal
  assert.equal(spawnInterval(conf, 1), conf.interval)
  assert.ok(spawnInterval(conf, 99) >= DB.MIN_SPAWN)
})

test('start 重置并进入 playing，载入第 1 波', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.state, DB.STATE.PLAYING)
  assert.equal(eng.level, 1)
  assert.equal(eng.lives, 3)
  assert.equal(eng.score, 0)
  assert.equal(eng.remaining, DB.DIFFICULTIES.normal.limit)
  assert.equal(eng.speed, DB.DIFFICULTIES.normal.speed)
  assert.equal(eng.toSpawn, enemiesPerLevel(1))
  assert.equal(eng.playerX, DB.W / 2)
  assert.equal(eng.enemies.length, 0)
  assert.equal(eng.shots.length, 0)
  assert.equal(eng.cooldown, 0)
  assert.equal(eng.invincible, 0)
})

test('波次生成敌方球，飞出底部后移除', () => {
  const eng = newEngine()
  eng.start()
  eng._toSpawn = 1
  eng._spawnTimer = 0
  advance(eng, 16)
  assert.equal(eng.enemies.length, 1)
  assert.equal(eng.toSpawn, 0)
  const e = eng.enemies[0]
  // rng=0.5 → x 居中、vx=0
  assert.equal(e.x, DB.W / 2)
  assert.equal(e.vx, 0)
  e.y = DB.H - 5
  advance(eng, 200)
  assert.equal(eng.enemies.length, 0)
})

test('敌方球触碰左右墙按法线反弹并夹紧', () => {
  const eng = newEngine()
  eng.start()
  eng._toSpawn = 1
  eng._spawnTimer = 0
  advance(eng, 16)
  const e = eng.enemies[0]
  e.x = 5
  e.vx = -120
  advance(eng, 16)
  assert.ok(e.vx > 0)
  assert.ok(e.x >= DB.ENEMY_R)

  e.x = DB.W - 5
  e.vx = 120
  advance(eng, 16)
  assert.ok(e.vx < 0)
  assert.ok(e.x <= DB.W - DB.ENEMY_R)
})

test('fire 发射反击球并进入冷却，冷却中无法再发射', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.fire(), true)
  assert.equal(eng.shots.length, 1)
  assert.equal(eng.cooldown, DB.SHOT_COOLDOWN)
  assert.equal(eng.fire(), false)
  advance(eng, 600)
  assert.equal(eng.cooldown, 0)
  assert.equal(eng.fire(), true)
})

test('反击球飞出顶部后移除', () => {
  const eng = newEngine()
  eng.start()
  eng._shots = [{ id: 1, x: 180, y: 5 }]
  eng._toSpawn = 99
  advance(eng, 50)
  assert.equal(eng.shots.length, 0)
})

test('反击球击中敌方球：得分、移除双方、记录事件', () => {
  const eng = newEngine()
  eng.start()
  eng._enemies = [{ id: 1, x: 180, y: 200, vx: 0, vy: 220 }]
  eng._shots = [{ id: 2, x: 180, y: 210 }]
  eng._toSpawn = 99
  advance(eng, 16)
  assert.equal(eng.score, DB.HIT_POINTS)
  assert.equal(eng.hits, 1)
  assert.equal(eng.enemies.length, 0)
  assert.equal(eng.shots.length, 0)
  assert.equal(eng.lastEvent.type, 'hit')
})

test('玩家被击中扣命并进入无敌，无敌期间不重复扣命', () => {
  const eng = newEngine()
  eng.start()
  eng._enemies = [
    { id: 1, x: 180, y: DB.PLAYER_Y, vx: 0, vy: 0 },
    { id: 2, x: 180, y: DB.PLAYER_Y, vx: 0, vy: 0 },
  ]
  eng._toSpawn = 99
  advance(eng, 16)
  assert.equal(eng.lives, 2)
  assert.ok(eng.invincible > 0)
  advance(eng, 16)
  assert.equal(eng.lives, 2)
})

test('命数归零结束对局，回调一次', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  eng._lives = 1
  eng._enemies = [{ id: 1, x: 180, y: DB.PLAYER_Y, vx: 0, vy: 0 }]
  eng._toSpawn = 99
  advance(eng, 16)
  assert.equal(eng.state, DB.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'lives')
  advance(eng, 300)
  assert.equal(over.length, 1)
})

test('波次清空过关：关卡 +1、球速提升、加分、载入下一波', () => {
  const eng = newEngine()
  eng.start()
  const speed0 = eng.speed
  eng._toSpawn = 0
  eng._enemies = []
  advance(eng, 16)
  assert.equal(eng.level, 2)
  assert.equal(eng.speed, speed0 + DB.SPEED_STEP)
  assert.equal(eng.score, DB.LEVEL_BONUS)
  assert.equal(eng.toSpawn, enemiesPerLevel(2))
  assert.equal(eng.lastEvent.type, 'level')
})

test('倒计时归零结束且只回调一次', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  eng._remaining = 0.01
  advance(eng, 100)
  assert.equal(eng.state, DB.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'time')
  advance(eng, 300)
  assert.equal(over.length, 1)
})

test('暂停冻结球与倒计时，暂停中不能 fire', () => {
  const eng = newEngine()
  eng.start()
  eng._enemies = [{ id: 1, x: 180, y: 200, vx: 0, vy: 220 }]
  eng._toSpawn = 99
  advance(eng, 100)
  const y = eng.enemies[0].y
  const rem = eng.remaining
  assert.equal(eng.pause(), true)
  advance(eng, 1000)
  assert.equal(eng.enemies[0].y, y)
  assert.equal(eng.remaining, rem)
  assert.equal(eng.fire(), false)
  assert.equal(eng.resume(), true)
  advance(eng, 100)
  assert.notEqual(eng.enemies[0].y, y)
})

test('setPlayerX 夹紧边界', () => {
  const eng = newEngine()
  eng.start()
  eng.setPlayerX(-100)
  assert.equal(eng.playerX, DB.PLAYER_R + 4)
  eng.setPlayerX(9999)
  assert.equal(eng.playerX, DB.W - DB.PLAYER_R - 4)
  eng.setPlayerX(180)
  assert.equal(eng.playerX, 180)
})

test('非 playing 状态下 fire 与 setPlayerX 无效', () => {
  const eng = newEngine()
  assert.equal(eng.fire(), false)
  assert.equal(eng.setPlayerX(100), false)
  eng.start()
  eng.pause()
  assert.equal(eng.fire(), false)
})

test('快照保存回合，恢复后进入 paused 并还原状态', () => {
  const eng = newEngine()
  eng.start()
  eng._enemies = [{ id: 1, x: 100, y: 200, vx: 10, vy: 200 }]
  eng._shots = [{ id: 2, x: 180, y: 300 }]
  eng._toSpawn = 5
  advance(eng, 200)
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= DB.SAVE_MAX_CHARS)

  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, DB.STATE.PAUSED)
  assert.equal(next.score, snap.score)
  assert.equal(next.level, snap.level)
  assert.equal(next.lives, snap.lives)
  assert.equal(next.enemies.length, snap.enemies.length)
  assert.equal(next.shots.length, snap.shots.length)
  assert.equal(next.toSpawn, snap.toSpawn)
  assert.equal(next.playerX, snap.playerX)
  assert.equal(next.resume(), true)
})

test('恢复时难度不符或数据损坏返回 false', () => {
  const eng = newEngine()
  eng.start()
  const snap = eng.getSnapshot()
  const easy = new DodgeballEngine({ difficulty: 'easy' })
  assert.equal(easy.restore(snap), false)
  const bad = newEngine()
  assert.equal(bad.restore({ ...snap, difficulty: 'impossible' }), false)
})

test('validateDodgeballSave 拒绝坏档', () => {
  const eng = newEngine()
  eng.start()
  const base = eng.getSnapshot()
  assert.equal(validateDodgeballSave(base), true)
  assert.equal(validateDodgeballSave(null), false)
  assert.equal(validateDodgeballSave({ ...base, v: 2 }), false)
  assert.equal(validateDodgeballSave({ ...base, difficulty: 'nope' }), false)
  assert.equal(validateDodgeballSave({ ...base, score: -1 }), false)
  assert.equal(validateDodgeballSave({ ...base, level: 0 }), false)
  assert.equal(validateDodgeballSave({ ...base, lives: 9 }), false)
  assert.equal(validateDodgeballSave({ ...base, remaining: 9999 }), false)
  assert.equal(validateDodgeballSave({ ...base, speed: 5000 }), false)
  assert.equal(validateDodgeballSave({ ...base, playerX: -10 }), false)
  assert.equal(validateDodgeballSave({ ...base, invincible: 9 }), false)
  assert.equal(validateDodgeballSave({ ...base, cooldown: 9 }), false)
  assert.equal(validateDodgeballSave({ ...base, toSpawn: -1 }), false)
  assert.equal(validateDodgeballSave({ ...base, spawnTimer: 99 }), false)
  assert.equal(validateDodgeballSave({ ...base, enemies: 'nope' }), false)
  assert.equal(validateDodgeballSave({ ...base, enemies: [{ id: 1, x: 180, y: 200 }] }), false)
  assert.equal(validateDodgeballSave({ ...base, shots: 'nope' }), false)
  assert.equal(validateDodgeballSave({ ...base, shots: [{ id: 1, x: 180 }] }), false)
  assert.equal(validateDodgeballSave({ ...base, hits: -1 }), false)
})
