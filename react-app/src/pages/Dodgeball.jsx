import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import DodgeballEngine, { DB, validateDodgeballSave } from '../game/DodgeballEngine'
import './Dodgeball.css'

const SAVE_INTERVAL_MS = 4000
const STAT_DEBOUNCE_MS = 1000
const PLAYER_KEY_SPEED = DB.PLAYER_SPEED
const W = DB.W
const H = DB.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, hits: 0, maxLevel: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '躲开不是认输，是为了下一次反击。',
  '看清来球的轨迹，比盲目跑动更省力。',
  '冷静的人，球会自己露出破绽。',
  '走位与反击，差的只是一个时机。',
  '今天躲过的每一球，都是明天的反应速度。',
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
    const raw = localStorage.getItem(DB.SAVE_KEY)
    if (!raw) return null
    if (raw.length > DB.SAVE_MAX_CHARS) { localStorage.removeItem(DB.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateDodgeballSave(data)) { localStorage.removeItem(DB.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > DB.SAVE_TTL_MS) { localStorage.removeItem(DB.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(DB.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(DB.BEST_KEY) || 'null')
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
    const data = JSON.parse(localStorage.getItem(DB.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      hits: num(data.hits),
      maxLevel: num(data.maxLevel),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(DB.SAVE_KEY) } catch { /* ignore */ }
}

/**
 * 躲避球页面壳：引擎快照写入 ref，单 rAF 循环驱动生成 / 飞行 / 碰撞并逐帧重绘；
 * 指针拖动走位、点击 / 空格发射反击球；键盘 ← → / A D 移动。
 * 状态：start | playing | paused | over | error
 */
export default function Dodgeball() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({
    score: 0,
    level: 1,
    lives: DB.DIFFICULTIES.normal.lives,
    remaining: DB.DIFFICULTIES.normal.limit,
    incoming: 0,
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
    try { localStorage.setItem(DB.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== DB.STATE.PLAYING && st !== DB.STATE.PAUSED) return
    if (engine.score <= 0) return
    try {
      const snap = engine.getSnapshot()
      const str = JSON.stringify(snap)
      if (str.length <= DB.SAVE_MAX_CHARS) localStorage.setItem(DB.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#0b1026')
    bg.addColorStop(0.6, '#141a36')
    bg.addColorStop(1, '#1c1230')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // 背景星轨（随时间下移，保证画面持续变化）
    const t = performance.now() / 1000
    ctx.strokeStyle = 'rgba(120, 160, 255, 0.10)'
    ctx.lineWidth = 1
    for (let i = 0; i < 6; i += 1) {
      const x = (i * 67 + 20) % W
      const y = ((t * 30 + i * 90) % (H + 40)) - 20
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, y + 16)
      ctx.stroke()
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.lineWidth = 2
    ctx.strokeRect(1, 1, W - 2, H - 2)

    const eng = engineRef.current
    if (!eng) return

    // 敌方球
    for (const e of eng.enemies) {
      ctx.save()
      ctx.shadowColor = '#ff5a5a'
      ctx.shadowBlur = 10
      ctx.beginPath()
      ctx.arc(e.x, e.y, DB.ENEMY_R, 0, Math.PI * 2)
      const g = ctx.createRadialGradient(e.x - 3, e.y - 3, 1, e.x, e.y, DB.ENEMY_R)
      g.addColorStop(0, '#ffd0d0')
      g.addColorStop(1, '#ef4444')
      ctx.fillStyle = g
      ctx.fill()
      ctx.restore()
    }

    // 反击球
    for (const s of eng.shots) {
      ctx.save()
      ctx.shadowColor = '#facc15'
      ctx.shadowBlur = 12
      ctx.beginPath()
      ctx.arc(s.x, s.y, DB.SHOT_R, 0, Math.PI * 2)
      ctx.fillStyle = '#fde047'
      ctx.fill()
      // 尾迹
      ctx.beginPath()
      ctx.moveTo(s.x, s.y + DB.SHOT_R)
      ctx.lineTo(s.x - 3, s.y + DB.SHOT_R + 14)
      ctx.lineTo(s.x + 3, s.y + DB.SHOT_R + 14)
      ctx.closePath()
      ctx.fillStyle = 'rgba(250, 204, 21, 0.5)'
      ctx.fill()
      ctx.restore()
    }

    // 玩家（无敌时透明度脉动，始终可见以保证颜色跟踪稳定）
    const px = eng.playerX
    const py = DB.PLAYER_Y
    const inv = eng.invincible > 0
    ctx.save()
    if (inv) ctx.globalAlpha = 0.45 + 0.35 * Math.abs(Math.sin(t * 10))
    // 实心底色，保证主色像素稳定命中
    ctx.beginPath()
    ctx.arc(px, py, DB.PLAYER_R, 0, Math.PI * 2)
    ctx.fillStyle = '#38bdf8'
    ctx.fill()
    // 高光渐变
    ctx.shadowColor = '#38bdf8'
    ctx.shadowBlur = 14
    ctx.beginPath()
    ctx.arc(px, py, DB.PLAYER_R, 0, Math.PI * 2)
    const pg = ctx.createRadialGradient(px - 4, py - 4, 2, px, py, DB.PLAYER_R)
    pg.addColorStop(0, 'rgba(224, 242, 254, 0.9)')
    pg.addColorStop(1, 'rgba(56, 189, 248, 0)')
    ctx.fillStyle = pg
    ctx.fill()
    ctx.restore()
    // 玩家底座阴影
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)'
    ctx.beginPath()
    ctx.ellipse(px, py + DB.PLAYER_R + 4, DB.PLAYER_R, 4, 0, 0, Math.PI * 2)
    ctx.fill()

    // 冷却环：玩家上方弧，就绪显示「可反击」
    const cdRatio = eng.cooldown > 0 ? eng.cooldown / DB.SHOT_COOLDOWN : 0
    if (cdRatio > 0) {
      ctx.beginPath()
      ctx.arc(px, py, DB.PLAYER_R + 5, -Math.PI / 2, -Math.PI / 2 + (1 - cdRatio) * Math.PI * 2)
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)'
      ctx.lineWidth = 3
      ctx.stroke()
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.8)'
      ctx.font = '12px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('空格 / 点击 反击', px, py - DB.PLAYER_R - 14)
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
      try { localStorage.setItem(DB.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      hits: prevStats.hits + info.hits,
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

    if (!sessionSettledRef.current && durSec >= DB.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'dodgeball',
            win: true,
            level: `${DB.DIFFICULTIES[diff].label} · 第 ${info.level} 关 · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new DodgeballEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      const sec = Math.ceil(snap.remaining)
      const incoming = snap.toSpawn + snap.enemies.length
      const cooldownReady = snap.cooldown <= 0
      setHud((prev) => (
        prev.score === snap.score && prev.level === snap.level && prev.lives === snap.lives
        && prev.remaining === sec && prev.incoming === incoming && prev.cooldownReady === cooldownReady
          ? prev
          : { score: snap.score, level: snap.level, lives: snap.lives, remaining: sec, incoming, cooldownReady }
      ))
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'hit') setNote(`击碎来球 +${evt.points}`)
        else if (evt.type === 'hit-player') setNote('被击中！还剩 ' + snap.lives + ' 命')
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

  const handleFire = useCallback(() => {
    const engine = engineRef.current
    if (!engine || engine.state !== DB.STATE.PLAYING) return
    engine.fire()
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
    if (!engine || engine.state !== DB.STATE.PLAYING) return
    engine.setPlayerX(p.x)
    engine.fire()
  }, [pointerToLogical])

  const handlePointerMove = useCallback((e) => {
    const engine = engineRef.current
    if (!engine || engine.state !== DB.STATE.PLAYING) return
    const p = pointerToLogical(e)
    if (p) engine.setPlayerX(p.x)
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

  // 单 rAF：playing 时推进引擎、键盘走位、周期存档并逐帧重绘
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
          if (dir !== 0) engine.setPlayerX(engine.playerX + dir * PLAYER_KEY_SPEED * (dt / 1000))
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
      if (engine && engine.state === DB.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(DB.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== DB.STATE.PLAYING) return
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

  // window 级 pointermove：冒烟脚本向 window 派发事件，真实拖动出画布边缘也能继续控制
  useEffect(() => {
    const onMove = (e) => {
      if (stateRef.current !== 'playing') return
      const engine = engineRef.current
      if (!engine) return
      const p = pointerToLogical(e)
      if (p) engine.setPlayerX(p.x)
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [pointerToLogical])

  // ---------- 键盘：← → / A D 走位，空格反击，Esc 暂停，R 重开 ----------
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
        handleFire()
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

  const conf = DB.DIFFICULTIES[difficulty]

  return (
    <div className="db-wrap">
      <header className="db-header">
        <Link to="/" className="db-back">← 返回首页</Link>
        <h1>躲避球 · Dodgeball</h1>
      </header>

      {screen === 'start' && (
        <div className="db-start">
          <h2>走位躲避 · 伺机反击 · 逐波过关</h2>
          <p className="db-rule">
            敌方球从顶部斜向飞来，左右移动躲开它们；冷却就绪时点击画布或按空格发射反击球，
            击中来球得 15 分。清空本波全部来球进入下一关，球速更快、生成更密。
            被球击中扣一条命（短暂无敌），命数归零或倒计时结束即结算。
          </p>

          {hasSave && (
            <div className="db-save-card">
              <span>
                发现未完成对局（{DB.DIFFICULTIES[hasSave.difficulty]?.label} · 第 {hasSave.level} 关 · {hasSave.score} 分）
              </span>
              <span className="db-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="db-option-group">
            <label>难度</label>
            <div className="db-option-btns">
              {Object.entries(DB.DIFFICULTIES).map(([key, item]) => (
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
            <p className="db-diff-hint">
              {difficulty === 'easy' && '球速较慢 · 生成较稀 · 限时 150s，适合熟悉走位'}
              {difficulty === 'normal' && '标准球速与生成密度 · 限时 120s'}
              {difficulty === 'hard' && '球速较快 · 生成密集 · 限时 90s，考验反应'}
            </p>
          </div>

          <div className="db-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(DB.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="db-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · 第 ${rec.level} 关${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="db-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="db-hint">
            <p>操作：拖动 / ← → 走位 · 点击画布或空格反击 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 击碎来球 {stats.hits} 个 · 最高第 {stats.maxLevel} 关</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="db-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="db-primary db-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="db-hud">
            <div className="db-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="db-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="db-hud-item">
              <span className="label">关卡</span>
              <span className="value">{hud.level}</span>
            </div>
            <div className="db-hud-item">
              <span className="label">命数</span>
              <span className={`value ${hud.lives <= 1 ? 'db-life-hot' : ''}`}>{hud.lives}</span>
            </div>
            <div className="db-hud-item">
              <span className="label">剩余</span>
              <span className={`value ${hud.remaining <= 10 ? 'db-time-hot' : ''}`}>{fmtClock(hud.remaining)}</span>
            </div>
            <div className="db-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div
            className="db-board-wrap"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
          >
            <canvas
              ref={canvasRef}
              className="db-canvas"
              role="img"
              aria-label={`躲避球：${conf.label}难度，第 ${hud.level} 关，得分 ${hud.score}，命数 ${hud.lives}，剩余来球 ${hud.incoming}，剩余 ${fmtClock(hud.remaining)}`}
            />
          </div>

          <p className={`db-note ${screen === 'playing' ? 'db-note-live' : ''}`} role="status">
            {note || `第 ${hud.level} 关 · 剩余来球 ${hud.incoming} · ${hud.cooldownReady ? '可反击（空格）' : '冷却中…'}`}
          </p>

          <div className="db-actions">
            {screen === 'playing' && <button type="button" onClick={handleFire}>反击 (空格)</button>}
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="db-overlay">
          <div className="db-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="db-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="db-overlay">
          <div className="db-overlay-card">
            <h3>{overInfo.reason === 'lives' ? '命数用尽' : '时间到'}</h3>
            <p>得分 <strong>{overInfo.score}</strong> · 第 {overInfo.level} 关</p>
            <p>击碎来球 {overInfo.hits} 个 · 用时 {fmtClock(overInfo.elapsed)}</p>
            {overInfo.isRecord && <p className="db-new-record">新纪录！</p>}
            {quote.text && (
              <p className="db-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="db-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `第 ${hud.level} 关，得分 ${hud.score}，命数 ${hud.lives}，剩余来球 ${hud.incoming}，剩余 ${fmtClock(hud.remaining)}` : ''}
        {screen === 'over' && overInfo ? `游戏结束，得分 ${overInfo.score}，第 ${overInfo.level} 关` : ''}
      </div>
    </div>
  )
}
