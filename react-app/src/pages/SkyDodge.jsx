import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import SkyDodgeEngine, { SD, validateSkySave } from '../game/SkyDodgeEngine'
import './SkyDodge.css'

const SAVE_INTERVAL_MS = 4000
const STAT_DEBOUNCE_MS = 1000
const W = SD.W
const H = SD.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, meteorsDodged: 0, shieldsPicked: 0, maxElapsed: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '躲得过这一次，就躲得过下一次。',
  '陨石总有缝隙，航线由你决定。',
  '慢半拍不要紧，别慌着找出口。',
  '护盾只挡一次，专注能挡很多次。',
  '今天的每一次闪避，都是明天的直觉。',
]

// 静态星空：由下标确定性生成，避免每帧随机闪烁
const STARS = Array.from({ length: 56 }, (_, i) => {
  const a = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1
  const b = Math.abs(Math.sin(i * 78.233) * 12543.1234) % 1
  return { x: a, y: b, r: 0.6 + (i % 3) * 0.5 }
})

function fmtElapsed(sec) {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(SD.SAVE_KEY)
    if (!raw) return null
    if (raw.length > SD.SAVE_MAX_CHARS) { localStorage.removeItem(SD.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateSkySave(data)) { localStorage.removeItem(SD.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > SD.SAVE_TTL_MS) { localStorage.removeItem(SD.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(SD.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(SD.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        elapsed: Math.max(0, Math.floor(Number(rec.elapsed) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(SD.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      meteorsDodged: num(data.meteorsDodged),
      shieldsPicked: num(data.shieldsPicked),
      maxElapsed: num(data.maxElapsed),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(SD.SAVE_KEY) } catch { /* ignore */ }
}

// 手绘飞船：铜橙色机身（与冒烟脚本的跟踪色一致），机头朝上
function drawShip(ctx, x, dim) {
  const top = SD.SHIP_Y
  const bottom = SD.SHIP_Y + SD.SHIP_H
  ctx.save()
  ctx.globalAlpha = dim ? 0.35 : 1
  // 尾焰
  const flame = 4 + (Math.sin(x * 0.7 + top) + 1) * 2
  ctx.fillStyle = '#ffb347'
  ctx.beginPath()
  ctx.moveTo(x - 5, bottom)
  ctx.lineTo(x, bottom + flame)
  ctx.lineTo(x + 5, bottom)
  ctx.closePath()
  ctx.fill()
  // 机身
  const g = ctx.createLinearGradient(x - 16, top, x + 16, bottom)
  g.addColorStop(0, '#e0a060')
  g.addColorStop(1, '#9c5a2a')
  ctx.beginPath()
  ctx.moveTo(x, top)
  ctx.lineTo(x + 8, top + 11)
  ctx.lineTo(x + 16, top + 16)
  ctx.lineTo(x + 9, top + 17)
  ctx.lineTo(x + 6, bottom)
  ctx.lineTo(x - 6, bottom)
  ctx.lineTo(x - 9, top + 17)
  ctx.lineTo(x - 16, top + 16)
  ctx.lineTo(x - 8, top + 11)
  ctx.closePath()
  ctx.fillStyle = g
  ctx.fill()
  // 驾驶舱
  ctx.fillStyle = '#7fe6f5'
  ctx.beginPath()
  ctx.ellipse(x, top + 9, 3.6, 5.4, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawMeteor(ctx, m) {
  const { x, y, r, id } = m
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r)
  g.addColorStop(0, '#a3a9b6')
  g.addColorStop(1, '#3c414d')
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = g
  ctx.fill()
  ctx.fillStyle = 'rgba(40,44,54,0.55)'
  ctx.beginPath()
  ctx.arc(x - r * 0.28, y + r * 0.15, r * 0.28, 0, Math.PI * 2)
  ctx.fill()
  if (id % 2 === 0) {
    ctx.beginPath()
    ctx.arc(x + r * 0.3, y - r * 0.25, r * 0.2, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawPickup(ctx, p) {
  const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, SD.SHIELD_R)
  g.addColorStop(0, '#e2fdff')
  g.addColorStop(0.6, '#4dd6e8')
  g.addColorStop(1, '#1f8fa8')
  ctx.beginPath()
  ctx.arc(p.x, p.y, SD.SHIELD_R, 0, Math.PI * 2)
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = 'rgba(220, 255, 255, 0.9)'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.arc(p.x, p.y, SD.SHIELD_R + 2.5, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(p.x - 3.5, p.y)
  ctx.lineTo(p.x + 3.5, p.y)
  ctx.moveTo(p.x, p.y - 3.5)
  ctx.lineTo(p.x, p.y + 3.5)
  ctx.stroke()
}

/**
 * 飞行躲避页面壳：引擎快照写入 ref，单 rAF 循环驱动键盘移动 + 陨石/护盾推进 + 碰撞并逐帧重绘。
 * 状态：start | playing | paused | over | error
 */
export default function SkyDodge() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({ score: 0, shields: 0, dodged: 0 })
  const [difficulty, setDifficulty] = useState('normal')
  const [elapsed, setElapsed] = useState(0)
  const [hasSave, setHasSave] = useState(null)
  const [best, setBest] = useState(loadBest)
  const [stats, setStats] = useState(loadStats)
  const [overInfo, setOverInfo] = useState(null)
  const [pausedAuto, setPausedAuto] = useState(false)
  const [note, setNote] = useState('')
  const [quote, setQuote] = useState({ text: '', from: '', source: 'local' })

  const engineRef = useRef(null)
  const canvasRef = useRef(null)
  const ctxRef = useRef(null)
  const stateRef = useRef('start')
  const rafRef = useRef(0)
  const keysRef = useRef({ left: false, right: false })
  const pointerActiveRef = useRef(false)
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
        setQuote({ text: data.hitokoto, from: data.from || '', source: 'hitokoto' })
        return
      }
    } catch { /* fallthrough */ }
    setQuote({ text: FALLBACK_QUOTES[Math.floor(Math.random() * FALLBACK_QUOTES.length)], from: '', source: 'local' })
  }, [])

  const flushStats = useCallback(() => {
    if (statTimerRef.current) { clearTimeout(statTimerRef.current); statTimerRef.current = null }
    if (!statDirtyRef.current) return
    statDirtyRef.current = false
    try { localStorage.setItem(SD.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== SD.STATE.PLAYING && st !== SD.STATE.PAUSED) return
    if (engine.score <= 0 && engine.meteors.length === 0) return
    try {
      const snap = engine.getSnapshot()
      const str = JSON.stringify(snap)
      if (str.length <= SD.SAVE_MAX_CHARS) localStorage.setItem(SD.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#0c1326')
    bg.addColorStop(0.55, '#141c33')
    bg.addColorStop(1, '#1d1a2e')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    for (const s of STARS) {
      ctx.beginPath()
      ctx.arc(s.x * W, s.y * H * 0.9, s.r, 0, Math.PI * 2)
      ctx.fill()
    }

    const eng = engineRef.current
    if (!eng) return
    for (const m of eng.meteors) drawMeteor(ctx, m)
    for (const p of eng.pickups) drawPickup(ctx, p)

    if (eng.shields > 0) {
      ctx.strokeStyle = 'rgba(77, 214, 232, 0.55)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(eng.shipX, SD.SHIP_Y + SD.SHIP_H / 2, 26, 0, Math.PI * 2)
      ctx.stroke()
    }
    const blink = eng.invulnerable && Math.floor(eng.elapsed * 10) % 2 === 0
    drawShip(ctx, eng.shipX, blink)
  }, [])

  // ---------- 结算：最佳 / 埋点 / 番茄钟 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, elapsed: durSec, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(SD.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      meteorsDodged: prevStats.meteorsDodged + info.meteorsDodged,
      shieldsPicked: prevStats.shieldsPicked + info.shieldsPicked,
      maxElapsed: Math.max(prevStats.maxElapsed, durSec),
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= SD.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'sky-dodge',
            win: false,
            level: `${SD.DIFFICULTIES[diff].label} · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new SkyDodgeEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      setHud((prev) => (
        prev.score === snap.score && prev.shields === snap.shields && prev.dodged === snap.meteorsDodged
          ? prev
          : { score: snap.score, shields: snap.shields, dodged: snap.meteorsDodged }
      ))
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'shield-pick') {
          setNote(`拾取护盾！当前 ${evt.shields} 层`)
        } else if (evt.type === 'shield-break') {
          setNote('护盾破碎！进入短暂无敌')
        } else if (evt.type === 'hit') {
          setNote('被陨石击中')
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
    keysRef.current = { left: false, right: false }
    pointerActiveRef.current = false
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
    keysRef.current = { left: false, right: false }
    pointerActiveRef.current = false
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

  const pointerToX = useCallback((e) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    if (!rect.width) return null
    return (e.clientX - rect.left) * (W / rect.width)
  }, [])

  const handlePointerDown = useCallback((e) => {
    const engine = engineRef.current
    if (!engine || engine.state !== SD.STATE.PLAYING) return
    pointerActiveRef.current = true
    const x = pointerToX(e)
    if (x != null) engine.setShipX(x)
  }, [pointerToX])

  const handlePointerMove = useCallback((e) => {
    if (!pointerActiveRef.current) return
    const engine = engineRef.current
    if (!engine || engine.state !== SD.STATE.PLAYING) return
    const x = pointerToX(e)
    if (x != null) engine.setShipX(x)
  }, [pointerToX])

  const handlePointerUp = useCallback(() => {
    pointerActiveRef.current = false
  }, [])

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

  // 单 rAF：playing 时推进引擎（键盘 + 陨石 + 碰撞）、计时、周期存档并逐帧重绘
  useEffect(() => {
    if (screen !== 'playing') return
    let last = 0
    const loop = (ts) => {
      if (!last) last = ts
      const dt = Math.min(ts - last, 100)
      last = ts
      if (stateRef.current === 'playing') {
        engineRef.current?.tick(dt, keysRef.current)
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
      if (engine && engine.state === SD.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(SD.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== SD.STATE.PLAYING) return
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

  // 指针拖拽：move / up 挂在 window，避免移出画布后卡住
  useEffect(() => {
    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerUp)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
    }
  }, [handlePointerMove, handlePointerUp])

  // ---------- 键盘：←/→ 或 A/D 移动，Esc 暂停，R 重开 ----------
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
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault()
        keysRef.current.left = true
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault()
        keysRef.current.right = true
      }
    }
    const onKeyUp = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = false
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = SD.DIFFICULTIES[difficulty]

  return (
    <div className="sd-wrap">
      <header className="sd-header">
        <Link to="/" className="sd-back">← 返回首页</Link>
        <h1>飞行躲避 · Sky Dodge</h1>
      </header>

      {screen === 'start' && (
        <div className="sd-start">
          <h2>左右穿梭飞船 · 躲开陨石 · 拾取护盾</h2>
          <p className="sd-rule">
            陨石从顶部不断落下，控制底部飞船左右移动躲开它们。轨迹上的青色护盾可以拾取，
            最多叠 2 层，被撞时消耗一层并获得短暂无敌；没有护盾时被撞即结束。
            存活越久陨石落得越快、来得越密，得分随生存时间累积。
          </p>

          {hasSave && (
            <div className="sd-save-card">
              <span>
                发现未完成对局（{SD.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.score} 分 · {hasSave.shields} 护盾）
              </span>
              <span className="sd-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="sd-option-group">
            <label>难度</label>
            <div className="sd-option-btns">
              {Object.entries(SD.DIFFICULTIES).map(([key, item]) => (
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
            <p className="sd-diff-hint">
              {difficulty === 'easy' && '陨石较慢较疏 · 飞船灵活 · 计分 10 分/秒，适合热身'}
              {difficulty === 'normal' && '标准速度与密度 · 计分 14 分/秒'}
              {difficulty === 'hard' && '陨石更快更密 · 计分 18 分/秒，挑战极限'}
            </p>
          </div>

          <div className="sd-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(SD.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="sd-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · 存活 ${fmtElapsed(rec.elapsed)}${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="sd-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="sd-hint">
            <p>操作：拖动画面 / 鼠标控制飞船，或键盘 ← →（A D）· Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 躲过陨石 {stats.meteorsDodged} 颗 · 最长存活 {fmtElapsed(stats.maxElapsed)}</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="sd-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="sd-primary sd-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="sd-hud">
            <div className="sd-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="sd-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="sd-hud-item">
              <span className="label">护盾</span>
              <span className={`value ${hud.shields > 0 ? 'sd-shield-hot' : ''}`}>{hud.shields}</span>
            </div>
            <div className="sd-hud-item">
              <span className="label">用时</span>
              <span className="value">{fmtElapsed(elapsed)}</span>
            </div>
            <div className="sd-hud-item">
              <span className="label">躲过</span>
              <span className="value">{hud.dodged}</span>
            </div>
            <div className="sd-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div
            className="sd-board-wrap"
            onPointerDown={handlePointerDown}
          >
            <canvas
              ref={canvasRef}
              className="sd-canvas"
              role="img"
              aria-label={`飞行躲避：${conf.label}难度，得分 ${hud.score}，护盾 ${hud.shields}，躲过 ${hud.dodged} 颗陨石`}
            />
          </div>

          <p className={`sd-note ${screen === 'playing' ? 'sd-note-live' : ''}`} role="status">
            {note || '拖动画面或按 ← → 移动飞船'}
          </p>

          <div className="sd-actions">
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="sd-overlay">
          <div className="sd-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="sd-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="sd-overlay">
          <div className="sd-overlay-card">
            <h3>本局结束</h3>
            <p>得分 <strong>{overInfo.score}</strong> · 存活 {fmtElapsed(overInfo.elapsed)}</p>
            <p>躲过 {overInfo.meteorsDodged} 颗陨石 · 拾取 {overInfo.shieldsPicked} 个护盾</p>
            {overInfo.isRecord && <p className="sd-new-record">新纪录！</p>}
            {quote.text && (
              <p className="sd-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="sd-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}，护盾 ${hud.shields}，躲过 ${hud.dodged} 颗陨石` : ''}
        {screen === 'over' && overInfo ? `游戏结束，得分 ${overInfo.score}，存活 ${fmtElapsed(overInfo.elapsed)}` : ''}
      </div>
    </div>
  )
}
