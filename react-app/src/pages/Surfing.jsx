import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import SurfEngine, { SURF, validateSurfSave } from '../game/SurfEngine'
import './Surfing.css'

const SAVE_INTERVAL_MS = 2000
const STAT_DEBOUNCE_MS = 1000
const W = SURF.W
const H = SURF.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, gates: 0, rocks: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '浪不会停，但你可以选择怎么穿过去。',
  '连击不是运气，是每一次都站对位置。',
  '看远一点，礁石就不会突然出现。',
  '加速之前，先确认前方还有开口。',
  '摔一次不算什么，站起来还能继续冲。',
]

const DIFF_HINTS = {
  easy: '60 秒 · 3 条命 · 障碍稀疏 · 加速平缓',
  normal: '75 秒 · 3 条命 · 标准密度 · 中速提速',
  hard: '90 秒 · 2 条命 · 障碍密集 · 快速提速',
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
    const raw = localStorage.getItem(SURF.SAVE_KEY)
    if (!raw) return null
    if (raw.length > SURF.SAVE_MAX_CHARS) { localStorage.removeItem(SURF.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateSurfSave(data)) { localStorage.removeItem(SURF.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > SURF.SAVE_TTL_MS) { localStorage.removeItem(SURF.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(SURF.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(SURF.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        gates: Math.max(0, Math.floor(Number(rec.gates) || 0)),
        maxCombo: Math.max(0, Math.floor(Number(rec.maxCombo) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(SURF.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      gates: num(data.gates),
      rocks: num(data.rocks),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(SURF.SAVE_KEY) } catch { /* ignore */ }
}

function drawRock(ctx, it) {
  ctx.save()
  ctx.translate(it.x, it.y)
  ctx.fillStyle = '#57534e'
  ctx.beginPath()
  ctx.arc(0, 0, it.r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#78716c'
  ctx.beginPath()
  ctx.arc(-it.r * 0.24, -it.r * 0.26, it.r * 0.58, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)'
  ctx.beginPath()
  ctx.arc(-it.r * 0.36, -it.r * 0.4, it.r * 0.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawGate(ctx, it) {
  ctx.save()
  ctx.translate(it.x, it.y)
  ctx.setLineDash([4, 5])
  ctx.strokeStyle = it.scored ? 'rgba(226, 232, 240, 0.3)' : 'rgba(254, 240, 138, 0.85)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(-it.half, 0)
  ctx.lineTo(it.half, 0)
  ctx.stroke()
  ctx.setLineDash([])
  for (const bx of [-it.half, it.half]) {
    ctx.fillStyle = it.scored ? '#94a3b8' : '#ef4444'
    ctx.beginPath()
    ctx.arc(bx, 0, SURF.BUOY_R, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f8fafc'
    ctx.beginPath()
    ctx.arc(bx, 0, SURF.BUOY_R * 0.55, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/**
 * 冲浪页面壳：引擎快照写入 ref，单 rAF 驱动推进与重绘；
 * 指针即时定位、键盘连续转向，Esc 暂停 / R 重开。
 * 状态：start | playing | paused | over | error
 */
export default function Surfing() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({ score: 0, lives: SURF.DIFFICULTIES.normal.lives, combo: 0, gates: 0, timeLeft: SURF.DIFFICULTIES.normal.timeLimit, speed: SURF.DIFFICULTIES.normal.speed })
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
    try { localStorage.setItem(SURF.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== SURF.STATE.PLAYING && st !== SURF.STATE.PAUSED) return
    if (engine.travelled <= 0) return
    try {
      const str = JSON.stringify(engine.getSnapshot())
      if (str.length <= SURF.SAVE_MAX_CHARS) localStorage.setItem(SURF.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const t = performance.now() / 1000
    const eng = engineRef.current

    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#0e7490')
    bg.addColorStop(0.45, '#0891b2')
    bg.addColorStop(1, '#155e75')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // 浪纹：横向波纹随浪速下移，保证任何阶段都有持续画面变化
    const scroll = eng ? (eng.travelled * 0.6) % 72 : (t * 40) % 72
    for (let i = -1; i < 10; i += 1) {
      const y = i * 72 + scroll
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(207, 250, 254, 0.22)' : 'rgba(165, 243, 252, 0.14)'
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let x = 0; x <= W; x += 24) {
        const off = Math.sin((x + i * 37 + t * 30) * 0.035) * 5
        if (x === 0) ctx.moveTo(x, y + off)
        else ctx.lineTo(x, y + off)
      }
      ctx.stroke()
    }

    // 浪道边界
    ctx.setLineDash([8, 8])
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.35)'
    ctx.lineWidth = 2
    for (const x of [8, W - 8]) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, H)
      ctx.stroke()
    }
    ctx.setLineDash([])

    if (!eng) return

    for (const it of eng.items) {
      if (it.kind === 'rock') drawRock(ctx, it)
      else drawGate(ctx, it)
    }

    // 尾迹
    const px = eng.playerX
    const py = SURF.PLAYER_Y
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
    ctx.beginPath()
    ctx.moveTo(px - 10, py + 6)
    ctx.lineTo(px + 10, py + 6)
    ctx.lineTo(px, py + 34)
    ctx.closePath()
    ctx.fill()

    // 冲浪板主色 #f97316，供交互冒烟按颜色质心跟踪
    const blink = eng.invuln > 0 && Math.sin(t * 22) > 0
    ctx.save()
    ctx.globalAlpha = blink ? 0.42 : 1
    ctx.fillStyle = '#f97316'
    ctx.beginPath()
    ctx.ellipse(px, py, 17, 7, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffedd5'
    ctx.beginPath()
    ctx.ellipse(px, py - 2, 10, 3, 0, 0, Math.PI * 2)
    ctx.fill()
    // 冲浪者
    ctx.fillStyle = '#0f172a'
    ctx.beginPath()
    ctx.arc(px, py - 16, 6, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#f8fafc'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(px, py - 11)
    ctx.lineTo(px, py - 4)
    ctx.stroke()
    ctx.restore()

    ctx.strokeStyle = 'rgba(8, 47, 73, 0.45)'
    ctx.lineWidth = 2
    ctx.strokeRect(1, 1, W - 2, H - 2)
  }, [])

  // ---------- 结算：最佳 / 埋点 / 番茄钟 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, gates: info.gates, maxCombo: info.maxCombo, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(SURF.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      gates: prevStats.gates + info.gates,
      rocks: prevStats.rocks + info.rocks,
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= SURF.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'surfing',
            win: info.reason === 'timeup',
            level: `${SURF.DIFFICULTIES[diff].label} · ${info.score} 分 · 最高连击 ${info.maxCombo}`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new SurfEngine({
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
          gates: snap.gates,
          timeLeft: Math.ceil(snap.timeLeft),
          speed: Math.round(snap.speed),
        }
        return prev.score === next.score && prev.lives === next.lives
          && prev.combo === next.combo && prev.gates === next.gates
          && prev.timeLeft === next.timeLeft ? prev : next
      })
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'gate') setNote(`穿门成功 · 连击 ${evt.combo} · +${evt.points} 分`)
        else if (evt.type === 'hit') setNote(`撞上礁石 · 剩余生命 ${evt.lives}`)
        else if (evt.type === 'miss') setNote('错过浪门 · 连击中断')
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
    keysRef.current = { left: false, right: false }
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
    keysRef.current = { left: false, right: false }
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

  // 单 rAF：playing 时推进引擎、键盘转向、周期存档并重绘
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
        if (engine && dir !== 0) engine.steer(dir)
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
      if (engine && engine.state === SURF.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(SURF.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== SURF.STATE.PLAYING) return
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

  // 指针：即时定位冲浪者（window 级，拖出画布仍有效）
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
    const onDown = (e) => {
      if (stateRef.current !== 'playing') return
      const x = pointerToLogicalX(e)
      if (x !== null) engineRef.current?.setPlayerX(x)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [pointerToLogicalX])

  const handlePointerDown = useCallback((e) => {
    e.preventDefault()
    const x = pointerToLogicalX(e)
    if (x !== null) engineRef.current?.setPlayerX(x)
  }, [pointerToLogicalX])

  // ---------- 键盘：← → / A D 转向，Esc 暂停，R 重开 ----------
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
      if (key === 'ArrowLeft' || key === 'a') {
        e.preventDefault()
        keysRef.current.left = true
        engineRef.current?.steer(-1)
      } else if (key === 'ArrowRight' || key === 'd') {
        e.preventDefault()
        keysRef.current.right = true
        engineRef.current?.steer(1)
      }
    }
    const onKeyUp = (e) => {
      const key = keyOf(e)
      if (key === 'ArrowLeft' || key === 'a') {
        keysRef.current.left = false
        if (!keysRef.current.right) engineRef.current?.steer(0)
      } else if (key === 'ArrowRight' || key === 'd') {
        keysRef.current.right = false
        if (!keysRef.current.left) engineRef.current?.steer(0)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = SURF.DIFFICULTIES[difficulty]
  const defaultNote = `剩余 ${fmtClock(hud.timeLeft)} · 移动手指或按 ← → 转向`

  return (
    <div className="sf-wrap">
      <header className="sf-header">
        <Link to="/" className="sf-back">← 返回首页</Link>
        <h1>冲浪 · Surfing</h1>
      </header>

      {screen === 'start' && (
        <div className="sf-start">
          <h2>转向 · 穿门 · 越浪越快</h2>
          <p className="sf-rule">
            浪道自下滚动，移动手指或按 ← → 控制冲浪者横向走位。躲开深灰色礁石（撞到会掉一条命，
            并中断连击），从黄色开口穿过浪门可累积连击、持续加速。连续穿门会越冲越快，
            限时结束时按剩余生命追加奖励；生命耗尽则本局结束。
          </p>

          {hasSave && (
            <div className="sf-save-card">
              <span>
                发现未完成对局（{SURF.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.score} 分 · 剩余 {fmtClock(hasSave.timeLeft)}）
              </span>
              <span className="sf-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="sf-option-group">
            <label>难度</label>
            <div className="sf-option-btns">
              {Object.entries(SURF.DIFFICULTIES).map(([key, item]) => (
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
            <p className="sf-diff-hint">{DIFF_HINTS[difficulty]}</p>
          </div>

          <div className="sf-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(SURF.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="sf-best-label">{item.label}</span>
                    <span>
                      {rec
                        ? `${rec.score} 分 · 穿门 ${rec.gates} · 最高连击 ${rec.maxCombo}`
                        : '暂无记录'}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="sf-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="sf-hint">
            <p>操作：移动手指 / 鼠标定位 · ← → 或 A D 转向 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 穿门 {stats.gates} 次 · 撞礁石 {stats.rocks} 次</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="sf-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="sf-primary sf-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="sf-hud">
            <div className="sf-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="sf-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="sf-hud-item">
              <span className="label">生命</span>
              <span className="value">{hud.lives}/{conf.lives}</span>
            </div>
            <div className="sf-hud-item">
              <span className="label">连击</span>
              <span className="value">{hud.combo}</span>
            </div>
            <div className="sf-hud-item">
              <span className="label">剩余</span>
              <span className="value">{fmtClock(hud.timeLeft)}</span>
            </div>
            <div className="sf-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div className="sf-board-wrap" onPointerDown={handlePointerDown}>
            <canvas
              ref={canvasRef}
              className="sf-canvas"
              role="img"
              aria-label={`冲浪：${conf.label}难度，得分 ${hud.score}，生命 ${hud.lives}/${conf.lives}，连击 ${hud.combo}，剩余 ${fmtClock(hud.timeLeft)}`}
            />
          </div>

          <p className={`sf-note ${screen === 'playing' ? 'sf-note-live' : ''}`} role="status">
            {note || defaultNote}
          </p>

          <div className="sf-actions">
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="sf-overlay">
          <div className="sf-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="sf-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="sf-overlay">
          <div className="sf-overlay-card">
            <h3>{overInfo.reason === 'timeup' ? '挑战完成' : '浪板翻了'}</h3>
            <p>得分 <strong>{overInfo.score}</strong></p>
            <p>穿门 {overInfo.gates} 次 · 最高连击 {overInfo.maxCombo} · 撞礁石 {overInfo.rocks} 次</p>
            <p>里程 {Math.round(overInfo.travelled)} m · 用时 {fmtClock(overInfo.elapsed)}</p>
            {overInfo.timeBonus > 0 && <p>剩余生命奖励 +{overInfo.timeBonus}</p>}
            {overInfo.isRecord && <p className="sf-new-record">新纪录！</p>}
            {quote.text && (
              <p className="sf-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="sf-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}，生命 ${hud.lives}，连击 ${hud.combo}，剩余 ${fmtClock(hud.timeLeft)}` : ''}
        {screen === 'over' && overInfo ? `对局结束，得分 ${overInfo.score}，穿门 ${overInfo.gates} 次` : ''}
      </div>
    </div>
  )
}
