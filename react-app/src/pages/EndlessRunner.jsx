import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import EndlessRunnerEngine, { ER, validateRunnerSave } from '../game/EndlessRunnerEngine'
import './EndlessRunner.css'

const SAVE_INTERVAL_MS = 4000
const STAT_DEBOUNCE_MS = 1000
const W = ER.W
const H = ER.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, totalDistance: 0, obstaclesDodged: 0, maxSpeed: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '跑得稳，比跑得快更重要。',
  '该跳的时候跳，不该跳的时候忍住。',
  '撞一次不要紧，下一局记得提前起跳。',
  '眼睛看远一点，脚下自然有节奏。',
  '今天的每一次起跳，都是明天的肌肉记忆。',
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
    const raw = localStorage.getItem(ER.SAVE_KEY)
    if (!raw) return null
    if (raw.length > ER.SAVE_MAX_CHARS) { localStorage.removeItem(ER.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateRunnerSave(data)) { localStorage.removeItem(ER.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > ER.SAVE_TTL_MS) { localStorage.removeItem(ER.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(ER.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(ER.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        distance: Math.max(0, Math.floor(Number(rec.distance) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(ER.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      totalDistance: num(data.totalDistance),
      obstaclesDodged: num(data.obstaclesDodged),
      maxSpeed: num(data.maxSpeed),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(ER.SAVE_KEY) } catch { /* ignore */ }
}

// 静态远景山丘
const HILLS = Array.from({ length: 5 }, (_, i) => ({
  x: i * 96,
  r: 54 + (i % 3) * 18,
}))

function drawPlayer(ctx, feetY, running) {
  const x = ER.PLAYER_X
  const bodyTop = feetY - ER.PLAYER_H
  // 腿
  const swing = running ? Math.sin(performance.now() / 90) * 5 : 0
  ctx.strokeStyle = '#2f3a56'
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x - 4, feetY - 10)
  ctx.lineTo(x - 4 + swing, feetY)
  ctx.moveTo(x + 4, feetY - 10)
  ctx.lineTo(x + 4 - swing, feetY)
  ctx.stroke()
  // 身体
  ctx.fillStyle = '#4dd0e1'
  ctx.fillRect(x - 9, bodyTop + 8, 18, 18)
  // 头
  ctx.beginPath()
  ctx.arc(x, bodyTop + 4, 8, 0, Math.PI * 2)
  ctx.fillStyle = '#ffd7a8'
  ctx.fill()
  ctx.strokeStyle = '#c99a6a'
  ctx.lineWidth = 1
  ctx.stroke()
  // 眼睛
  ctx.fillStyle = '#2f3a56'
  ctx.beginPath()
  ctx.arc(x + 3, bodyTop + 3, 1.6, 0, Math.PI * 2)
  ctx.fill()
}

function drawObstacle(ctx, o) {
  if (o.kind === 'spike') {
    ctx.fillStyle = '#d9544a'
    ctx.strokeStyle = '#8f2f28'
    ctx.lineWidth = 1
    const spikes = Math.max(1, Math.round(o.w / 9))
    const step = o.w / spikes
    ctx.beginPath()
    for (let i = 0; i < spikes; i += 1) {
      const x0 = o.x + i * step
      ctx.moveTo(x0, o.y + o.h)
      ctx.lineTo(x0 + step / 2, o.y)
      ctx.lineTo(x0 + step, o.y + o.h)
    }
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    return
  }
  // 飞鸟
  const cx = o.x + o.w / 2
  const cy = o.y + o.h / 2
  const flap = Math.sin(performance.now() / 110) * 4
  ctx.fillStyle = '#3d4a6b'
  ctx.beginPath()
  ctx.ellipse(cx, cy, 9, 6, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#3d4a6b'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(cx - 2, cy)
  ctx.lineTo(cx - 12, cy - 4 - flap)
  ctx.moveTo(cx + 2, cy)
  ctx.lineTo(cx + 12, cy - 4 - flap)
  ctx.stroke()
  ctx.fillStyle = '#f7a531'
  ctx.beginPath()
  ctx.moveTo(cx - 9, cy - 1)
  ctx.lineTo(cx - 15, cy + 1)
  ctx.lineTo(cx - 9, cy + 3)
  ctx.closePath()
  ctx.fill()
}

/**
 * 跑酷页面壳：引擎快照写入 ref，单 rAF 循环驱动速度 / 距离 / 跳跃 / 障碍并逐帧重绘；
 * 点击画布或空格调用 jump()。
 * 状态：start | playing | paused | over | error
 */
export default function EndlessRunner() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({ score: 0, speed: ER.DIFFICULTIES.normal.speed, elapsed: 0 })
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
    try { localStorage.setItem(ER.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== ER.STATE.PLAYING && st !== ER.STATE.PAUSED) return
    if (engine.distance < 10) return
    try {
      const snap = engine.getSnapshot()
      const str = JSON.stringify(snap)
      if (str.length <= ER.SAVE_MAX_CHARS) localStorage.setItem(ER.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, '#8fd3f4')
    sky.addColorStop(0.55, '#cfe9f7')
    sky.addColorStop(1, '#f6e3c5')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)

    const eng = engineRef.current
    const offset = eng ? (eng.distance * 0.18) % 480 : 0
    // 远景山丘
    ctx.fillStyle = 'rgba(120, 170, 150, 0.35)'
    for (const hill of HILLS) {
      const hx = ((hill.x - offset) % 480 + 480) % 480 - 60
      ctx.beginPath()
      ctx.arc(hx, ER.GROUND_Y - 40, hill.r, Math.PI, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(90, 145, 125, 0.5)'
    const nearOffset = (offset * 1.8) % 360
    for (let i = 0; i < 4; i += 1) {
      const hx = ((i * 110 - nearOffset) % 360 + 360) % 360 - 40
      ctx.beginPath()
      ctx.arc(hx, ER.GROUND_Y - 10, 46, Math.PI, Math.PI * 2)
      ctx.fill()
    }

    // 地面
    ctx.fillStyle = '#6d4c2f'
    ctx.fillRect(0, ER.GROUND_Y, W, H - ER.GROUND_Y)
    ctx.fillStyle = '#4e8f4a'
    ctx.fillRect(0, ER.GROUND_Y, W, 8)
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    ctx.lineWidth = 2
    for (let i = 0; i < 8; i += 1) {
      const x = ((i * 70 - (eng ? eng.distance * 1.2 : 0)) % 560 + 560) % 560 - 100
      ctx.beginPath()
      ctx.moveTo(x, ER.GROUND_Y + 26)
      ctx.lineTo(x + 22, ER.GROUND_Y + 26)
      ctx.stroke()
    }

    if (!eng) return
    for (const o of eng.obstacles) drawObstacle(ctx, o)
    drawPlayer(ctx, eng.playerY, eng.playerY >= ER.GROUND_Y - 0.5)
  }, [])

  // ---------- 结算：最佳 / 埋点 / 番茄钟 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(info.elapsed))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, distance: info.distance, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(ER.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      totalDistance: prevStats.totalDistance + info.distance,
      obstaclesDodged: prevStats.obstaclesDodged + info.dodged,
      maxSpeed: Math.max(prevStats.maxSpeed, Math.floor(info.maxSpeed)),
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= ER.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'endless-runner',
            win: false,
            level: `${ER.DIFFICULTIES[diff].label} · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new EndlessRunnerEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      const sec = Math.floor(snap.elapsed)
      setHud((prev) => (
        prev.score === snap.score && Math.floor(prev.speed) === Math.floor(snap.speed) && prev.elapsed === sec
          ? prev
          : { score: snap.score, speed: snap.speed, elapsed: sec }
      ))
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'double-jump') setNote('二段跳！')
        else if (evt.type === 'jump') setNote('跳跃')
        else if (evt.type === 'pass') setNote(`越过障碍 ×${snap.dodged}`)
        else if (evt.type === 'hit') setNote(evt.kind === 'bird' ? '撞上飞鸟了！' : '撞上尖刺了！')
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

  const handleJump = useCallback(() => {
    const engine = engineRef.current
    if (!engine || engine.state !== ER.STATE.PLAYING) return
    engine.jump()
  }, [])

  const handlePointerDown = useCallback((e) => {
    e.preventDefault()
    handleJump()
  }, [handleJump])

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
      if (engine && engine.state === ER.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(ER.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== ER.STATE.PLAYING) return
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

  // ---------- 键盘：空格 / Enter / ↑ 跳跃，Esc 暂停，R 重开 ----------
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
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp') {
        e.preventDefault()
        handleJump()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = ER.DIFFICULTIES[difficulty]

  return (
    <div className="er-wrap">
      <header className="er-header">
        <Link to="/" className="er-back">← 返回首页</Link>
        <h1>跑酷 · Endless Runner</h1>
      </header>

      {screen === 'start' && (
        <div className="er-start">
          <h2>自动奔跑 · 跳跃躲避 · 越跑越快</h2>
          <p className="er-rule">
            角色会自动向右奔跑，点击画面或按空格跳跃，空中还能再跳一次（二段跳）。
            地面尖刺要跳过去，低空飞鸟要贴着地面跑过去——跳起来反而会撞。
            速度会随时间越来越快，跑得越远得分越高，撞到障碍即结束。
          </p>

          {hasSave && (
            <div className="er-save-card">
              <span>
                发现未完成对局（{ER.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.score} 分 · 距离 {Math.floor(hasSave.distance)}）
              </span>
              <span className="er-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="er-option-group">
            <label>难度</label>
            <div className="er-option-btns">
              {Object.entries(ER.DIFFICULTIES).map(([key, item]) => (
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
            <p className="er-diff-hint">
              {difficulty === 'easy' && '初速 160 · 加速平缓 · 障碍间隔较长，适合熟悉节奏'}
              {difficulty === 'normal' && '初速 180 · 标准加速与障碍间隔'}
              {difficulty === 'hard' && '初速 210 · 加速快 · 障碍更密，挑战反应极限'}
            </p>
          </div>

          <div className="er-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(ER.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="er-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · 距离 ${rec.distance}${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="er-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="er-hint">
            <p>操作：点击画面 / 空格 / ↑ 跳跃（可二段跳）· Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 总距离 {stats.totalDistance} · 越过障碍 {stats.obstaclesDodged} 个</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="er-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="er-primary er-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="er-hud">
            <div className="er-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="er-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="er-hud-item">
              <span className="label">速度</span>
              <span className="value">{Math.floor(hud.speed)}</span>
            </div>
            <div className="er-hud-item">
              <span className="label">用时</span>
              <span className="value">{fmtClock(hud.elapsed)}</span>
            </div>
            <div className="er-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div className="er-board-wrap" onPointerDown={handlePointerDown}>
            <canvas
              ref={canvasRef}
              className="er-canvas"
              role="img"
              aria-label={`跑酷：${conf.label}难度，得分 ${hud.score}，速度 ${Math.floor(hud.speed)}，用时 ${fmtClock(hud.elapsed)}`}
            />
          </div>

          <p className={`er-note ${screen === 'playing' ? 'er-note-live' : ''}`} role="status">
            {note || '点击画面或按空格跳跃，空中可再跳一次'}
          </p>

          <div className="er-actions">
            {screen === 'playing' && <button type="button" onClick={handleJump}>跳跃 (空格)</button>}
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="er-overlay">
          <div className="er-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="er-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="er-overlay">
          <div className="er-overlay-card">
            <h3>撞到障碍</h3>
            <p>得分 <strong>{overInfo.score}</strong> · 距离 {overInfo.distance}</p>
            <p>越过障碍 {overInfo.dodged} 个 · 最高速度 {Math.floor(overInfo.maxSpeed)} · 用时 {fmtClock(overInfo.elapsed)}</p>
            {overInfo.isRecord && <p className="er-new-record">新纪录！</p>}
            {quote.text && (
              <p className="er-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="er-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}，速度 ${Math.floor(hud.speed)}，用时 ${fmtClock(hud.elapsed)}` : ''}
        {screen === 'over' && overInfo ? `游戏结束，得分 ${overInfo.score}，距离 ${overInfo.distance}` : ''}
      </div>
    </div>
  )
}
