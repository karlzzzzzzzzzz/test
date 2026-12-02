import test from 'node:test'
import assert from 'node:assert/strict'
import BullsCowsEngine, {
  BC,
  evaluateGuess,
  generateSecret,
  isValidSecret,
  validateBullsCowsSave,
  validateGuessInput,
} from './BullsCowsEngine.js'

test('evaluateGuess 全中为 A', () => {
  assert.deepEqual(evaluateGuess('1234', '1234'), { a: 4, b: 0 })
})

test('evaluateGuess 全错位为 B', () => {
  assert.deepEqual(evaluateGuess('1234', '4321'), { a: 0, b: 4 })
})

test('evaluateGuess 混合 A/B', () => {
  assert.deepEqual(evaluateGuess('1234', '1243'), { a: 2, b: 2 })
})

test('evaluateGuess 完全无关', () => {
  assert.deepEqual(evaluateGuess('1234', '5678'), { a: 0, b: 0 })
})

test('generateSecret 位数正确且互不重复', () => {
  for (let i = 0; i < 200; i++) {
    const s4 = generateSecret(4)
    assert.equal(s4.length, 4)
    assert.equal(new Set(s4).size, 4)
    assert.match(s4, /^[0-9]{4}$/)
    const s5 = generateSecret(5)
    assert.equal(new Set(s5).size, 5)
  }
})

test('isValidSecret 校验位数、数字与重复', () => {
  assert.equal(isValidSecret('0123', 4), true)
  assert.equal(isValidSecret('0012', 4), false)
  assert.equal(isValidSecret('12a4', 4), false)
  assert.equal(isValidSecret('123', 4), false)
  assert.equal(isValidSecret('12345', 4), false)
})

test('validateGuessInput 返回具体原因', () => {
  assert.deepEqual(validateGuessInput('', 4), { ok: false, reason: 'empty' })
  assert.equal(validateGuessInput('123', 4).reason, 'length')
  assert.equal(validateGuessInput('12a4', 4).reason, 'digits')
  assert.equal(validateGuessInput('1123', 4).reason, 'repeat')
  assert.deepEqual(validateGuessInput(' 0123 ', 4), { ok: true, value: '0123' })
})

test('start 生成谜底并进入 playing', () => {
  const seen = []
  const eng = new BullsCowsEngine({ difficulty: 'easy', onState: (s) => seen.push(s) })
  eng.start()
  assert.equal(eng.state, BC.STATE.PLAYING)
  assert.equal(eng.steps, 0)
  assert.equal(eng.remaining, 12)
  assert.equal(isValidSecret(eng.secret, 4), true)
  assert.equal(seen.at(-1).state, BC.STATE.PLAYING)
})

test('submit 合法猜测追加历史并返回反馈', () => {
  const eng = new BullsCowsEngine({ difficulty: 'normal', secret: '1234' })
  eng.start()
  const r = eng.submit('1243')
  assert.equal(r.ok, true)
  assert.equal(r.a, 2)
  assert.equal(r.b, 2)
  assert.equal(r.ended, false)
  assert.equal(eng.steps, 1)
  assert.equal(eng.remaining, 9)
  assert.deepEqual(eng.guesses[0], { digits: '1243', a: 2, b: 2 })
})

test('猜中立即判胜并回调一次', () => {
  let over = null
  const eng = new BullsCowsEngine({
    difficulty: 'normal',
    secret: '1234',
    onGameOver: (info) => { over = info },
  })
  eng.start()
  const r = eng.submit('1234')
  assert.equal(r.won, true)
  assert.equal(eng.state, BC.STATE.WON)
  assert.equal(over.won, true)
  assert.equal(over.secret, '1234')
  assert.equal(over.steps, 1)
})

test('步数用尽判负并展示谜底', () => {
  let over = null
  const eng = new BullsCowsEngine({
    difficulty: 'normal',
    secret: '1234',
    onGameOver: (info) => { over = info },
  })
  eng.start()
  const wrong = ['5678', '5679', '5680', '5690', '5789', '5890', '6701', '6789', '6790']
  for (const g of wrong) eng.submit(g)
  assert.equal(eng.state, BC.STATE.PLAYING)
  const last = eng.submit('7890')
  assert.equal(last.ended, true)
  assert.equal(last.won, false)
  assert.equal(eng.state, BC.STATE.LOST)
  assert.equal(over.won, false)
  assert.equal(over.secret, '1234')
  assert.equal(over.steps, 10)
})

test('最后一步猜中时判胜优先于判负', () => {
  const eng = new BullsCowsEngine({ difficulty: 'normal', secret: '4321' })
  eng.start()
  const wrong = ['5678', '5679', '5680', '5690', '5789', '5890', '6701', '6789', '6790']
  for (const g of wrong) eng.submit(g)
  const last = eng.submit('4321')
  assert.equal(last.won, true)
  assert.equal(eng.state, BC.STATE.WON)
})

test('非法输入与重复猜测不消耗步数', () => {
  const eng = new BullsCowsEngine({ difficulty: 'normal', secret: '1234' })
  eng.start()
  assert.equal(eng.submit('123').reason, 'length')
  assert.equal(eng.submit('12a4').reason, 'digits')
  assert.equal(eng.submit('1123').reason, 'repeat')
  assert.equal(eng.submit('5678').ok, true)
  const dup = eng.submit('5678')
  assert.equal(dup.ok, false)
  assert.equal(dup.reason, 'duplicate')
  assert.equal(eng.steps, 1)
})

test('暂停时拒绝提交，恢复后可继续', () => {
  const eng = new BullsCowsEngine({ difficulty: 'normal', secret: '1234' })
  eng.start()
  eng.pause()
  assert.equal(eng.state, BC.STATE.PAUSED)
  assert.equal(eng.submit('5678').reason, 'not-playing')
  eng.resume()
  assert.equal(eng.state, BC.STATE.PLAYING)
  assert.equal(eng.submit('5678').ok, true)
})

test('快照恢复历史并进入 paused', () => {
  const eng = new BullsCowsEngine({ difficulty: 'hard', secret: '01234' })
  eng.start()
  eng.submit('56789')
  eng.submit('01234')
  // 已结束，重新走一局做快照
  eng.start()
  eng.submit('56789')
  const snap = eng.getSnapshot()
  assert.equal(JSON.stringify(snap).length <= BC.SAVE_MAX_CHARS, true)

  const next = new BullsCowsEngine({ difficulty: 'hard' })
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, BC.STATE.PAUSED)
  assert.equal(next.secret, '01234')
  assert.equal(next.steps, 1)
  assert.deepEqual(next.guesses[0], { digits: '56789', a: 0, b: 0 })
})

test('validateBullsCowsSave 拒绝坏档', () => {
  const base = {
    v: 1,
    difficulty: 'normal',
    length: 4,
    maxGuesses: 10,
    secret: '1234',
    guesses: ['5678'],
    ts: Date.now(),
  }
  assert.equal(validateBullsCowsSave(base), true)
  assert.equal(validateBullsCowsSave(null), false)
  assert.equal(validateBullsCowsSave({ ...base, v: 2 }), false)
  assert.equal(validateBullsCowsSave({ ...base, difficulty: 'impossible' }), false)
  assert.equal(validateBullsCowsSave({ ...base, length: 5 }), false)
  assert.equal(validateBullsCowsSave({ ...base, secret: '1123' }), false)
  assert.equal(validateBullsCowsSave({ ...base, guesses: '5678' }), false)
  assert.equal(validateBullsCowsSave({ ...base, guesses: ['5678', '5678'] }), false)
  assert.equal(validateBullsCowsSave({ ...base, guesses: ['123'] }), false)
  assert.equal(
    validateBullsCowsSave({ ...base, guesses: Array.from({ length: 11 }, (_, i) => `987${i % 10}`.slice(0, 4)) }),
    false
  )
})
