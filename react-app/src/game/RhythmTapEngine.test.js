import test from 'node:test'
import assert from 'node:assert/strict'
import RhythmTapEngine, { RT, buildChart, yFor, validateRhythmSave } from './RhythmTapEngine.js'

function advance(eng, ms, step = 16) {
  let left = ms
  while (left > 0) {
    const dt = Math.min(step, left)
    eng.tick(dt)
    left -= dt
  }
}

function newEngine(extra = {}) {
  return new RhythmTapEngine({ difficulty: 'normal', ...extra })
}

function firstNote(eng) {
  return eng.notes[0]
}

test('buildChart 按难度生成确定性曲谱，hitTime 严格递增', () => {
  const easy = buildChart('easy')
  const normal = buildChart('normal')
  const hard = buildChart('hard')
  assert.equal(easy.length, RT.DIFFICULTIES.easy.beats)
  assert.equal(normal.length, RT.DIFFICULTIES.normal.beats)
  assert.equal(hard.length, RT.DIFFICULTIES.hard.beats)
  assert.equal(normal[0].hitTime, RT.LEAD_IN)
  const beat = 60 / RT.DIFFICULTIES.normal.bpm
  assert.ok(Math.abs(normal[1].hitTime - normal[0].hitTime - beat) < 1e-9)
  for (let i = 1; i < normal.length; i += 1) {
    assert.ok(normal[i].hitTime > normal[i - 1].hitTime)
    assert.ok(normal[i].lane >= 0 && normal[i].lane < RT.LANES)
  }
  // 同一难度重复生成一致
  assert.deepEqual(buildChart('normal'), normal)
})

test('start 重置并进入 playing', () => {
  const eng = newEngine()
  eng.start()
  assert.equal(eng.state, RT.STATE.PLAYING)
  assert.equal(eng.elapsed, 0)
  assert.equal(eng.score, 0)
  assert.equal(eng.combo, 0)
  assert.equal(eng.accuracy, 100)
  assert.equal(eng.total, RT.DIFFICULTIES.normal.beats)
  assert.equal(eng.notes.length, eng.total)
})

test('tick 推进 elapsed，判定窗口内音符保留', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 500)
  assert.ok(eng.elapsed >= 0.5)
  assert.equal(eng.notes.length, eng.total)
})

test('Perfect 判定：+300 分、连击 +1、音符移除', () => {
  const eng = newEngine()
  eng.start()
  const note = firstNote(eng)
  eng._elapsed = note.hitTime
  const res = eng.tap(note.lane)
  assert.equal(res.result, 'perfect')
  assert.equal(eng.score, RT.SCORE_PERFECT)
  assert.equal(eng.perfect, 1)
  assert.equal(eng.combo, 1)
  assert.equal(eng.notes.length, eng.total - 1)
  assert.equal(eng.accuracy, 100)
})

test('Good 判定：窗口内偏早/偏晚给 150 分', () => {
  const eng = newEngine()
  eng.start()
  const note = firstNote(eng)
  const conf = RT.DIFFICULTIES.normal
  const delta = (conf.perfectMs + conf.goodMs) / 2 / 1000
  eng._elapsed = note.hitTime + delta
  const res = eng.tap(note.lane)
  assert.equal(res.result, 'good')
  assert.equal(eng.good, 1)
  assert.equal(eng.score, RT.SCORE_GOOD)
  assert.equal(eng.combo, 1)
})

test('按下过早记空打，不消耗音符并清空连击', () => {
  const eng = newEngine()
  eng.start()
  const note = firstNote(eng)
  // 先建立连击
  const second = eng.notes[1]
  eng._elapsed = second.hitTime
  eng.tap(second.lane)
  assert.equal(eng.combo, 1)
  eng._elapsed = note.hitTime - (RT.DIFFICULTIES.normal.goodMs + 60) / 1000
  const res = eng.tap(note.lane)
  assert.equal(res.result, 'early')
  assert.equal(eng.tapMiss, 1)
  assert.equal(eng.combo, 0)
  assert.equal(eng.notes.includes(note), true)
})

test('该轨无音符时空打', () => {
  const eng = newEngine()
  eng.start()
  eng._notes = [eng.notes.find((n) => n.lane === 0)]
  const res = eng.tap(1)
  assert.equal(res.result, 'empty')
  assert.equal(eng.tapMiss, 1)
  assert.equal(eng.notes.length, 1)
})

test('越过 Good 窗口自动 Miss 并清空连击', () => {
  const eng = newEngine()
  eng.start()
  const note = firstNote(eng)
  eng._elapsed = note.hitTime
  eng.tap(note.lane)
  assert.equal(eng.combo, 1)
  const next = firstNote(eng)
  eng._elapsed = next.hitTime + (RT.DIFFICULTIES.normal.goodMs + 30) / 1000
  eng.tick(16)
  assert.equal(eng.miss, 1)
  assert.equal(eng.combo, 0)
  assert.equal(eng.notes.includes(next), false)
})

test('连击与最高连击统计', () => {
  const eng = newEngine()
  eng.start()
  for (let i = 0; i < 3; i += 1) {
    const n = firstNote(eng)
    eng._elapsed = n.hitTime
    eng.tap(n.lane)
  }
  assert.equal(eng.combo, 3)
  assert.equal(eng.maxCombo, 3)
  assert.equal(eng.judged, 3)
  assert.equal(eng.accuracy, 100)
})

test('准确率随 Good 与 Miss 变化', () => {
  const eng = newEngine()
  eng.start()
  const n1 = firstNote(eng)
  eng._elapsed = n1.hitTime
  eng.tap(n1.lane)
  const n2 = firstNote(eng)
  const conf = RT.DIFFICULTIES.normal
  eng._elapsed = n2.hitTime + (conf.perfectMs + conf.goodMs) / 2 / 1000
  eng.tap(n2.lane)
  assert.equal(eng.accuracy, 80)
  const n3 = firstNote(eng)
  eng._elapsed = n3.hitTime + (conf.goodMs + 30) / 1000
  eng.tick(16)
  assert.equal(eng.judged, 3)
  assert.equal(eng.accuracy, Math.round((100 + 60) / 3))
})

test('曲终结束对局且只回调一次', () => {
  const over = []
  const eng = newEngine({ onGameOver: (info) => over.push(info) })
  eng.start()
  eng._elapsed = eng._lastTime + RT.OUTRO + 0.01
  eng.tick(16)
  assert.equal(eng.state, RT.STATE.OVER)
  assert.equal(over.length, 1)
  assert.equal(over[0].reason, 'finish')
  eng.tick(16)
  assert.equal(over.length, 1)
})

test('暂停冻结时间且不能判定', () => {
  const eng = newEngine()
  eng.start()
  advance(eng, 300)
  const elapsed = eng.elapsed
  assert.equal(eng.pause(), true)
  advance(eng, 2000)
  assert.equal(eng.elapsed, elapsed)
  assert.equal(eng.tap(0), null)
  assert.equal(eng.resume(), true)
  advance(eng, 200)
  assert.ok(eng.elapsed > elapsed)
})

test('快照保存回合，恢复后重建曲谱并进入 paused', () => {
  const eng = newEngine()
  eng.start()
  const n = firstNote(eng)
  eng._elapsed = n.hitTime
  eng.tap(n.lane)
  eng._elapsed += 0.1
  const snap = eng.getSnapshot()
  assert.ok(JSON.stringify(snap).length <= RT.SAVE_MAX_CHARS)

  const next = newEngine()
  assert.equal(next.restore(snap), true)
  assert.equal(next.state, RT.STATE.PAUSED)
  assert.equal(next.score, snap.score)
  assert.equal(next.perfect, snap.perfect)
  assert.equal(next.elapsed, snap.elapsed)
  // 已越过窗口的首音被过滤
  assert.equal(next.notes.length, next.total - 1)
  assert.equal(next.resume(), true)
})

test('恢复时难度不符或数据损坏返回 false', () => {
  const eng = newEngine()
  eng.start()
  const snap = eng.getSnapshot()
  const easy = new RhythmTapEngine({ difficulty: 'easy' })
  assert.equal(easy.restore(snap), false)
  const bad = new RhythmTapEngine({ difficulty: 'normal' })
  assert.equal(bad.restore({ ...snap, difficulty: 'impossible' }), false)
})

test('validateRhythmSave 拒绝坏档', () => {
  const base = {
    v: 1,
    difficulty: 'normal',
    elapsed: 12,
    score: 300,
    combo: 1,
    maxCombo: 1,
    perfect: 1,
    good: 0,
    miss: 0,
    tapMiss: 0,
    ts: Date.now(),
  }
  assert.equal(validateRhythmSave(base), true)
  assert.equal(validateRhythmSave(null), false)
  assert.equal(validateRhythmSave({ ...base, v: 2 }), false)
  assert.equal(validateRhythmSave({ ...base, difficulty: 'nope' }), false)
  assert.equal(validateRhythmSave({ ...base, elapsed: -1 }), false)
  assert.equal(validateRhythmSave({ ...base, combo: 5, maxCombo: 1 }), false)
  assert.equal(validateRhythmSave({ ...base, perfect: 1.5 }), false)
  assert.equal(validateRhythmSave({ ...base, perfect: 300 }), false)
  assert.equal(validateRhythmSave({ ...base, score: 600 }), false)
  assert.equal(validateRhythmSave({ ...base, score: -1 }), false)
  assert.equal(validateRhythmSave({ ...base, tapMiss: -1 }), false)
})

test('yFor 由 elapsed 与 hitTime 计算音符位置', () => {
  const note = { id: 1, lane: 0, hitTime: 5 }
  assert.equal(yFor(note, 5, 340), RT.JUDGE_Y)
  assert.ok(yFor(note, 3, 340) < RT.JUDGE_Y)
  assert.ok(yFor(note, 7, 340) > RT.JUDGE_Y)
})
