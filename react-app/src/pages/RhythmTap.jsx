import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import RhythmTapEngine, { RT, yFor, validateRhythmSave } from '../game/RhythmTapEngine'
import './RhythmTap.css'

const SAVE_INTERVAL_MS = 4000
const STAT_DEBOUNCE_MS = 1000
const W = RT.W
const H = RT.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, notesHit: 0, perfects: 0, maxCombo: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }
const LANE_COLORS = ['#4dd0e1', '#7bd389', '#f7d154', '#f2637a']
const LANE_KEYS = ['D', 'F', 'J', 'K']
const LANE_ARROWS = ['←', '↓', '↑', '→']

const FALLBACK_QUOTES = [
  '节奏是练出来的，不是急出来的。',
  '漏一拍不要紧，别让手跟着慌。',
  'Perfect 是准，Good 也是准。',
  '眼睛看远一点，手自然跟得上。',
  '今天的每一次点击，都是明天的肌肉记忆。',
]

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(RT.SAVE_KEY)
    if (!raw) return null
    if (raw.length > RT.SAVE_MAX_CHARS) { localStorage.removeItem(RT.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateRhythmSave(data)) { localStorage.removeItem(RT.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > RT.SAVE_TTL_MS) { localStorage.removeItem(RT.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(RT.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(RT.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        accuracy: Math.max(0, Math.min(100, Math.floor(Number(rec.accuracy) || 0))),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(RT.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      notesHit: num(data.notesHit),
      perfects: num(data.perfects),
      maxCombo: num(data.maxCombo),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(RT.SAVE_KEY) } catch { /* ignore */ }
}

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

/**
 * 节奏大师页面壳：引擎快照写入 ref，单 rAF 循环推进时间 / 自动 Miss 并逐帧重绘；
 * 键盘 D F J K / 方向键、画布分区点击与 4 个触控按钮均调用 tap(lane)。
 * 状态：start | playing | paused | over | error
 */
export default function RhythmTap() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({ score: 0, combo: 0, accuracy: 100, judged: 0 })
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
  const flashRef = useRef({ ts: 0, lane: -1, result: '' })
  const keyFlashRef = useRef([0, 0, 0, 0])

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
    try { localStorage.setItem(RT.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== RT.STATE.PLAYING && st !== RT.STATE.PAUSED) return
    if (engine.score <= 0) return
    try {
      const snap = engine.getSnapshot()
      const str = JSON.stringify(snap)
      if (str.length <= RT.SAVE_MAX_CHARS) localStorage.setItem(RT.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#0c1020')
    bg.addColorStop(0.6, '#141a2e')
    bg.addColorStop(1, '#1d1730')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // 轨道
    for (let lane = 0; lane < RT.LANES; lane += 1) {
      const x = lane * RT.LANE_W
      ctx.fillStyle = lane % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.015)'
      ctx.fillRect(x, 0, RT.LANE_W, H)
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x + 0.5, 0)
      ctx.lineTo(x + 0.5, H)
      ctx.stroke()

      // 轨道底部键位
      const cx = x + RT.LANE_W / 2
      ctx.beginPath()
      ctx.arc(cx, RT.JUDGE_Y + 34, 16, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255,255,255,0.06)'
      ctx.fill()
      ctx.strokeStyle = LANE_COLORS[lane]
      ctx.globalAlpha = 0.5
      ctx.stroke()
      ctx.globalAlpha = 1
      ctx.fillStyle = LANE_COLORS[lane]
      ctx.font = 'bold 13px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(LANE_KEYS[lane], cx, RT.JUDGE_Y + 34)

      // 按键按下高亮
      if (performance.now() - keyFlashRef.current[lane] < 120) {
        ctx.beginPath()
        ctx.arc(cx, RT.JUDGE_Y + 34, 20, 0, Math.PI * 2)
        ctx.strokeStyle = LANE_COLORS[lane]
        ctx.lineWidth = 2
        ctx.stroke()
      }
    }

    // 判定线
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, RT.JUDGE_Y)
    ctx.lineTo(W, RT.JUDGE_Y)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.moveTo(0, RT.JUDGE_Y)
    ctx.lineTo(W, RT.JUDGE_Y)
    ctx.stroke()

    const eng = engineRef.current
    if (!eng) return
    const speed = eng.conf.speed
    for (const n of eng.notes) {
      const y = yFor(n, eng.elapsed, speed)
      if (y < -24 || y > H + 24) continue
      const x = n.lane * RT.LANE_W + 9
      const color = LANE_COLORS[n.lane]
      ctx.save()
      ctx.shadowColor = color
      ctx.shadowBlur = 8
      roundRectPath(ctx, x, y - 7, RT.LANE_W - 18, 14, 6)
      ctx.fillStyle = color
      ctx.fill()
      ctx.restore()
      ctx.fillStyle = 'rgba(255,255,255,0.5)'
      roundRectPath(ctx, x + 3, y - 4, RT.LANE_W - 24, 3, 2)
      ctx.fill()
    }

    // 最近判定反馈
    const flash = flashRef.current
    const age = performance.now() - flash.ts
    if (flash.lane >= 0 && age < 260) {
      const alpha = 1 - age / 260
      const cx = flash.lane * RT.LANE_W + RT.LANE_W / 2
      ctx.globalAlpha = alpha * 0.8
      ctx.strokeStyle = flash.result === 'perfect' ? '#7bd389' : flash.result === 'good' ? '#f7d154' : '#f2637a'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(cx, RT.JUDGE_Y, 26, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 1
    }
  }, [])

  // ---------- 结算：最佳 / 埋点 / 番茄钟 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, accuracy: info.accuracy, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(RT.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      notesHit: prevStats.notesHit + info.perfect + info.good,
      perfects: prevStats.perfects + info.perfect,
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

    if (!sessionSettledRef.current && durSec >= RT.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'rhythm-tap',
            win: true,
            level: `${RT.DIFFICULTIES[diff].label} · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new RhythmTapEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      setHud((prev) => (
        prev.score === snap.score && prev.combo === snap.combo
          && prev.accuracy === snap.accuracy && prev.judged === snap.judged
          ? prev
          : { score: snap.score, combo: snap.combo, accuracy: snap.accuracy, judged: snap.judged }
      ))
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'judge') {
          if (evt.result === 'perfect') {
            flashRef.current = { ts: performance.now(), lane: evt.lane, result: 'perfect' }
            setNote('PERFECT +300')
          } else {
            flashRef.current = { ts: performance.now(), lane: evt.lane, result: 'good' }
            setNote('GOOD +150')
          }
          keyFlashRef.current[evt.lane] = performance.now()
        } else if (evt.type === 'miss') {
          flashRef.current = { ts: performance.now(), lane: evt.lane, result: 'miss' }
          setNote('MISS')
        } else if (evt.type === 'tap-miss') {
          setNote('空打')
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
    flashRef.current = { ts: 0, lane: -1, result: '' }
    keyFlashRef.current = [0, 0, 0, 0]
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

  const handleTapLane = useCallback((lane) => {
    const engine = engineRef.current
    if (!engine || engine.state !== RT.STATE.PLAYING) return
    keyFlashRef.current[lane] = performance.now()
    engine.tap(lane)
  }, [])

  const pointerToLane = useCallback((e) => {
    const canvas = canvasRef.current
    if (!canvas) return -1
    const rect = canvas.getBoundingClientRect()
    if (!rect.width) return -1
    const x = (e.clientX - rect.left) * (W / rect.width)
    return Math.min(RT.LANES - 1, Math.max(0, Math.floor(x / RT.LANE_W)))
  }, [])

  const handlePointerDown = useCallback((e) => {
    e.preventDefault()
    const lane = pointerToLane(e)
    if (lane >= 0) handleTapLane(lane)
  }, [pointerToLane, handleTapLane])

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

  // 单 rAF：playing 时推进引擎、周期存档并逐帧重绘
  useEffect(() => {
    if (screen !== 'playing') return
    let last = 0
    const loop = (ts) => {
      if (!last) last = ts
      const dt = Math.min(ts - last, 100)
      last = ts
      if (stateRef.current === 'playing') {
        engineRef.current?.tick(dt)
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
      if (engine && engine.state === RT.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(RT.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== RT.STATE.PLAYING) return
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

  // ---------- 键盘：D F J K / 方向键对应 4 轨，Esc 暂停，R 重开 ----------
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
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      let lane = -1
      if (key === 'd') lane = 0
      else if (key === 'f') lane = 1
      else if (key === 'j') lane = 2
      else if (key === 'k') lane = 3
      else if (key === 'ArrowLeft') lane = 0
      else if (key === 'ArrowDown') lane = 1
      else if (key === 'ArrowUp') lane = 2
      else if (key === 'ArrowRight') lane = 3
      if (e.repeat) return
      if (lane >= 0) {
        e.preventDefault()
        handleTapLane(lane)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = RT.DIFFICULTIES[difficulty]

  return (
    <div className="rt-wrap">
      <header className="rt-header">
        <Link to="/" className="rt-back">← 返回首页</Link>
        <h1>节奏大师 · Rhythm Tap</h1>
      </header>

      {screen === 'start' && (
        <div className="rt-start">
          <h2>四轨下落 · 看准判定线 · 按对轨道</h2>
          <p className="rt-rule">
            音符沿 4 条轨道下落，在判定线附近按下对应轨道键（D F J K 或 ← ↓ ↑ →）。
            越靠近判定线得分越高：Perfect +300、Good +150，漏接记 Miss。
            连击与准确率决定最终评价，曲终即结算。
          </p>

          {hasSave && (
            <div className="rt-save-card">
              <span>
                发现未完成对局（{RT.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.score} 分 · 已判定 {hasSave.perfect + hasSave.good + hasSave.miss} 拍）
              </span>
              <span className="rt-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="rt-option-group">
            <label>难度</label>
            <div className="rt-option-btns">
              {Object.entries(RT.DIFFICULTIES).map(([key, item]) => (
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
            <p className="rt-diff-hint">
              {difficulty === 'easy' && 'BPM 90 · 下落较慢 · 判定窗口宽松，曲长约 2 分钟'}
              {difficulty === 'normal' && 'BPM 110 · 标准速度与判定窗口，曲长约 2 分钟'}
              {difficulty === 'hard' && 'BPM 130 · 下落更快 · 判定窗口更窄，曲长约 2 分钟'}
            </p>
          </div>

          <div className="rt-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(RT.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="rt-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · 准确率 ${rec.accuracy}%${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="rt-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="rt-hint">
            <p>操作：D F J K / ← ↓ ↑ → 对应 4 轨 · 也可点击画布轨道或下方按钮 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 命中 {stats.notesHit} 拍 · 最高连击 ×{stats.maxCombo}</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="rt-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="rt-primary rt-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="rt-hud">
            <div className="rt-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="rt-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="rt-hud-item">
              <span className="label">连击</span>
              <span className={`value ${hud.combo > 1 ? 'rt-combo-hot' : ''}`}>{hud.combo}</span>
            </div>
            <div className="rt-hud-item">
              <span className="label">准确率</span>
              <span className="value">{hud.accuracy}%</span>
            </div>
            <div className="rt-hud-item">
              <span className="label">进度</span>
              <span className="value">{hud.judged}/{conf.beats}</span>
            </div>
            <div className="rt-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div className="rt-board-wrap" onPointerDown={handlePointerDown}>
            <canvas
              ref={canvasRef}
              className="rt-canvas"
              role="img"
              aria-label={`节奏大师：${conf.label}难度，得分 ${hud.score}，连击 ${hud.combo}，准确率 ${hud.accuracy}%`}
            />
          </div>

          <div className="rt-keys" role="group" aria-label="四轨输入">
            {LANE_KEYS.map((keyLabel, lane) => (
              <button
                key={keyLabel}
                type="button"
                className="rt-key"
                style={{ '--lane-color': LANE_COLORS[lane] }}
                onPointerDown={(e) => { e.preventDefault(); handleTapLane(lane) }}
                aria-label={`轨道 ${lane + 1}，按键 ${keyLabel} 或 ${LANE_ARROWS[lane]}`}
              >
                <span className="rt-key-main">{keyLabel}</span>
                <span className="rt-key-sub">{LANE_ARROWS[lane]}</span>
              </button>
            ))}
          </div>

          <p className={`rt-note ${screen === 'playing' ? 'rt-note-live' : ''}`} role="status">
            {note || '按 D F J K 或点击轨道，在判定线附近击打音符'}
          </p>

          <div className="rt-actions">
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="rt-overlay">
          <div className="rt-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="rt-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="rt-overlay">
          <div className="rt-overlay-card">
            <h3>曲终</h3>
            <p>得分 <strong>{overInfo.score}</strong> · 准确率 {overInfo.accuracy}%</p>
            <p>Perfect {overInfo.perfect} · Good {overInfo.good} · Miss {overInfo.miss}</p>
            <p>最高连击 ×{overInfo.maxCombo} · 用时 {fmtClock(overInfo.elapsed)}</p>
            {overInfo.isRecord && <p className="rt-new-record">新纪录！</p>}
            {quote.text && (
              <p className="rt-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="rt-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}，连击 ${hud.combo}，准确率 ${hud.accuracy}%` : ''}
        {screen === 'over' && overInfo ? `曲终，得分 ${overInfo.score}，准确率 ${overInfo.accuracy}%` : ''}
      </div>
    </div>
  )
}
