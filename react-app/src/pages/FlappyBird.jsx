import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import FlappyBirdEngine, { FB, validateFlappySave } from '../game/FlappyBirdEngine'
import './FlappyBird.css'

const SAVE_INTERVAL_MS = 4000
const STAT_DEBOUNCE_MS = 1000
const W = FB.W
const H = FB.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, pipesPassed: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '飞得高不高不重要，节奏稳不稳才重要。',
  '每一次扇翅，都是对重力的温柔反抗。',
  '管道总有间隙，别慌着找出口。',
  '慢一点扇翅，比快一点坠落更划算。',
  '今天的每一次起飞，都是明天的肌肉记忆。',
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
    const raw = localStorage.getItem(FB.SAVE_KEY)
    if (!raw) return null
    if (raw.length > FB.SAVE_MAX_CHARS) { localStorage.removeItem(FB.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateFlappySave(data)) { localStorage.removeItem(FB.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > FB.SAVE_TTL_MS) { localStorage.removeItem(FB.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(FB.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(FB.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        pipes: Math.max(0, Math.floor(Number(rec.pipes) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(FB.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      pipesPassed: num(data.pipesPassed),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(FB.SAVE_KEY) } catch { /* ignore */ }
}

// 静态云朵：由下标确定性生成
const CLOUDS = Array.from({ length: 6 }, (_, i) => {
  const a = Math.abs(Math.sin(i * 21.713 + 3.1)) % 1
  const b = Math.abs(Math.sin(i * 9.127 + 1.7)) % 1
  return { x: a, y: 0.08 + b * 0.35, r: 20 + (i % 3) * 12 }
})

function drawPipe(ctx, x, gapY, gapH) {
  const groundY = H - FB.GROUND_H
  const pw = FB.PIPE_W
  const capH = 20
  const capOver = 4
  const green = '#5a8f3e'
  const greenDark = '#3d6b28'
  const greenLight = '#7ab558'

  // 上管道
  ctx.fillStyle = green
  ctx.fillRect(x, 0, pw, gapY)
  ctx.fillStyle = greenDark
  ctx.fillRect(x, 0, 4, gapY)
  ctx.fillStyle = greenLight
  ctx.fillRect(x + pw - 4, 0, 4, gapY)
  // 上管帽
  ctx.fillStyle = greenDark
  ctx.fillRect(x - capOver, gapY - capH, pw + capOver * 2, capH)
  ctx.fillStyle = greenLight
  ctx.fillRect(x - capOver, gapY - capH, pw + capOver * 2, 3)

  // 下管道
  const botY = gapY + gapH
  ctx.fillStyle = green
  ctx.fillRect(x, botY, pw, groundY - botY)
  ctx.fillStyle = greenDark
  ctx.fillRect(x, botY, 4, groundY - botY)
  ctx.fillStyle = greenLight
  ctx.fillRect(x + pw - 4, botY, 4, groundY - botY)
  // 下管帽
  ctx.fillStyle = greenDark
  ctx.fillRect(x - capOver, botY, pw + capOver * 2, capH)
  ctx.fillStyle = greenLight
  ctx.fillRect(x - capOver, botY + capH - 3, pw + capOver * 2, 3)
}

function drawBird(ctx, y, vy) {
  const x = FB.BIRD_X
  const r = FB.BIRD_R
  const angle = Math.max(-0.4, Math.min(0.8, vy * 0.003))

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)

  // 身体
  const g = ctx.createRadialGradient(-3, -3, 2, 0, 0, r)
  g.addColorStop(0, '#ffe066')
  g.addColorStop(0.6, '#f4a259')
  g.addColorStop(1, '#d98432')
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = '#b87020'
  ctx.lineWidth = 1
  ctx.stroke()

  // 眼睛
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(5, -4, 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#222'
  ctx.beginPath()
  ctx.arc(6, -4, 2, 0, Math.PI * 2)
  ctx.fill()

  // 嘴
  ctx.fillStyle = '#e85d04'
  ctx.beginPath()
  ctx.moveTo(10, -2)
  ctx.lineTo(16, 0)
  ctx.lineTo(10, 3)
  ctx.closePath()
  ctx.fill()

  // 翅膀（扇动动画由 vy 驱动）
  const wingY = vy < 0 ? -6 : 2
  ctx.fillStyle = '#d98432'
  ctx.beginPath()
  ctx.ellipse(-2, wingY, 8, 5, vy < 0 ? -0.3 : 0.2, 0, Math.PI * 2)
  ctx.fill()

  ctx.restore()
}

/**
 * Flappy 小鸟页面壳：引擎快照写入 ref，单 rAF 循环驱动重力 / 管道 / 碰撞并逐帧重绘；点击或空格调用 flap()。
 * 状态：start | playing | paused | over | error
 */
export default function FlappyBird() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({ score: 0 })
  const [difficulty, setDifficulty] = useState('normal')
  const [elapsed, setElapsed] = useState(0)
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
    try { localStorage.setItem(FB.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== FB.STATE.PLAYING && st !== FB.STATE.PAUSED) return
    if (engine.score <= 0) return
    try {
      const snap = engine.getSnapshot()
      const str = JSON.stringify(snap)
      if (str.length <= FB.SAVE_MAX_CHARS) localStorage.setItem(FB.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#70c5ce')
    bg.addColorStop(0.7, '#a8e0e8')
    bg.addColorStop(1, '#d4f0f0')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // 云朵
    ctx.fillStyle = 'rgba(255,255,255,0.7)'
    for (const c of CLOUDS) {
      ctx.beginPath()
      ctx.arc(c.x * W, c.y * H, c.r, 0, Math.PI * 2)
      ctx.fill()
    }

    const eng = engineRef.current
    if (!eng) return

    // 管道
    for (const p of eng.pipes) {
      drawPipe(ctx, p.x, p.gapY, p.gapH)
    }

    // 地面
    const groundY = H - FB.GROUND_H
    ctx.fillStyle = '#deb887'
    ctx.fillRect(0, groundY, W, FB.GROUND_H)
    ctx.fillStyle = '#8fbc5a'
    ctx.fillRect(0, groundY, W, 6)

    // 小鸟
    drawBird(ctx, eng.birdY, eng.birdVy)
  }, [])

  // ---------- 结算：最佳 / 埋点 / 番茄钟 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, pipes: info.pipesPassed, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(FB.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      pipesPassed: prevStats.pipesPassed + info.pipesPassed,
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= FB.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'flappy-bird',
            win: false,
            level: `${FB.DIFFICULTIES[diff].label} · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new FlappyBirdEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      setHud((prev) => (prev.score === snap.score ? prev : { score: snap.score }))
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'score') {
          setNote(`通过！得分 ${evt.score}`)
        } else if (evt.type === 'hit') {
          setNote(evt.reason === 'ground' ? '触地了！' : '撞到管道了！')
        } else if (evt.type === 'flap') {
          setNote('')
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

  const handleFlap = useCallback(() => {
    const engine = engineRef.current
    if (!engine || engine.state !== FB.STATE.PLAYING) return
    engine.flap()
  }, [])

  const handlePointerDown = useCallback((e) => {
    e.preventDefault()
    handleFlap()
  }, [handleFlap])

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

  // 单 rAF：playing 时推进引擎、计时、周期存档并逐帧重绘
  useEffect(() => {
    if (screen !== 'playing') return
    let last = 0
    const loop = (ts) => {
      if (!last) last = ts
      const dt = Math.min(ts - last, 100)
      last = ts
      if (stateRef.current === 'playing') {
        engineRef.current?.tick(dt)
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
      if (engine && engine.state === FB.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(FB.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== FB.STATE.PLAYING) return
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

  // ---------- 键盘：空格/Enter 扇翅，Esc 暂停，R 重开 ----------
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
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        handleFlap()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = FB.DIFFICULTIES[difficulty]

  return (
    <div className="fb-wrap">
      <header className="fb-header">
        <Link to="/" className="fb-back">← 返回首页</Link>
        <h1>Flappy 小鸟 · Flappy Bird</h1>
      </header>

      {screen === 'start' && (
        <div className="fb-start">
          <h2>点击扇翅 · 穿过管道 · 考节奏</h2>
          <p className="fb-rule">
            小鸟受重力不断下落，点击画面或按空格让它扇翅上升。
            穿过上下管道之间的间隙得 1 分，撞到管道或地面即结束。
            间隙越窄、速度越快，越考验你的节奏感。
          </p>

          {hasSave && (
            <div className="fb-save-card">
              <span>
                发现未完成对局（{FB.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.score} 分）
              </span>
              <span className="fb-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="fb-option-group">
            <label>难度</label>
            <div className="fb-option-btns">
              {Object.entries(FB.DIFFICULTIES).map(([key, item]) => (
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
            <p className="fb-diff-hint">
              {difficulty === 'easy' && '重力较轻 · 间隙较宽 · 速度较慢，适合热身'}
              {difficulty === 'normal' && '标准重力与速度 · 间隙适中'}
              {difficulty === 'hard' && '重力更强 · 间隙更窄 · 速度更快，挑战极限'}
            </p>
          </div>

          <div className="fb-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(FB.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="fb-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · ${rec.pipes} 管道${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="fb-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="fb-hint">
            <p>操作：点击画面 / 空格扇翅 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 通过管道 {stats.pipesPassed} 个</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="fb-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="fb-primary fb-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="fb-hud">
            <div className="fb-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="fb-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="fb-hud-item">
              <span className="label">用时</span>
              <span className="value">{fmtElapsed(elapsed)}</span>
            </div>
            <div className="fb-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div
            className="fb-board-wrap"
            onPointerDown={handlePointerDown}
          >
            <canvas
              ref={canvasRef}
              className="fb-canvas"
              role="img"
              aria-label={`Flappy 小鸟：${conf.label}难度，得分 ${hud.score}，用时 ${fmtElapsed(elapsed)}`}
            />
          </div>

          <p className={`fb-note ${screen === 'playing' ? 'fb-note-live' : ''}`} role="status">
            {note || '点击画面或按空格扇翅'}
          </p>

          <div className="fb-actions">
            {screen === 'playing' && <button type="button" onClick={handleFlap}>扇翅 (空格)</button>}
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="fb-overlay">
          <div className="fb-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="fb-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="fb-overlay">
          <div className="fb-overlay-card">
            <h3>本局结束</h3>
            <p>得分 <strong>{overInfo.score}</strong> · 通过 {overInfo.pipesPassed} 个管道</p>
            <p>用时 {fmtElapsed(overInfo.elapsed)}</p>
            {overInfo.isRecord && <p className="fb-new-record">新纪录！</p>}
            {quote.text && (
              <p className="fb-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="fb-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}` : ''}
        {screen === 'over' && overInfo ? `游戏结束，得分 ${overInfo.score}，通过 ${overInfo.pipesPassed} 个管道` : ''}
      </div>
    </div>
  )
}
