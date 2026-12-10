import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import BasketballShotEngine, { BS, validateBasketballSave } from '../game/BasketballShotEngine'
import './BasketballShot.css'

const SAVE_INTERVAL_MS = 4000
const STAT_DEBOUNCE_MS = 1000
const DRAG_SCALE = 3
const W = BS.W
const H = BS.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, baskets: 0, shots: 0, maxStreak: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '手感是投出来的，不是想出来的。',
  '打铁不要紧，下一球还要敢出手。',
  '节奏稳一点，弧线自然就顺了。',
  '篮筐会动，心别跟着动。',
  '今天的每一次出手，都是明天的肌肉记忆。',
]

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec || 0))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(BS.SAVE_KEY)
    if (!raw) return null
    if (raw.length > BS.SAVE_MAX_CHARS) { localStorage.removeItem(BS.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateBasketballSave(data)) { localStorage.removeItem(BS.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > BS.SAVE_TTL_MS) { localStorage.removeItem(BS.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(BS.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(BS.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        baskets: Math.max(0, Math.floor(Number(rec.baskets) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(BS.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      baskets: num(data.baskets),
      shots: num(data.shots),
      maxStreak: num(data.maxStreak),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(BS.SAVE_KEY) } catch { /* ignore */ }
}

function drawBall(ctx, x, y) {
  const r = BS.BALL_R
  const g = ctx.createRadialGradient(x - 4, y - 4, 2, x, y, r)
  g.addColorStop(0, '#ffb066')
  g.addColorStop(0.6, '#e8742c')
  g.addColorStop(1, '#b34b12')
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = '#7a3208'
  ctx.lineWidth = 1
  ctx.stroke()
  // 球纹
  ctx.beginPath()
  ctx.moveTo(x - r, y)
  ctx.lineTo(x + r, y)
  ctx.moveTo(x, y - r)
  ctx.lineTo(x, y + r)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y, r * 0.55, -0.6, 0.6)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y, r * 0.55, Math.PI - 0.6, Math.PI + 0.6)
  ctx.stroke()
}

function drawHoop(ctx, hoopX) {
  const y = BS.HOOP_Y
  const r = BS.HOOP_R
  // 篮板
  ctx.fillStyle = 'rgba(240, 244, 250, 0.92)'
  ctx.fillRect(hoopX - 44, y - 74, 88, 54)
  ctx.strokeStyle = '#8a8f9c'
  ctx.lineWidth = 2
  ctx.strokeRect(hoopX - 44, y - 74, 88, 54)
  ctx.strokeStyle = '#d04848'
  ctx.lineWidth = 3
  ctx.strokeRect(hoopX - 18, y - 46, 36, 26)
  // 支架
  ctx.fillStyle = '#8a8f9c'
  ctx.fillRect(hoopX - 2, y - 20, 4, 22)
  // 网
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'
  ctx.lineWidth = 1
  for (let i = 0; i <= 4; i += 1) {
    const t = i / 4
    const topX = hoopX - r + t * r * 2
    const botX = hoopX - r * 0.55 + t * r * 1.1
    ctx.beginPath()
    ctx.moveTo(topX, y + 2)
    ctx.lineTo(botX, y + 26)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(hoopX - r * 0.55, y + 26)
  ctx.lineTo(hoopX + r * 0.55, y + 26)
  ctx.stroke()
  // 筐沿
  ctx.strokeStyle = '#e04b2a'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.ellipse(hoopX, y, r, 7, 0, 0, Math.PI * 2)
  ctx.stroke()
}

/**
 * 投篮页面壳：引擎快照写入 ref，单 rAF 循环驱动篮筐 / 球 / 命中判定并逐帧重绘；
 * 拖拽松手或键盘空格调用 shoot()，方向键调整角度力度。
 * 状态：start | playing | paused | over | error
 */
export default function BasketballShot() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({ score: 0, streak: 0, made: 0, shots: 0, remaining: BS.DIFFICULTIES.normal.limit })
  const [difficulty, setDifficulty] = useState('normal')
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
  const lastSaveRef = useRef(0)
  const statTimerRef = useRef(null)
  const statDirtyRef = useRef(false)
  const sessionSettledRef = useRef(false)
  const autoPauseRef = useRef(false)
  const pausedByVisibilityRef = useRef(false)
  const lastEventRef = useRef(null)
  const statsRef = useRef(stats)
  const bestRef = useRef(best)
  const dragRef = useRef({ active: false, x0: 0, y0: 0, x1: 0, y1: 0 })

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
    try { localStorage.setItem(BS.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== BS.STATE.PLAYING && st !== BS.STATE.PAUSED) return
    if (engine.score <= 0 && engine.shots === 0) return
    try {
      const snap = engine.getSnapshot()
      const str = JSON.stringify(snap)
      if (str.length <= BS.SAVE_MAX_CHARS) localStorage.setItem(BS.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎 + 拖拽 ref） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#20283f')
    bg.addColorStop(0.62, '#2c3856')
    bg.addColorStop(1, '#3c2f3f')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // 地板
    const floor = ctx.createLinearGradient(0, H - 110, 0, H)
    floor.addColorStop(0, '#8a5a2b')
    floor.addColorStop(1, '#5d3a1c')
    ctx.fillStyle = floor
    ctx.fillRect(0, H - 110, W, 110)
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.lineWidth = 1
    for (let i = 0; i < 5; i += 1) {
      ctx.beginPath()
      ctx.moveTo(0, H - 100 + i * 22)
      ctx.lineTo(W, H - 100 + i * 22)
      ctx.stroke()
    }

    const eng = engineRef.current
    if (!eng) return
    drawHoop(ctx, eng.hoopX)

    // 瞄准轨迹：拖拽中优先生效，否则显示键盘瞄准
    const ball = eng.ball
    let vx = 0
    let vy = 0
    let showAim = false
    if (dragRef.current.active) {
      vx = (dragRef.current.x0 - dragRef.current.x1) * DRAG_SCALE
      vy = (dragRef.current.y0 - dragRef.current.y1) * DRAG_SCALE
      showAim = Math.hypot(dragRef.current.x1 - dragRef.current.x0, dragRef.current.y1 - dragRef.current.y0) > 8
    } else if (!ball.active) {
      const rad = (eng.aim.angle * Math.PI) / 180
      vx = Math.cos(rad) * eng.aim.power
      vy = -Math.sin(rad) * eng.aim.power
      showAim = true
    }
    if (showAim) {
      let px = ball.active ? ball.x : BS.BALL_START_X
      let py = ball.active ? ball.y : BS.BALL_START_Y
      let pvx = vx
      let pvy = vy
      ctx.fillStyle = 'rgba(255,255,255,0.5)'
      for (let i = 0; i < 16; i += 1) {
        const step = 0.05
        py += pvy * step + 0.5 * BS.GRAVITY * step * step
        px += pvx * step
        pvy += BS.GRAVITY * step
        if (py > H || px < 0 || px > W) break
        ctx.beginPath()
        ctx.arc(px, py, i % 3 === 0 ? 2.6 : 1.8, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 拖拽指示线
    if (dragRef.current.active) {
      ctx.strokeStyle = 'rgba(255, 210, 120, 0.7)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(BS.BALL_START_X, BS.BALL_START_Y)
      ctx.lineTo(dragRef.current.x1, dragRef.current.y1)
      ctx.stroke()
    }

    drawBall(ctx, ball.x, ball.y)
  }, [])

  // ---------- 结算：最佳 / 埋点 / 番茄钟 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, baskets: info.made, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(BS.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      baskets: prevStats.baskets + info.made,
      shots: prevStats.shots + info.shots,
      maxStreak: Math.max(prevStats.maxStreak, info.maxStreak),
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= BS.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'basketball-shot',
            win: true,
            level: `${BS.DIFFICULTIES[diff].label} · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new BasketballShotEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      const sec = Math.ceil(snap.remaining)
      setHud((prev) => (
        prev.score === snap.score && prev.streak === snap.streak && prev.made === snap.made
          && prev.shots === snap.shots && prev.remaining === sec
          ? prev
          : { score: snap.score, streak: snap.streak, made: snap.made, shots: snap.shots, remaining: sec }
      ))
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'basket') {
          setNote(`命中 +${evt.points}！连中 ×${evt.streak}`)
        } else if (evt.type === 'miss') {
          setNote('没进，连中中断')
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
    dragRef.current = { active: false, x0: 0, y0: 0, x1: 0, y1: 0 }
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
    dragRef.current = { active: false, x0: 0, y0: 0, x1: 0, y1: 0 }
    if (!engine.restore(save)) {
      setHasSave(null)
      startGame(save.difficulty)
      return
    }
    setDifficulty(save.difficulty)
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

  const pointerToLogical = useCallback((e) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    return {
      x: (e.clientX - rect.left) * (W / rect.width),
      y: (e.clientY - rect.top) * (H / rect.height),
    }
  }, [])

  const handlePointerDown = useCallback((e) => {
    e.preventDefault()
    const engine = engineRef.current
    if (!engine || engine.state !== BS.STATE.PLAYING || engine.ball.active) return
    const p = pointerToLogical(e)
    if (!p) return
    dragRef.current = { active: true, x0: p.x, y0: p.y, x1: p.x, y1: p.y }
  }, [pointerToLogical])

  const handleShoot = useCallback(() => {
    const engine = engineRef.current
    if (!engine || engine.state !== BS.STATE.PLAYING) return
    const snap = { ...engine.aim }
    engine.shootAim()
    setNote(`出手：${Math.round(snap.angle)}° · ${Math.round(snap.power)}`)
  }, [])

  useEffect(() => {
    const onMove = (e) => {
      if (!dragRef.current.active) return
      const p = pointerToLogical(e)
      if (!p) return
      dragRef.current = { ...dragRef.current, x1: p.x, y1: p.y }
    }
    const onUp = () => {
      const drag = dragRef.current
      if (!drag.active) return
      dragRef.current = { ...drag, active: false }
      const dx = drag.x0 - drag.x1
      const dy = drag.y0 - drag.y1
      if (Math.hypot(dx, dy) < 16) return
      const engine = engineRef.current
      if (!engine || engine.state !== BS.STATE.PLAYING) return
      engine.shoot(dx * DRAG_SCALE, dy * DRAG_SCALE)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [pointerToLogical])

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

  // 单 rAF：playing 时推进引擎、周期存档并逐帧重绘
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
      if (engine && engine.state === BS.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(BS.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== BS.STATE.PLAYING) return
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

  // ---------- 键盘：方向键瞄准，空格发射，Esc 暂停，R 重开 ----------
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
      if (s !== 'playing' || isButtonTarget(e.target)) return
      const engine = engineRef.current
      if (!engine) return
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        engine.adjustAim(-2, 0)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        engine.adjustAim(2, 0)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        engine.adjustAim(0, 30)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        engine.adjustAim(0, -30)
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        handleShoot()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = BS.DIFFICULTIES[difficulty]
  const accuracy = hud.shots > 0 ? Math.round((hud.made / hud.shots) * 100) : 0

  return (
    <div className="bs-wrap">
      <header className="bs-header">
        <Link to="/" className="bs-back">← 返回首页</Link>
        <h1>投篮 · Basketball Shot</h1>
      </header>

      {screen === 'start' && (
        <div className="bs-start">
          <h2>拖拽瞄准 · 抛物线出手 · 命中篮筐</h2>
          <p className="bs-rule">
            从篮球位置向斜上方拖动，松手后篮球按抛物线飞出；也可以直接点击画布拖拽。
            球从上方穿过篮筐即得分，连中会叠加奖励（最高每球 5 分）。篮筐会左右移动，
            打铁或出界都会中断连中，倒计时结束结算。
          </p>

          {hasSave && (
            <div className="bs-save-card">
              <span>
                发现未完成对局（{BS.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.score} 分 · 剩 {fmtClock(hasSave.remaining)}）
              </span>
              <span className="bs-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="bs-option-group">
            <label>难度</label>
            <div className="bs-option-btns">
              {Object.entries(BS.DIFFICULTIES).map(([key, item]) => (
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
            <p className="bs-diff-hint">
              {difficulty === 'easy' && '限时 150s · 篮筐移动慢，适合熟悉手感'}
              {difficulty === 'normal' && '限时 120s · 标准篮筐移动速度'}
              {difficulty === 'hard' && '限时 90s · 篮筐移动快，考验预判'}
            </p>
          </div>

          <div className="bs-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(BS.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="bs-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · 命中 ${rec.baskets}${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="bs-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="bs-hint">
            <p>操作：画布拖拽瞄准松手出手 · 方向键调角度/力度 + 空格出手 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 命中 {stats.baskets} 球 · 最高连中 ×{stats.maxStreak}</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="bs-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="bs-primary bs-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="bs-hud">
            <div className="bs-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="bs-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="bs-hud-item">
              <span className="label">连中</span>
              <span className={`value ${hud.streak > 1 ? 'bs-streak-hot' : ''}`}>{hud.streak}</span>
            </div>
            <div className="bs-hud-item">
              <span className="label">剩余</span>
              <span className={`value ${hud.remaining <= 10 ? 'bs-time-hot' : ''}`}>{fmtClock(hud.remaining)}</span>
            </div>
            <div className="bs-hud-item">
              <span className="label">命中</span>
              <span className="value">{hud.made}/{hud.shots}</span>
            </div>
            <div className="bs-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div className="bs-board-wrap" onPointerDown={handlePointerDown}>
            <canvas
              ref={canvasRef}
              className="bs-canvas"
              role="img"
              aria-label={`投篮：${conf.label}难度，得分 ${hud.score}，连中 ${hud.streak}，剩余 ${fmtClock(hud.remaining)}`}
            />
          </div>

          <p className={`bs-note ${screen === 'playing' ? 'bs-note-live' : ''}`} role="status">
            {note || '拖拽篮球松手投篮，或用方向键调整后按空格'}
          </p>

          <div className="bs-actions">
            {screen === 'playing' && <button type="button" onClick={handleShoot}>出手 (空格)</button>}
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="bs-overlay">
          <div className="bs-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="bs-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="bs-overlay">
          <div className="bs-overlay-card">
            <h3>时间到</h3>
            <p>得分 <strong>{overInfo.score}</strong> · 命中 {overInfo.made}/{overInfo.shots}（{overInfo.shots > 0 ? Math.round((overInfo.made / overInfo.shots) * 100) : 0}%）</p>
            <p>最高连中 ×{overInfo.maxStreak} · 用时 {fmtClock(overInfo.elapsed)}</p>
            {overInfo.isRecord && <p className="bs-new-record">新纪录！</p>}
            {quote.text && (
              <p className="bs-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="bs-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}，连中 ${hud.streak}，剩余 ${fmtClock(hud.remaining)}，命中率 ${accuracy}%` : ''}
        {screen === 'over' && overInfo ? `游戏结束，得分 ${overInfo.score}，命中 ${overInfo.made} 球` : ''}
      </div>
    </div>
  )
}
