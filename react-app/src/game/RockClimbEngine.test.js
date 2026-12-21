import test from 'node:test'
import assert from 'node:assert/strict'
import RockClimbEngine, { RC, validateRockClimbSave, isReachable, startCandidates } from './RockClimbEngine.js'

const NORMAL = RC.DIFFICULTIES.normal
const ROWS = NORMAL.rows

function emptyGrid(rows = ROWS) {
  return Array.from({ length: rows }, () => new Array(RC.COLS).fill(RC.CELL.EMPTY))
}

/** 默认岩壁：每行第 2 列都是稳固抓手，保证可解 */
function ladderGrid(rows = ROWS) {
  const grid = emptyGrid(rows)
  for (let r = 0; r < rows; r += 1) grid[r][2] = RC.CELL.HOLD
  return grid
}

function makeSave(over = {}) {
  return {
    v: 1,
    difficulty: 'normal',
    grid: ladderGrid(),
    player: { row: 0, col: 2 },
    maxRow: 0,
    lives: NORMAL.lives,
    timeLeft: NORMAL.timeLimit - 5,
    elapsed: 5,
    undosLeft: NORMAL.undos,
    undos: 0,
    slips: 0,
    climbs: 0,
    history: [],
    ts: Date.now(),
    ...over,
  }
}

function restoreAndPlay(save) {
  const overs = []
  const engine = new RockClimbEngine({ difficulty: save.difficulty, rng: () => 0.4, onGameOver: (info) => overs.push(info) })
  assert.equal(engine.restore(save), true)
  assert.equal(engine.state, RC.STATE.PAUSED)
  engine.resume()
  assert.equal(engine.state, RC.STATE.PLAYING)
  return { engine, overs }
}

test('初始状态为 idle，计数取难度配置', () => {
  const engine = new RockClimbEngine({ difficulty: 'easy' })
  assert.equal(engine.state, RC.STATE.IDLE)
  assert.equal(engine.lives, RC.DIFFICULTIES.easy.lives)
  assert.equal(engine.timeLeft, RC.DIFFICULTIES.easy.timeLimit)
  assert.equal(engine.undosLeft, RC.DIFFICULTIES.easy.undos)
})

test('start 生成可解岩壁并把玩家放在底行稳固抓手', () => {
  const engine = new RockClimbEngine({ difficulty: 'normal', rng: () => 0.4 })
  engine.start()
  assert.equal(engine.state, RC.STATE.PLAYING)
  assert.equal(engine.grid.length, NORMAL.rows)
  assert.equal(engine.grid[0].length, RC.COLS)
  assert.equal(engine.player.row, 0)
  assert.equal(engine.grid[0][engine.player.col], RC.CELL.HOLD)
  assert.equal(engine.maxRow, 0)
  assert.equal(engine.lives, NORMAL.lives)
  assert.equal(engine.timeLeft, NORMAL.timeLimit)
  assert.ok(isReachable(engine.grid, engine.player.col))
})

test('任意随机种子生成的岩壁都可解', () => {
  let seed = 1
  const rng = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 20; i += 1) {
    const engine = new RockClimbEngine({ difficulty: 'hard', rng })
    engine.start()
    assert.ok(isReachable(engine.grid, engine.player.col), `第 ${i} 次生成不可解`)
  }
})

test('tick 按秒推进剩余时间，单帧上限 100ms', () => {
  const engine = new RockClimbEngine({ difficulty: 'normal' })
  engine.start()
  const before = engine.timeLeft
  engine.tick(1000)
  assert.ok(Math.abs(engine.timeLeft - (before - 0.1)) < 0.005)
  for (let i = 0; i < 9; i += 1) engine.tick(100)
  assert.ok(Math.abs(engine.timeLeft - (before - 1)) < 0.02)
})

test('上移到稳固抓手：行 +1、最高高度更新、撤销栈入栈', () => {
  const { engine } = restoreAndPlay(makeSave())
  const ok = engine.move(0)
  assert.equal(ok, true)
  assert.equal(engine.player.row, 1)
  assert.equal(engine.player.col, 2)
  assert.equal(engine.maxRow, 1)
  assert.equal(engine.climbs, 1)
  assert.equal(engine.history.length, 1)
  assert.equal(engine.lastEvent.type, 'climb')
})

test('列越界判滑坠：扣命扣时且位置不变', () => {
  const grid = ladderGrid()
  grid[0][0] = RC.CELL.HOLD
  const { engine } = restoreAndPlay(makeSave({ grid, player: { row: 0, col: 0 }, maxRow: 0 }))
  const ok = engine.move(-1)
  assert.equal(ok, false)
  assert.deepEqual(engine.player, { row: 0, col: 0 })
  assert.equal(engine.lives, NORMAL.lives - 1)
  assert.ok(Math.abs(engine.timeLeft - (NORMAL.timeLimit - 5 - RC.PENALTY_TIME)) < 1e-6)
  assert.equal(engine.lastEvent.type, 'slip')
})

test('目标为空缺判滑坠', () => {
  const grid = ladderGrid()
  grid[1][2] = RC.CELL.EMPTY
  const { engine } = restoreAndPlay(makeSave({ grid }))
  engine.move(0)
  assert.equal(engine.lives, NORMAL.lives - 1)
  assert.equal(engine.player.row, 0)
  assert.equal(engine.lastEvent.type, 'slip')
})

test('目标为松动石块：扣命扣时、该格变为空缺且不移动', () => {
  const grid = ladderGrid()
  grid[1][2] = RC.CELL.LOOSE
  const { engine } = restoreAndPlay(makeSave({ grid }))
  engine.move(0)
  assert.equal(engine.lives, NORMAL.lives - 1)
  assert.equal(engine.player.row, 0)
  assert.equal(engine.grid[1][2], RC.CELL.EMPTY)
  assert.equal(engine.lastEvent.type, 'loose')
  engine.tick(400)
  engine.move(0)
  assert.equal(engine.lives, NORMAL.lives - 2)
  assert.equal(engine.lastEvent.type, 'slip')
})

test('生命归零立即结束，onGameOver 只回调一次', () => {
  const grid = ladderGrid()
  grid[1][2] = RC.CELL.EMPTY
  const { engine, overs } = restoreAndPlay(makeSave({ grid, lives: 1 }))
  engine.move(0)
  assert.equal(engine.state, RC.STATE.OVER)
  assert.equal(overs.length, 1)
  assert.equal(overs[0].reason, 'fell')
  engine.move(0)
  assert.equal(overs.length, 1)
})

test('撤销回到上一格，余量 -1，最高高度不回退', () => {
  const { engine } = restoreAndPlay(makeSave())
  engine.move(0)
  engine.move(0)
  assert.equal(engine.player.row, 2)
  assert.equal(engine.maxRow, 2)
  const ok = engine.undo()
  assert.equal(ok, true)
  assert.equal(engine.player.row, 1)
  assert.equal(engine.maxRow, 2)
  assert.equal(engine.undosLeft, NORMAL.undos - 1)
  assert.equal(engine.undos, 1)
  assert.equal(engine.lastEvent.type, 'undo')
})

test('撤销余量为 0 或栈为空时不生效', () => {
  const { engine } = restoreAndPlay(makeSave({ undosLeft: 0 }))
  engine.move(0)
  assert.equal(engine.undo(), false)
  const second = restoreAndPlay(makeSave({ undosLeft: 2 })).engine
  assert.equal(second.undo(), false)
})

test('登顶立即结束并计入登顶奖励', () => {
  const { engine, overs } = restoreAndPlay(makeSave({ player: { row: ROWS - 2, col: 2 }, maxRow: ROWS - 2 }))
  const ok = engine.move(0)
  assert.equal(ok, true)
  assert.equal(engine.won, true)
  assert.equal(engine.state, RC.STATE.OVER)
  assert.equal(overs.length, 1)
  assert.equal(overs[0].reason, 'summit')
  const expected = (ROWS - 1) * RC.BASE_POINTS + Math.floor(NORMAL.timeLimit - 5) * RC.TIME_POINTS + RC.WIN_BONUS
  assert.equal(overs[0].score, expected)
  assert.equal(overs[0].summitBonus, RC.WIN_BONUS)
})

test('剩余时间耗尽结束并结算高度与时间分', () => {
  const { engine, overs } = restoreAndPlay(makeSave({ maxRow: 3, player: { row: 3, col: 2 }, timeLeft: 0.02 }))
  engine.tick(50)
  assert.equal(engine.state, RC.STATE.OVER)
  assert.equal(overs.length, 1)
  assert.equal(overs[0].reason, 'timeup')
  assert.equal(overs[0].height, 3)
  assert.equal(overs[0].score, 3 * RC.BASE_POINTS)
})

test('暂停冻结计时，非 playing 的移动与撤销无效', () => {
  const engine = new RockClimbEngine({ difficulty: 'normal' })
  engine.start()
  engine.tick(100)
  const timeLeft = engine.timeLeft
  engine.pause()
  assert.equal(engine.state, RC.STATE.PAUSED)
  assert.equal(engine.move(0), false)
  assert.equal(engine.undo(), false)
  engine.tick(100)
  assert.equal(engine.timeLeft, timeLeft)
  engine.resume()
  engine.tick(100)
  assert.ok(engine.timeLeft < timeLeft)
})

test('快照恢复还原岩壁、位置、生命、高度与撤销栈', () => {
  const engine = new RockClimbEngine({ difficulty: 'hard', rng: () => 0.35 })
  engine.start()
  engine.move(0)
  engine.move(1)
  engine.tick(300)
  const snap = engine.getSnapshot()
  assert.equal(validateRockClimbSave(snap), true)

  const clone = new RockClimbEngine({ difficulty: 'hard' })
  assert.equal(clone.restore(snap), true)
  assert.equal(clone.state, RC.STATE.PAUSED)
  assert.deepEqual(clone.player, engine.player)
  assert.equal(clone.maxRow, engine.maxRow)
  assert.equal(clone.lives, engine.lives)
  assert.equal(clone.timeLeft, engine.timeLeft)
  assert.equal(clone.undosLeft, engine.undosLeft)
  assert.equal(clone.history.length, engine.history.length)
  assert.deepEqual(clone.grid, engine.grid)
})

test('难度不符时拒绝恢复存档', () => {
  const engine = new RockClimbEngine({ difficulty: 'easy' })
  assert.equal(engine.restore(makeSave()), false)
  assert.equal(engine.state, RC.STATE.IDLE)
})

test('validateRockClimbSave 拒绝坏档', () => {
  assert.equal(validateRockClimbSave(null), false)
  assert.equal(validateRockClimbSave(makeSave({ v: 2 })), false)
  assert.equal(validateRockClimbSave(makeSave({ difficulty: 'insane' })), false)
  assert.equal(validateRockClimbSave(makeSave({ grid: ladderGrid(3) })), false)
  const badCell = ladderGrid()
  badCell[0][1] = 9
  assert.equal(validateRockClimbSave(makeSave({ grid: badCell })), false)
  assert.equal(validateRockClimbSave(makeSave({ player: { row: 0, col: 0 } })), false)
  assert.equal(validateRockClimbSave(makeSave({ maxRow: 0, player: { row: 2, col: 2 } })), false)
  assert.equal(validateRockClimbSave(makeSave({ lives: 0 })), false)
  assert.equal(validateRockClimbSave(makeSave({ undosLeft: 99 })), false)
  const longHistory = Array.from({ length: RC.MAX_HISTORY + 1 }, () => ({ row: 0, col: 2 }))
  assert.equal(validateRockClimbSave(makeSave({ history: longHistory })), false)
  assert.equal(validateRockClimbSave(makeSave()), true)
})

test('可达性校验与起点统计可用', () => {
  const grid = emptyGrid(3)
  grid[0][2] = RC.CELL.HOLD
  grid[1][4] = RC.CELL.HOLD
  grid[2][0] = RC.CELL.HOLD
  assert.equal(isReachable(grid, 2), false)
  grid[1][3] = RC.CELL.HOLD
  assert.equal(isReachable(grid, 2), false)
  grid[2][2] = RC.CELL.HOLD
  assert.equal(isReachable(grid, 2), true)
  assert.deepEqual(startCandidates(grid), [2])
  assert.equal(isReachable(grid, 0), false)
})
