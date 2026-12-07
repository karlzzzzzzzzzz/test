import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import StackTowerEngine, { ST, validateStackSave } from '../game/StackTowerEngine'
import './StackTower.css'

const SAVE_INTERVAL_MS = 4000
const STAT_DEBOUNCE_MS = 1000
const W = ST.W
const H = ST.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, blocksPlaced: 0, perfects: 0, maxHeight: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }
const PALETTE = ['#f2637a', '#f4a259', '#f7d154', '#7bd389', '#5bc0eb', '#9b7ede']

const FALLBACK_QUOTES = [
  '塔高不在快，而在稳。',
  '错过一格不可惜，慌了下一次才可惜。',
  '完美是一次对齐，也是一次呼吸。',
  '越往上越窄，越要沉住气。',
  '今天的塔倒了，明天的手感还在。',
]

function fmtElapsed(sec) {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(ST.SAVE_KEY)
    if (!raw) return null
    if (raw.length > ST.SAVE_MAX_CHARS) { localStorage.removeItem(ST.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateStackSave(data)) { localStorage.removeItem(ST.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > ST.SAVE_TTL_MS) { localStorage.removeItem(ST.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(ST.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(ST.BEST_KEY) || 'null')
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
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(ST.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      blocksPlaced: num(data.blocksPlaced),
      perfects: num(data.perfects),
      maxHeight: num(data.maxHeight),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(ST.SAVE_KEY) } catch { /* ignore */ }
}

function drawBlock(ctx, x, w, y, color, alpha = 1) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, ST.BLOCK_H)
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.fillRect(x, y, w, 3)
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  ctx.fillRect(x, y + ST.BLOCK_H - 2, w, 2)
  ctx.restore()
}

/**
 * 层叠塔页面壳：引擎快照写入 ref，单 rAF 循环驱动摆动并逐帧重绘；点击 / 空格调用 drop()。
 * 状态：start | playing | paused | over | error
 */
export default function StackTower() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({ score: 0, placed: 0, perfects: 0 })
  const [difficulty, setDifficulty] = useState('normal')
  const [elapsed, setElapsed] = useState(0)
  const [hasSave, setHasSave] = useState(null)
  const [best, setBest] = useState(loadBest)
  const [stats, setStats] = useState(loadStats)
  const [overInfo, setOverInfo] = useState(null)
  const [pausedAuto, setPausedAuto] = useState(false)
  const [note, setNote] = useState('')
  const [quote, setQuote] = useState({ text: '', from: '' })

  const engineRef = useRef(null)
  const canvasRef = useRef(null)
  const ctxRef = useRef(null)
  const stateRef = useRef('start')
  const rafRef = useRef(0)
  const elapsedShownRef = useRef(0)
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
    try { localStorage.setItem(ST.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== ST.STATE.PLAYING && st !== ST.STATE.PAUSED) return
    if (engine.score <= 0) return
    try {
      const snap = engine.getSnapshot()
      const str = JSON.stringify(snap)
      if (str.length <= ST.SAVE_MAX_CHARS) localStorage.setItem(ST.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#1b1440')
    bg.addColorStop(0.55, '#3a1f4e')
    bg.addColorStop(1, '#5a2e4a')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    const eng = engineRef.current
    if (!eng) return
    const blocks = eng.blocks
    const topIndex = blocks.length - 1
    let lastX = blocks[0].x
    let lastW = blocks[0].w
    let lastY = -1
    for (let i = topIndex; i >= 0; i -= 1) {
      const y = ST.TOP_Y + (topIndex - i) * ST.BLOCK_H
      if (y > H) break
      const absIndex = eng.placed - (topIndex - i)
      drawBlock(ctx, blocks[i].x, blocks[i].w, y, PALETTE[((absIndex % PALETTE.length) + PALETTE.length) % PALETTE.length])
      lastX = blocks[i].x
      lastW = blocks[i].w
      lastY = y
    }
    // 屏幕下方用最老一层延展为塔身，保持视觉连续
    if (lastY >= 0 && lastY + ST.BLOCK_H < H) {
      ctx.fillStyle = 'rgba(24, 16, 40, 0.55)'
      ctx.fillRect(lastX, lastY + ST.BLOCK_H, lastW, H - (lastY + ST.BLOCK_H))
    }

    // 摆动中的方块
    const cur = eng.current
    const curY = ST.TOP_Y - 28
    const color = PALETTE[(eng.placed + 1) % PALETTE.length]
    drawBlock(ctx, cur.x, cur.w, curY, color)
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(cur.x + 0.5, curY + 0.5, Math.max(0, cur.w - 1), ST.BLOCK_H - 1)

    // 地平线
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fillRect(0, H - 8, W, 8)
  }, [])

  // ---------- 结算：最佳 / 埋点 / 番茄钟 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, height: info.placed, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(ST.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      blocksPlaced: prevStats.blocksPlaced + info.placed,
      perfects: prevStats.perfects + info.perfects,
      maxHeight: Math.max(prevStats.maxHeight, info.placed),
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= ST.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'stack-tower',
            win: false,
            level: `${ST.DIFFICULTIES[diff].label} · ${info.placed} 层`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new StackTowerEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      setHud((prev) => (
        prev.score === snap.score && prev.placed === snap.placed && prev.perfects === snap.perfects
          ? prev
          : { score: snap.score, placed: snap.placed, perfects: snap.perfects }
      ))
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'drop') {
          setNote(evt.perfect
            ? `完美对齐！连击 ×${evt.combo}`
            : `裁切至 ${Math.round(evt.width)}px，继续往上叠`)
        } else if (evt.type === 'miss') {
          setNote('完全错开，塔倒了')
        }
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
    setHasSave(null)
    lastEventRef.current = null
    sessionSettledRef.current = false
    elapsedShownRef.current = 0
    setElapsed(0)
    clearSave()
    engine.start()
    lastSaveRef.current = performance.now()
    const nextStats = {
      ...statsRef.current,
      plays: statsRef.current.plays + 1,
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()
  }, [createEngine, difficulty, queueStats])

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
    const shown = Math.max(0, Math.floor(Number(save.elapsed) || 0))
    elapsedShownRef.current = shown
    setElapsed(shown)
    lastSaveRef.current = performance.now()
  }, [createEngine, startGame])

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
    setElapsed(0)
    elapsedShownRef.current = 0
    setHasSave(null)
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

  const handleDrop = useCallback(() => {
    const engine = engineRef.current
    if (!engine || engine.state !== ST.STATE.PLAYING) return
    engine.drop()
  }, [])

  const handlePointerDown = useCallback((e) => {
    e.preventDefault()
    handleDrop()
  }, [handleDrop])

  useEffect(() => {
    const save = loadSaved()
    if (save) setHasSave(save)
  }, [])

  // 画布挂载后初始化
  const boardMounted = screen !== 'start' && screen !== 'error'
  useEffect(() => {
    if (!boardMounted) return
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = W * dpr
    canvas.height = H * dpr
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      changeScreen('error')
      return
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctxRef.current = ctx
    draw()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardMounted, draw])

  // 单 rAF：playing 时推进摆动、计时、周期存档并逐帧重绘
  useEffect(() => {
    if (screen !== 'playing') return
    let last = 0
    const loop = (ts) => {
      if (!last) last = ts
      const dt = Math.min(ts - last, 100)
      last = ts
      if (stateRef.current === 'playing') {
        engineRef.current?.tick(dt)
        const eng = engineRef.current
        if (eng) {
          const sec = Math.floor(eng.elapsed)
          if (sec !== elapsedShownRef.current) {
            elapsedShownRef.current = sec
            setElapsed(sec)
          }
          if (ts - lastSaveRef.current > SAVE_INTERVAL_MS) flushSave()
        }
        draw()
      }
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
  }, [screen, draw, flushSave])

  useEffect(() => {
    if (screen !== 'start' && screen !== 'error') draw()
  }, [screen, draw])

  // 状态切到暂停/结束时立即落盘存档
  useEffect(() => {
    if (screen === 'paused' || screen === 'over') flushSave()
  }, [screen, flushSave])

  // pagehide：暂停并冲刷埋点
  useEffect(() => {
    const flush = () => {
      flushSave()
      const engine = engineRef.current
      if (engine && engine.state === ST.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(ST.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== ST.STATE.PLAYING) return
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

  // ---------- 键盘：空格/Enter 落下，Esc 暂停，R 重开 ----------
  useEffect(() => {
    const isButtonTarget = (target) => {
      const tag = target?.tagName
      return tag === 'BUTTON' || tag === 'A' || tag === 'INPUT'
    }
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
      if (s !== 'playing') return
      if (isButtonTarget(e.target)) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        handleDrop()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = ST.DIFFICULTIES[difficulty]

  return (
    <div className="st-wrap">
      <header className="st-header">
        <Link to="/" className="st-back">← 返回首页</Link>
        <h1>层叠塔 · Stack Tower</h1>
      </header>

      {screen === 'start' && (
        <div className="st-start">
          <h2>看准时机 · 点击落下 · 越叠越高</h2>
          <p className="st-rule">
            方块在塔顶左右匀速摆动，点击画面或按空格让它落下。与下方方块重叠的部分会保留，
            悬空的部分被裁切，新方块宽度随之变窄；完全错开则塔倒对局结束。
            对齐越准分数越高，完美对齐额外加分并累计连击，层数越高摆动越快。
          </p>

          {hasSave && (
            <div className="st-save-card">
              <span>
                发现未完成对局（{ST.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.score} 分 · {hasSave.placed} 层）
              </span>
              <span className="st-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="st-option-group">
            <label>难度</label>
            <div className="st-option-btns">
              {Object.entries(ST.DIFFICULTIES).map(([key, item]) => (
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
            <p className="st-diff-hint">
              {difficulty === 'easy' && '摆动较慢 · 每层加速幅度小，适合熟悉手感'}
              {difficulty === 'normal' && '标准摆动速度与加速节奏'}
              {difficulty === 'hard' && '摆动更快 · 每层加速明显，考验极限精度'}
            </p>
          </div>

          <div className="st-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(ST.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="st-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · ${rec.height} 层${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="st-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="st-hint">
            <p>操作：点击画面 / 空格落下 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 最高 {stats.maxHeight} 层 · 完美 {stats.perfects} 次</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="st-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="st-primary st-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="st-hud">
            <div className="st-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="st-hud-item">
              <span className="label">层数</span>
              <span className="value">{hud.placed}</span>
            </div>
            <div className="st-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="st-hud-item">
              <span className="label">完美</span>
              <span className={`value ${hud.perfects > 0 ? 'st-perfect-hot' : ''}`}>{hud.perfects}</span>
            </div>
            <div className="st-hud-item">
              <span className="label">用时</span>
              <span className="value">{fmtElapsed(elapsed)}</span>
            </div>
            <div className="st-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div
            className="st-board-wrap"
            onPointerDown={handlePointerDown}
          >
            <canvas
              ref={canvasRef}
              className="st-canvas"
              role="img"
              aria-label={`层叠塔：${conf.label}难度，当前 ${hud.placed} 层，得分 ${hud.score}，完美 ${hud.perfects} 次`}
            />
          </div>

          <p className={`st-note ${screen === 'playing' ? 'st-note-live' : ''}`} role="status">
            {note || '点击画面或按空格，让方块落下'}
          </p>

          <div className="st-actions">
            {screen === 'playing' && <button type="button" onClick={handleDrop}>落下 (空格)</button>}
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="st-overlay">
          <div className="st-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="st-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="st-overlay">
          <div className="st-overlay-card">
            <h3>本局结束</h3>
            <p>得分 <strong>{overInfo.score}</strong> · 堆到 {overInfo.placed} 层</p>
            <p>完美对齐 {overInfo.perfects} 次 · 最高连击 ×{overInfo.maxCombo} · 用时 {fmtElapsed(overInfo.elapsed)}</p>
            {overInfo.isRecord && <p className="st-new-record">新纪录！</p>}
            {quote.text && (
              <p className="st-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="st-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `当前 ${hud.placed} 层，得分 ${hud.score}，完美 ${hud.perfects} 次` : ''}
        {screen === 'over' && overInfo ? `游戏结束，得分 ${overInfo.score}，堆到 ${overInfo.placed} 层` : ''}
      </div>
    </div>
  )
}
