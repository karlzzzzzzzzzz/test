import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ArcheryEngine, { AR, validateArcherySave } from '../game/ArcheryEngine'
import './Archery.css'

const SAVE_INTERVAL_MS = 4000
const STAT_DEBOUNCE_MS = 1000
const AIM_KEY_SPEED = 220
const W = AR.W
const H = AR.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, hits: 0, bullseyes: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '风会告诉你方向，剩下的交给手感。',
  '先读风，再瞄准，最后才是放箭。',
  '一箭不中是偏移，十箭不中是节奏。',
  '越远的靶，越考验你等风停的耐心。',
  '把呼吸放慢，靶心就会变大。',
]

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec || 0))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function windLabel(wind) {
  if (!Number.isFinite(wind) || Math.abs(wind) < 0.12) return '无风'
  if (wind < 0) return wind <= -0.6 ? '←← 强风' : '← 微风'
  return wind >= 0.6 ? '强风 →→' : '微风 →'
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(AR.SAVE_KEY)
    if (!raw) return null
    if (raw.length > AR.SAVE_MAX_CHARS) { localStorage.removeItem(AR.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateArcherySave(data)) { localStorage.removeItem(AR.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > AR.SAVE_TTL_MS) { localStorage.removeItem(AR.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(AR.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(AR.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        hits: Math.max(0, Math.floor(Number(rec.hits) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(AR.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      hits: num(data.hits),
      bullseyes: num(data.bullseyes),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(AR.SAVE_KEY) } catch { /* ignore */ }
}

/**
 * 射箭页面壳：引擎快照写入 ref，单 rAF 循环驱动箭矢飞行 / 命中判定并逐帧重绘；
 * 指针拖动瞄准、点击画布或空格射箭；键盘 ← → ↑ ↓ / WASD 微调准星。
 * 状态：start | playing | paused | over | error
 */
export default function Archery() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({
    score: 0,
    remaining: AR.DIFFICULTIES.normal.limit,
    arrows: 0,
    hits: 0,
    streak: 0,
    wind: 0,
    cooldownReady: true,
  })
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
  const keysRef = useRef({ left: false, right: false, up: false, down: false })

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
    try { localStorage.setItem(AR.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== AR.STATE.PLAYING && st !== AR.STATE.PAUSED) return
    if (engine.score <= 0 && engine.arrows <= 0) return
    try {
      const snap = engine.getSnapshot()
      const str = JSON.stringify(snap)
      if (str.length <= AR.SAVE_MAX_CHARS) localStorage.setItem(AR.SAVE_KEY, str)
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
    bg.addColorStop(0, '#0b1220')
    bg.addColorStop(0.55, '#0f1a2e')
    bg.addColorStop(1, '#111827')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // 风向粒子：按风向横向漂移，保证画面持续变化
    const wind = eng ? eng.wind : 0
    const dir = wind === 0 ? 1 : Math.sign(wind)
    const speed = 40 + Math.abs(wind) * 160
    ctx.strokeStyle = 'rgba(148, 197, 255, 0.18)'
    ctx.lineWidth = 1.5
    for (let i = 0; i < 12; i += 1) {
      const baseX = (i * 97 + t * speed * dir) % (W + 80)
      const x = baseX < 0 ? baseX + W + 80 : baseX
      const y = 26 + ((i * 61) % (H - 90))
      const len = 10 + (i % 3) * 7
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + dir * len, y)
      ctx.stroke()
    }

    // 地面
    ctx.fillStyle = 'rgba(30, 41, 59, 0.85)'
    ctx.fillRect(0, AR.ORIGIN_Y + 18, W, H - AR.ORIGIN_Y - 18)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, AR.ORIGIN_Y + 18)
    ctx.lineTo(W, AR.ORIGIN_Y + 18)
    ctx.stroke()

    // 靶面（外白 → 黑 → 蓝 → 红 → 金）
    const target = eng ? eng.target : { x: W / 2, y: 145 }
    const r = eng ? eng.conf.targetR : AR.DIFFICULTIES.normal.targetR
    const rings = [
      ['#f8fafc', 1],
      ['#1f2937', 0.8],
      ['#3b82f6', 0.6],
      ['#ef4444', 0.38],
      ['#facc15', 0.18],
    ]
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
    ctx.shadowBlur = 10
    for (const [color, ratio] of rings) {
      ctx.beginPath()
      ctx.arc(target.x, target.y, r * ratio, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
    }
    ctx.restore()

    if (!eng) return

    // 瞄准虚线 + 准星（主色 #f97316，供交互冒烟按颜色质心跟踪）
    const aim = eng.aim
    ctx.save()
    ctx.setLineDash([6, 6])
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(AR.ORIGIN_X, AR.ORIGIN_Y)
    ctx.lineTo(aim.x, aim.y)
    ctx.stroke()
    ctx.restore()

    const pulse = 1 + 0.12 * Math.sin(t * 6)
    ctx.save()
    ctx.strokeStyle = '#f97316'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(aim.x, aim.y, 9 * pulse, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(aim.x - 14 * pulse, aim.y)
    ctx.lineTo(aim.x - 5 * pulse, aim.y)
    ctx.moveTo(aim.x + 5 * pulse, aim.y)
    ctx.lineTo(aim.x + 14 * pulse, aim.y)
    ctx.moveTo(aim.x, aim.y - 14 * pulse)
    ctx.lineTo(aim.x, aim.y - 5 * pulse)
    ctx.moveTo(aim.x, aim.y + 5 * pulse)
    ctx.lineTo(aim.x, aim.y + 14 * pulse)
    ctx.stroke()
    ctx.restore()

    // 弓与待发箭
    const angle = Math.atan2(aim.y - AR.ORIGIN_Y, aim.x - AR.ORIGIN_X)
    ctx.save()
    ctx.strokeStyle = '#cbd5e1'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(AR.ORIGIN_X, AR.ORIGIN_Y, AR.BOW_R, angle - 1.1, angle + 1.1)
    ctx.stroke()
    const ax1 = AR.ORIGIN_X + Math.cos(angle - 1.1) * AR.BOW_R
    const ay1 = AR.ORIGIN_Y + Math.sin(angle - 1.1) * AR.BOW_R
    const ax2 = AR.ORIGIN_X + Math.cos(angle + 1.1) * AR.BOW_R
    const ay2 = AR.ORIGIN_Y + Math.sin(angle + 1.1) * AR.BOW_R
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.6)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(ax1, ay1)
    ctx.lineTo(ax2, ay2)
    ctx.stroke()
    if (!eng.arrow) {
      ctx.strokeStyle = '#e2e8f0'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(AR.ORIGIN_X, AR.ORIGIN_Y)
      ctx.lineTo(AR.ORIGIN_X + Math.cos(angle) * 26, AR.ORIGIN_Y + Math.sin(angle) * 26)
      ctx.stroke()
    }
    ctx.restore()

    // 飞行箭矢
    if (eng.arrow) {
      const a = eng.arrow
      const len = Math.hypot(a.vx, a.vy) || 1
      const ux = a.vx / len
      const uy = a.vy / len
      ctx.save()
      ctx.strokeStyle = '#f8fafc'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(a.x - ux * 22, a.y - uy * 22)
      ctx.stroke()
      ctx.fillStyle = '#f8fafc'
      ctx.beginPath()
      ctx.moveTo(a.x + ux * 5, a.y + uy * 5)
      ctx.lineTo(a.x - ux * 4 - uy * 3, a.y - uy * 4 + ux * 3)
      ctx.lineTo(a.x - ux * 4 + uy * 3, a.y - uy * 4 - ux * 3)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    // 边框
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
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
        [diff]: { score: info.score, hits: info.hits, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(AR.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      hits: prevStats.hits + info.hits,
      bullseyes: prevStats.bullseyes + info.bullseyes,
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= AR.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'archery',
            win: true,
            level: `${AR.DIFFICULTIES[diff].label} · ${info.score} 分 · 命中 ${info.hits}`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new ArcheryEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      const sec = Math.ceil(snap.remaining)
      const cooldownReady = snap.cooldown <= 0 && !snap.arrow
      setHud((prev) => (
        prev.score === snap.score && prev.remaining === sec && prev.arrows === snap.arrows
        && prev.hits === snap.hits && prev.streak === snap.streak
        && Math.abs(prev.wind - snap.wind) < 0.001 && prev.cooldownReady === cooldownReady
          ? prev
          : {
            score: snap.score,
            remaining: sec,
            arrows: snap.arrows,
            hits: snap.hits,
            streak: snap.streak,
            wind: snap.wind,
            cooldownReady,
          }
      ))
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'hit') {
          setNote(`命中 ${evt.points} 环${evt.bonus ? ` · 连击奖励 +${evt.bonus}` : ''}${evt.streak >= 2 ? ` · ${evt.streak} 连中` : ''}`)
        } else if (evt.type === 'miss') {
          setNote('失手了，连击中断')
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

  const handleShoot = useCallback(() => {
    const engine = engineRef.current
    if (!engine || engine.state !== AR.STATE.PLAYING) return
    engine.shoot()
  }, [])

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
    const p = pointerToLogical(e)
    if (!p) return
    const engine = engineRef.current
    if (!engine || engine.state !== AR.STATE.PLAYING) return
    engine.setAim(p.x, p.y)
    engine.shoot()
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

  // 单 rAF：playing 时推进引擎、键盘微调准星、周期存档并逐帧重绘
  useEffect(() => {
    if (screen !== 'playing') return
    let last = 0
    const loop = (ts) => {
      if (!last) last = ts
      const dt = Math.min(ts - last, 100)
      last = ts
      if (stateRef.current === 'playing') {
        const engine = engineRef.current
        if (engine) {
          const k = keysRef.current
          const dx = (k.right ? 1 : 0) - (k.left ? 1 : 0)
          const dy = (k.down ? 1 : 0) - (k.up ? 1 : 0)
          if (dx !== 0 || dy !== 0) {
            const step = AIM_KEY_SPEED * (dt / 1000)
            engine.setAim(engine.aim.x + dx * step, engine.aim.y + dy * step)
          }
        }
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

  // 状态切到暂停/结束时立即落盘存档
  useEffect(() => {
    if (screen === 'paused' || screen === 'over') flushSave()
  }, [screen, flushSave])

  // pagehide：暂停并冲刷埋点
  useEffect(() => {
    const flush = () => {
      flushSave()
      const engine = engineRef.current
      if (engine && engine.state === AR.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(AR.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== AR.STATE.PLAYING) return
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

  // window 级 pointermove：冒烟脚本向 window 派发事件，真实拖动出画布边缘也能继续瞄准
  useEffect(() => {
    const onMove = (e) => {
      if (stateRef.current !== 'playing') return
      const engine = engineRef.current
      if (!engine) return
      const p = pointerToLogical(e)
      if (p) engine.setAim(p.x, p.y)
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [pointerToLogical])

  // ---------- 键盘：← → ↑ ↓ / WASD 微调准星，空格射箭，Esc 暂停，R 重开 ----------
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
      } else if (key === 'ArrowRight' || key === 'd') {
        e.preventDefault()
        keysRef.current.right = true
      } else if (key === 'ArrowUp' || key === 'w') {
        e.preventDefault()
        keysRef.current.up = true
      } else if (key === 'ArrowDown' || key === 's') {
        e.preventDefault()
        keysRef.current.down = true
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        handleShoot()
      }
    }
    const onKeyUp = (e) => {
      const key = keyOf(e)
      if (key === 'ArrowLeft' || key === 'a') keysRef.current.left = false
      else if (key === 'ArrowRight' || key === 'd') keysRef.current.right = false
      else if (key === 'ArrowUp' || key === 'w') keysRef.current.up = false
      else if (key === 'ArrowDown' || key === 's') keysRef.current.down = false
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = AR.DIFFICULTIES[difficulty]
  const accuracy = hud.arrows > 0 ? Math.round((hud.hits / hud.arrows) * 100) : 0

  return (
    <div className="ac-wrap">
      <header className="ac-header">
        <Link to="/" className="ac-back">← 返回首页</Link>
        <h1>射箭 · Archery</h1>
      </header>

      {screen === 'start' && (
        <div className="ac-start">
          <h2>读风 · 瞄准 · 一箭中的</h2>
          <p className="ac-rule">
            靶面在上方随机游走，拖动瞄准后点击画布或按空格射箭。箭矢会被横向风力推偏，
            越远的靶偏移越大。按落点环数得 10/8/6/4/2 分，连续命中每满 3 次额外 +5；
            限时内尽可能拿高分。
          </p>

          {hasSave && (
            <div className="ac-save-card">
              <span>
                发现未完成对局（{AR.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.score} 分 · 剩余 {fmtClock(hasSave.remaining)}）
              </span>
              <span className="ac-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="ac-option-group">
            <label>难度</label>
            <div className="ac-option-btns">
              {Object.entries(AR.DIFFICULTIES).map(([key, item]) => (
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
            <p className="ac-diff-hint">
              {difficulty === 'easy' && '靶面较大 · 风力较弱 · 限时 150s，适合熟悉手感'}
              {difficulty === 'normal' && '标准靶面与风力 · 限时 120s'}
              {difficulty === 'hard' && '靶面较小 · 风力最强 · 限时 90s，考验读风'}
            </p>
          </div>

          <div className="ac-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(AR.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="ac-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · 命中 ${rec.hits}${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="ac-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="ac-hint">
            <p>操作：拖动瞄准 · 点击 / 空格射箭 · ← → ↑ ↓ 微调 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 命中 {stats.hits} 箭 · 靶心 {stats.bullseyes} 次</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="ac-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="ac-primary ac-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="ac-hud">
            <div className="ac-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="ac-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="ac-hud-item">
              <span className="label">剩余</span>
              <span className={`value ${hud.remaining <= 10 ? 'ac-time-hot' : ''}`}>{fmtClock(hud.remaining)}</span>
            </div>
            <div className="ac-hud-item">
              <span className="label">命中率</span>
              <span className="value">{accuracy}%</span>
            </div>
            <div className="ac-hud-item">
              <span className="label">连击</span>
              <span className="value">{hud.streak}</span>
            </div>
            <div className="ac-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div className="ac-board-wrap" onPointerDown={handlePointerDown}>
            <canvas
              ref={canvasRef}
              className="ac-canvas"
              role="img"
              aria-label={`射箭：${conf.label}难度，得分 ${hud.score}，剩余 ${fmtClock(hud.remaining)}，命中率 ${accuracy}%，连击 ${hud.streak}，风向 ${windLabel(hud.wind)}`}
            />
          </div>

          <p className={`ac-note ${screen === 'playing' ? 'ac-note-live' : ''}`} role="status">
            {note || `风向：${windLabel(hud.wind)} · ${hud.cooldownReady ? '可射箭（空格）' : '箭矢飞行中…'}`}
          </p>

          <div className="ac-actions">
            {screen === 'playing' && <button type="button" onClick={handleShoot}>射箭 (空格)</button>}
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="ac-overlay">
          <div className="ac-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="ac-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="ac-overlay">
          <div className="ac-overlay-card">
            <h3>时间到</h3>
            <p>得分 <strong>{overInfo.score}</strong></p>
            <p>
              射箭 {overInfo.arrows} 支 · 命中 {overInfo.hits} 支
              （{overInfo.arrows > 0 ? Math.round((overInfo.hits / overInfo.arrows) * 100) : 0}%）
            </p>
            <p>靶心 {overInfo.bullseyes} 次 · 最高连击 {overInfo.bestStreak}</p>
            {overInfo.isRecord && <p className="ac-new-record">新纪录！</p>}
            {quote.text && (
              <p className="ac-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="ac-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}，剩余 ${fmtClock(hud.remaining)}，命中率 ${accuracy}%，连击 ${hud.streak}` : ''}
        {screen === 'over' && overInfo ? `游戏结束，得分 ${overInfo.score}，命中 ${overInfo.hits} 支` : ''}
      </div>
    </div>
  )
}
