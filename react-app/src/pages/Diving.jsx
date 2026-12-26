import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import DivingEngine, { DIVE, STATE, DIFFICULTIES, validateDivingSave } from '../game/DivingEngine'
import './Diving.css'

const SAVE_INTERVAL_MS = 2000
const STAT_DEBOUNCE_MS = 1000
const W = DIVE.W
const H = DIVE.H
const CURSOR_COLOR = '#f59e0b'
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, pearls: 0, bubbles: 0, hits: 0, maxCombo: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '别贪那颗珍珠，先看氧气。',
  '越往下越暗，也越要稳。',
  '气泡不是每次都在，遇到了就吃掉。',
  '撞一下没关系，别连撞。',
  '深海不会等你，但会奖励耐心。',
]

const DIFF_HINTS = {
  easy: '目标 220m · 耗氧慢 · 岩石 -20 氧',
  normal: '目标 320m · 标准耗氧 · 岩石 -25 氧',
  hard: '目标 420m · 耗氧快 · 岩石 -30 氧',
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(DIVE.SAVE_KEY)
    if (!raw) return null
    if (raw.length > DIVE.SAVE_MAX_CHARS) { localStorage.removeItem(DIVE.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateDivingSave(data)) { localStorage.removeItem(DIVE.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > DIVE.SAVE_TTL_MS) { localStorage.removeItem(DIVE.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(DIVE.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(DIVE.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        depth: Math.max(0, Math.round(Number(rec.depth) || 0)),
        pearls: Math.max(0, Math.floor(Number(rec.pearls) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(DIVE.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      pearls: num(data.pearls),
      bubbles: num(data.bubbles),
      hits: num(data.hits),
      maxCombo: num(data.maxCombo),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(DIVE.SAVE_KEY) } catch { /* ignore */ }
}

/**
 * 潜水页面壳：引擎快照写入 ref，单 rAF 推进下潜、障碍与氧气并重绘。
 * 指针横向拖动/点击移动潜水员，← → 键同样可移动；Esc 暂停，R 重开。
 * 状态：start | playing | paused | over | error
 */
export default function Diving() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({
    score: 0,
    depth: 0,
    oxygen: DIFFICULTIES.normal.oxygen,
    combo: 0,
    pearls: 0,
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
  const cursorRef = useRef({ x: W / 2, y: H * 0.6, active: false })
  const flashRef = useRef({ at: 0, color: '#38bdf8' })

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
    try { localStorage.setItem(DIVE.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (str.length <= DIVE.SAVE_MAX_CHARS) localStorage.setItem(DIVE.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const eng = engineRef.current
    const now = performance.now()
    const t = now / 1000

    // 深海渐变
    const sea = ctx.createLinearGradient(0, 0, 0, H)
    sea.addColorStop(0, '#0e7490')
    sea.addColorStop(0.55, '#075985')
    sea.addColorStop(1, '#082f49')
    ctx.fillStyle = sea
    ctx.fillRect(0, 0, W, H)

    // 顶部光束
    ctx.save()
    ctx.globalAlpha = 0.1
    ctx.fillStyle = '#e0f2fe'
    for (let i = 0; i < 4; i += 1) {
      const baseX = 40 + i * 120 + Math.sin(t * 0.4 + i) * 14
      ctx.beginPath()
      ctx.moveTo(baseX, 0)
      ctx.lineTo(baseX + 34, 0)
      ctx.lineTo(baseX + 96, H)
      ctx.lineTo(baseX + 30, H)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()

    // 环境气泡（固定数量，时间驱动上升）
    ctx.fillStyle = 'rgba(186, 230, 253, 0.45)'
    for (let i = 0; i < 16; i += 1) {
      const bx = ((i * 71 + 23) % W)
      const speed = 22 + (i % 5) * 9
      const by = H - ((t * speed + i * 53) % (H + 24))
      const br = 1.5 + (i % 3) * 0.9
      ctx.beginPath()
      ctx.arc(bx, by, br, 0, Math.PI * 2)
      ctx.fill()
    }

    // 深度刻度（右侧）
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)'
    ctx.lineWidth = 1
    for (let i = 1; i < 5; i += 1) {
      const y = (H / 5) * i
      ctx.beginPath()
      ctx.moveTo(W - 14, y)
      ctx.lineTo(W - 4, y)
      ctx.stroke()
    }

    // 受击/收集闪光
    const flash = flashRef.current
    const flashAge = (now - flash.at) / 1000
    if (flash.at > 0 && flashAge < 0.35) {
      ctx.fillStyle = flash.color
      ctx.globalAlpha = 0.22 * (1 - flashAge / 0.35)
      ctx.fillRect(0, 0, W, H)
      ctx.globalAlpha = 1
    }

    if (!eng) return

    // 目标深度进度条
    const pw = 200
    const px0 = (W - pw) / 2
    ctx.fillStyle = 'rgba(186, 230, 253, 0.25)'
    ctx.fillRect(px0, 12, pw, 6)
    ctx.fillStyle = '#22d3ee'
    ctx.fillRect(px0, 12, pw * Math.min(1, eng.depth / eng.goalDepth), 6)

    // 障碍
    for (const ob of eng.obstacles) {
      if (ob.type === 'rock') {
        ctx.fillStyle = '#64748b'
        ctx.beginPath()
        ctx.arc(ob.x, ob.y, ob.r, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#475569'
        ctx.beginPath()
        ctx.arc(ob.x - 3, ob.y + 2, ob.r * 0.55, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = 'rgba(226, 232, 240, 0.35)'
        ctx.beginPath()
        ctx.arc(ob.x + 3, ob.y - 4, ob.r * 0.28, 0, Math.PI * 2)
        ctx.fill()
      } else if (ob.type === 'pearl') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
        ctx.beginPath()
        ctx.arc(ob.x, ob.y, ob.r + 3, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#f8fafc'
        ctx.beginPath()
        ctx.arc(ob.x, ob.y, ob.r, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = 'rgba(148, 163, 184, 0.7)'
        ctx.beginPath()
        ctx.arc(ob.x - 2, ob.y - 2, ob.r * 0.4, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(ob.x, ob.y, ob.r, 0, Math.PI * 2)
        ctx.stroke()
        ctx.fillStyle = 'rgba(125, 211, 252, 0.35)'
        ctx.fill()
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
        ctx.beginPath()
        ctx.arc(ob.x - 3, ob.y - 3, ob.r * 0.3, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 潜水员（受击无敌帧闪烁）
    const blink = eng.invuln > 0 && Math.floor(now / 80) % 2 === 0
    const dx = eng.x
    const dy = DIVE.DIVER_Y
    ctx.save()
    ctx.globalAlpha = blink ? 0.45 : 1
    // 身体
    ctx.fillStyle = '#38bdf8'
    ctx.beginPath()
    ctx.ellipse(dx, dy + 2, DIVE.DIVER_R * 0.9, DIVE.DIVER_R * 1.15, 0, 0, Math.PI * 2)
    ctx.fill()
    // 呼吸面罩
    ctx.fillStyle = '#e0f2fe'
    ctx.beginPath()
    ctx.arc(dx, dy - 4, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#0f172a'
    ctx.beginPath()
    ctx.arc(dx - 1.5, dy - 4.5, 1.4, 0, Math.PI * 2)
    ctx.fill()
    // 脚蹼
    ctx.fillStyle = '#fbbf24'
    ctx.beginPath()
    ctx.moveTo(dx - 5, dy + 13)
    ctx.lineTo(dx - 9, dy + 21)
    ctx.lineTo(dx - 1, dy + 16)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(dx + 5, dy + 13)
    ctx.lineTo(dx + 9, dy + 21)
    ctx.lineTo(dx + 1, dy + 16)
    ctx.closePath()
    ctx.fill()
    ctx.restore()

    // 氧气条
    const barW = 120
    const barX = 14
    const barY = 24
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)'
    ctx.fillRect(barX - 2, barY - 2, barW + 4, 10)
    const oRatio = Math.max(0, Math.min(1, eng.oxygen / DIVE.OXYGEN_MAX))
    ctx.fillStyle = oRatio > 0.5 ? '#22d3ee' : oRatio > 0.25 ? '#fbbf24' : '#ef4444'
    ctx.fillRect(barX, barY, barW * oRatio, 6)

    // 触控游标（#f59e0b，供交互冒烟按颜色质心跟踪）
    const cur = cursorRef.current
    if (cur.active) {
      ctx.strokeStyle = CURSOR_COLOR
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(cur.x, cur.y, 10, 0, Math.PI * 2)
      ctx.stroke()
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
        [diff]: { score: info.score, depth: info.depth, pearls: info.pearls, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(DIVE.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prev = statsRef.current
    const nextStats = {
      plays: prev.plays,
      gamesOver: prev.gamesOver + 1,
      bestScore: Math.max(prev.bestScore, info.score),
      pearls: prev.pearls + info.pearls,
      bubbles: prev.bubbles + info.bubbles,
      hits: prev.hits + info.hits,
      maxCombo: Math.max(prev.maxCombo, info.maxCombo),
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= DIVE.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'diving',
            win: info.won,
            level: `${DIFFICULTIES[diff].label} · ${info.depth}m · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new DivingEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      setHud((prev) => {
        const next = {
          score: snap.score,
          depth: Math.floor(snap.depth),
          oxygen: Math.ceil(snap.oxygen),
          combo: snap.combo,
          pearls: snap.pearls,
        }
        return prev.score === next.score && prev.depth === next.depth && prev.oxygen === next.oxygen
          && prev.combo === next.combo && prev.pearls === next.pearls ? prev : next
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
    if (evt.type === 'pearl') {
      flashRef.current = { at: performance.now(), color: '#f8fafc' }
      setNote(`珍珠 +${evt.gain} 分 · 连击 ${evt.combo} · 第 ${evt.pearls} 颗`)
    } else if (evt.type === 'hit') {
      flashRef.current = { at: performance.now(), color: '#ef4444' }
      setNote(`撞到岩石！氧气剩 ${Math.ceil(evt.oxygen)} · 连击清零`)
    } else if (evt.type === 'bubble') {
      flashRef.current = { at: performance.now(), color: '#22d3ee' }
      setNote(`吃到气泡 · 氧气回升至 ${evt.oxygen}`)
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
    keysRef.current = { left: false, right: false }
    cursorRef.current = { x: W / 2, y: H * 0.6, active: false }
    flashRef.current = { at: 0, color: '#38bdf8' }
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
        const dir = (k.right ? 1 : 0) - (k.left ? 1 : 0)
        if (engine && dir !== 0) engine.setMove(dir)
        engine?.tick(dt)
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
        try { localStorage.setItem(DIVE.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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

  // 指针：映射为潜水员目标横坐标与触控游标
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
    engineRef.current?.setTargetX(p.x)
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

  // ---------- 键盘：← → / A D 移动，Esc 暂停，R 重开 ----------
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
        cursorRef.current = { ...cursorRef.current, active: false }
        engineRef.current?.setMove(-1)
      } else if (key === 'ArrowRight' || key === 'd') {
        e.preventDefault()
        keysRef.current.right = true
        cursorRef.current = { ...cursorRef.current, active: false }
        engineRef.current?.setMove(1)
      }
    }
    const onKeyUp = (e) => {
      const key = keyOf(e)
      if (key === 'ArrowLeft' || key === 'a') {
        keysRef.current.left = false
        if (!keysRef.current.right) engineRef.current?.setMove(0)
      } else if (key === 'ArrowRight' || key === 'd') {
        keysRef.current.right = false
        if (!keysRef.current.left) engineRef.current?.setMove(0)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = DIFFICULTIES[difficulty]
  const defaultNote = `已下潜 ${hud.depth} m / ${conf.goalDepth} m · 氧气 ${hud.oxygen}%`

  return (
    <div className="dv-wrap">
      <header className="dv-header">
        <Link to="/" className="dv-back">← 返回首页</Link>
        <h1>潜水 · Diving</h1>
      </header>

      {screen === 'start' && (
        <div className="dv-start">
          <h2>下潜 · 收集 · 别让氧气见底</h2>
          <p className="dv-rule">
            潜水员会持续下潜，岩石、珍珠与气泡从下方迎面升起。左右移动（拖动或方向键）去接珍珠与气泡，避开岩石。
            珍珠连续收集有连击加成，气泡能补充氧气，撞到岩石会扣氧并清空连击，随后有短暂无敌。
            氧气耗尽即结束，抵达目标深度即完成下潜并按剩余氧气加分。
          </p>

          {hasSave && (
            <div className="dv-save-card">
              <span>
                发现未完成对局（{DIFFICULTIES[hasSave.difficulty]?.label} · {Math.floor(hasSave.depth)}m · 氧气 {Math.ceil(hasSave.oxygen)}%）
              </span>
              <span className="dv-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="dv-option-group">
            <label>难度</label>
            <div className="dv-option-btns">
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
            <p className="dv-diff-hint">{DIFF_HINTS[difficulty]}</p>
          </div>

          <div className="dv-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="dv-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · ${rec.depth}m · 珍珠 ${rec.pearls}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="dv-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="dv-hint">
            <p>操作：拖动 / ← → · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 珍珠 {stats.pearls} · 气泡 {stats.bubbles} · 撞击 {stats.hits} · 最高连击 {stats.maxCombo}</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="dv-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="dv-primary dv-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="dv-hud">
            <div className="dv-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="dv-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="dv-hud-item">
              <span className="label">深度</span>
              <span className="value">{hud.depth}/{conf.goalDepth}</span>
            </div>
            <div className="dv-hud-item">
              <span className="label">氧气</span>
              <span className={`value ${hud.oxygen <= 25 ? 'dv-danger' : ''}`}>{hud.oxygen}%</span>
            </div>
            <div className="dv-hud-item">
              <span className="label">连击</span>
              <span className="value">{hud.combo}</span>
            </div>
            <div className="dv-hud-item">
              <span className="label">珍珠</span>
              <span className="value">{hud.pearls}</span>
            </div>
          </div>

          <div className="dv-board-wrap">
            <canvas
              ref={canvasRef}
              className="dv-canvas"
              role="img"
              aria-label={`潜水：${conf.label}难度，得分 ${hud.score}，已下潜 ${hud.depth}/${conf.goalDepth} 米，氧气 ${hud.oxygen}%，连击 ${hud.combo}，珍珠 ${hud.pearls}。左右移动避开岩石、收集珍珠与气泡，Esc 暂停`}
            />
          </div>

          <p className={`dv-note ${screen === 'playing' ? 'dv-note-live' : ''}`} role="status">
            {note || defaultNote}
          </p>

          <div className="dv-actions">
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="dv-overlay">
          <div className="dv-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="dv-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="dv-overlay">
          <div className="dv-overlay-card">
            <h3>
              {overInfo.reason === 'finish' ? '完成下潜' : '氧气耗尽'}
            </h3>
            <p>得分 <strong>{overInfo.score}</strong> · {overInfo.won ? '胜利' : '未能完成'}</p>
            <p>深度 {overInfo.depth} m · 珍珠 {overInfo.pearls} · 最高连击 {overInfo.maxCombo}</p>
            <p>气泡 {overInfo.bubbles} · 撞击 {overInfo.hits} · 用时 {Math.round(overInfo.elapsed)} 秒</p>
            {overInfo.isRecord && <p className="dv-new-record">新纪录！</p>}
            {quote.text && (
              <p className="dv-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="dv-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `已下潜 ${hud.depth} 米，氧气 ${hud.oxygen}%，连击 ${hud.combo}，珍珠 ${hud.pearls}` : ''}
        {screen === 'over' && overInfo ? `下潜结束，得分 ${overInfo.score}，深度 ${overInfo.depth} 米，${overInfo.won ? '完成下潜' : '氧气耗尽'}` : ''}
      </div>
    </div>
  )
}
