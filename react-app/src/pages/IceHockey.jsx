import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import IceHockeyEngine, { ICE, STATE, DIFFICULTIES, GOAL_TOP, GOAL_BOTTOM, validateIceHockeySave } from '../game/IceHockeyEngine'
import './IceHockey.css'

const SAVE_INTERVAL_MS = 2000
const STAT_DEBOUNCE_MS = 1000
const W = ICE.W
const H = ICE.H
const CURSOR_COLOR = '#f59e0b'
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, goals: 0, conceded: 0, saves: 0, shots: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '别急着发力，先看冰球往哪边跑。',
  '打角度，不要打球。',
  '守门员也在赌，赌错就是你的机会。',
  '下一杆，再稳一点。',
  '冰面很滑，手要更稳。',
]

const DIFF_HINTS = {
  easy: '90 秒 · 3 球达标 · 守门员反应慢 · 失球 3 次结束',
  normal: '80 秒 · 4 球达标 · 标准守门员 · 失球 3 次结束',
  hard: '70 秒 · 5 球达标 · 守门员反应快 · 失球 3 次结束',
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
    const raw = localStorage.getItem(ICE.SAVE_KEY)
    if (!raw) return null
    if (raw.length > ICE.SAVE_MAX_CHARS) { localStorage.removeItem(ICE.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateIceHockeySave(data)) { localStorage.removeItem(ICE.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > ICE.SAVE_TTL_MS) { localStorage.removeItem(ICE.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(ICE.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(ICE.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        goals: Math.max(0, Math.floor(Number(rec.goals) || 0)),
        conceded: Math.max(0, Math.floor(Number(rec.conceded) || 0)),
        saves: Math.max(0, Math.floor(Number(rec.saves) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(ICE.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      goals: num(data.goals),
      conceded: num(data.conceded),
      saves: num(data.saves),
      shots: num(data.shots),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(ICE.SAVE_KEY) } catch { /* ignore */ }
}

/**
 * 冰球页面壳：引擎快照写入 ref，单 rAF 推进球杆/守门员/冰球物理并重绘。
 * 指针拖动推杆，方向键同样可驱动球杆；空格急停，Esc 暂停，R 重开。
 * 状态：start | playing | paused | over | error
 */
export default function IceHockey() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({
    score: 0,
    goals: 0,
    conceded: 0,
    streak: 0,
    timeLeft: DIFFICULTIES.normal.timeLimit,
    saves: 0,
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
  const keysRef = useRef({ up: false, down: false, left: false, right: false })
  const cursorRef = useRef({ x: W / 2, y: H / 2, active: false })
  const flashRef = useRef({ at: 0, color: '#22d3ee' })
  const trailRef = useRef([])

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
    try { localStorage.setItem(ICE.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
  }, [])

  const queueStats = useCallback(() => {
    statDirtyRef.current = true
    if (statTimerRef.current) clearTimeout(statTimerRef.current)
    statTimerRef.current = setTimeout(flushStats, STAT_DEBOUNCE_MS)
  }, [flushStats])

  const flushSave = useCallback(() => {
    const engine = engineRef.current
    if (!engine) return
    if (engine.state !== STATE.PLAYING && engine.state !== STATE.PAUSED) return
    if (engine.elapsed <= 0) return
    try {
      const str = JSON.stringify(engine.getSnapshot())
      if (str.length <= ICE.SAVE_MAX_CHARS) localStorage.setItem(ICE.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const eng = engineRef.current
    const now = performance.now()

    const ice = ctx.createLinearGradient(0, 0, 0, H)
    ice.addColorStop(0, '#e8f4fd')
    ice.addColorStop(1, '#c7e4f7')
    ctx.fillStyle = ice
    ctx.fillRect(0, 0, W, H)

    // 冰面纹理
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)'
    ctx.lineWidth = 1
    for (let i = 1; i < 6; i += 1) {
      ctx.beginPath()
      ctx.moveTo(0, (H / 6) * i)
      ctx.lineTo(W, (H / 6) * i)
      ctx.stroke()
    }

    // 场地边界
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.45)'
    ctx.lineWidth = 2
    ctx.strokeRect(1, 1, W - 2, H - 2)

    // 中线与中圈
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.35)'
    ctx.setLineDash([6, 6])
    ctx.beginPath()
    ctx.moveTo(W / 2, 6)
    ctx.lineTo(W / 2, H - 6)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.arc(W / 2, H / 2, 34, 0, Math.PI * 2)
    ctx.stroke()

    // 两侧球门
    ctx.fillStyle = 'rgba(37, 99, 235, 0.18)'
    ctx.fillRect(0, GOAL_TOP, 16, GOAL_BOTTOM - GOAL_TOP)
    ctx.fillStyle = 'rgba(220, 38, 38, 0.18)'
    ctx.fillRect(W - 16, GOAL_TOP, 16, GOAL_BOTTOM - GOAL_TOP)
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.7)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(16, GOAL_TOP)
    ctx.lineTo(16, GOAL_BOTTOM)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.75)'
    ctx.beginPath()
    ctx.moveTo(W - 16, GOAL_TOP)
    ctx.lineTo(W - 16, GOAL_BOTTOM)
    ctx.stroke()

    // 进球闪光
    const flash = flashRef.current
    const flashAge = (now - flash.at) / 1000
    if (flash.at > 0 && flashAge < 0.5) {
      ctx.fillStyle = flash.color
      ctx.globalAlpha = 0.22 * (1 - flashAge / 0.5)
      ctx.fillRect(0, GOAL_TOP - 12, W, GOAL_BOTTOM - GOAL_TOP + 24)
      ctx.globalAlpha = 1
    }

    if (!eng) return

    // 守门员
    const k = eng.keeper
    ctx.fillStyle = '#dc2626'
    ctx.beginPath()
    ctx.arc(k.x, k.y, ICE.KEEPER_R, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
    ctx.beginPath()
    ctx.arc(k.x, k.y, ICE.KEEPER_R - 6, 0, Math.PI * 2)
    ctx.fill()

    // 冰球拖尾
    const trail = trailRef.current
    for (let i = 0; i < trail.length; i += 1) {
      const alpha = 0.06 + (i / trail.length) * 0.22
      ctx.fillStyle = `rgba(15, 23, 42, ${alpha})`
      ctx.beginPath()
      ctx.arc(trail[i].x, trail[i].y, ICE.PUCK_R * (0.45 + (i / trail.length) * 0.5), 0, Math.PI * 2)
      ctx.fill()
    }

    // 冰球
    ctx.fillStyle = '#0f172a'
    ctx.beginPath()
    ctx.arc(eng.puck.x, eng.puck.y, ICE.PUCK_R, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)'
    ctx.beginPath()
    ctx.arc(eng.puck.x - 2, eng.puck.y - 2, ICE.PUCK_R * 0.35, 0, Math.PI * 2)
    ctx.fill()

    // 球杆
    const m = eng.mallet
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)'
    ctx.beginPath()
    ctx.arc(m.x + 2, m.y + 3, ICE.MALLET_R, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#0284c7'
    ctx.beginPath()
    ctx.arc(m.x, m.y, ICE.MALLET_R, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#e0f2fe'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(m.x, m.y, ICE.MALLET_R - 5, 0, Math.PI * 2)
    ctx.stroke()

    // 触控游标（#f59e0b，供交互冒烟按颜色质心跟踪）
    const cur = cursorRef.current
    if (cur.active) {
      ctx.strokeStyle = CURSOR_COLOR
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(cur.x, cur.y, 11, 0, Math.PI * 2)
      ctx.stroke()
    }

    // 开球倒计时
    if (eng.serveLeft > 0) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)'
      ctx.font = '600 15px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('准备开球', W / 2, H / 2 - 16)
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
        [diff]: { score: info.score, goals: info.playerGoals, conceded: info.conceded, saves: info.saves, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(ICE.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prev = statsRef.current
    const nextStats = {
      plays: prev.plays,
      gamesOver: prev.gamesOver + 1,
      bestScore: Math.max(prev.bestScore, info.score),
      goals: prev.goals + info.playerGoals,
      conceded: prev.conceded + info.conceded,
      saves: prev.saves + info.saves,
      shots: prev.shots + info.shots,
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= ICE.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'ice-hockey',
            win: info.won,
            level: `${DIFFICULTIES[diff].label} · ${info.playerGoals} 球 · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new IceHockeyEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      setHud((prev) => {
        const next = {
          score: snap.score,
          goals: snap.playerGoals,
          conceded: snap.conceded,
          streak: snap.streak,
          timeLeft: Math.ceil(snap.timeLeft),
          saves: snap.saves,
        }
        return prev.score === next.score && prev.goals === next.goals && prev.conceded === next.conceded
          && prev.streak === next.streak && prev.timeLeft === next.timeLeft && prev.saves === next.saves
          ? prev : next
      })
    },
    onGameOver: (info) => settleGame(info, diff),
    onPause: () => setPausedAuto(autoPauseRef.current),
  }), [settleGame])

  // 事件提示（引擎事件在 tick 内产生，由 rAF 循环读取）
  const syncEvent = useCallback(() => {
    const eng = engineRef.current
    if (!eng) return
    const evt = eng.lastEvent
    if (!evt || evt === lastEventRef.current) return
    lastEventRef.current = evt
    if (evt.type === 'goal') {
      flashRef.current = { at: performance.now(), color: '#22c55e' }
      setNote(`进球！第 ${evt.goals} 球 · 连击 ${evt.streak}`)
    } else if (evt.type === 'concede') {
      flashRef.current = { at: performance.now(), color: '#ef4444' }
      setNote(`失球 · 已被打进 ${evt.conceded} 球`)
    } else if (evt.type === 'save') {
      setNote(`守门员扑出 · 本局第 ${evt.saves} 次扑救`)
    } else if (evt.type === 'shot') {
      setNote(`推射 · 本局第 ${evt.shots} 次触球`)
    }
  }, [])

  // ---------- 启动 / 继续 / 重开 / 返回 ----------
  const resetSession = () => {
    autoPauseRef.current = false
    setPausedAuto(false)
    setOverInfo(null)
    setNote('')
    setQuote({ text: '', from: '' })
    lastEventRef.current = null
    sessionSettledRef.current = false
    keysRef.current = { up: false, down: false, left: false, right: false }
    cursorRef.current = { x: W / 2, y: H / 2, active: false }
    flashRef.current = { at: 0, color: '#22d3ee' }
    trailRef.current = []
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

  const handleStop = () => {
    keysRef.current = { up: false, down: false, left: false, right: false }
    engineRef.current?.setMalletDir(0, 0)
  }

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

  // 单 rAF：playing 时推进物理、同步事件、周期存档并重绘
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
        const dx = (k.right ? 1 : 0) - (k.left ? 1 : 0)
        const dy = (k.down ? 1 : 0) - (k.up ? 1 : 0)
        if (engine && (dx !== 0 || dy !== 0)) engine.setMalletDir(dx, dy)
        engine?.tick(dt)
        if (engine) {
          const p = engine.puck
          const trail = trailRef.current
          if (trail.length === 0 || Math.abs(trail[trail.length - 1].x - p.x) > 2 || Math.abs(trail[trail.length - 1].y - p.y) > 2) {
            trail.push({ x: p.x, y: p.y })
            if (trail.length > 10) trail.shift()
          }
        }
        syncEvent()
        if (ts - lastSaveRef.current > SAVE_INTERVAL_MS) flushSave()
        draw()
      }
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
  }, [screen, draw, flushSave, syncEvent])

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
      if (engine && engine.state === STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(ICE.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== STATE.PLAYING) return
      autoPauseRef.current = true
      keysRef.current = { up: false, down: false, left: false, right: false }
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

  // 指针：把画布坐标映射为球杆目标点与触控游标
  const toLogical = useCallback((e) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    return {
      x: (e.clientX - rect.left) * (W / rect.width),
      y: (e.clientY - rect.top) * (H / rect.height),
    }
  }, [])

  const handlePointer = useCallback((e) => {
    if (stateRef.current !== 'playing') return
    const p = toLogical(e)
    if (!p) return
    cursorRef.current = { x: p.x, y: p.y, active: true }
    engineRef.current?.setMallet(p.x, p.y)
  }, [toLogical])

  useEffect(() => {
    const onDown = (e) => {
      if (stateRef.current !== 'playing') return
      handlePointer(e)
    }
    const onMove = (e) => {
      if (stateRef.current !== 'playing') return
      const c = cursorRef.current
      if (!c.active) return
      handlePointer(e)
    }
    const onUp = () => {
      const c = cursorRef.current
      if (c.active) cursorRef.current = { ...c, active: false }
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [handlePointer])

  // ---------- 键盘：方向键推杆，空格急停，Esc 暂停，R 重开 ----------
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
      if (key === ' ') {
        e.preventDefault()
        handleStop()
        return
      }
      const k = keysRef.current
      if (key === 'ArrowUp' || key === 'w') { e.preventDefault(); k.up = true } else if (key === 'ArrowDown' || key === 's') { e.preventDefault(); k.down = true } else if (key === 'ArrowLeft' || key === 'a') { e.preventDefault(); k.left = true } else if (key === 'ArrowRight' || key === 'd') { e.preventDefault(); k.right = true } else return
      cursorRef.current = { ...cursorRef.current, active: false }
    }
    const onKeyUp = (e) => {
      const key = keyOf(e)
      const k = keysRef.current
      if (key === 'ArrowUp' || key === 'w') k.up = false
      else if (key === 'ArrowDown' || key === 's') k.down = false
      else if (key === 'ArrowLeft' || key === 'a') k.left = false
      else if (key === 'ArrowRight' || key === 'd') k.right = false
      else return
      if (!k.up && !k.down && !k.left && !k.right) engineRef.current?.setMalletDir(0, 0)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = DIFFICULTIES[difficulty]
  const defaultNote = `剩余 ${fmtClock(hud.timeLeft)} · 目标 ${conf.targetGoals} 球 · 失球上限 ${conf.maxConcede}`

  return (
    <div className="ih-wrap">
      <header className="ih-header">
        <Link to="/" className="ih-back">← 返回首页</Link>
        <h1>冰球 · Ice Hockey</h1>
      </header>

      {screen === 'start' && (
        <div className="ih-start">
          <h2>推杆 · 反弹 · 攻破球门</h2>
          <p className="ih-rule">
            你在左半场操控球杆，拖动或用方向键移动球杆去撞冰球；冰球会撞四壁反弹，右侧守门员会动态封堵球门口。
            把冰球送进右侧球门得分，连续进球有连击加成；冰球进了自家球门则失球并扣分，失球满 {conf.maxConcede} 次提前结束。
            达到目标球数即胜利，时间到按进球数判定。
          </p>

          {hasSave && (
            <div className="ih-save-card">
              <span>
                发现未完成对局（{DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.playerGoals} 球 · 剩余 {fmtClock(hasSave.timeLeft)}）
              </span>
              <span className="ih-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="ih-option-group">
            <label>难度</label>
            <div className="ih-option-btns">
              {Object.entries(DIFFICULTIES).map(([key, item]) => (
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
            <p className="ih-diff-hint">{DIFF_HINTS[difficulty]}</p>
          </div>

          <div className="ih-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="ih-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · ${rec.goals} 球 · 扑救 ${rec.saves}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="ih-primary" onClick={() => startGame(difficulty)}>
            开始比赛
          </button>

          <div className="ih-hint">
            <p>操作：拖动球杆 / ← → ↑ ↓ · 空格急停 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · {stats.goals} 球 · 扑救 {stats.saves} · 推射 {stats.shots}</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="ih-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="ih-primary ih-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="ih-hud">
            <div className="ih-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="ih-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="ih-hud-item">
              <span className="label">进球</span>
              <span className="value">{hud.goals}/{conf.targetGoals}</span>
            </div>
            <div className="ih-hud-item">
              <span className="label">失球</span>
              <span className="value">{hud.conceded}/{conf.maxConcede}</span>
            </div>
            <div className="ih-hud-item">
              <span className="label">连击</span>
              <span className="value">{hud.streak}</span>
            </div>
            <div className="ih-hud-item">
              <span className="label">剩余</span>
              <span className="value">{fmtClock(hud.timeLeft)}</span>
            </div>
          </div>

          <div className="ih-board-wrap">
            <canvas
              ref={canvasRef}
              className="ih-canvas"
              tabIndex={0}
              role="application"
              aria-label={`冰球：${conf.label}难度，得分 ${hud.score}，进球 ${hud.goals}/${conf.targetGoals}，失球 ${hud.conceded}/${conf.maxConcede}，连击 ${hud.streak}，剩余 ${fmtClock(hud.timeLeft)}。方向键移动球杆，空格急停，Esc 暂停`}
            />
          </div>

          <p className={`ih-note ${screen === 'playing' ? 'ih-note-live' : ''}`} role="status">
            {note || defaultNote}
          </p>

          <div className="ih-actions">
            {screen === 'playing' && <button type="button" onClick={handleStop}>急停 (空格)</button>}
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="ih-overlay">
          <div className="ih-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，比赛已自动暂停。' : '比赛已暂停。'}</p>
            <button type="button" className="ih-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="ih-overlay">
          <div className="ih-overlay-card">
            <h3>
              {overInfo.reason === 'target' ? '达成目标球数' : overInfo.reason === 'concede' ? '失球达上限' : '时间到'}
            </h3>
            <p>得分 <strong>{overInfo.score}</strong> · {overInfo.won ? '胜利' : '未达标'}</p>
            <p>进球 {overInfo.playerGoals} · 失球 {overInfo.conceded} · 最高连击 {overInfo.maxStreak}</p>
            <p>扑救 {overInfo.saves} · 推射 {overInfo.shots} · 用时 {fmtClock(overInfo.elapsed)}</p>
            {overInfo.isRecord && <p className="ih-new-record">新纪录！</p>}
            {quote.text && (
              <p className="ih-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="ih-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}，进球 ${hud.goals}，失球 ${hud.conceded}，剩余 ${fmtClock(hud.timeLeft)}` : ''}
        {screen === 'over' && overInfo ? `比赛结束，得分 ${overInfo.score}，进球 ${overInfo.playerGoals}，${overInfo.won ? '胜利' : '未达标'}` : ''}
      </div>
    </div>
  )
}
