import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import RockClimbEngine, { RC, validateRockClimbSave } from '../game/RockClimbEngine'
import './RockClimbing.css'

const SAVE_INTERVAL_MS = 2000
const STAT_DEBOUNCE_MS = 1000
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, climbs: 0, summits: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '先看清下一个落点，再抬手。',
  '高度是一格一格换出来的。',
  '踩空了就退一步，重新找稳的那块。',
  '岩壁不会变简单，但你会更稳。',
  '别急，稳住重心比抢时间重要。',
]

const DIFF_HINTS = {
  easy: '70 秒 · 8 行 · 3 条命 · 3 次撤销',
  normal: '60 秒 · 9 行 · 3 条命 · 3 次撤销',
  hard: '50 秒 · 10 行 · 2 条命 · 2 次撤销',
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(RC.SAVE_KEY)
    if (!raw) return null
    if (raw.length > RC.SAVE_MAX_CHARS) { localStorage.removeItem(RC.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateRockClimbSave(data)) { localStorage.removeItem(RC.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > RC.SAVE_TTL_MS) { localStorage.removeItem(RC.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(RC.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(RC.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        height: Math.max(0, Math.floor(Number(rec.height) || 0)),
        maxHeight: Math.max(0, Math.floor(Number(rec.maxHeight) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(RC.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      climbs: num(data.climbs),
      summits: num(data.summits),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(RC.SAVE_KEY) } catch { /* ignore */ }
}

/**
 * 攀岩页面壳：岩壁为 DOM 网格（role=grid + gridcell + roving tabindex），
 * 方向键/点击相邻格换手，Z 撤销；单 rAF 仅推进限时。
 * 状态：start | playing | paused | over | error
 */
export default function RockClimbing() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({
    score: 0,
    lives: RC.DIFFICULTIES.normal.lives,
    height: 0,
    timeLeft: RC.DIFFICULTIES.normal.timeLimit,
    undosLeft: RC.DIFFICULTIES.normal.undos,
  })
  const [difficulty, setDifficulty] = useState('normal')
  const [hasSave, setHasSave] = useState(() => loadSaved())
  const [best, setBest] = useState(loadBest)
  const [stats, setStats] = useState(loadStats)
  const [overInfo, setOverInfo] = useState(null)
  const [pausedAuto, setPausedAuto] = useState(false)
  const [note, setNote] = useState('')
  const [quote, setQuote] = useState({ text: '', from: '' })
  const [board, setBoard] = useState({ grid: [], player: null })

  const engineRef = useRef(null)
  const playerCellRef = useRef(null)
  const stateRef = useRef('start')
  const boardRevRef = useRef(0)
  const boardSigRef = useRef('')
  const rafRef = useRef(0)
  const lastSaveRef = useRef(0)
  const statTimerRef = useRef(null)
  const statDirtyRef = useRef(false)
  const sessionSettledRef = useRef(false)
  const autoPauseRef = useRef(false)
  const pausedByVisibilityRef = useRef(false)
  const lastEventRef = useRef(null)
  const statsRef = useRef(stats)
  const bestRef = useRef(best)

  useEffect(() => { statsRef.current = stats }, [stats])
  useEffect(() => { bestRef.current = best }, [best])

  const changeScreen = (s) => {
    stateRef.current = s
    setScreen(s)
  }

  const fetchQuote = useCallback(async () => {
    try {
      const ac = new AbortController()
      const t = setTimeout(() => ac.abort(), 6000)
      const res = await fetch('https://v1.hitokoto.cn/?encode=json', { signal: ac.signal })
      clearTimeout(t)
      if (!res.ok) throw new Error('bad')
      const data = await res.json()
      if (data && typeof data.hitokoto === 'string' && data.hitokoto.trim()) {
        setQuote({ text: data.hitokoto, from: data.from || '' })
        return
      }
    } catch { /* fallthrough */ }
    setQuote({ text: FALLBACK_QUOTES[Math.floor(Math.random() * FALLBACK_QUOTES.length)], from: '' })
  }, [])

  const flushStats = useCallback(() => {
    if (statTimerRef.current) { clearTimeout(statTimerRef.current); statTimerRef.current = null }
    if (!statDirtyRef.current) return
    statDirtyRef.current = false
    try { localStorage.setItem(RC.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
  }, [])

  const queueStats = useCallback(() => {
    statDirtyRef.current = true
    if (statTimerRef.current) clearTimeout(statTimerRef.current)
    statTimerRef.current = setTimeout(flushStats, STAT_DEBOUNCE_MS)
  }, [flushStats])

  const flushSave = useCallback(() => {
    const engine = engineRef.current
    if (!engine) return
    const st = engine.state
    if (st !== RC.STATE.PLAYING && st !== RC.STATE.PAUSED) return
    if (engine.climbs <= 0) return
    try {
      const str = JSON.stringify(engine.getSnapshot())
      if (str.length <= RC.SAVE_MAX_CHARS) localStorage.setItem(RC.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  /** 把引擎的岩壁与玩家位置同步到渲染态（仅在位移或格子变化时调用） */
  const syncBoardFromEngine = useCallback(() => {
    const engine = engineRef.current
    if (!engine || engine.grid.length === 0) {
      boardSigRef.current = ''
      setBoard({ grid: [], player: null })
      return
    }
    boardRevRef.current += 1
    boardSigRef.current = `${engine.player.row},${engine.player.col},${boardRevRef.current}`
    setBoard({ grid: engine.grid.map((row) => [...row]), player: { ...engine.player } })
  }, [])

  // ---------- 结算 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, height: info.height, maxHeight: info.height, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(RC.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      climbs: prevStats.climbs + info.climbs,
      summits: prevStats.summits + (info.won ? 1 : 0),
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= RC.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'rock-climbing',
            win: info.won,
            level: `${RC.DIFFICULTIES[diff].label} · ${info.score} 分 · 高度 ${info.height}`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new RockClimbEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      setHud((prev) => {
        const next = {
          score: snap.score,
          lives: snap.lives,
          height: snap.maxRow,
          timeLeft: Math.ceil(snap.timeLeft),
          undosLeft: snap.undosLeft,
        }
        return prev.score === next.score && prev.lives === next.lives
          && prev.height === next.height && prev.timeLeft === next.timeLeft
          && prev.undosLeft === next.undosLeft ? prev : next
      })
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'climb' || evt.type === 'loose' || evt.type === 'undo') {
          const sig = `${snap.player.row},${snap.player.col},${boardRevRef.current + (evt.type === 'loose' ? 1 : 0)}`
          if (evt.type === 'loose') boardRevRef.current += 1
          if (sig !== boardSigRef.current) {
            boardSigRef.current = sig
            setBoard({ grid: snap.grid.map((row) => [...row]), player: { ...snap.player } })
          }
        }
        if (evt.type === 'climb') setNote(`攀升到第 ${evt.height + 1} 层 · 稳住重心`)
        else if (evt.type === 'loose') setNote(`踩到松动石块 · 滑坠 · 剩余生命 ${evt.lives}`)
        else if (evt.type === 'slip') setNote(`落空 · 滑坠 · 剩余生命 ${evt.lives}`)
        else if (evt.type === 'undo') setNote(`已撤销上一步 · 剩余撤销 ${evt.left} 次`)
      }
    },
    onGameOver: (info) => settleGame(info, diff),
    onPause: () => setPausedAuto(autoPauseRef.current),
  }), [settleGame])

  // ---------- 启动 / 继续 / 重开 / 返回 ----------
  const startGame = useCallback((diff = difficulty) => {
    engineRef.current?.dispose()
    const engine = createEngine(diff)
    engineRef.current = engine
    autoPauseRef.current = false
    setPausedAuto(false)
    setDifficulty(diff)
    setOverInfo(null)
    setNote('')
    setQuote({ text: '', from: '' })
    setHasSave(null)
    lastEventRef.current = null
    sessionSettledRef.current = false
    clearSave()
    engine.start()
    syncBoardFromEngine()
    lastSaveRef.current = performance.now()
    const nextStats = {
      ...statsRef.current,
      plays: statsRef.current.plays + 1,
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()
  }, [createEngine, difficulty, queueStats, syncBoardFromEngine])

  const resumeGame = useCallback(() => {
    const save = loadSaved()
    if (!save) {
      setHasSave(null)
      return
    }
    engineRef.current?.dispose()
    const engine = createEngine(save.difficulty)
    engineRef.current = engine
    autoPauseRef.current = false
    setPausedAuto(false)
    setOverInfo(null)
    setNote('')
    lastEventRef.current = null
    sessionSettledRef.current = false
    if (!engine.restore(save)) {
      setHasSave(null)
      startGame(save.difficulty)
      return
    }
    setDifficulty(save.difficulty)
    syncBoardFromEngine()
    lastSaveRef.current = performance.now()
  }, [createEngine, startGame, syncBoardFromEngine])

  const handleRestart = () => {
    clearSave()
    startGame(difficulty)
  }

  const handleBack = () => {
    clearSave()
    flushStats()
    engineRef.current?.dispose()
    engineRef.current = null
    setOverInfo(null)
    setNote('')
    setHasSave(null)
    setBoard({ grid: [], player: null })
    boardSigRef.current = ''
    changeScreen('start')
  }

  const handlePause = () => {
    autoPauseRef.current = false
    flushSave()
    engineRef.current?.pause()
  }

  const handleResume = () => {
    autoPauseRef.current = false
    setPausedAuto(false)
    setNote('')
    engineRef.current?.resume()
  }

  const handleMove = useCallback((dx) => {
    engineRef.current?.move(dx)
  }, [])

  const handleUndo = useCallback(() => {
    engineRef.current?.undo()
  }, [])

  // rAF：仅推进限时与周期存档
  useEffect(() => {
    if (screen !== 'playing') return
    let last = 0
    const loop = (ts) => {
      if (!last) last = ts
      const dt = Math.min(ts - last, 100)
      last = ts
      if (stateRef.current === 'playing') {
        engineRef.current?.tick(dt)
        if (ts - lastSaveRef.current > SAVE_INTERVAL_MS) flushSave()
      }
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
  }, [screen, flushSave])

  useEffect(() => {
    if (screen === 'paused' || screen === 'over') flushSave()
  }, [screen, flushSave])

  // 玩家移动后让岩壁自动跟随（只滚动岩壁容器）
  useEffect(() => {
    if (screen !== 'playing' && screen !== 'paused') return
    const el = playerCellRef.current
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [screen, board])

  // pagehide：保存进度、暂停并冲刷埋点
  useEffect(() => {
    const flush = () => {
      flushSave()
      const engine = engineRef.current
      if (engine && engine.state === RC.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(RC.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
        statDirtyRef.current = false
      }
    }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [flushSave])

  // 双路自动暂停（visibilitychange + blur 去重）
  useEffect(() => {
    const autoPause = () => {
      const engine = engineRef.current
      if (!engine || engine.state !== RC.STATE.PLAYING) return
      autoPauseRef.current = true
      engine.pause()
      setNote('已自动暂停：离开页面')
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        pausedByVisibilityRef.current = true
        autoPause()
      } else {
        pausedByVisibilityRef.current = false
      }
    }
    const onBlur = () => {
      if (pausedByVisibilityRef.current) return
      autoPause()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  // ---------- 键盘：↑/W 直上，←→/A D 斜上，Z 撤销，Esc 暂停，R 重开 ----------
  useEffect(() => {
    const isButtonTarget = (target) => {
      const tag = target?.tagName
      return tag === 'BUTTON' || tag === 'A' || tag === 'INPUT'
    }
    const keyOf = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key)
    const onKeyDown = (e) => {
      const s = stateRef.current
      if (s !== 'playing' && s !== 'paused') return
      if (e.key === 'Escape') {
        e.preventDefault()
        if (s === 'playing') handlePause()
        else handleResume()
        return
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault()
        handleRestart()
        return
      }
      if (s !== 'playing' || isButtonTarget(e.target)) return
      const key = keyOf(e)
      if (key === 'ArrowUp' || key === 'w') {
        e.preventDefault()
        handleMove(0)
      } else if (key === 'ArrowLeft' || key === 'a') {
        e.preventDefault()
        handleMove(-1)
      } else if (key === 'ArrowRight' || key === 'd') {
        e.preventDefault()
        handleMove(1)
      } else if (key === 'z') {
        e.preventDefault()
        handleUndo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = RC.DIFFICULTIES[difficulty]
  const grid = board.grid
  const player = board.player
  const topRow = conf.rows - 1
  const rows = useMemo(() => {
    const list = []
    for (let r = topRow; r >= 0; r -= 1) list.push(r)
    return list
  }, [topRow])

  const defaultNote = `剩余 ${fmtClock(hud.timeLeft)} · 只能踩稳固抓手向上换手`

  const cellLabel = (r, c, kind) => {
    const type = kind === RC.CELL.LOOSE ? '松动石块' : '稳固抓手'
    return `第 ${r + 1} 层第 ${c + 1} 列 ${type}`
  }

  const canStepOn = (r, c) => {
    if (!player || screen !== 'playing') return false
    return r === player.row + 1 && Math.abs(c - player.col) <= 1
  }

  return (
    <div className="rc-wrap">
      <header className="rc-header">
        <Link to="/" className="rc-back">← 返回首页</Link>
        <h1>攀岩 · Rock Climbing</h1>
      </header>

      {screen === 'start' && (
        <div className="rc-start">
          <h2>选好落点 · 一格一格向上</h2>
          <p className="rc-rule">
            岩壁上只有少数稳固抓手。每次只能向上一行、在左右各一列的范围内换手：
            稳固抓手可以落脚，松动石块会脱落并让你滑坠，空缺则直接落空。滑坠扣一条命并损失 2 秒。
            限时内登顶即通关，否则按到达的最高层结算；每局还有有限的「撤销上一步」，用来补救误判。
          </p>

          {hasSave && (
            <div className="rc-save-card">
              <span>
                发现未完成对局（{RC.DIFFICULTIES[hasSave.difficulty]?.label} · 高度 {hasSave.maxRow} · 剩余 {fmtClock(hasSave.timeLeft)}）
              </span>
              <span className="rc-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="rc-option-group">
            <label>难度</label>
            <div className="rc-option-btns">
              {Object.entries(RC.DIFFICULTIES).map(([key, item]) => (
                <button
                  key={key}
                  type="button"
                  className={difficulty === key ? 'active' : ''}
                  onClick={() => setDifficulty(key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="rc-diff-hint">{DIFF_HINTS[difficulty]}</p>
          </div>

          <div className="rc-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(RC.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="rc-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · 高度 ${rec.height}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="rc-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="rc-hint">
            <p>操作：↑ / W 直上 · ← → / A D 斜上 · Z 撤销 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 攀升 {stats.climbs} 次 · 登顶 {stats.summits} 次</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="rc-error" role="alert">
          <h2>岩壁渲染失败</h2>
          <p>当前环境无法生成岩壁，请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="rc-primary rc-link">返回首页</Link>
        </div>
      )}

      {screen !== 'start' && screen !== 'error' && (
        <>
          <div className="rc-hud">
            <div className="rc-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="rc-hud-item">
              <span className="label">分数</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="rc-hud-item">
              <span className="label">生命</span>
              <span className="value">{hud.lives}/{conf.lives}</span>
            </div>
            <div className="rc-hud-item">
              <span className="label">高度</span>
              <span className="value">{hud.height}/{topRow}</span>
            </div>
            <div className="rc-hud-item">
              <span className="label">剩余</span>
              <span className="value">{fmtClock(hud.timeLeft)}</span>
            </div>
            <div className="rc-hud-item">
              <span className="label">撤销</span>
              <span className="value">{hud.undosLeft}</span>
            </div>
          </div>

          <div className="rc-wall" role="grid" aria-label="岩壁：向上换手攀爬，稳固抓手可落脚，松动石块会脱落">
            {rows.map((r) => (
              <div className="rc-row" role="row" key={`row-${r}`}>
                {Array.from({ length: RC.COLS }, (_, c) => {
                  const kind = grid[r] ? grid[r][c] : RC.CELL.EMPTY
                  const isPlayer = player && player.row === r && player.col === c
                  const stepable = canStepOn(r, c)
                  if (kind === RC.CELL.EMPTY) {
                    return (
                      <div
                        key={`cell-${r}-${c}`}
                        className={`rc-cell rc-empty${isPlayer ? ' rc-player' : ''}`}
                        aria-hidden="true"
                      />
                    )
                  }
                  const isLoose = kind === RC.CELL.LOOSE
                  return (
                    <button
                      key={`cell-${r}-${c}`}
                      ref={isPlayer ? playerCellRef : null}
                      type="button"
                      role="gridcell"
                      tabIndex={isPlayer ? 0 : -1}
                      aria-label={cellLabel(r, c, kind)}
                      aria-current={isPlayer ? 'true' : undefined}
                      className={`rc-cell ${isLoose ? 'rc-loose' : 'rc-hold'}${isPlayer ? ' rc-player' : ''}${stepable ? ' rc-stepable' : ''}`}
                      onClick={() => { if (stepable) handleMove(c - player.col) }}
                      disabled={!stepable && !isPlayer}
                    >
                      {isPlayer && <span className="rc-climber" aria-hidden="true" />}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>

          <p className={`rc-note ${screen === 'playing' ? 'rc-note-live' : ''}`} role="status">
            {note || defaultNote}
          </p>

          <div className="rc-controls">
            <button type="button" onClick={() => handleMove(-1)} aria-label="向左上攀升">↖</button>
            <button type="button" className="rc-up" onClick={() => handleMove(0)} aria-label="垂直向上攀升">↑</button>
            <button type="button" onClick={() => handleMove(1)} aria-label="向右上攀升">↗</button>
            <button type="button" className="rc-undo" onClick={handleUndo} disabled={hud.undosLeft <= 0}>
              撤销 ({hud.undosLeft})
            </button>
          </div>

          <div className="rc-actions">
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="rc-overlay">
          <div className="rc-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="rc-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="rc-overlay">
          <div className="rc-overlay-card">
            <h3>{overInfo.reason === 'summit' ? '成功登顶' : overInfo.reason === 'fell' ? '体力耗尽' : '时间到'}</h3>
            <p>得分 <strong>{overInfo.score}</strong></p>
            <p>最高高度 {overInfo.height} 层 · 攀升 {overInfo.climbs} 次 · 滑坠 {overInfo.slips} 次</p>
            <p>撤销 {overInfo.undos} 次 · 用时 {fmtClock(overInfo.elapsed)}</p>
            {overInfo.timeBonus > 0 && <p>剩余时间奖励 +{overInfo.timeBonus}</p>}
            {overInfo.summitBonus > 0 && <p>登顶奖励 +{overInfo.summitBonus}</p>}
            {overInfo.isRecord && <p className="rc-new-record">新纪录！</p>}
            {quote.text && (
              <p className="rc-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="rc-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `高度 ${hud.height}，生命 ${hud.lives}，剩余 ${fmtClock(hud.timeLeft)}，撤销 ${hud.undosLeft} 次` : ''}
        {screen === 'over' && overInfo ? `对局结束，得分 ${overInfo.score}，最高高度 ${overInfo.height} 层` : ''}
      </div>
    </div>
  )
}
