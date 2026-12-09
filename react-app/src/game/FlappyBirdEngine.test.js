import test from 'node:test'
import assert from 'node:assert/strict'
import FlappyBirdEngine, { FB, validateFlappySave } from './FlappyBirdEngine.js'

function advance(eng, ms, step = 16) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt)
    left -= dt
  }
}

function newEngine(extra = {}) {
  return new FlappyBirdEngine({ difficulty: 'normal', rng: () => 0.5, ...extra })
}

test('start 重置并进入 playing，小鸟居中，管道为空，得分 0', () => {
  const seen = []
  const eng = newEngine({ onState: (s) => seen.push(s) })
  eng.start()
  assert.equal(eng.state, FB.STATE.PLAYING)
  assert.equal(eng.score, 0)
  assert.equal(eng.birdY, FB.H / 2)
  assert.equal(eng.birdVy, 0)
  assert.deepEqual(eng.pipes, [])
  assert.equal(seen.at(-1).state, FB.STATE.PLAYING)
})

test('tick 应用重力：小鸟下落且速度增大', () => {
  const eng = newEngine()
  eng.start()
  const y0 = eng.birdY
  const vy0 = eng.birdVy
  advance(eng, 200)
  assert.ok(eng.birdY > y0)
  assert.ok(eng.birdVy > vy0)
})

test('flap 设置向上速度', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 100)
  assert.ok(eng.birdVy > 0)
  assert.equal(eng.flap(), true)
  assert.equal(eng.birdVy, -FB.DIFFICULTIES.normal.flap)
  // 非 playing 不可扇翅
  eng.pause()
  assert.equal(eng.flap(), false)
})

test('管道生成后向左移动', () => {
  const eng = newEngine()
  eng.start()
  // 直接注入一个管道验证移动
  eng._pipes.push({ id: 1, x: FB.W, gapY: FB.H / 2 - 65, gapH: 130, scored: false })
  // 保持小鸟在空中
  eng._birdY = FB.H / 2
  eng._birdVy = 0
  const p = eng.pipes[0]
  const x0 = p.x
  advance(eng, 200)
  assert.ok(p.x < x0)
  // 验证 spawnPipe 能生成管道
  eng._spawnPipe()
  assert.ok(eng.pipes.length >= 2)
  const p2 = eng.pipes.at(-1)
  assert.equal(p2.x, FB.W)
})

test('管道越过小鸟后计分', () => {
  const eng = newEngine()
  eng.start()
  eng._birdVy = 0
  // 注入一个即将越过小鸟的管道
  eng._pipes.push({ id: 99, x: FB.BIRD_X - FB.BIRD_R - FB.PIPE_W + 5, gapY: FB.H / 2 - 65, gapH: 130, scored: false })
  advance(eng, 200)
  assert.equal(eng.score, 1)
  assert.equal(eng.lastEvent.type, 'score')
  // 再 tick 不会重复计分
  advance(eng, 200)
  assert.equal(eng.score, 1)
})

test('小鸟撞到上管道结束对局', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  // 注入管道，间隙在很低的位置，小鸟在高处会撞到上管道
  eng._pipes.push({ id: 1, x: FB.BIRD_X - FB.BIRD_R, gapY: 300, gapH: 130, scored: false })
  eng._birdY = 100
  advance(eng, 100)
  assert.equal(eng.state, FB.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'pipe')
})

test('小鸟撞到下管道结束对局', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  // 注入管道，间隙在很高的位置，小鸟在低处会撞到下管道
  eng._pipes.push({ id: 1, x: FB.BIRD_X - FB.BIRD_R, gapY: 50, gapH: 130, scored: false })
  eng._birdY = 350
  eng._birdVy = 0
  advance(eng, 100)
  assert.equal(eng.state, FB.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'pipe')
})

test('小鸟触地结束对局', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  // 让小鸟自由落体到地面
  advance(eng, 5000)
  assert.equal(eng.state, FB.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'ground')
  // 触地后不再重复回调
  advance(eng, 500)
  assert.equal(over.length, 1)
})

test('小鸟触顶夹紧不结束', () => {
  const eng = newEngine()
  eng.start()
  // 连续扇翅让小鸟升到顶部
  for (let i = 0; i < 20; i += 1) {
    eng.flap()
    advance(eng, 50)
    if (eng.state === FB.STATE.OVER) break
  }
  // 小鸟不会出界
  assert.ok(eng.birdY >= FB.BIRD_R)
  // 触顶不结束（除非撞到管道）
  if (eng.state === FB.STATE.OVER) {
    assert.equal(eng.lastEvent.reason, 'pipe')
  } else {
    assert.equal(eng.state, FB.STATE.PLAYING)
  }
})

test('暂停冻结小鸟与管道', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 300)
  const birdY = eng.birdY
  const pipeCount = eng.pipes.length
  assert.equal(eng.pause(), true)
  assert.equal(eng.state, FB.STATE.PAUSED)
  advance(eng, 2000)
  assert.equal(eng.birdY, birdY)
  assert.equal(eng.pipes.length, pipeCount)
  assert.equal(eng.flap(), false)
  assert.equal(eng.resume(), true)
  advance(eng, 200)
  assert.notEqual(eng.birdY, birdY)
})

test('快照保存回合，恢复后进入 paused 并还原位置', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 1000)
  eng.flap()
  advance(eng, 200)
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= FB.SAVE_MAX_CHARS)

  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, FB.STATE.PAUSED)
  assert.equal(next.score, snap.score)
  assert.equal(next.birdY, snap.birdY)
  assert.equal(next.pipes.length, snap.pipes.length)
  assert.equal(next.resume(), true)
})

test('恢复时难度不符或数据损坏返回 false', () => {
  const eng = newEngine()
  eng.start()
  const snap = eng.getSnapshot()
  const easy = new FlappyBirdEngine({ difficulty: 'easy' })
  assert.equal(easy.restore(snap), false)
  const bad = new FlappyBirdEngine({ difficulty: 'normal' })
  assert.equal(bad.restore({ ...snap, difficulty: 'impossible' }), false)
})

test('validateFlappySave 拒绝坏档', () => {
  const base = {
    v: 1,
    difficulty: 'normal',
    score: 3,
    birdY: 200,
    birdVy: 50,
    pipes: [{ id: 1, x: 300, gapY: 100, gapH: 130, scored: false }],
    elapsed: 10,
    ts: Date.now(),
  }
  assert.equal(validateFlappySave(base), true)
  assert.equal(validateFlappySave(null), false)
  assert.equal(validateFlappySave({ ...base, v: 2 }), false)
  assert.equal(validateFlappySave({ ...base, difficulty: 'nope' }), false)
  assert.equal(validateFlappySave({ ...base, score: -1 }), false)
  assert.equal(validateFlappySave({ ...base, birdY: -50 }), false)
  assert.equal(validateFlappySave({ ...base, pipes: 'nope' }), false)
  assert.equal(validateFlappySave({ ...base, pipes: [{ id: 1, x: 300, gapY: 10, gapH: 130, scored: false }] }), false)
  assert.equal(validateFlappySave({ ...base, pipes: [{ id: 1, x: 300, gapY: 100, gapH: 130, scored: 'yes' }] }), false)
  assert.equal(validateFlappySave({ ...base, elapsed: 999999 }), false)
})

test('出界管道被移除', () => {
  const eng = newEngine()
  eng.start()
  eng._birdVy = 0
  // 注入一个即将出界的管道
  eng._pipes.push({ id: 1, x: -FB.PIPE_W - 1, gapY: 100, gapH: 130, scored: false })
  advance(eng, 100)
  assert.equal(eng.pipes.length, 0)
})
