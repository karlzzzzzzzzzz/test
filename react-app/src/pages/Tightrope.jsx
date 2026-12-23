import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import TightropeEngine, { TROPE, validateTightropeSave } from '../game/TightropeEngine'
import './Tightrope.css'

const SAVE_INTERVAL_MS = 2000
const STAT_DEBOUNCE_MS = 1000
const W = TROPE.W
const H = TROPE.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, steps: 0, steadySteps: 0, falls: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '重心偏了就先压回来，别急着迈步。',
  '风一直在变，你的手也要一直在调。',
  '看前方，不要盯着脚下。',
  '稳定比速度更值钱。',
  '摔下去也没关系，钢丝还在那里。',
]

const DIFF_HINTS = {
  easy: '60 秒 · 40 步 · 风力较稳 · 压杆有力 · 3 次撤销',
  normal: '70 秒 · 55 步 · 标准风力 · 3 次撤销',
  hard: '80 秒 · 70 步 · 风力更大 · 压杆偏软 · 2 次撤销',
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
    const raw = localStorage.getItem(TROPE.SAVE_KEY)
    if (!raw) return null
    if (raw.length > TROPE.SAVE_MAX_CHARS) { localStorage.removeItem(TROPE.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateTightropeSave(data)) { localStorage.removeItem(TROPE.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > TROPE.SAVE_TTL_MS) { localStorage.removeItem(TROPE.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(TROPE.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(TROPE.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        steps: Math.max(0, Math.floor(Number(rec.steps) || 0)),
        steadySteps: Math.max(0, Math.floor(Number(rec.steadySteps) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(TROPE.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      steps: num(data.steps),
      steadySteps: num(data.steadySteps),
      falls: num(data.falls),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(TROPE.SAVE_KEY) } catch { /* ignore */ }
}

/**
 * 走钢丝页面壳：引擎快照写入 ref，单 rAF 推进重心物理与重绘；
 * 指针/键盘压杆，空格迈步（0.35s 节流），Z 撤销。
 * 状态：start | playing | paused | over | error
 */
export default function Tightrope() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({
    score: 0,
    steps: 0,
    balance: 0,
    undosLeft: TROPE.DIFFICULTIES.normal.undos,
    timeLeft: TROPE.DIFFICULTIES.normal.timeLimit,
    canStep: true,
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
    try { localStorage.setItem(TROPE.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== TROPE.STATE.PLAYING && st !== TROPE.STATE.PAUSED) return
    if (engine.steps <= 0) return
    try {
      const str = JSON.stringify(engine.getSnapshot())
      if (str.length <= TROPE.SAVE_MAX_CHARS) localStorage.setItem(TROPE.SAVE_KEY, str)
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
    sky.addColorStop(0, '#0b1220')
    sky.addColorStop(0.55, '#1e293b')
    sky.addColorStop(1, '#0f172a')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)

    // 星空缓慢闪烁，保证静止阶段也有持续变化
    for (let i = 0; i < 22; i += 1) {
      const sx = ((i * 97) % W)
      const sy = 18 + ((i * 53) % 96)
      const alpha = 0.25 + 0.35 * Math.abs(Math.sin(t * 0.8 + i))
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha})`
      ctx.fillRect(sx, sy, 2, 2)
    }

    // 远山
    ctx.fillStyle = '#16233a'
    ctx.beginPath()
    ctx.moveTo(0, 150)
    ctx.lineTo(90, 96)
    ctx.lineTo(180, 148)
    ctx.lineTo(280, 86)
    ctx.lineTo(390, 146)
    ctx.lineTo(W, 104)
    ctx.lineTo(W, H)
    ctx.lineTo(0, H)
    ctx.closePath()
    ctx.fill()

    // 钢丝与立柱
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.85)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, TROPE.WIRE_Y)
    ctx.lineTo(W, TROPE.WIRE_Y)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)'
    ctx.lineWidth = 3
    for (const px of [34, W - 34]) {
      ctx.beginPath()
      ctx.moveTo(px, TROPE.WIRE_Y)
      ctx.lineTo(px, H)
      ctx.stroke()
    }

    if (!eng) return

    const balance = eng.balance
    const cx = W / 2
    const cy = TROPE.WIRE_Y

    // 小人：身体随重心倾斜
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(balance * 0.35)
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(0, -26)
    ctx.stroke()
    ctx.fillStyle = '#e2e8f0'
    ctx.beginPath()
    ctx.arc(0, -32, 5, 0, Math.PI * 2)
    ctx.fill()
    // 双腿踩在钢丝上
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-7, 0)
    ctx.moveTo(0, 0)
    ctx.lineTo(7, 0)
    ctx.stroke()
    ctx.restore()

    // 平衡杆（反向倾斜，视觉上更稳）
    ctx.save()
    ctx.translate(cx, cy - 18)
    ctx.rotate(-balance * 0.55)
    ctx.strokeStyle = '#94a3b8'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(-38, 0)
    ctx.lineTo(38, 0)
    ctx.stroke()
    ctx.fillStyle = '#64748b'
    for (const ex of [-38, 38]) {
      ctx.beginPath()
      ctx.arc(ex, 0, 4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    // 重心刻度
    const meterY = 216
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)'
    ctx.fillRect(cx - 70, meterY, 140, 6)
    ctx.fillStyle = 'rgba(34, 197, 94, 0.55)'
    ctx.fillRect(cx - 24, meterY, 48, 6)
    ctx.fillStyle = '#e2e8f0'
    ctx.fillRect(cx - 70, meterY, 1, 6)
    ctx.fillRect(cx + 69, meterY, 1, 6)
    const bx = cx + Math.max(-1, Math.min(1, balance)) * 70
    ctx.fillStyle = Math.abs(balance) > 0.6 ? '#ef4444' : '#38bdf8'
    ctx.beginPath()
    ctx.arc(bx, meterY + 3, 5, 0, Math.PI * 2)
    ctx.fill()

    // 压杆指示（主色 #f59e0b，供交互冒烟按颜色质心跟踪）
    const leanX = cx + eng.lean * 80
    ctx.fillStyle = '#f59e0b'
    ctx.beginPath()
    ctx.moveTo(leanX, 236)
    ctx.lineTo(leanX - 8, 248)
    ctx.lineTo(leanX + 8, 248)
    ctx.closePath()
    ctx.fill()

    // 进度条
    const pw = 300
    const px0 = (W - pw) / 2
    ctx.fillStyle = 'rgba(148, 163, 184, 0.28)'
    ctx.fillRect(px0, 26, pw, 8)
    ctx.fillStyle = '#22d3ee'
    ctx.fillRect(px0, 26, pw * Math.min(1, eng.steps / eng.goal), 8)
    ctx.fillStyle = 'rgba(226, 232, 240, 0.75)'
    ctx.font = '11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(`${eng.steps} / ${eng.goal} 步`, W / 2, 20)
    ctx.textAlign = 'start'

    // 风向指示
    const windDir = eng.wind >= 0 ? 1 : -1
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(24, 60)
    ctx.lineTo(24 + windDir * (14 + Math.abs(eng.wind) * 26), 60)
    ctx.stroke()
    ctx.fillStyle = 'rgba(56, 189, 248, 0.65)'
    ctx.beginPath()
    ctx.moveTo(24 + windDir * (14 + Math.abs(eng.wind) * 26), 60)
    ctx.lineTo(24 + windDir * (8 + Math.abs(eng.wind) * 26), 56)
    ctx.lineTo(24 + windDir * (8 + Math.abs(eng.wind) * 26), 64)
    ctx.closePath()
    ctx.fill()
  }, [])

  // ---------- 结算 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, steps: info.steps, steadySteps: info.steadySteps, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(TROPE.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      steps: prevStats.steps + info.steps,
      steadySteps: prevStats.steadySteps + info.steadySteps,
      falls: prevStats.falls + (info.reason === 'fall' ? 1 : 0),
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= TROPE.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'tightrope',
            win: info.won,
            level: `${TROPE.DIFFICULTIES[diff].label} · ${info.score} 分 · ${info.steps} 步`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new TightropeEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      setHud((prev) => {
        const next = {
          score: snap.score,
          steps: snap.steps,
          balance: Math.round(snap.balance * 100) / 100,
          undosLeft: snap.undosLeft,
          timeLeft: Math.ceil(snap.timeLeft),
          canStep: snap.canStep,
        }
        return prev.score === next.score && prev.steps === next.steps
          && prev.balance === next.balance && prev.undosLeft === next.undosLeft
          && prev.timeLeft === next.timeLeft && prev.canStep === next.canStep ? prev : next
      })
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'step') setNote(evt.steady ? `稳定迈步 · 第 ${evt.steps} 步 · +120 分` : `迈步成功 · 第 ${evt.steps} 步`)
        else if (evt.type === 'undo') setNote(`已撤销上一步 · 剩余撤销 ${evt.left} 次`)
        else if (evt.type === 'drop') setNote('重心失衡 · 掉落')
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

  const handleStep = useCallback(() => {
    engineRef.current?.step()
  }, [])

  const handleUndo = useCallback(() => {
    engineRef.current?.undo()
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

  // 单 rAF：playing 时推进物理、键盘压杆、周期存档并重绘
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
        if (engine && dir !== 0) engine.setLean(dir)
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
      if (engine && engine.state === TROPE.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(TROPE.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== TROPE.STATE.PLAYING) return
      autoPauseRef.current = true
      keysRef.current = { left: false, right: false }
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

  // 指针：横向位置映射压杆力度（window 级，拖出画布仍有效）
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
      if (x === null) return
      const dir = Math.max(-1, Math.min(1, (x - W / 2) / 120))
      engineRef.current?.setLean(dir)
    }
    const onUp = () => {
      if (stateRef.current !== 'playing') return
      engineRef.current?.setLean(0)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [pointerToLogicalX])

  // ---------- 键盘：← → 压杆，空格迈步，Z 撤销，Esc 暂停，R 重开 ----------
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
        if (!e.repeat) handleStep()
        return
      }
      if (key === 'z') {
        e.preventDefault()
        handleUndo()
        return
      }
      if (key === 'ArrowLeft' || key === 'a') {
        e.preventDefault()
        keysRef.current.left = true
        engineRef.current?.setLean(-1)
      } else if (key === 'ArrowRight' || key === 'd') {
        e.preventDefault()
        keysRef.current.right = true
        engineRef.current?.setLean(1)
      }
    }
    const onKeyUp = (e) => {
      const key = keyOf(e)
      if (key === 'ArrowLeft' || key === 'a') {
        keysRef.current.left = false
        if (!keysRef.current.right) engineRef.current?.setLean(0)
      } else if (key === 'ArrowRight' || key === 'd') {
        keysRef.current.right = false
        if (!keysRef.current.left) engineRef.current?.setLean(0)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = TROPE.DIFFICULTIES[difficulty]
  const defaultNote = `剩余 ${fmtClock(hud.timeLeft)} · 重心稳定时按空格迈步`

  return (
    <div className="tr-wrap">
      <header className="tr-header">
        <Link to="/" className="tr-back">← 返回首页</Link>
        <h1>走钢丝 · Tightrope</h1>
      </header>

      {screen === 'start' && (
        <div className="tr-start">
          <h2>稳住重心 · 一步一步走过去</h2>
          <p className="tr-rule">
            风向一直在变，会把你的重心推向一侧，而且偏得越多越容易继续倾倒。
            按住 ← → 或左右拖动来压杆修正，等重心回到中间区域（绿色区间）时按空格迈一步。
            迈步本身会让重心晃一下，所以节奏要稳；掉下钢丝即结束，走到目标步数即完成全程。
            每局还有有限的「撤销上一步」，用来收回一次失手的迈步。
          </p>

          {hasSave && (
            <div className="tr-save-card">
              <span>
                发现未完成对局（{TROPE.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.steps} 步 · 剩余 {fmtClock(hasSave.timeLeft)}）
              </span>
              <span className="tr-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="tr-option-group">
            <label>难度</label>
            <div className="tr-option-btns">
              {Object.entries(TROPE.DIFFICULTIES).map(([key, item]) => (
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
            <p className="tr-diff-hint">{DIFF_HINTS[difficulty]}</p>
          </div>

          <div className="tr-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(TROPE.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="tr-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · ${rec.steps} 步 · 稳定 ${rec.steadySteps}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="tr-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="tr-hint">
            <p>操作：← → / A D 压杆 · 空格迈步 · Z 撤销 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · {stats.steps} 步 · 稳定 {stats.steadySteps} 步 · 掉落 {stats.falls} 次</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="tr-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="tr-primary tr-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="tr-hud">
            <div className="tr-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="tr-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="tr-hud-item">
              <span className="label">步数</span>
              <span className="value">{hud.steps}/{conf.goal}</span>
            </div>
            <div className="tr-hud-item">
              <span className="label">平衡</span>
              <span className="value">{hud.balance.toFixed(2)}</span>
            </div>
            <div className="tr-hud-item">
              <span className="label">撤销</span>
              <span className="value">{hud.undosLeft}</span>
            </div>
            <div className="tr-hud-item">
              <span className="label">剩余</span>
              <span className="value">{fmtClock(hud.timeLeft)}</span>
            </div>
          </div>

          <div className="tr-board-wrap">
            <canvas
              ref={canvasRef}
              className="tr-canvas"
              role="img"
              aria-label={`走钢丝：${conf.label}难度，得分 ${hud.score}，已走 ${hud.steps}/${conf.goal} 步，重心 ${hud.balance.toFixed(2)}，剩余 ${fmtClock(hud.timeLeft)}`}
            />
          </div>

          <p className={`tr-note ${screen === 'playing' ? 'tr-note-live' : ''}`} role="status">
            {note || defaultNote}
          </p>

          <div className="tr-actions">
            {screen === 'playing' && (
              <button type="button" onClick={() => engineRef.current?.setLean(-1)} aria-label="向左压杆">← 压</button>
            )}
            {screen === 'playing' && (
              <button type="button" className="tr-step" onClick={handleStep}>迈步 (空格)</button>
            )}
            {screen === 'playing' && (
              <button type="button" onClick={() => engineRef.current?.setLean(1)} aria-label="向右压杆">压 →</button>
            )}
            {screen === 'playing' && (
              <button type="button" className="tr-undo" onClick={handleUndo} disabled={hud.undosLeft <= 0}>撤销 ({hud.undosLeft})</button>
            )}
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="tr-overlay">
          <div className="tr-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="tr-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="tr-overlay">
          <div className="tr-overlay-card">
            <h3>
              {overInfo.reason === 'finish' ? '走完全程' : overInfo.reason === 'fall' ? '掉下钢丝' : '时间到'}
            </h3>
            <p>得分 <strong>{overInfo.score}</strong></p>
            <p>走了 {overInfo.steps} 步（{overInfo.distance.toFixed(1)} m）· 稳定 {overInfo.steadySteps} 步</p>
            <p>撤销 {overInfo.undos} 次 · 用时 {fmtClock(overInfo.elapsed)}</p>
            {overInfo.isRecord && <p className="tr-new-record">新纪录！</p>}
            {quote.text && (
              <p className="tr-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="tr-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}，已走 ${hud.steps} 步，重心 ${hud.balance.toFixed(2)}，剩余 ${fmtClock(hud.timeLeft)}` : ''}
        {screen === 'over' && overInfo ? `对局结束，得分 ${overInfo.score}，走了 ${overInfo.steps} 步` : ''}
      </div>
    </div>
  )
}
