import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import SkateEngine, { SK8, validateSkateSave } from '../game/SkateEngine'
import './Skateboard.css'

const SAVE_INTERVAL_MS = 2000
const STAT_DEBOUNCE_MS = 1000
const W = SK8.W
const H = SK8.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, distance: 0, tricks: 0, coins: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '蓄力越久，跳得越高，但别错过起跳点。',
  '空中多转半圈，落地就是摔倒。',
  '看远一点，沟壑不会自己变窄。',
  '连击是稳出来的，不是赌出来的。',
  '摔了就再来一次，滑板本来就是这样学的。',
]

const DIFF_HINTS = {
  easy: '45 秒 · 3 条命 · 沟壑较窄 · 速度平缓',
  normal: '55 秒 · 3 条命 · 标准间距 · 中速提速',
  hard: '65 秒 · 2 条命 · 沟壑更宽 · 快速提速',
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
    const raw = localStorage.getItem(SK8.SAVE_KEY)
    if (!raw) return null
    if (raw.length > SK8.SAVE_MAX_CHARS) { localStorage.removeItem(SK8.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateSkateSave(data)) { localStorage.removeItem(SK8.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > SK8.SAVE_TTL_MS) { localStorage.removeItem(SK8.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(SK8.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(SK8.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        distance: Math.max(0, Math.floor(Number(rec.distance) || 0)),
        tricks: Math.max(0, Math.floor(Number(rec.tricks) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(SK8.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      distance: num(data.distance),
      tricks: num(data.tricks),
      coins: num(data.coins),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(SK8.SAVE_KEY) } catch { /* ignore */ }
}

/**
 * 滑板页面壳：引擎快照写入 ref，单 rAF 驱动物理推进与重绘；
 * 指针横向走位、空格/按钮蓄力起跳、↑ 翻板，Esc 暂停，R 重开。
 * 状态：start | playing | paused | over | error
 */
export default function Skateboard() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({
    score: 0,
    lives: SK8.DIFFICULTIES.normal.lives,
    combo: 0,
    distance: 0,
    timeLeft: SK8.DIFFICULTIES.normal.timeLimit,
    charge: 0,
  })
  const [difficulty, setDifficulty] = useState('normal')
  const [hasSave, setHasSave] = useState(() => loadSaved())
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
  const keysRef = useRef({ left: false, right: false })
  const chargingRef = useRef(false)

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
    try { localStorage.setItem(SK8.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== SK8.STATE.PLAYING && st !== SK8.STATE.PAUSED) return
    if (engine.distance <= 0) return
    try {
      const str = JSON.stringify(engine.getSnapshot())
      if (str.length <= SK8.SAVE_MAX_CHARS) localStorage.setItem(SK8.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const eng = engineRef.current
    const t = performance.now() / 1000

    const sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, '#0f172a')
    sky.addColorStop(0.62, '#1e293b')
    sky.addColorStop(1, '#334155')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)

    // 远景速度线，保证静止状态也有持续变化
    const drift = eng ? (eng.distance * 0.35) % 90 : (t * 40) % 90
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)'
    ctx.lineWidth = 2
    for (let i = 0; i < 6; i += 1) {
      const y = 40 + i * 26
      const off = (drift + i * 33) % 90
      ctx.beginPath()
      ctx.moveTo(W - off, y)
      ctx.lineTo(W - off - 46, y)
      ctx.stroke()
    }

    // 地面
    ctx.fillStyle = '#475569'
    ctx.fillRect(0, SK8.GROUND_Y, W, H - SK8.GROUND_Y)
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.5)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, SK8.GROUND_Y)
    ctx.lineTo(W, SK8.GROUND_Y)
    ctx.stroke()

    // 地面纹理随滚动左移
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)'
    ctx.lineWidth = 1.5
    const tile = eng ? (eng.distance % 40) : (t * 60) % 40
    for (let x = -tile; x < W; x += 40) {
      ctx.beginPath()
      ctx.moveTo(x, SK8.GROUND_Y + 6)
      ctx.lineTo(x - 10, H)
      ctx.stroke()
    }

    if (!eng) return

    for (const it of eng.items) {
      if (it.kind === SK8.ITEM.GAP) {
        ctx.fillStyle = '#020617'
        ctx.fillRect(it.x, SK8.GROUND_Y, it.w, H - SK8.GROUND_Y)
        ctx.strokeStyle = '#f97316'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(it.x, SK8.GROUND_Y)
        ctx.lineTo(it.x + it.w, SK8.GROUND_Y)
        ctx.stroke()
      } else if (it.kind === SK8.ITEM.HURDLE) {
        ctx.fillStyle = '#b45309'
        ctx.fillRect(it.x, it.y, it.w, it.h)
        ctx.fillStyle = '#fbbf24'
        ctx.fillRect(it.x, it.y + 4, it.w, 5)
        ctx.fillRect(it.x, it.y + it.h - 9, it.w, 5)
      } else {
        ctx.fillStyle = '#fbbf24'
        ctx.beginPath()
        ctx.arc(it.x + it.w / 2, it.y + it.h / 2, it.w / 2, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
        ctx.beginPath()
        ctx.arc(it.x + it.w / 2 - 2, it.y + it.h / 2 - 2, it.w / 6, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    const px = eng.playerX
    const py = eng.playerY
    const blink = eng.invuln > 0 && Math.sin(t * 22) > 0

    ctx.save()
    ctx.globalAlpha = blink ? 0.45 : 1
    ctx.translate(px, py - 4)
    ctx.rotate((eng.spinAngle * Math.PI) / 180)
    // 滑板主色 #f43f5e，供交互冒烟按颜色质心跟踪
    ctx.fillStyle = '#f43f5e'
    ctx.beginPath()
    ctx.ellipse(0, 0, 17, 5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#0f172a'
    ctx.beginPath()
    ctx.arc(0, -3, 2.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    // 滑板者身体
    ctx.save()
    ctx.globalAlpha = blink ? 0.45 : 1
    ctx.fillStyle = '#e2e8f0'
    ctx.beginPath()
    ctx.arc(px, py - 20, 6, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(px, py - 15)
    ctx.lineTo(px, py - 6)
    ctx.stroke()
    ctx.restore()

    // 蓄力条
    if (eng.charging && eng.onGround) {
      const bw = 46
      ctx.fillStyle = 'rgba(15, 23, 42, 0.7)'
      ctx.fillRect(px - bw / 2, py - 46, bw, 7)
      ctx.fillStyle = '#22d3ee'
      ctx.fillRect(px - bw / 2, py - 46, bw * eng.charge, 7)
    }

    // 空中旋转角度指示
    if (!eng.onGround && eng.spinAngle > 0) {
      ctx.fillStyle = '#f8fafc'
      ctx.font = '12px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(`${eng.spinAngle}°`, px, py - 44)
      ctx.textAlign = 'start'
    }
  }, [])

  // ---------- 结算 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, distance: Math.round(info.distance), tricks: info.tricks, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(SK8.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      distance: prevStats.distance + Math.round(info.distance),
      tricks: prevStats.tricks + info.tricks,
      coins: prevStats.coins + info.coins,
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= SK8.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'skateboard',
            win: info.reason === 'timeup',
            level: `${SK8.DIFFICULTIES[diff].label} · ${info.score} 分 · 距离 ${Math.round(info.distance)}`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new SkateEngine({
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
          combo: snap.combo,
          distance: Math.round(snap.distance),
          timeLeft: Math.ceil(snap.timeLeft),
          charge: Math.round(snap.charge * 10) / 10,
        }
        return prev.score === next.score && prev.lives === next.lives
          && prev.combo === next.combo && prev.distance === next.distance
          && prev.timeLeft === next.timeLeft && prev.charge === next.charge ? prev : next
      })
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'jump') setNote('起跳 · 空中按 ↑ 翻板，落地要在整圈角度')
        else if (evt.type === 'trick') setNote(`特技成功 · ${evt.flips} 圈 · 连击 ${evt.combo} · +${evt.points} 分`)
        else if (evt.type === 'bail') setNote(`落地角度不对 · 摔倒 · 剩余生命 ${evt.lives}`)
        else if (evt.type === 'hit') setNote(`撞上路障 · 剩余生命 ${evt.lives}`)
        else if (evt.type === 'coin') setNote(`收集金币 · 共 ${evt.coins} 枚`)
      }
    },
    onGameOver: (info) => settleGame(info, diff),
    onPause: () => setPausedAuto(autoPauseRef.current),
  }), [settleGame])

  // ---------- 启动 / 继续 / 重开 / 返回 ----------
  const resetSession = () => {
    autoPauseRef.current = false
    setPausedAuto(false)
    setOverInfo(null)
    setNote('')
    setQuote({ text: '', from: '' })
    lastEventRef.current = null
    sessionSettledRef.current = false
    keysRef.current = { left: false, right: false }
    chargingRef.current = false
  }

  const startGame = useCallback((diff = difficulty) => {
    engineRef.current?.dispose()
    const engine = createEngine(diff)
    engineRef.current = engine
    resetSession()
    setDifficulty(diff)
    setHasSave(null)
    clearSave()
    engine.start()
    lastSaveRef.current = performance.now()
    const nextStats = { ...statsRef.current, plays: statsRef.current.plays + 1, updatedAt: Date.now() }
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
    resetSession()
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

  const handleSpin = useCallback(() => {
    engineRef.current?.spin()
  }, [])

  const handleChargeStart = useCallback(() => {
    const engine = engineRef.current
    if (!engine) return
    chargingRef.current = true
    engine.chargeStart()
  }, [])

  const handleChargeRelease = useCallback(() => {
    if (!chargingRef.current) return
    chargingRef.current = false
    engineRef.current?.chargeRelease()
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

  // 单 rAF：playing 时推进物理、键盘走位、周期存档并重绘
  useEffect(() => {
    if (screen !== 'playing') return
    let last = 0
    const loop = (ts) => {
      if (!last) last = ts
      const dt = Math.min(ts - last, 100)
      last = ts
      if (stateRef.current === 'playing') {
        const engine = engineRef.current
        const k = keysRef.current
        const dir = (k.right ? 1 : 0) - (k.left ? 1 : 0)
        if (engine) engine.setMove(dir)
        engine?.tick(dt)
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

  useEffect(() => {
    if (screen === 'paused' || screen === 'over') flushSave()
  }, [screen, flushSave])

  // pagehide：保存进度、暂停并冲刷埋点
  useEffect(() => {
    const flush = () => {
      flushSave()
      const engine = engineRef.current
      if (engine && engine.state === SK8.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(SK8.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== SK8.STATE.PLAYING) return
      autoPauseRef.current = true
      keysRef.current = { left: false, right: false }
      chargingRef.current = false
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

  // 指针：横向即时定位（window 级，拖出画布仍有效）
  const pointerToLogicalX = useCallback((e) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    if (!rect.width) return null
    return (e.clientX - rect.left) * (W / rect.width)
  }, [])

  useEffect(() => {
    const onMove = (e) => {
      if (stateRef.current !== 'playing') return
      const x = pointerToLogicalX(e)
      if (x !== null) engineRef.current?.setPlayerX(x)
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [pointerToLogicalX])

  const handlePointerDown = useCallback((e) => {
    e.preventDefault()
    const x = pointerToLogicalX(e)
    if (x !== null) engineRef.current?.setPlayerX(x)
  }, [pointerToLogicalX])

  // ---------- 键盘：← → 走位，空格蓄力/起跳，↑ 翻板，Esc 暂停，R 重开 ----------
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
      if (key === ' ' || key === 'Enter') {
        e.preventDefault()
        if (!e.repeat) handleChargeStart()
        return
      }
      if (key === 'ArrowUp' || key === 'w') {
        e.preventDefault()
        handleSpin()
        return
      }
      if (key === 'ArrowLeft' || key === 'a') {
        e.preventDefault()
        keysRef.current.left = true
      } else if (key === 'ArrowRight' || key === 'd') {
        e.preventDefault()
        keysRef.current.right = true
      }
    }
    const onKeyUp = (e) => {
      const key = keyOf(e)
      if (key === ' ' || key === 'Enter') {
        handleChargeRelease()
        return
      }
      if (key === 'ArrowLeft' || key === 'a') keysRef.current.left = false
      else if (key === 'ArrowRight' || key === 'd') keysRef.current.right = false
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = SK8.DIFFICULTIES[difficulty]
  const defaultNote = `剩余 ${fmtClock(hud.timeLeft)} · 按住空格蓄力，松开起跳`

  return (
    <div className="sk-wrap">
      <header className="sk-header">
        <Link to="/" className="sk-back">← 返回首页</Link>
        <h1>滑板 · Skateboard</h1>
      </header>

      {screen === 'start' && (
        <div className="sk-start">
          <h2>蓄力起跳 · 空中翻板</h2>
          <p className="sk-rule">
            滑道持续左移，横向走位躲开路障、用蓄力跳跨越沟壑（掉进去立即结束）。
            起跳后在空中按 ↑ 或点「翻板」累计旋转，落地角度必须是 360° 的整圈才算特技成功并加分，
            否则摔倒掉命；连续成功会累积连击倍率，限时内跑得越远分越高。
          </p>

          {hasSave && (
            <div className="sk-save-card">
              <span>
                发现未完成对局（{SK8.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.score} 分 · 剩余 {fmtClock(hasSave.timeLeft)}）
              </span>
              <span className="sk-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="sk-option-group">
            <label>难度</label>
            <div className="sk-option-btns">
              {Object.entries(SK8.DIFFICULTIES).map(([key, item]) => (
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
            <p className="sk-diff-hint">{DIFF_HINTS[difficulty]}</p>
          </div>

          <div className="sk-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(SK8.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="sk-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · ${rec.distance} m · ${rec.tricks} 次特技` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="sk-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="sk-hint">
            <p>操作：← → / A D 走位 · 按住空格蓄力、松开起跳 · ↑ 翻板 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 滑行 {stats.distance} m · 特技 {stats.tricks} 次</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="sk-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="sk-primary sk-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="sk-hud">
            <div className="sk-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="sk-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="sk-hud-item">
              <span className="label">生命</span>
              <span className="value">{hud.lives}/{conf.lives}</span>
            </div>
            <div className="sk-hud-item">
              <span className="label">连击</span>
              <span className="value">{hud.combo}</span>
            </div>
            <div className="sk-hud-item">
              <span className="label">距离</span>
              <span className="value">{hud.distance}m</span>
            </div>
            <div className="sk-hud-item">
              <span className="label">剩余</span>
              <span className="value">{fmtClock(hud.timeLeft)}</span>
            </div>
          </div>

          <div className="sk-board-wrap" onPointerDown={handlePointerDown}>
            <canvas
              ref={canvasRef}
              className="sk-canvas"
              role="img"
              aria-label={`滑板：${conf.label}难度，得分 ${hud.score}，生命 ${hud.lives}/${conf.lives}，连击 ${hud.combo}，距离 ${hud.distance} 米，剩余 ${fmtClock(hud.timeLeft)}`}
            />
          </div>

          <p className={`sk-note ${screen === 'playing' ? 'sk-note-live' : ''}`} role="status">
            {note || defaultNote}
          </p>

          <div className="sk-actions">
            {screen === 'playing' && (
              <button
                type="button"
                className="sk-charge"
                onPointerDown={(e) => { e.preventDefault(); handleChargeStart() }}
                onPointerUp={handleChargeRelease}
                onPointerLeave={handleChargeRelease}
                onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); handleChargeStart() } }}
                onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') handleChargeRelease() }}
              >
                蓄力 / 起跳 {hud.charge > 0 ? `${Math.round(hud.charge * 100)}%` : ''}
              </button>
            )}
            {screen === 'playing' && <button type="button" onClick={handleSpin}>翻板 (↑)</button>}
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="sk-overlay">
          <div className="sk-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="sk-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="sk-overlay">
          <div className="sk-overlay-card">
            <h3>{overInfo.reason === 'fall' ? '掉进沟壑' : overInfo.reason === 'wrecked' ? '体力耗尽' : '时间到'}</h3>
            <p>得分 <strong>{overInfo.score}</strong></p>
            <p>距离 {Math.round(overInfo.distance)} m · 特技 {overInfo.tricks} 次 · 翻板 {overInfo.flips} 圈</p>
            <p>金币 {overInfo.coins} 枚 · 最高连击 {overInfo.maxCombo} · 用时 {fmtClock(overInfo.elapsed)}</p>
            {overInfo.isRecord && <p className="sk-new-record">新纪录！</p>}
            {quote.text && (
              <p className="sk-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="sk-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}，生命 ${hud.lives}，连击 ${hud.combo}，距离 ${hud.distance} 米，剩余 ${fmtClock(hud.timeLeft)}` : ''}
        {screen === 'over' && overInfo ? `对局结束，得分 ${overInfo.score}，距离 ${Math.round(overInfo.distance)} 米` : ''}
      </div>
    </div>
  )
}
