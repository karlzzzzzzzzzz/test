import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import FencingEngine, {
  FENCE,
  STATE,
  PHASE,
  COUNTER,
  DIFFICULTIES,
  validateFencingSave,
} from '../game/FencingEngine'
import './Fencing.css'

const SAVE_INTERVAL_MS = 2000
const STAT_DEBOUNCE_MS = 1000
const W = 480
const H = 270
const EMPTY_STATS = { plays: 0, gamesOver: 0, wins: 0, bestScore: 0, touches: 0, opponentTouches: 0, roundsWon: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const OPP_LABEL = { thrust: '直刺', lunge: '重刺', feint: '假动作' }
const COUNTER_LABEL = { attack: '突刺', parry: '格挡', dodge: '后撤' }
const COUNTER_KEY = { attack: 'J', parry: 'K', dodge: 'L' }
const OPP_COLOR = { thrust: '#f87171', lunge: '#c084fc', feint: '#22d3ee' }
const ACTION_KEYS = [
  { action: 'attack', label: '突刺', hint: '克假动作', key: 'J / 1' },
  { action: 'parry', label: '格挡', hint: '克直刺', key: 'K / 2' },
  { action: 'dodge', label: '后撤', hint: '克重刺', key: 'L / 3' },
]

const FALLBACK_QUOTES = [
  '看清起手，再出手。',
  '快不一定赢，对才赢。',
  '输了这一剑，还有下一回合。',
  '对手的习惯，藏在每一次起手里。',
  '剑尖未到，心先到。',
]

const DIFF_HINTS = {
  easy: '读招窗口 1.1s · 节奏从容 · 三局两胜',
  normal: '读招窗口 0.85s · 标准节奏 · 三局两胜',
  hard: '读招窗口 0.65s · 读招吃紧 · 三局两胜',
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(FENCE.SAVE_KEY)
    if (!raw) return null
    if (raw.length > FENCE.SAVE_MAX_CHARS) { localStorage.removeItem(FENCE.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateFencingSave(data)) { localStorage.removeItem(FENCE.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > FENCE.SAVE_TTL_MS) { localStorage.removeItem(FENCE.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(FENCE.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(FENCE.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        rounds: Math.max(0, Math.floor(Number(rec.rounds) || 0)),
        touches: Math.max(0, Math.floor(Number(rec.touches) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(FENCE.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      wins: num(data.wins),
      bestScore: num(data.bestScore),
      touches: num(data.touches),
      opponentTouches: num(data.opponentTouches),
      roundsWon: num(data.roundsWon),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(FENCE.SAVE_KEY) } catch { /* ignore */ }
}

/**
 * 击剑页面壳：引擎快照写入 ref，单 rAF 推进阶段计时并重绘。
 * 读招窗口内按 J/K/L（或点三个动作按钮）出手；Esc 暂停，R 重开。
 * 状态：start | playing | paused | over | error
 */
export default function Fencing() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({
    score: 0,
    round: 1,
    playerRounds: 0,
    opponentRounds: 0,
    playerTouches: 0,
    opponentTouches: 0,
    streak: 0,
    phase: PHASE.READY,
    opponentAction: null,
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
    try { localStorage.setItem(FENCE.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (str.length <= FENCE.SAVE_MAX_CHARS) localStorage.setItem(FENCE.SAVE_KEY, str)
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

    // 剑道背景
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#1e293b')
    bg.addColorStop(0.6, '#0f172a')
    bg.addColorStop(1, '#020617')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // 剑道地板
    ctx.fillStyle = '#1e3a5f'
    ctx.fillRect(40, 214, W - 80, 10)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)'
    ctx.lineWidth = 1
    for (let i = 0; i <= 8; i += 1) {
      const lx = 40 + ((W - 80) / 8) * i
      ctx.beginPath()
      ctx.moveTo(lx, 224)
      ctx.lineTo(lx - 8, 232)
      ctx.stroke()
    }
    // 中线
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(W / 2, 96)
    ctx.lineTo(W / 2, 214)
    ctx.stroke()

    // 顶部气氛光晕（随相位脉动，保证画面持续动画）
    const pulse = 0.06 + 0.04 * Math.abs(Math.sin(t * 2.2))
    ctx.fillStyle = `rgba(56, 189, 248, ${pulse})`
    ctx.beginPath()
    ctx.ellipse(W / 2, 210, 170, 34, 0, 0, Math.PI * 2)
    ctx.fill()

    // 受击/命中闪光
    const flash = flashRef.current
    const flashAge = (now - flash.at) / 1000
    if (flash.at > 0 && flashAge < 0.3) {
      ctx.fillStyle = flash.color
      ctx.globalAlpha = 0.25 * (1 - flashAge / 0.3)
      ctx.fillRect(0, 0, W, H)
      ctx.globalAlpha = 1
    }

    if (!eng) return

    const phase = eng.phase
    const lunge = phase === PHASE.RESOLVE ? 24 : 0
    const bob = Math.sin(t * 3) * 2

    // 玩家剑客（蓝，左侧）
    const px = 148 + lunge
    const py = 190 + bob
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(px, py)
    ctx.lineTo(px + 4, py - 42)
    ctx.stroke()
    ctx.fillStyle = '#38bdf8'
    ctx.beginPath()
    ctx.arc(px + 5, py - 52, 9, 0, Math.PI * 2)
    ctx.fill()
    // 持剑手
    ctx.beginPath()
    ctx.moveTo(px + 4, py - 32)
    ctx.lineTo(px + 30 + lunge * 0.6, py - 40)
    ctx.stroke()
    ctx.strokeStyle = '#e0f2fe'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(px + 30 + lunge * 0.6, py - 40)
    ctx.lineTo(px + 66 + lunge, py - 44)
    ctx.stroke()
    // 双腿
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(px, py)
    ctx.lineTo(px - 12, py + 24)
    ctx.moveTo(px, py)
    ctx.lineTo(px + 14, py + 24)
    ctx.stroke()

    // 对手剑客（红，右侧）
    const ox = 332 - lunge
    const oy = 190 - bob
    ctx.strokeStyle = '#f87171'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(ox, oy)
    ctx.lineTo(ox - 4, oy - 42)
    ctx.stroke()
    ctx.fillStyle = '#f87171'
    ctx.beginPath()
    ctx.arc(ox - 5, oy - 52, 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(ox - 4, oy - 32)
    ctx.lineTo(ox - 30 - lunge * 0.6, oy - 40)
    ctx.stroke()
    ctx.strokeStyle = '#fee2e2'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(ox - 30 - lunge * 0.6, oy - 40)
    ctx.lineTo(ox - 66 - lunge, oy - 44)
    ctx.stroke()
    ctx.strokeStyle = '#f87171'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(ox, oy)
    ctx.lineTo(ox + 12, oy + 24)
    ctx.moveTo(ox, oy)
    ctx.lineTo(ox - 14, oy + 24)
    ctx.stroke()
    ctx.lineCap = 'butt'

    // 对手起手徽标 + 读招倒计时
    if (eng.opponentAction) {
      const action = eng.opponentAction
      const label = OPP_LABEL[action]
      const color = OPP_COLOR[action]
      const bx = 356
      const by = 62
      const glow = 0.6 + 0.4 * Math.abs(Math.sin(t * 9))
      ctx.save()
      ctx.globalAlpha = glow
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(bx, by, 26, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.fillStyle = '#0f172a'
      ctx.font = '700 14px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, bx, by + 1)
      // 读招倒计时条
      const total = eng.conf.readTime
      const ratio = phase === PHASE.WINDUP ? Math.max(0, Math.min(1, eng.phaseTimer / total)) : 0
      ctx.fillStyle = 'rgba(15, 23, 42, 0.7)'
      ctx.fillRect(bx - 36, by + 32, 72, 8)
      ctx.fillStyle = color
      ctx.fillRect(bx - 36, by + 32, 72 * ratio, 8)
      ctx.textAlign = 'start'
      ctx.textBaseline = 'alphabetic'
      ctx.restore()
    }

    // 回合与大比分指示
    ctx.fillStyle = 'rgba(226, 232, 240, 0.75)'
    ctx.font = '12px system-ui, sans-serif'
    ctx.fillText(`第 ${eng.round} / ${FENCE.TOTAL_ROUNDS} 回合`, 18, 24)
    for (let i = 0; i < FENCE.ROUNDS_TO_WIN; i += 1) {
      ctx.fillStyle = i < eng.playerRounds ? '#38bdf8' : 'rgba(148, 163, 184, 0.35)'
      ctx.beginPath()
      ctx.arc(132 + i * 16, 20, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = i < eng.opponentRounds ? '#f87171' : 'rgba(148, 163, 184, 0.35)'
      ctx.beginPath()
      ctx.arc(W - 132 - i * 16, 20, 5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(226, 232, 240, 0.5)'
    ctx.font = '11px system-ui, sans-serif'
    ctx.fillText(`本回合 ${eng.playerTouches} - ${eng.opponentTouches}`, 18, 42)

    // 阶段提示
    ctx.textAlign = 'center'
    ctx.fillStyle = 'rgba(226, 232, 240, 0.55)'
    ctx.font = '11px system-ui, sans-serif'
    const phaseText = phase === PHASE.WINDUP ? '读招窗口' : phase === PHASE.RESOLVE ? '交锋结算' : '准备…'
    ctx.fillText(phaseText, W / 2, 250)
    ctx.textAlign = 'start'
  }, [])

  // ---------- 结算 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, rounds: info.playerRounds, touches: info.touches, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(FENCE.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prev = statsRef.current
    const nextStats = {
      plays: prev.plays,
      gamesOver: prev.gamesOver + 1,
      wins: prev.wins + (info.won ? 1 : 0),
      bestScore: Math.max(prev.bestScore, info.score),
      touches: prev.touches + info.touches,
      opponentTouches: prev.opponentTouches + info.opponentTouches,
      roundsWon: prev.roundsWon + info.playerRounds,
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= FENCE.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'fencing',
            win: info.won,
            level: `${DIFFICULTIES[diff].label} · ${info.playerRounds}-${info.opponentRounds} · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new FencingEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
    },
    onGameOver: (info) => settleGame(info, diff),
    onPause: () => setPausedAuto(autoPauseRef.current),
  }), [settleGame])

  // 每帧同步 HUD（整数字段变化才 setState）
  const syncHud = useCallback(() => {
    const eng = engineRef.current
    if (!eng) return
    setHud((prev) => {
      const next = {
        score: eng.score,
        round: eng.round,
        playerRounds: eng.playerRounds,
        opponentRounds: eng.opponentRounds,
        playerTouches: eng.playerTouches,
        opponentTouches: eng.opponentTouches,
        streak: eng.streak,
        phase: eng.phase,
        opponentAction: eng.opponentAction,
      }
      return prev.score === next.score && prev.round === next.round
        && prev.playerRounds === next.playerRounds && prev.opponentRounds === next.opponentRounds
        && prev.playerTouches === next.playerTouches && prev.opponentTouches === next.opponentTouches
        && prev.streak === next.streak && prev.phase === next.phase
        && prev.opponentAction === next.opponentAction ? prev : next
    })
  }, [])

  const syncEvent = useCallback(() => {
    const eng = engineRef.current
    if (!eng) return
    const evt = eng.lastEvent
    if (!evt || evt === lastEventRef.current) return
    lastEventRef.current = evt
    if (evt.type === 'telegraph') {
      const counter = COUNTER[evt.action]
      setNote(`对手起手：${OPP_LABEL[evt.action]} → 按「${COUNTER_LABEL[counter]}」(${COUNTER_KEY[counter]}) 反制`)
    } else if (evt.type === 'touch') {
      flashRef.current = { at: performance.now(), color: '#22d3ee' }
      setNote(`命中！+${evt.gain} 分（速度加成 +${evt.bonus}）· 连击 ${eng.streak}`)
    } else if (evt.type === 'hit') {
      flashRef.current = { at: performance.now(), color: '#ef4444' }
      setNote(`反制失误，被对手刺中 · 连击清零`)
    } else if (evt.type === 'miss') {
      flashRef.current = { at: performance.now(), color: '#f87171' }
      setNote('错过了读招窗口，对手得分')
    } else if (evt.type === 'round') {
      const win = evt.winner === 'player'
      flashRef.current = { at: performance.now(), color: win ? '#22d3ee' : '#ef4444' }
      setNote(`${win ? '你赢下这一回合' : '对手赢下这一回合'} · 大比分 ${evt.playerRounds} - ${evt.opponentRounds}`)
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

  const handleAct = useCallback((action) => {
    engineRef.current?.act(action)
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

  // 单 rAF：playing 时推进阶段计时、同步 HUD 与事件、周期存档并重绘
  useEffect(() => {
    if (screen !== 'playing') return
    let last = 0
    const loop = (ts) => {
      if (!last) last = ts
      const dt = Math.min(ts - last, 100)
      last = ts
      if (stateRef.current === 'playing') {
        engineRef.current?.tick(dt)
        syncHud()
        syncEvent()
        if (ts - lastSaveRef.current > SAVE_INTERVAL_MS) flushSave()
        draw()
      }
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
  }, [screen, draw, flushSave, syncEvent, syncHud])

  useEffect(() => {
    if (screen !== 'start' && screen !== 'error') draw()
  }, [screen, draw])

  useEffect(() => {
    if (screen === 'paused' || screen === 'over') {
      syncHud()
      flushSave()
    }
  }, [screen, flushSave, syncHud])

  // pagehide：保存进度、暂停并冲刷埋点
  useEffect(() => {
    const flush = () => {
      flushSave()
      const engine = engineRef.current
      if (engine && engine.state === STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(FENCE.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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

  // ---------- 键盘：J/K/L（或 1/2/3）出手，Esc 暂停，R 重开 ----------
  useEffect(() => {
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
      if (s !== 'playing') return
      const key = keyOf(e)
      if (e.repeat) return
      if (key === 'j' || key === '1') {
        e.preventDefault()
        handleAct('attack')
      } else if (key === 'k' || key === '2') {
        e.preventDefault()
        handleAct('parry')
      } else if (key === 'l' || key === '3') {
        e.preventDefault()
        handleAct('dodge')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = DIFFICULTIES[difficulty]
  const counterOfCurrent = hud.opponentAction ? COUNTER[hud.opponentAction] : null
  const defaultNote = '观察对手起手，按对应反制键或下方按钮'
  const bannerText = screen === 'playing'
    ? hud.phase === PHASE.WINDUP && hud.opponentAction
      ? `对手起手：${OPP_LABEL[hud.opponentAction]} → 反制：${COUNTER_LABEL[counterOfCurrent]} (${COUNTER_KEY[counterOfCurrent]})`
      : hud.phase === PHASE.RESOLVE
        ? '交锋结算中…'
        : '准备…留意对手起手'
    : ''

  return (
    <div className="fen-wrap">
      <header className="fen-header">
        <Link to="/" className="fen-back">← 返回首页</Link>
        <h1>击剑 · Fencing</h1>
      </header>

      {screen === 'start' && (
        <div className="fen-start">
          <h2>读招 · 反制 · 三局两胜</h2>
          <p className="fen-rule">
            对手会在读招窗口内给出起手：<strong>直刺 → 格挡</strong>、<strong>重刺 → 后撤</strong>、<strong>假动作 → 突刺</strong>。
            在窗口结束前按对应键（或点下方按钮）反制成功即得 1 点，读招越快速度加成越高；选错或超时则对手得分。
            每回合先得 2 点者胜，先赢 2 回合者赢得比赛；一次交锋只接受一次出手。
          </p>

          {hasSave && (
            <div className="fen-save-card">
              <span>
                发现未完成对局（{DIFFICULTIES[hasSave.difficulty]?.label} · 第 {hasSave.round} 回合 · 大比分 {hasSave.playerRounds}-{hasSave.opponentRounds}）
              </span>
              <span className="fen-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="fen-option-group">
            <label>难度</label>
            <div className="fen-option-btns">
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
            <p className="fen-diff-hint">{DIFF_HINTS[difficulty]}</p>
          </div>

          <div className="fen-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="fen-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · ${rec.rounds} 回合 · 命中 ${rec.touches}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="fen-primary" onClick={() => startGame(difficulty)}>
            开始比赛
          </button>

          <div className="fen-hint">
            <p>操作：J / 1 突刺 · K / 2 格挡 · L / 3 后撤 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 胜 {stats.wins} · 命中 {stats.touches} · 被刺 {stats.opponentTouches} · 赢回合 {stats.roundsWon}</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="fen-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="fen-primary fen-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="fen-hud">
            <div className="fen-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="fen-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="fen-hud-item">
              <span className="label">大比分</span>
              <span className="value">{hud.playerRounds}-{hud.opponentRounds}</span>
            </div>
            <div className="fen-hud-item">
              <span className="label">本回合</span>
              <span className="value">{hud.playerTouches}-{hud.opponentTouches}</span>
            </div>
            <div className="fen-hud-item">
              <span className="label">连击</span>
              <span className="value">{hud.streak}</span>
            </div>
            <div className="fen-hud-item">
              <span className="label">回合</span>
              <span className="value">{hud.round}/{FENCE.TOTAL_ROUNDS}</span>
            </div>
          </div>

          <div className="fen-board-wrap">
            <canvas
              ref={canvasRef}
              className="fen-canvas"
              role="img"
              aria-label={`击剑：${conf.label}难度，第 ${hud.round} 回合，大比分 ${hud.playerRounds}-${hud.opponentRounds}，本回合 ${hud.playerTouches}-${hud.opponentTouches}，得分 ${hud.score}${hud.opponentAction ? `，对手起手 ${OPP_LABEL[hud.opponentAction]}` : ''}`}
            />
          </div>

          <p className={`fen-banner ${hud.phase === PHASE.WINDUP && screen === 'playing' ? 'fen-banner-live' : ''}`} aria-live="polite">
            {bannerText}
          </p>
          <p className={`fen-note ${screen === 'playing' ? 'fen-note-live' : ''}`} role="status">
            {note || defaultNote}
          </p>

          {screen === 'playing' && (
            <div className="fen-acts">
              {ACTION_KEYS.map((item) => (
                <button
                  key={item.action}
                  type="button"
                  className="fen-act"
                  onClick={() => handleAct(item.action)}
                  aria-label={`${item.label}，${item.hint}，快捷键 ${item.key}`}
                >
                  <span className="fen-act-label">{item.label}</span>
                  <span className="fen-act-hint">{item.hint}</span>
                  <span className="fen-act-key">{item.key}</span>
                </button>
              ))}
            </div>
          )}

          <div className="fen-actions">
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="fen-overlay">
          <div className="fen-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，比赛已自动暂停。' : '比赛已暂停。'}</p>
            <button type="button" className="fen-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="fen-overlay">
          <div className="fen-overlay-card">
            <h3>{overInfo.reason === 'win' ? '比赛胜利' : '惜败'}</h3>
            <p>得分 <strong>{overInfo.score}</strong> · 大比分 {overInfo.playerRounds}-{overInfo.opponentRounds}</p>
            <p>命中 {overInfo.touches} · 被刺 {overInfo.opponentTouches} · 最高连击 {overInfo.maxStreak}</p>
            <p>交锋 {overInfo.exchanges} 次 · 用时 {Math.round(overInfo.elapsed)} 秒</p>
            {overInfo.isRecord && <p className="fen-new-record">新纪录！</p>}
            {quote.text && (
              <p className="fen-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="fen-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `第 ${hud.round} 回合，大比分 ${hud.playerRounds} 比 ${hud.opponentRounds}，本回合 ${hud.playerTouches} 比 ${hud.opponentTouches}，得分 ${hud.score}${hud.phase === PHASE.WINDUP && hud.opponentAction ? `，对手起手${OPP_LABEL[hud.opponentAction]}` : ''}` : ''}
        {screen === 'over' && overInfo ? `比赛结束，得分 ${overInfo.score}，大比分 ${overInfo.playerRounds} 比 ${overInfo.opponentRounds}，${overInfo.won ? '胜利' : '失败'}` : ''}
      </div>
    </div>
  )
}
