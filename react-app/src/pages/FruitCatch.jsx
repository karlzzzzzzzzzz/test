import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import FruitCatchEngine, { FC, validateFruitSave } from '../game/FruitCatchEngine'
import './FruitCatch.css'

const SAVE_INTERVAL_MS = 4000
const STAT_DEBOUNCE_MS = 1000
const W = FC.W
const H = FC.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, fruitsCaught: 0, bombsHit: 0, maxCombo: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '稳住手，眼盯高处，果子自然落进篮里。',
  '偶尔漏接一颗不要紧，别让连击碎了心气。',
  '篮子的宽度是有限的，专注却没有边界。',
  '慢一点接住，比快一点错过更划算。',
  '今天的每一次抬手，都是明天的肌肉记忆。',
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
    const raw = localStorage.getItem(FC.SAVE_KEY)
    if (!raw) return null
    if (raw.length > FC.SAVE_MAX_CHARS) { localStorage.removeItem(FC.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateFruitSave(data)) { localStorage.removeItem(FC.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > FC.SAVE_TTL_MS) { localStorage.removeItem(FC.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(FC.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(FC.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        maxCombo: Math.max(0, Math.floor(Number(rec.maxCombo) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(FC.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      fruitsCaught: num(data.fruitsCaught),
      bombsHit: num(data.bombsHit),
      maxCombo: num(data.maxCombo),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(FC.SAVE_KEY) } catch { /* ignore */ }
}

// 手绘圆角矩形，避免依赖 Canvas roundRect 兼容性
function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.lineTo(x + w - rr, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
  ctx.lineTo(x + w, y + h - rr)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  ctx.lineTo(x + rr, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
  ctx.lineTo(x, y + rr)
  ctx.quadraticCurveTo(x, y, x + rr, y)
  ctx.closePath()
}

function drawItem(ctx, it) {
  const { x, y, kind } = it
  if (kind === 'bomb') {
    ctx.beginPath()
    ctx.arc(x, y, FC.ITEM_R, 0, Math.PI * 2)
    const g = ctx.createRadialGradient(x - 3, y - 3, 2, x, y, FC.ITEM_R)
    g.addColorStop(0, '#4a4a55')
    g.addColorStop(1, '#14141c')
    ctx.fillStyle = g
    ctx.fill()
    // 引线与火花
    ctx.strokeStyle = '#8a6a3a'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(x, y - FC.ITEM_R)
    ctx.quadraticCurveTo(x + 4, y - FC.ITEM_R - 6, x + 2, y - FC.ITEM_R - 9)
    ctx.stroke()
    ctx.fillStyle = '#ffb347'
    ctx.beginPath()
    ctx.arc(x + 2, y - FC.ITEM_R - 10, 2.4, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  const body = kind === 'gold' ? '#ffcf3f' : '#ef5b5b'
  const shade = kind === 'gold' ? '#e0a800' : '#b83b3b'
  ctx.beginPath()
  ctx.arc(x, y, FC.ITEM_R, 0, Math.PI * 2)
  const g = ctx.createRadialGradient(x - 3, y - 4, 2, x, y, FC.ITEM_R)
  g.addColorStop(0, kind === 'gold' ? '#fff1a8' : '#ff9c9c')
  g.addColorStop(1, body)
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = shade
  ctx.lineWidth = 1
  ctx.stroke()
  // 叶子
  ctx.fillStyle = '#4caf50'
  ctx.beginPath()
  ctx.ellipse(x + 2, y - FC.ITEM_R - 1, 4, 2, -0.6, 0, Math.PI * 2)
  ctx.fill()
  if (kind === 'gold') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.beginPath()
    ctx.arc(x - 4, y - 4, 2, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawBasket(ctx, x, basketW) {
  const bw = basketW
  const bh = FC.BASKET_H
  const bx = x - bw / 2
  const by = FC.BASKET_Y
  // 篮身
  const g = ctx.createLinearGradient(bx, by, bx, by + bh)
  g.addColorStop(0, '#b5763a')
  g.addColorStop(1, '#7a4a1e')
  roundRectPath(ctx, bx, by, bw, bh, 6)
  ctx.fillStyle = g
  ctx.fill()
  // 上沿亮色
  ctx.fillStyle = '#d89a52'
  ctx.fillRect(bx + 3, by + 1, bw - 6, 3)
  // 编织纹
  ctx.strokeStyle = 'rgba(60, 32, 10, 0.5)'
  ctx.lineWidth = 1
  for (let i = 1; i < 4; i += 1) {
    ctx.beginPath()
    ctx.moveTo(bx + 2, by + 4 + i * 4)
    ctx.lineTo(bx + bw - 2, by + 4 + i * 4)
    ctx.stroke()
  }
}

/**
 * 接水果页面壳：引擎快照写入 ref，单 rAF 循环驱动键盘移动 + 物理 + 生成 + 碰撞并逐帧重绘。
 * 状态：start | playing | paused | over | error
 */
export default function FruitCatch() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({ score: 0, lives: 3, combo: 0 })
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
    try { localStorage.setItem(FC.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== FC.STATE.PLAYING && st !== FC.STATE.PAUSED) return
    if (engine.score <= 0 && engine.items.length === 0) return
    try {
      const snap = engine.getSnapshot()
      const str = JSON.stringify(snap)
      if (str.length <= FC.SAVE_MAX_CHARS) localStorage.setItem(FC.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#1a2340')
    bg.addColorStop(0.6, '#2a3358')
    bg.addColorStop(1, '#3a2f4a')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // 远景光斑
    ctx.fillStyle = 'rgba(255,255,255,0.06)'
    ctx.beginPath(); ctx.arc(60, 80, 36, 0, Math.PI * 2); ctx.fill()
    ctx.beginPath(); ctx.arc(300, 120, 24, 0, Math.PI * 2); ctx.fill()

    // 底部地面
    const ground = ctx.createLinearGradient(0, FC.BASKET_Y + FC.BASKET_H, 0, H)
    ground.addColorStop(0, '#5a4632')
    ground.addColorStop(1, '#2c2018')
    ctx.fillStyle = ground
    ctx.fillRect(0, FC.BASKET_Y + FC.BASKET_H, W, H - (FC.BASKET_Y + FC.BASKET_H))
    ctx.fillStyle = 'rgba(255,220,170,0.35)'
    ctx.fillRect(0, FC.BASKET_Y + FC.BASKET_H, W, 2)

    const eng = engineRef.current
    if (!eng) return
    for (const it of eng.items) drawItem(ctx, it)
    drawBasket(ctx, eng.basketX, eng.basketW)
  }, [])

  // ---------- 结算：最佳 / 埋点 / 番茄钟 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, maxCombo: info.maxCombo, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(FC.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      fruitsCaught: prevStats.fruitsCaught + info.fruitsCaught,
      bombsHit: prevStats.bombsHit + info.bombsHit,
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

    if (!sessionSettledRef.current && durSec >= FC.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'fruit-catch',
            win: false,
            level: `${FC.DIFFICULTIES[diff].label} · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new FruitCatchEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      setHud((prev) => (
        prev.score === snap.score && prev.lives === snap.lives && prev.combo === snap.combo
          ? prev
          : { score: snap.score, lives: snap.lives, combo: snap.combo }
      ))
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'catch') {
          setNote(evt.kind === 'gold' ? `金色水果！+${evt.gain} 分` : `接住了，+${evt.gain} 分`)
        } else if (evt.type === 'bomb') {
          setNote('炸弹！失去一条命，连击清零')
        } else if (evt.type === 'miss') {
          setNote('漏接一颗，连击清零')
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
    if (!engine || engine.state !== FC.STATE.PLAYING) return
    pointerActiveRef.current = true
    const x = pointerToX(e)
    if (x != null) engine.setBasketX(x)
  }, [pointerToX])

  const handlePointerMove = useCallback((e) => {
    if (!pointerActiveRef.current) return
    const engine = engineRef.current
    if (!engine || engine.state !== FC.STATE.PLAYING) return
    const x = pointerToX(e)
    if (x != null) engine.setBasketX(x)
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

  // 单 rAF：playing 时推进引擎（键盘 + 物理）、计时、周期存档并逐帧重绘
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
      if (engine && engine.state === FC.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(FC.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== FC.STATE.PLAYING) return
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

  const conf = FC.DIFFICULTIES[difficulty]

  return (
    <div className="fc-wrap">
      <header className="fc-header">
        <Link to="/" className="fc-back">← 返回首页</Link>
        <h1>接水果 · Fruit Catch</h1>
      </header>

      {screen === 'start' && (
        <div className="fc-start">
          <h2>左右移动篮子 · 接住水果躲开炸弹</h2>
          <p className="fc-rule">
            水果从顶部不断落下，用篮子接住就能得分；连续接住会触发连击加成，金色水果分值更高。
            接到炸弹会扣一条命并清零连击，漏接水果只清零连击不扣命。时间越久下落越快、炸弹越多，
            生命耗尽即结束。
          </p>

          {hasSave && (
            <div className="fc-save-card">
              <span>
                发现未完成对局（{FC.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.score} 分 · {hasSave.lives} 命）
              </span>
              <span className="fc-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="fc-option-group">
            <label>难度</label>
            <div className="fc-option-btns">
              {Object.entries(FC.DIFFICULTIES).map(([key, item]) => (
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
            <p className="fc-diff-hint">
              {difficulty === 'easy' && '4 条命 · 宽篮子 · 下落较慢，适合热身'}
              {difficulty === 'normal' && '3 条命 · 标准篮子与节奏'}
              {difficulty === 'hard' && '3 条命 · 窄篮子 · 下落更快，炸弹更多'}
            </p>
          </div>

          <div className="fc-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(FC.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="fc-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · ${rec.maxCombo} 连击${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="fc-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="fc-hint">
            <p>操作：拖动画面 / 鼠标移动篮子，或键盘 ← →（A D）· Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 接住 {stats.fruitsCaught} 颗 · 最高连击 {stats.maxCombo}</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="fc-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="fc-primary fc-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="fc-hud">
            <div className="fc-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="fc-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="fc-hud-item">
              <span className="label">连击</span>
              <span className={`value ${hud.combo >= 3 ? 'fc-combo-hot' : ''}`}>×{hud.combo}</span>
            </div>
            <div className="fc-hud-item">
              <span className="label">生命</span>
              <span className="value">{hud.lives}</span>
            </div>
            <div className="fc-hud-item">
              <span className="label">用时</span>
              <span className="value">{fmtElapsed(elapsed)}</span>
            </div>
            <div className="fc-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div
            className="fc-board-wrap"
            onPointerDown={handlePointerDown}
          >
            <canvas
              ref={canvasRef}
              className="fc-canvas"
              role="img"
              aria-label={`接水果：${conf.label}难度，得分 ${hud.score}，连击 ${hud.combo}，生命 ${hud.lives}`}
            />
          </div>

          <p className={`fc-note ${screen === 'playing' ? 'fc-note-live' : ''}`} role="status">
            {note || '拖动画面或按 ← → 移动篮子'}
          </p>

          <div className="fc-actions">
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="fc-overlay">
          <div className="fc-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="fc-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="fc-overlay">
          <div className="fc-overlay-card">
            <h3>本局结束</h3>
            <p>得分 <strong>{overInfo.score}</strong> · 最高连击 {overInfo.maxCombo}</p>
            <p>接住 {overInfo.fruitsCaught} 颗 · 踩雷 {overInfo.bombsHit} 次 · 用时 {fmtElapsed(overInfo.elapsed)}</p>
            {overInfo.isRecord && <p className="fc-new-record">新纪录！</p>}
            {quote.text && (
              <p className="fc-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="fc-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}，连击 ${hud.combo}，生命 ${hud.lives}` : ''}
        {screen === 'over' && overInfo ? `游戏结束，得分 ${overInfo.score}，最高连击 ${overInfo.maxCombo}` : ''}
      </div>
    </div>
  )
}
