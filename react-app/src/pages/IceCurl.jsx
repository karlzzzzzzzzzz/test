import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import IceCurlEngine, { IC, validateIceCurlSave } from '../game/IceCurlEngine'
import './IceCurl.css'

const SAVE_INTERVAL_MS = 4000
const STAT_DEBOUNCE_MS = 1000
const AIM_KEY_SPEED = 220
const W = IC.W
const H = IC.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, stones: 0, centers: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '力度差一点，圆心就远一点。',
  '先想好停在哪里，再决定用多大力。',
  '冰面不会催促，慢慢瞄准就好。',
  '一次碰撞，可能改写整个回合。',
  '最好的弧线，是留有余地的弧线。',
]

function phaseLabel(phase) {
  if (phase === IC.PHASE.SLIDING) return '滑行'
  if (phase === IC.PHASE.ROUND_END) return '结算'
  return '瞄准'
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(IC.SAVE_KEY)
    if (!raw) return null
    if (raw.length > IC.SAVE_MAX_CHARS) { localStorage.removeItem(IC.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateIceCurlSave(data)) { localStorage.removeItem(IC.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > IC.SAVE_TTL_MS) { localStorage.removeItem(IC.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(IC.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(IC.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        throws: Math.max(0, Math.floor(Number(rec.throws) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(IC.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      stones: num(data.stones),
      centers: num(data.centers),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(IC.SAVE_KEY) } catch { /* ignore */ }
}

function drawStone(ctx, stone) {
  ctx.save()
  ctx.translate(stone.x, stone.y)
  ctx.shadowColor = 'rgba(15, 23, 42, 0.32)'
  ctx.shadowBlur = 6
  ctx.shadowOffsetY = 3
  ctx.fillStyle = '#2563eb'
  ctx.beginPath()
  ctx.arc(0, 0, IC.STONE_R, 0, Math.PI * 2)
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#93c5fd'
  ctx.beginPath()
  ctx.arc(0, -1, IC.STONE_R * 0.62, 0, Math.PI * 2)
  ctx.fill()
  ctx.rotate((stone.x + stone.y) * 0.015)
  ctx.fillStyle = '#dc2626'
  ctx.fillRect(-5, -2, 10, 4)
  ctx.restore()
}

/**
 * 冰壶页面壳：引擎快照写入 ref，单 rAF 驱动物理与重绘；
 * 指针拖动瞄准、松开投壶，键盘方向键微调、空格投壶。
 * 状态：start | playing | paused | over | error
 */
export default function IceCurl() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({
    score: 0,
    round: 1,
    throwsInRound: 0,
    totalThrows: 0,
    phase: IC.PHASE.AIM,
    power: 1,
    canThrow: true,
    roundScores: [],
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
  const pointerActiveRef = useRef(false)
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
    try { localStorage.setItem(IC.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== IC.STATE.PLAYING && st !== IC.STATE.PAUSED) return
    if (engine.totalThrows <= 0) return
    try {
      const snap = engine.getSnapshot()
      const str = JSON.stringify(snap)
      if (str.length <= IC.SAVE_MAX_CHARS) localStorage.setItem(IC.SAVE_KEY, str)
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
    bg.addColorStop(0, '#cfefff')
    bg.addColorStop(0.55, '#eaf8ff')
    bg.addColorStop(1, '#c7e8f5')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // 冰面划痕缓慢漂移，保证瞄准阶段也有持续画面反馈
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.12)'
    ctx.lineWidth = 1
    for (let i = 0; i < 15; i += 1) {
      const y = (i * 43 + t * 16) % H
      const x = (i * 79 + t * 11) % (W + 60) - 30
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + 34 + (i % 4) * 9, y - 3)
      ctx.stroke()
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.46)'
    ctx.fillRect(16, 20, W - 32, H - 40)
    ctx.strokeStyle = 'rgba(30, 64, 175, 0.32)'
    ctx.lineWidth = 2
    ctx.strokeRect(16, 20, W - 32, H - 40)
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.38)'
    ctx.beginPath()
    ctx.moveTo(16, 340)
    ctx.lineTo(W - 16, 340)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.24)'
    ctx.beginPath()
    ctx.moveTo(IC.HOUSE_X, 20)
    ctx.lineTo(IC.HOUSE_X, H - 20)
    ctx.stroke()

    // 最外层虚线为 1 分区，内部四环分别对应 2~5 分
    ctx.save()
    ctx.setLineDash([5, 5])
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.45)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(IC.HOUSE_X, IC.HOUSE_Y, 95, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    const rings = [
      ['#2563eb', 70],
      ['#f8fafc', 48],
      ['#dc2626', 26],
      ['#f8fafc', 10],
    ]
    for (const [color, radius] of rings) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(IC.HOUSE_X, IC.HOUSE_Y, radius, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#dc2626'
    ctx.beginPath()
    ctx.arc(IC.HOUSE_X, IC.HOUSE_Y, 2.5, 0, Math.PI * 2)
    ctx.fill()

    ctx.strokeStyle = 'rgba(30, 64, 175, 0.45)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(IC.ORIGIN_X, IC.ORIGIN_Y, 18, 0, Math.PI * 2)
    ctx.stroke()

    if (!eng) return
    for (const stone of eng.stones) drawStone(ctx, stone)

    if (eng.phase === IC.PHASE.AIM) {
      drawStone(ctx, { x: IC.ORIGIN_X, y: IC.ORIGIN_Y })
      const aim = eng.aim
      ctx.save()
      ctx.setLineDash([6, 6])
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.6)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(IC.ORIGIN_X, IC.ORIGIN_Y)
      ctx.lineTo(aim.x, aim.y)
      ctx.stroke()
      ctx.restore()

      // 实心瞄准标记主色 #f59e0b，供交互冒烟按颜色质心跟踪
      const pulse = 1 + 0.08 * Math.sin(t * 6)
      ctx.fillStyle = '#f59e0b'
      ctx.beginPath()
      ctx.arc(aim.x, aim.y, 8 * pulse, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#fff7ed'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(aim.x - 4, aim.y)
      ctx.lineTo(aim.x + 4, aim.y)
      ctx.moveTo(aim.x, aim.y - 4)
      ctx.lineTo(aim.x, aim.y + 4)
      ctx.stroke()

      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)'
      ctx.fillRect(100, 454, 160, 8)
      ctx.fillStyle = '#f59e0b'
      ctx.fillRect(100, 454, 160 * eng.power, 8)
      ctx.strokeStyle = 'rgba(30, 64, 175, 0.35)'
      ctx.lineWidth = 1
      ctx.strokeRect(100, 454, 160, 8)
    }

    ctx.strokeStyle = 'rgba(30, 64, 175, 0.25)'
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
        [diff]: { score: info.score, throws: info.throws, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(IC.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      stones: prevStats.stones + info.throws,
      centers: prevStats.centers + info.centers,
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= IC.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'ice-curl',
            win: true,
            level: `${IC.DIFFICULTIES[diff].label} · ${info.score} 分 · ${info.throws} 壶`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new IceCurlEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      setHud((prev) => (
        prev.score === snap.score && prev.round === snap.round
        && prev.throwsInRound === snap.throwsInRound && prev.totalThrows === snap.totalThrows
        && prev.phase === snap.phase && prev.canThrow === snap.canThrow
        && Math.abs(prev.power - snap.power) < 0.005
        && prev.roundScores.length === snap.roundScores.length
          ? prev
          : {
            score: snap.score,
            round: snap.round,
            throwsInRound: snap.throwsInRound,
            totalThrows: snap.totalThrows,
            phase: snap.phase,
            power: snap.power,
            canThrow: snap.canThrow,
            roundScores: snap.roundScores,
          }
      ))
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'throw') {
          setNote(`力度 ${Math.round(evt.power * 100)}% · 壶石滑行中`)
        } else if (evt.type === 'ready') {
          setNote(evt.distance === null
            ? '壶石出界，本壶不计环值'
            : `落点距圆心 ${Math.round(evt.distance)} · 当前环值 ${evt.ringPoints} 分`)
        } else if (evt.type === 'round') {
          setNote(`第 ${evt.round} 回合 +${evt.points} 分 · 中心壶 ${evt.centers} 颗`)
        } else if (evt.type === 'newRound') {
          setNote(`第 ${evt.round} 回合开始，冰面已清空`)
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
    pointerActiveRef.current = false
    setPausedAuto(false)
    setDifficulty(diff)
    setOverInfo(null)
    setNote('')
    setQuote({ text: '', from: '' })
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
    pointerActiveRef.current = false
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
    pointerActiveRef.current = false
    setOverInfo(null)
    setNote('')
    setHasSave(null)
    changeScreen('start')
  }

  const handlePause = () => {
    autoPauseRef.current = false
    pointerActiveRef.current = false
    flushSave()
    engineRef.current?.pause()
  }

  const handleResume = () => {
    autoPauseRef.current = false
    setPausedAuto(false)
    setNote('')
    engineRef.current?.resume()
  }

  const handleThrow = useCallback(() => {
    const engine = engineRef.current
    if (!engine || !engine.canThrow) return
    engine.throwStone()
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
    const engine = engineRef.current
    if (!engine || !engine.canThrow) return
    const p = pointerToLogical(e)
    if (!p) return
    pointerActiveRef.current = true
    engine.setAim(p.x, p.y)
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

  // 单 rAF：playing 时推进物理、键盘微调、周期存档并逐帧重绘
  useEffect(() => {
    if (screen !== 'playing') return
    let last = 0
    const loop = (ts) => {
      if (!last) last = ts
      const dt = Math.min(ts - last, 100)
      last = ts
      if (stateRef.current === 'playing') {
        const engine = engineRef.current
        if (engine?.canThrow) {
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

  useEffect(() => {
    if (screen === 'paused' || screen === 'over') flushSave()
  }, [screen, flushSave])

  // pagehide：保存进度、暂停并冲刷埋点
  useEffect(() => {
    const flush = () => {
      flushSave()
      const engine = engineRef.current
      if (engine && engine.state === IC.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(IC.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== IC.STATE.PLAYING) return
      autoPauseRef.current = true
      pointerActiveRef.current = false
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

  // window 级指针事件：拖出画布仍能瞄准，松开才投壶
  useEffect(() => {
    const onMove = (e) => {
      if (stateRef.current !== 'playing') return
      const engine = engineRef.current
      if (!engine?.canThrow) return
      const p = pointerToLogical(e)
      if (p) engine.setAim(p.x, p.y)
    }
    const onUp = () => {
      if (!pointerActiveRef.current) return
      pointerActiveRef.current = false
      if (stateRef.current === 'playing') engineRef.current?.throwStone()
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

  // ---------- 键盘：方向键 / WASD 微调，空格投壶，Esc 暂停，R 重开 ----------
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
        handleThrow()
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

  const conf = IC.DIFFICULTIES[difficulty]
  const defaultNote = hud.phase === IC.PHASE.AIM
    ? `力度 ${Math.round(hud.power * 100)}% · 拖动瞄准，松开投壶`
    : hud.phase === IC.PHASE.SLIDING
      ? '壶石滑行中，等待全部停稳'
      : '回合得分已计入，即将进入下一回合'

  return (
    <div className="ic-wrap">
      <header className="ic-header">
        <Link to="/" className="ic-back">← 返回首页</Link>
        <h1>冰壶 · Ice Curl</h1>
      </header>

      {screen === 'start' && (
        <div className="ic-start">
          <h2>控力 · 碰撞 · 一击入营</h2>
          <p className="ic-rule">
            从底部投出壶石，拖动橙色瞄准点控制方向与力度，松开投壶。壶石会因摩擦减速，
            也能撞动同回合已落位的壶石。每回合全部投完后，按圆心距获得 5/4/3/2/1 分，
            多回合累计总分；滑出冰面上下边界的壶石不计分。
          </p>

          {hasSave && (
            <div className="ic-save-card">
              <span>
                发现未完成对局（{IC.DIFFICULTIES[hasSave.difficulty]?.label} · 第 {hasSave.round} 回合 · {hasSave.score} 分）
              </span>
              <span className="ic-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="ic-option-group">
            <label>难度</label>
            <div className="ic-option-btns">
              {Object.entries(IC.DIFFICULTIES).map(([key, item]) => (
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
            <p className="ic-diff-hint">
              {difficulty === 'easy' && '3 回合 · 每回合 4 壶 · 无随机弧线 · 减速较快'}
              {difficulty === 'normal' && '4 回合 · 每回合 3 壶 · 标准摩擦 · 轻微随机弧线'}
              {difficulty === 'hard' && '5 回合 · 每回合 3 壶 · 更低摩擦 · 明显随机弧线'}
            </p>
          </div>

          <div className="ic-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(IC.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="ic-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · ${rec.throws} 壶${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="ic-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="ic-hint">
            <p>操作：拖动瞄准 · 松开 / 空格投壶 · ← → ↑ ↓ 微调 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 投壶 {stats.stones} 颗 · 中心壶 {stats.centers} 颗</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="ic-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="ic-primary ic-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="ic-hud">
            <div className="ic-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="ic-hud-item">
              <span className="label">总分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="ic-hud-item">
              <span className="label">回合</span>
              <span className="value">{hud.round}/{conf.ends}</span>
            </div>
            <div className="ic-hud-item">
              <span className="label">本回合</span>
              <span className="value">{hud.throwsInRound}/{conf.stones}</span>
            </div>
            <div className="ic-hud-item">
              <span className="label">阶段</span>
              <span className="value">{phaseLabel(hud.phase)}</span>
            </div>
            <div className="ic-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div className="ic-board-wrap" onPointerDown={handlePointerDown}>
            <canvas
              ref={canvasRef}
              className="ic-canvas"
              role="img"
              aria-label={`冰壶：${conf.label}难度，总分 ${hud.score}，第 ${hud.round}/${conf.ends} 回合，本回合已投 ${hud.throwsInRound}/${conf.stones} 壶，${phaseLabel(hud.phase)}阶段，力度 ${Math.round(hud.power * 100)}%`}
            />
          </div>

          <p className={`ic-note ${screen === 'playing' ? 'ic-note-live' : ''}`} role="status">
            {note || defaultNote}
          </p>

          <div className="ic-actions">
            {screen === 'playing' && hud.canThrow && <button type="button" onClick={handleThrow}>投壶 (空格)</button>}
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="ic-overlay">
          <div className="ic-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="ic-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="ic-overlay">
          <div className="ic-overlay-card">
            <h3>对局完成</h3>
            <p>总分 <strong>{overInfo.score}</strong></p>
            <p>各回合：{overInfo.roundScores.join(' / ')}</p>
            <p>投壶 {overInfo.throws} 颗 · 中心壶 {overInfo.centers} 颗 · 最佳回合 {overInfo.bestRound} 分</p>
            {overInfo.isRecord && <p className="ic-new-record">新纪录！</p>}
            {quote.text && (
              <p className="ic-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="ic-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `总分 ${hud.score}，第 ${hud.round} 回合，本回合已投 ${hud.throwsInRound} 壶，${phaseLabel(hud.phase)}阶段` : ''}
        {screen === 'over' && overInfo ? `对局完成，总分 ${overInfo.score}，中心壶 ${overInfo.centers} 颗` : ''}
      </div>
    </div>
  )
}
