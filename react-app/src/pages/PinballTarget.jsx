import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import PinballTargetEngine, { PT, validatePinballSave } from '../game/PinballTargetEngine'
import './PinballTarget.css'

const SAVE_INTERVAL_MS = 4000
const STAT_DEBOUNCE_MS = 1000
const PADDLE_KEY_SPEED = 420
const W = PT.W
const H = PT.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, bricksBroken: 0, maxLevel: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }
const ROW_COLORS = ['#f2637a', '#f7d154', '#7bd389', '#4dd0e1', '#b98cf0']

const FALLBACK_QUOTES = [
  '角度比力气更重要。',
  '接球稳一点，反弹自然听话。',
  '别急着一板打穿，先把节奏找回来。',
  '球会回来，机会也会。',
  '今天的每一次反弹，都是明天的肌肉记忆。',
]

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec || 0))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(PT.SAVE_KEY)
    if (!raw) return null
    if (raw.length > PT.SAVE_MAX_CHARS) { localStorage.removeItem(PT.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validatePinballSave(data)) { localStorage.removeItem(PT.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > PT.SAVE_TTL_MS) { localStorage.removeItem(PT.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(PT.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(PT.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        level: Math.max(1, Math.floor(Number(rec.level) || 1)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(PT.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      bricksBroken: num(data.bricksBroken),
      maxLevel: num(data.maxLevel),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(PT.SAVE_KEY) } catch { /* ignore */ }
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
 * 弹球打靶页面壳：引擎快照写入 ref，单 rAF 循环驱动弹球 / 挡板 / 靶块并逐帧重绘；
 * 指针拖动挡板、点击发射；键盘 ← → / A D 移动、空格发射。
 * 状态：start | playing | paused | over | error
 */
export default function PinballTarget() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({
    score: 0,
    level: 1,
    lives: PT.DIFFICULTIES.normal.lives,
    remaining: PT.DIFFICULTIES.normal.limit,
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
    try { localStorage.setItem(PT.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== PT.STATE.PLAYING && st !== PT.STATE.PAUSED) return
    if (engine.score <= 0) return
    try {
      const snap = engine.getSnapshot()
      const str = JSON.stringify(snap)
      if (str.length <= PT.SAVE_MAX_CHARS) localStorage.setItem(PT.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#101a2e')
    bg.addColorStop(0.65, '#18233c')
    bg.addColorStop(1, '#241a33')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.lineWidth = 2
    ctx.strokeRect(1, 1, W - 2, H - 2)

    const eng = engineRef.current
    if (!eng) return

    // 靶块
    for (const b of eng.bricks) {
      const color = ROW_COLORS[b.row % ROW_COLORS.length]
      ctx.save()
      ctx.shadowColor = color
      ctx.shadowBlur = 6
      roundRectPath(ctx, b.x, b.y, b.w, b.h, 4)
      ctx.fillStyle = color
      ctx.fill()
      ctx.restore()
      ctx.fillStyle = 'rgba(255,255,255,0.35)'
      roundRectPath(ctx, b.x + 3, b.y + 3, b.w - 6, 3, 2)
      ctx.fill()
    }

    // 挡板
    const pw = eng.paddleW
    const px = eng.paddleX - pw / 2
    const pg = ctx.createLinearGradient(px, PT.PADDLE_Y, px, PT.PADDLE_Y + PT.PADDLE_H)
    pg.addColorStop(0, '#e9f4ff')
    pg.addColorStop(1, '#7fa8cc')
    roundRectPath(ctx, px, PT.PADDLE_Y, pw, PT.PADDLE_H, 6)
    ctx.fillStyle = pg
    ctx.fill()
    ctx.strokeStyle = '#cfe2f5'
    ctx.lineWidth = 1
    ctx.stroke()

    // 弹球
    const ball = eng.ball
    ctx.save()
    ctx.shadowColor = '#ffe9a8'
    ctx.shadowBlur = 12
    ctx.beginPath()
    ctx.arc(ball.x, ball.y, PT.BALL_R, 0, Math.PI * 2)
    const bg2 = ctx.createRadialGradient(ball.x - 2, ball.y - 2, 1, ball.x, ball.y, PT.BALL_R)
    bg2.addColorStop(0, '#ffffff')
    bg2.addColorStop(1, '#ffd166')
    ctx.fillStyle = bg2
    ctx.fill()
    ctx.restore()

    // 吸附提示（带呼吸光圈，保证画面持续变化）
    if (ball.attached) {
      const pulse = 10 + Math.sin(performance.now() / 260) * 2.4
      ctx.beginPath()
      ctx.arc(ball.x, ball.y, pulse, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fillStyle = 'rgba(255,255,255,0.75)'
      ctx.font = '13px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('点击画布 / 按空格发射', W / 2, PT.PADDLE_Y - 46)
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
        [diff]: { score: info.score, level: info.level, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(PT.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      bricksBroken: prevStats.bricksBroken + info.bricksBroken,
      maxLevel: Math.max(prevStats.maxLevel, info.level),
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= PT.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'pinball-target',
            win: true,
            level: `${PT.DIFFICULTIES[diff].label} · 第 ${info.level} 关 · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new PinballTargetEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      const sec = Math.ceil(snap.remaining)
      setHud((prev) => (
        prev.score === snap.score && prev.level === snap.level && prev.lives === snap.lives && prev.remaining === sec
          ? prev
          : { score: snap.score, level: snap.level, lives: snap.lives, remaining: sec }
      ))
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'brick') setNote(`击碎靶块 +${evt.points}`)
        else if (evt.type === 'lost-ball') setNote('掉球！还剩 ' + snap.lives + ' 命')
        else if (evt.type === 'level') setNote(`过关！进入第 ${evt.level} 关`)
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

  const handleLaunch = useCallback(() => {
    const engine = engineRef.current
    if (!engine || engine.state !== PT.STATE.PLAYING) return
    engine.launch()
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
    if (!engine || engine.state !== PT.STATE.PLAYING) return
    engine.setPaddleX(p.x)
    engine.launch()
  }, [pointerToLogical])

  const handlePointerMove = useCallback((e) => {
    const engine = engineRef.current
    if (!engine || engine.state !== PT.STATE.PLAYING) return
    const p = pointerToLogical(e)
    if (p) engine.setPaddleX(p.x)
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

  // 单 rAF：playing 时推进引擎、键盘挡板、周期存档并逐帧重绘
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
          const dir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0)
          if (dir !== 0) engine.setPaddleX(engine.paddleX + dir * PADDLE_KEY_SPEED * (dt / 1000))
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
      if (engine && engine.state === PT.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(PT.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== PT.STATE.PLAYING) return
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

  // ---------- 键盘：← → / A D 移动挡板，空格发射，Esc 暂停，R 重开 ----------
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
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      if (key === 'ArrowLeft' || key === 'a') {
        e.preventDefault()
        keysRef.current.left = true
      } else if (key === 'ArrowRight' || key === 'd') {
        e.preventDefault()
        keysRef.current.right = true
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        handleLaunch()
      }
    }
    const onKeyUp = (e) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      if (key === 'ArrowLeft' || key === 'a') keysRef.current.left = false
      else if (key === 'ArrowRight' || key === 'd') keysRef.current.right = false
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = PT.DIFFICULTIES[difficulty]

  return (
    <div className="pt-wrap">
      <header className="pt-header">
        <Link to="/" className="pt-back">← 返回首页</Link>
        <h1>弹球打靶 · Pinball Target</h1>
      </header>

      {screen === 'start' && (
        <div className="pt-start">
          <h2>挡板接球 · 反弹打靶 · 清空过关</h2>
          <p className="pt-rule">
            左右拖动挡板接住弹球，点击画布或按空格把球向上发射。
            弹球会在墙壁与彩色靶块之间反弹，击碎靶块得分，越靠上的靶块分越高；
            清空全部靶块进入下一关，球速会更快。球落底扣一条命，命数归零或倒计时结束即结算。
          </p>

          {hasSave && (
            <div className="pt-save-card">
              <span>
                发现未完成对局（{PT.DIFFICULTIES[hasSave.difficulty]?.label} · 第 {hasSave.level} 关 · {hasSave.score} 分）
              </span>
              <span className="pt-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="pt-option-group">
            <label>难度</label>
            <div className="pt-option-btns">
              {Object.entries(PT.DIFFICULTIES).map(([key, item]) => (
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
            <p className="pt-diff-hint">
              {difficulty === 'easy' && '挡板较宽 · 球速较慢 · 限时 150s，适合熟悉反弹角度'}
              {difficulty === 'normal' && '标准挡板与球速 · 限时 120s'}
              {difficulty === 'hard' && '挡板较窄 · 球速较快 · 限时 90s，考验接球精度'}
            </p>
          </div>

          <div className="pt-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(PT.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="pt-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · 第 ${rec.level} 关${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="pt-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="pt-hint">
            <p>操作：拖动 / ← → 移动挡板 · 点击画布或空格发射 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 击碎靶块 {stats.bricksBroken} 块 · 最高第 {stats.maxLevel} 关</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="pt-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="pt-primary pt-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="pt-hud">
            <div className="pt-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="pt-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="pt-hud-item">
              <span className="label">关卡</span>
              <span className="value">{hud.level}</span>
            </div>
            <div className="pt-hud-item">
              <span className="label">命数</span>
              <span className={`value ${hud.lives <= 1 ? 'pt-life-hot' : ''}`}>{hud.lives}</span>
            </div>
            <div className="pt-hud-item">
              <span className="label">剩余</span>
              <span className={`value ${hud.remaining <= 10 ? 'pt-time-hot' : ''}`}>{fmtClock(hud.remaining)}</span>
            </div>
            <div className="pt-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div
            className="pt-board-wrap"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
          >
            <canvas
              ref={canvasRef}
              className="pt-canvas"
              role="img"
              aria-label={`弹球打靶：${conf.label}难度，第 ${hud.level} 关，得分 ${hud.score}，命数 ${hud.lives}，剩余 ${fmtClock(hud.remaining)}`}
            />
          </div>

          <p className={`pt-note ${screen === 'playing' ? 'pt-note-live' : ''}`} role="status">
            {note || '拖动挡板接球，点击画布或按空格发射'}
          </p>

          <div className="pt-actions">
            {screen === 'playing' && <button type="button" onClick={handleLaunch}>发射 (空格)</button>}
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="pt-overlay">
          <div className="pt-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="pt-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="pt-overlay">
          <div className="pt-overlay-card">
            <h3>{overInfo.reason === 'lives' ? '命数用尽' : '时间到'}</h3>
            <p>得分 <strong>{overInfo.score}</strong> · 第 {overInfo.level} 关</p>
            <p>击碎靶块 {overInfo.bricksBroken} 块 · 用时 {fmtClock(overInfo.elapsed)}</p>
            {overInfo.isRecord && <p className="pt-new-record">新纪录！</p>}
            {quote.text && (
              <p className="pt-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="pt-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `第 ${hud.level} 关，得分 ${hud.score}，命数 ${hud.lives}，剩余 ${fmtClock(hud.remaining)}` : ''}
        {screen === 'over' && overInfo ? `游戏结束，得分 ${overInfo.score}，第 ${overInfo.level} 关` : ''}
      </div>
    </div>
  )
}
