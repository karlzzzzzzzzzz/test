import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import BalloonPopEngine, { BP, validateBalloonSave } from '../game/BalloonPopEngine'
import './BalloonPop.css'

const SAVE_INTERVAL_MS = 4000
const STAT_DEBOUNCE_MS = 1000
const AIM_SPEED = 300
const W = BP.W
const H = BP.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, balloonsPopped: 0, golds: 0, bombs: 0, maxCombo: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }
const BALLOON_COLORS = ['#ef5b5b', '#f2a65a', '#f7d154', '#7bd389', '#5bc0eb', '#9d7bd8']

const FALLBACK_QUOTES = [
  '准星稳一点，气球自己会撞上来。',
  '连击不是手快，是心不慌。',
  '漏掉一颗金色气球，还有下一颗。',
  '倒计时在走，呼吸别跟着乱。',
  '今天的每一次出手，都是明天的准度。',
]

// 静态云朵：由下标确定性生成
const CLOUDS = Array.from({ length: 7 }, (_, i) => {
  const a = Math.abs(Math.sin(i * 21.713 + 3.1)) % 1
  const b = Math.abs(Math.sin(i * 9.127 + 1.7)) % 1
  return { x: a, y: 0.06 + b * 0.5, r: 18 + (i % 3) * 10 }
})

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec || 0))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function clampAim(x, y) {
  return {
    x: Math.min(Math.max(x, 0), W),
    y: Math.min(Math.max(y, 0), H),
  }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(BP.SAVE_KEY)
    if (!raw) return null
    if (raw.length > BP.SAVE_MAX_CHARS) { localStorage.removeItem(BP.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateBalloonSave(data)) { localStorage.removeItem(BP.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > BP.SAVE_TTL_MS) { localStorage.removeItem(BP.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(BP.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(BP.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        popped: Math.max(0, Math.floor(Number(rec.popped) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(BP.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      balloonsPopped: num(data.balloonsPopped),
      golds: num(data.golds),
      bombs: num(data.bombs),
      maxCombo: num(data.maxCombo),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(BP.SAVE_KEY) } catch { /* ignore */ }
}

function drawBalloon(ctx, b) {
  const { x, y, r, kind } = b
  // 吊绳
  ctx.strokeStyle = 'rgba(90, 70, 50, 0.4)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x, y + r - 2)
  ctx.quadraticCurveTo(x + 3, y + r + 6, x, y + r + 10)
  ctx.stroke()

  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.2, x, y, r)
  if (kind === 'gold') {
    g.addColorStop(0, '#fff3b0')
    g.addColorStop(0.7, '#ffcf3f')
    g.addColorStop(1, '#d99a00')
  } else if (kind === 'bomb') {
    g.addColorStop(0, '#6a6a78')
    g.addColorStop(1, '#1c1c26')
  } else {
    const base = BALLOON_COLORS[b.id % BALLOON_COLORS.length]
    g.addColorStop(0, 'rgba(255,255,255,0.85)')
    g.addColorStop(0.45, base)
    g.addColorStop(1, base)
  }
  ctx.beginPath()
  ctx.ellipse(x, y, r, r * 1.08, 0, 0, Math.PI * 2)
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = kind === 'gold' ? '#c88a00' : kind === 'bomb' ? '#0f0f16' : 'rgba(0,0,0,0.18)'
  ctx.lineWidth = 1
  ctx.stroke()

  if (kind === 'bomb') {
    ctx.strokeStyle = '#8a6a3a'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(x, y - r * 1.05)
    ctx.quadraticCurveTo(x + 4, y - r - 6, x + 2, y - r - 9)
    ctx.stroke()
    ctx.fillStyle = '#ffb347'
    ctx.beginPath()
    ctx.arc(x + 2, y - r - 10, 2.4, 0, Math.PI * 2)
    ctx.fill()
  } else {
    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.5)'
    ctx.beginPath()
    ctx.ellipse(x - r * 0.3, y - r * 0.35, r * 0.22, r * 0.3, -0.5, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawAim(ctx, aim) {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(aim.x, aim.y, BP.AIM_R, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(30, 30, 40, 0.55)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(aim.x - BP.AIM_R - 6, aim.y)
  ctx.lineTo(aim.x - BP.AIM_R + 2, aim.y)
  ctx.moveTo(aim.x + BP.AIM_R - 2, aim.y)
  ctx.lineTo(aim.x + BP.AIM_R + 6, aim.y)
  ctx.moveTo(aim.x, aim.y - BP.AIM_R - 6)
  ctx.lineTo(aim.x, aim.y - BP.AIM_R + 2)
  ctx.moveTo(aim.x, aim.y + BP.AIM_R - 2)
  ctx.lineTo(aim.x, aim.y + BP.AIM_R + 6)
  ctx.stroke()
}

/**
 * 气球射击页面壳：引擎快照写入 ref，单 rAF 循环驱动倒计时 / 气球 / 准星并逐帧重绘；点击或空格调用 shoot()。
 * 状态：start | playing | paused | over | error
 */
export default function BalloonPop() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({ score: 0, combo: 0, hits: 0, remaining: BP.DIFFICULTIES.normal.limit })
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
  const keysRef = useRef({ left: false, right: false, up: false, down: false })
  const aimRef = useRef({ x: W / 2, y: H / 2 })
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
    try { localStorage.setItem(BP.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== BP.STATE.PLAYING && st !== BP.STATE.PAUSED) return
    if (engine.score <= 0 && engine.balloons.length === 0) return
    try {
      const snap = engine.getSnapshot()
      const str = JSON.stringify(snap)
      if (str.length <= BP.SAVE_MAX_CHARS) localStorage.setItem(BP.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎 + 准星 ref） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#7ec8f0')
    bg.addColorStop(0.55, '#bfe3f7')
    bg.addColorStop(1, '#f6e2c8')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    for (const c of CLOUDS) {
      ctx.beginPath()
      ctx.arc(c.x * W, c.y * H, c.r, 0, Math.PI * 2)
      ctx.fill()
    }

    const eng = engineRef.current
    if (!eng) return
    for (const b of eng.balloons) drawBalloon(ctx, b)
    drawAim(ctx, aimRef.current)
  }, [])

  // ---------- 结算：最佳 / 埋点 / 番茄钟 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, popped: info.hits, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(BP.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      balloonsPopped: prevStats.balloonsPopped + info.hits,
      golds: prevStats.golds + info.golds,
      bombs: prevStats.bombs + info.bombs,
      maxCombo: Math.max(prevStats.maxCombo, info.maxCombo),
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= BP.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'balloon-pop',
            win: true,
            level: `${BP.DIFFICULTIES[diff].label} · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new BalloonPopEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      const sec = Math.ceil(snap.remaining)
      setHud((prev) => (
        prev.score === snap.score && prev.combo === snap.combo && prev.hits === snap.hits && prev.remaining === sec
          ? prev
          : { score: snap.score, combo: snap.combo, hits: snap.hits, remaining: sec }
      ))
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'pop') {
          setNote(evt.kind === 'gold'
            ? `金色气球 +${evt.points} 分，加时 2s`
            : `命中 +${evt.points} 分${evt.combo > 1 ? ` · 连击 ×${evt.combo}` : ''}`)
        } else if (evt.type === 'bomb') {
          setNote('炸弹！-15 分，连击中断')
        } else if (evt.type === 'combo-end') {
          setNote('连击中断')
        } else if (evt.type === 'miss-shot') {
          setNote('空枪')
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
    keysRef.current = { left: false, right: false, up: false, down: false }
    aimRef.current = { x: W / 2, y: H / 2 }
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
    keysRef.current = { left: false, right: false, up: false, down: false }
    aimRef.current = { x: W / 2, y: H / 2 }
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

  const pointerToAim = useCallback((e) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    return clampAim(
      (e.clientX - rect.left) * (W / rect.width),
      (e.clientY - rect.top) * (H / rect.height),
    )
  }, [])

  const handlePointerMove = useCallback((e) => {
    if (stateRef.current !== 'playing') return
    const aim = pointerToAim(e)
    if (aim) aimRef.current = aim
  }, [pointerToAim])

  const handlePointerDown = useCallback((e) => {
    e.preventDefault()
    const engine = engineRef.current
    if (!engine || engine.state !== BP.STATE.PLAYING) return
    const aim = pointerToAim(e)
    if (!aim) return
    aimRef.current = aim
    engine.shoot(aim.x, aim.y)
  }, [pointerToAim])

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

  // 单 rAF：playing 时移动准星（键盘）、推进引擎、同步计时并逐帧重绘
  useEffect(() => {
    if (screen !== 'playing') return
    let last = 0
    const loop = (ts) => {
      if (!last) last = ts
      const dt = Math.min(ts - last, 100)
      last = ts
      if (stateRef.current === 'playing') {
        const keys = keysRef.current
        const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
        const dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0)
        if (dx || dy) {
          const step = (AIM_SPEED * dt) / 1000
          aimRef.current = clampAim(aimRef.current.x + dx * step, aimRef.current.y + dy * step)
        }
        engineRef.current?.tick(dt)
        const eng = engineRef.current
        if (eng) {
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
      if (engine && engine.state === BP.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(BP.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== BP.STATE.PLAYING) return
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

  // ---------- 键盘：方向键移准星，空格/Enter 射击，Esc 暂停，R 重开 ----------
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
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault()
        keysRef.current.left = true
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault()
        keysRef.current.right = true
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault()
        keysRef.current.up = true
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault()
        keysRef.current.down = true
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        engineRef.current?.shoot(aimRef.current.x, aimRef.current.y)
      }
    }
    const onKeyUp = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = false
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.up = false
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.down = false
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = BP.DIFFICULTIES[difficulty]

  return (
    <div className="bp-wrap">
      <header className="bp-header">
        <Link to="/" className="bp-back">← 返回首页</Link>
        <h1>气球射击 · Balloon Pop</h1>
      </header>

      {screen === 'start' && (
        <div className="bp-start">
          <h2>移动准星 · 点击击破 · 连击加分</h2>
          <p className="bp-rule">
            限时内气球从画面底部不断升起，移动准星点击（或按空格）击破它们。普通气球按连击加分，
            金色气球高分并加 2 秒，炸弹气球会扣分并中断连击。2.5 秒内不命中，连击自动清零。
            倒计时结束即结算，得分越高越好。
          </p>

          {hasSave && (
            <div className="bp-save-card">
              <span>
                发现未完成对局（{BP.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.score} 分 · 剩 {fmtClock(hasSave.remaining)}）
              </span>
              <span className="bp-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="bp-option-group">
            <label>难度</label>
            <div className="bp-option-btns">
              {Object.entries(BP.DIFFICULTIES).map(([key, item]) => (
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
            <p className="bp-diff-hint">
              {difficulty === 'easy' && '限时 150s · 生成较慢 · 炸弹少，适合熟悉节奏'}
              {difficulty === 'normal' && '限时 120s · 标准生成与上升速度'}
              {difficulty === 'hard' && '限时 90s · 生成更快 · 炸弹更多，考验手速'}
            </p>
          </div>

          <div className="bp-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(BP.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="bp-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · 命中 ${rec.popped}${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="bp-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="bp-hint">
            <p>操作：点击画面射击 · 方向键移动准星 · 空格射击 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 击破 {stats.balloonsPopped} 个 · 最高连击 ×{stats.maxCombo}</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="bp-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="bp-primary bp-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="bp-hud">
            <div className="bp-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="bp-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="bp-hud-item">
              <span className="label">连击</span>
              <span className={`value ${hud.combo > 1 ? 'bp-combo-hot' : ''}`}>{hud.combo}</span>
            </div>
            <div className="bp-hud-item">
              <span className="label">剩余</span>
              <span className={`value ${hud.remaining <= 10 ? 'bp-time-hot' : ''}`}>{fmtClock(hud.remaining)}</span>
            </div>
            <div className="bp-hud-item">
              <span className="label">命中</span>
              <span className="value">{hud.hits}</span>
            </div>
            <div className="bp-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div
            className="bp-board-wrap"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
          >
            <canvas
              ref={canvasRef}
              className="bp-canvas"
              role="img"
              aria-label={`气球射击：${conf.label}难度，得分 ${hud.score}，连击 ${hud.combo}，剩余 ${fmtClock(hud.remaining)}`}
            />
          </div>

          <p className={`bp-note ${screen === 'playing' ? 'bp-note-live' : ''}`} role="status">
            {note || '点击气球射击，或用方向键移动准星后按空格'}
          </p>

          <div className="bp-actions">
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="bp-overlay">
          <div className="bp-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="bp-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="bp-overlay">
          <div className="bp-overlay-card">
            <h3>时间到</h3>
            <p>得分 <strong>{overInfo.score}</strong> · 命中 {overInfo.hits} 个</p>
            <p>金色 {overInfo.golds} 个 · 炸弹 {overInfo.bombs} 个 · 最高连击 ×{overInfo.maxCombo}</p>
            {overInfo.isRecord && <p className="bp-new-record">新纪录！</p>}
            {quote.text && (
              <p className="bp-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="bp-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}，连击 ${hud.combo}，剩余 ${fmtClock(hud.remaining)}` : ''}
        {screen === 'over' && overInfo ? `游戏结束，得分 ${overInfo.score}，命中 ${overInfo.hits} 个气球` : ''}
      </div>
    </div>
  )
}
