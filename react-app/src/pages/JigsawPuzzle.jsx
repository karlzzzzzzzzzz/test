import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import JigsawPuzzleEngine, { JP, validateJigsawSave } from '../game/JigsawPuzzleEngine'
import './JigsawPuzzle.css'

const SAVE_INTERVAL_MS = 4000
const STAT_DEBOUNCE_MS = 1000
const IMG_SIZE = 360
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, moves: 0, solved: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }
const THEME_LABELS = { sunset: '日落', forest: '森林', ocean: '海洋' }

const FALLBACK_QUOTES = [
  '碎片各归其位，画面自然完整。',
  '先找角落，再拼边缘，最后填中心。',
  '慢一点，每一步都算数。',
  '看上去混乱的，其实只差一次交换。',
  '还原的不是图，是耐心。',
]

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

// ---------- 程序化生成目标图（无外部依赖、离线可用） ----------
function drawTheme(ctx, theme) {
  const W = IMG_SIZE
  const H = IMG_SIZE
  ctx.clearRect(0, 0, W, H)
  if (theme === 'sunset') {
    const sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, '#2b1055')
    sky.addColorStop(0.45, '#e85d75')
    sky.addColorStop(1, '#ffb86c')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#fff3b0'
    ctx.beginPath(); ctx.arc(W * 0.5, H * 0.4, 52, 0, Math.PI * 2); ctx.fill()
    const sea = ctx.createLinearGradient(0, H * 0.55, 0, H)
    sea.addColorStop(0, '#7b2d8b')
    sea.addColorStop(1, '#1a1a40')
    ctx.fillStyle = sea
    ctx.fillRect(0, H * 0.55, W, H * 0.45)
    ctx.fillStyle = 'rgba(255,243,176,0.5)'
    for (let i = 0; i < 6; i += 1) ctx.fillRect(W * 0.35, H * 0.58 + i * 14, W * 0.3, 3)
  } else if (theme === 'forest') {
    const sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, '#a8e6cf')
    sky.addColorStop(1, '#dcedc1')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#fff3b0'
    ctx.beginPath(); ctx.arc(W * 0.78, H * 0.2, 34, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#6ab04c'
    ctx.fillRect(0, H * 0.7, W, H * 0.3)
    const trees = [[0.15, 0.72, 70], [0.4, 0.66, 95], [0.68, 0.74, 60], [0.86, 0.68, 82]]
    for (const [cx, by, h] of trees) {
      ctx.fillStyle = '#5d4037'
      ctx.fillRect(W * cx - 4, H * by, 8, h * 0.35)
      ctx.fillStyle = '#2e7d32'
      ctx.beginPath()
      ctx.moveTo(W * cx, H * by - h)
      ctx.lineTo(W * cx - h * 0.4, H * by)
      ctx.lineTo(W * cx + h * 0.4, H * by)
      ctx.closePath(); ctx.fill()
    }
  } else {
    const sea = ctx.createLinearGradient(0, 0, 0, H)
    sea.addColorStop(0, '#0f4c75')
    sea.addColorStop(1, '#3282b8')
    ctx.fillStyle = sea
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#bbe1fa'
    ctx.beginPath(); ctx.arc(W * 0.5, H * 0.22, 38, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'
    ctx.lineWidth = 3
    for (let i = 0; i < 5; i += 1) {
      ctx.beginPath()
      const y = H * 0.5 + i * 30
      ctx.moveTo(30, y)
      for (let x = 30; x <= W - 30; x += 30) ctx.quadraticCurveTo(x + 15, y - 8, x + 30, y)
      ctx.stroke()
    }
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.moveTo(W * 0.72, H * 0.46)
    ctx.lineTo(W * 0.72, H * 0.66)
    ctx.lineTo(W * 0.9, H * 0.66)
    ctx.closePath(); ctx.fill()
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.15)'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, W - 2, H - 2)
}

function buildImageDataUrl(theme) {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = IMG_SIZE
    canvas.height = IMG_SIZE
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    drawTheme(ctx, theme)
    return canvas.toDataURL('image/png')
  } catch {
    return ''
  }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(JP.SAVE_KEY)
    if (!raw) return null
    if (raw.length > JP.SAVE_MAX_CHARS) { localStorage.removeItem(JP.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateJigsawSave(data)) { localStorage.removeItem(JP.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > JP.SAVE_TTL_MS) { localStorage.removeItem(JP.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(JP.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(JP.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        moves: Math.max(0, Math.floor(Number(rec.moves) || 0)),
        time: Math.max(0, Math.floor(Number(rec.time) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
        theme: typeof rec.theme === 'string' ? rec.theme : 'sunset',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(JP.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      moves: num(data.moves),
      solved: num(data.solved),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(JP.SAVE_KEY) } catch { /* ignore */ }
}

/**
 * 拼图页面壳：引擎快照写入 ref，单 rAF 推进用时；
 * 点选两块交换 / 拖拽一块到另一块；方向键漫游焦点 + Enter/Space 选中。
 * 状态：start | playing | paused | over | error
 */
export default function JigsawPuzzle() {
  const [screen, setScreen] = useState('start')
  const [snap, setSnap] = useState({ state: 'idle', difficulty: 'normal', size: 4, pieces: [], moves: 0, elapsed: 0, selected: -1 })
  const [theme, setTheme] = useState('sunset')
  const [difficulty, setDifficulty] = useState('normal')
  const [hasSave, setHasSave] = useState(() => loadSaved())
  const [best, setBest] = useState(loadBest)
  const [stats, setStats] = useState(loadStats)
  const [overInfo, setOverInfo] = useState(null)
  const [pausedAuto, setPausedAuto] = useState(false)
  const [note, setNote] = useState('')
  const [quote, setQuote] = useState({ text: '', from: '' })
  const [showPreview, setShowPreview] = useState(false)
  const [focusedIdx, setFocusedIdx] = useState(0)
  const imgUrl = useMemo(() => buildImageDataUrl(theme), [theme])

  const engineRef = useRef(null)
  const stateRef = useRef('start')
  const rafRef = useRef(0)
  const lastTsRef = useRef(0)
  const lastSaveRef = useRef(0)
  const pointerRef = useRef(null)
  const statTimerRef = useRef(null)
  const statDirtyRef = useRef(false)
  const sessionSettledRef = useRef(false)
  const autoPauseRef = useRef(false)
  const pausedByVisibilityRef = useRef(false)
  const statsRef = useRef(stats)
  const bestRef = useRef(best)
  const themeRef = useRef(theme)

  useEffect(() => { statsRef.current = stats }, [stats])
  useEffect(() => { bestRef.current = best }, [best])
  useEffect(() => { themeRef.current = theme }, [theme])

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
    try { localStorage.setItem(JP.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== JP.STATE.PLAYING && st !== JP.STATE.PAUSED) return
    if (engine.moves <= 0) return
    try {
      const snapShot = Object.assign({}, engine.getSnapshot(), { theme: themeRef.current })
      const str = JSON.stringify(snapShot)
      if (str.length <= JP.SAVE_MAX_CHARS) localStorage.setItem(JP.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 结算 ----------
  const settleGame = useCallback((info, diff, usedTheme) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, moves: info.moves, time: durSec, date: today(), theme: usedTheme },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(JP.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }
    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      moves: prevStats.moves + info.moves,
      solved: prevStats.solved + 1,
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= JP.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'jigsaw-puzzle',
            win: true,
            level: `${JP.DIFFICULTIES[diff].label} · ${info.moves} 步 · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new JigsawPuzzleEngine({
    difficulty: diff,
    onState: (s) => {
      if (s.state !== stateRef.current) {
        stateRef.current = s.state
        setScreen(s.state)
      }
      setSnap((prev) => {
        const same = prev.state === s.state
          && prev.size === s.size
          && prev.moves === s.moves
          && Math.ceil(prev.elapsed) === Math.ceil(s.elapsed)
          && prev.selected === s.selected
          && prev.pieces.join(',') === s.pieces.join(',')
        return same ? prev : s
      })
    },
    onGameOver: (info) => settleGame(info, diff, themeRef.current),
    onPause: () => setPausedAuto(autoPauseRef.current),
  }), [settleGame])

  const startGame = useCallback((diff = difficulty, usedTheme = theme) => {
    engineRef.current?.dispose()
    const engine = createEngine(diff)
    engineRef.current = engine
    autoPauseRef.current = false
    pointerRef.current = null
    setPausedAuto(false)
    setOverInfo(null)
    setNote('')
    setQuote({ text: '', from: '' })
    setHasSave(null)
    setShowPreview(false)
    setFocusedIdx(0)
    sessionSettledRef.current = false
    setTheme(usedTheme)
    themeRef.current = usedTheme
    setDifficulty(diff)
    clearSave()
    engine.start()
    lastSaveRef.current = performance.now()
    const nextStats = { ...statsRef.current, plays: statsRef.current.plays + 1, updatedAt: Date.now() }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()
  }, [createEngine, difficulty, theme, queueStats])

  const resumeGame = useCallback(() => {
    const save = loadSaved()
    if (!save) { setHasSave(null); return }
    engineRef.current?.dispose()
    const engine = createEngine(save.difficulty)
    engineRef.current = engine
    autoPauseRef.current = false
    pointerRef.current = null
    setPausedAuto(false)
    setOverInfo(null)
    setNote('')
    setShowPreview(false)
    sessionSettledRef.current = false
    const usedTheme = typeof save.theme === 'string' && JP.THEMES.includes(save.theme) ? save.theme : 'sunset'
    setTheme(usedTheme)
    themeRef.current = usedTheme
    setDifficulty(save.difficulty)
    if (!engine.restore(save)) {
      setHasSave(null)
      startGame(save.difficulty, usedTheme)
      return
    }
    lastSaveRef.current = performance.now()
  }, [createEngine, startGame])

  const handleRestart = () => {
    clearSave()
    startGame(difficulty, theme)
  }

  const handleBack = () => {
    clearSave()
    flushStats()
    engineRef.current?.dispose()
    engineRef.current = null
    pointerRef.current = null
    setOverInfo(null)
    setNote('')
    setShowPreview(false)
    setHasSave(null)
    changeScreen('start')
  }

  const handlePause = () => {
    autoPauseRef.current = false
    pointerRef.current = null
    flushSave()
    engineRef.current?.pause()
  }

  const handleResume = () => {
    autoPauseRef.current = false
    setPausedAuto(false)
    setNote('')
    engineRef.current?.resume()
  }

  // ---------- 指针：点选 + 拖拽 ----------
  const cellIndexFromPoint = useCallback((x, y) => {
    const el = document.elementFromPoint(x, y)
    if (!el) return -1
    const cell = typeof el.closest === 'function' ? el.closest('[data-idx]') : null
    if (!cell) return -1
    const v = Number(cell.getAttribute('data-idx'))
    return Number.isInteger(v) ? v : -1
  }, [])

  const handleBoardPointerDown = useCallback((e) => {
    if (stateRef.current !== 'playing') return
    const idx = cellIndexFromPoint(e.clientX, e.clientY)
    if (idx === -1) return
    pointerRef.current = { idx, x: e.clientX, y: e.clientY }
  }, [cellIndexFromPoint])

  const handleWindowPointerUp = useCallback((e) => {
    const start = pointerRef.current
    pointerRef.current = null
    if (!start || stateRef.current !== 'playing') return
    const engine = engineRef.current
    if (!engine) return
    const to = cellIndexFromPoint(e.clientX, e.clientY)
    if (to === -1) return
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y)
    if (to === start.idx && moved < 8) engine.select(to)
    else if (to !== start.idx) engine.swap(start.idx, to)
  }, [cellIndexFromPoint])

  // ---------- 键盘：方向键漫游 + Enter/Space 选中 ----------
  const handleBoardKeyDown = useCallback((e) => {
    if (stateRef.current !== 'playing') return
    const size = snap.size
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Enter'].includes(e.key)) {
      e.preventDefault()
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      let row = Math.floor(focusedIdx / size)
      let col = focusedIdx % size
      if (e.key === 'ArrowLeft') col = Math.max(0, col - 1)
      else if (e.key === 'ArrowRight') col = Math.min(size - 1, col + 1)
      else if (e.key === 'ArrowUp') row = Math.max(0, row - 1)
      else row = Math.min(size - 1, row + 1)
      setFocusedIdx(row * size + col)
      return
    }
    if (e.key === ' ' || e.key === 'Enter') {
      engineRef.current?.select(focusedIdx)
    }
  }, [focusedIdx, snap.size])

  // 单 rAF：playing 时推进用时与周期存档
  useEffect(() => {
    if (screen !== 'playing') return
    lastTsRef.current = 0
    const loop = (ts) => {
      if (!lastTsRef.current) lastTsRef.current = ts
      const dt = Math.min(ts - lastTsRef.current, 100)
      lastTsRef.current = ts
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

  // pagehide：保存 + 冲刷埋点
  useEffect(() => {
    const flush = () => {
      flushSave()
      const engine = engineRef.current
      if (engine && engine.state === JP.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(JP.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
        statDirtyRef.current = false
      }
    }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [flushSave])

  // 双路自动暂停
  useEffect(() => {
    const autoPause = () => {
      const engine = engineRef.current
      if (!engine || engine.state !== JP.STATE.PLAYING) return
      autoPauseRef.current = true
      pointerRef.current = null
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

  // 全局键盘：Esc 暂停、R 重开
  useEffect(() => {
    const onKeyDown = (e) => {
      const s = stateRef.current
      if (s !== 'playing' && s !== 'paused') return
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.key === 'Escape') {
        e.preventDefault()
        if (s === 'playing') handlePause()
        else handleResume()
        return
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault()
        handleRestart()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  // window 级 pointerup / pointercancel，保证拖出棋盘仍能结算
  useEffect(() => {
    window.addEventListener('pointerup', handleWindowPointerUp)
    window.addEventListener('pointercancel', handleWindowPointerUp)
    return () => {
      window.removeEventListener('pointerup', handleWindowPointerUp)
      window.removeEventListener('pointercancel', handleWindowPointerUp)
    }
  }, [handleWindowPointerUp])

  const conf = JP.DIFFICULTIES[difficulty]
  const size = snap.size || conf.size
  const boardActive = screen === 'playing'
  const liveNote = snap.selected !== -1 ? `已选中第 ${snap.selected + 1} 块，再点一块交换` : '点选两块或拖拽交换，还原原图'

  const cells = useMemo(() => snap.pieces.map((pieceId, idx) => {
    const row = Math.floor(idx / size)
    const col = idx % size
    const bgPos = size > 1
      ? `${(col / (size - 1)) * 100}% ${(row / (size - 1)) * 100}%`
      : '0% 0%'
    return { idx, pieceId, row, col, bgPos }
  }), [snap.pieces, size])

  return (
    <div className="jp-wrap">
      <header className="jp-header">
        <Link to="/" className="jp-back">← 返回首页</Link>
        <h1>拼图 · Jigsaw Puzzle</h1>
      </header>

      {screen === 'start' && (
        <div className="jp-start">
          <h2>拖动 · 点选 · 还原原图</h2>
          <p className="jp-rule">
            图片被切成碎片并打乱，点选两块交换，或拖拽一块到另一块上交换。把所有碎片还原到正确位置即过关；
            步数越少、用时越短，得分越高。
          </p>

          {hasSave && (
            <div className="jp-save-card">
              <span>
                发现未完成对局（{JP.DIFFICULTIES[hasSave.difficulty]?.label} · {THEME_LABELS[hasSave.theme] || '日落'} · {hasSave.moves} 步）
              </span>
              <span className="jp-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="jp-option-group">
            <label>图片</label>
            <div className="jp-theme-row">
              {JP.THEMES.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`jp-theme-btn ${theme === t ? 'active' : ''}`}
                  onClick={() => setTheme(t)}
                >
                  <span className="jp-theme-thumb" style={{ backgroundImage: `url(${buildImageDataUrl(t)})` }} />
                  <span>{THEME_LABELS[t]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="jp-option-group">
            <label>难度</label>
            <div className="jp-option-btns">
              {Object.entries(JP.DIFFICULTIES).map(([key, item]) => (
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
            <p className="jp-diff-hint">{conf.size}×{conf.size} 碎片</p>
          </div>

          <div className="jp-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(JP.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="jp-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · ${rec.moves} 步 · ${fmtClock(rec.time)}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="jp-primary" onClick={() => startGame(difficulty, theme)}>
            开始游戏
          </button>

          <div className="jp-hint">
            <p>操作：拖拽或点选交换 · ← → ↑ ↓ 移动焦点 · Enter/Space 选中 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 还原 {stats.solved} 次 · 累计 {stats.moves} 步</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="jp-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，无法生成拼图图片。请更换浏览器后重试。</p>
          <Link to="/" className="jp-primary jp-link">返回首页</Link>
        </div>
      )}

      {(screen === 'playing' || screen === 'paused' || screen === 'over') && (
        <>
          <div className="jp-hud">
            <div className="jp-hud-item"><span className="label">难度</span><span className="value">{conf.label}</span></div>
            <div className="jp-hud-item"><span className="label">步数</span><span className="value">{snap.moves}</span></div>
            <div className="jp-hud-item"><span className="label">用时</span><span className="value">{fmtClock(snap.elapsed)}</span></div>
            <div className="jp-hud-item"><span className="label">最佳</span><span className="value">{best[difficulty]?.score ?? 0}</span></div>
            <div className="jp-hud-item"><span className="label">主题</span><span className="value">{THEME_LABELS[theme]}</span></div>
            <div className="jp-hud-item"><span className="label">碎片</span><span className="value">{size}×{size}</span></div>
          </div>

          <div className="jp-controls">
            <button type="button" onClick={() => setShowPreview((v) => !v)}>
              {showPreview ? '隐藏原图' : '预览原图'}
            </button>
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重新打乱 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>

          <div
            className="jp-board-wrap"
            style={{ pointerEvents: boardActive ? 'auto' : 'none' }}
            aria-hidden={!boardActive}
            onPointerDown={handleBoardPointerDown}
          >
            <div
              className="jp-board"
              role="grid"
              aria-label={`${size} 行 ${size} 列拼图，点选两块或拖拽交换还原原图，当前步数 ${snap.moves}，用时 ${fmtClock(snap.elapsed)}`}
              tabIndex={-1}
              onKeyDown={handleBoardKeyDown}
              style={{ gridTemplateColumns: `repeat(${size}, 1fr)`, gridTemplateRows: `repeat(${size}, 1fr)` }}
            >
              {cells.map(({ idx, pieceId, row, col, bgPos }) => (
                <button
                  key={idx}
                  type="button"
                  data-idx={idx}
                  role="gridcell"
                  aria-rowindex={row + 1}
                  aria-colindex={col + 1}
                  aria-selected={snap.selected === idx}
                  aria-label={`第 ${row + 1} 行第 ${col + 1} 列，当前为碎片 ${pieceId + 1}${snap.selected === idx ? '，已选中' : ''}`}
                  tabIndex={focusedIdx === idx ? 0 : -1}
                  className={`jp-cell ${snap.selected === idx ? 'selected' : ''}`}
                  style={{
                    backgroundImage: imgUrl ? `url(${imgUrl})` : undefined,
                    backgroundSize: `${size * 100}% ${size * 100}%`,
                    backgroundPosition: bgPos,
                  }}
                >
                  <span className="jp-cell-num">{pieceId + 1}</span>
                </button>
              ))}
              {showPreview && imgUrl && (
                <img className="jp-preview" src={imgUrl} alt="原图预览" draggable={false} />
              )}
            </div>
          </div>

          <p className="jp-note" role="status">{note || liveNote}</p>
        </>
      )}

      {screen === 'paused' && (
        <div className="jp-overlay">
          <div className="jp-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="jp-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="jp-overlay">
          <div className="jp-overlay-card">
            <h3>还原完成</h3>
            <p>得分 <strong>{overInfo.score}</strong></p>
            <p>{overInfo.moves} 步 · 用时 {fmtClock(overInfo.elapsed)} · {JP.DIFFICULTIES[overInfo.difficulty]?.label}</p>
            {overInfo.isRecord && <p className="jp-new-record">新纪录！</p>}
            {quote.text && (
              <p className="jp-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="jp-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `步数 ${snap.moves}，用时 ${fmtClock(snap.elapsed)}，${snap.selected !== -1 ? '已选中一块' : '未选中'}` : ''}
        {screen === 'over' && overInfo ? `还原完成，得分 ${overInfo.score}，步数 ${overInfo.moves}` : ''}
      </div>
    </div>
  )
}
