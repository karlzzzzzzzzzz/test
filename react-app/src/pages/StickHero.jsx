import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import StickHeroEngine, { SH, validateStickSave } from '../game/StickHeroEngine'
import './StickHero.css'

const SAVE_DEBOUNCE_MS = 800
const STAT_DEBOUNCE_MS = 1000
const W = SH.W
const H = SH.H
const GROUND = SH.GROUND_Y
const PLATFORM_H = SH.PLATFORM_H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, crossings: 0, perfects: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

// 固定星点，避免每帧随机造成闪烁
const STARS = Array.from({ length: 46 }, (_, i) => ({
  x: (i * 97.13 + 13) % W,
  y: ((i * 53.7) % 300) + 12,
  r: 0.5 + ((i * 7) % 10) / 10,
}))

function fmtElapsed(sec) {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(SH.SAVE_KEY)
    if (!raw) return null
    if (raw.length > SH.SAVE_MAX_CHARS) { localStorage.removeItem(SH.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateStickSave(data)) { localStorage.removeItem(SH.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > SH.SAVE_TTL_MS) { localStorage.removeItem(SH.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(SH.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(SH.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        perfects: Math.max(0, Math.floor(Number(rec.perfects) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(SH.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      crossings: num(data.crossings),
      perfects: num(data.perfects),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(SH.SAVE_KEY) } catch { /* ignore */ }
}

function drawPlatform(ctx, x, width) {
  const r = 4
  const grad = ctx.createLinearGradient(x, GROUND, x, GROUND + PLATFORM_H)
  grad.addColorStop(0, '#3b4f7c')
  grad.addColorStop(1, '#1a2542')
  ctx.beginPath()
  ctx.moveTo(x, GROUND + PLATFORM_H)
  ctx.lineTo(x, GROUND + r)
  ctx.quadraticCurveTo(x, GROUND, x + r, GROUND)
  ctx.lineTo(x + width - r, GROUND)
  ctx.quadraticCurveTo(x + width, GROUND, x + width, GROUND + r)
  ctx.lineTo(x + width, GROUND + PLATFORM_H)
  ctx.closePath()
  ctx.fillStyle = grad
  ctx.fill()
  ctx.fillStyle = 'rgba(120, 200, 255, 0.7)'
  ctx.fillRect(x + 2, GROUND, Math.max(0, width - 4), 2)
}

function drawHero(ctx, x, feetY) {
  // 身体（手绘圆角矩形，避免依赖 Canvas roundRect）
  const bx = x - 6
  const by = feetY - 16
  const r = 4
  ctx.beginPath()
  ctx.moveTo(bx + r, by)
  ctx.lineTo(bx + 12 - r, by)
  ctx.quadraticCurveTo(bx + 12, by, bx + 12, by + r)
  ctx.lineTo(bx + 12, by + 16 - r)
  ctx.quadraticCurveTo(bx + 12, by + 16, bx + 12 - r, by + 16)
  ctx.lineTo(bx + r, by + 16)
  ctx.quadraticCurveTo(bx, by + 16, bx, by + 16 - r)
  ctx.lineTo(bx, by + r)
  ctx.quadraticCurveTo(bx, by, bx + r, by)
  ctx.closePath()
  ctx.fillStyle = '#f4f7ff'
  ctx.fill()
  // 红色围巾
  ctx.fillStyle = '#ef5b5b'
  ctx.fillRect(x - 6, feetY - 16, 12, 3)
  // 头
  ctx.beginPath()
  ctx.arc(x, feetY - 22, 6, 0, Math.PI * 2)
  ctx.fillStyle = '#ffd9b8'
  ctx.fill()
  // 眼睛
  ctx.fillStyle = '#22304d'
  ctx.fillRect(x - 2.5, feetY - 24, 1.6, 2)
  ctx.fillRect(x + 1, feetY - 24, 1.6, 2)
}

/**
 * 棍子英雄页面壳
 * 架构参照 PinCircle.jsx：引擎快照写入 ref，单 rAF 循环驱动蓄力/旋转/行走/坠落并逐帧重绘；
 * 状态：start | playing | paused | over | error
 */
export default function StickHero() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({ score: 0, perfects: 0, phase: SH.PHASE.AIM })
  const [difficulty, setDifficulty] = useState('normal')
  const [elapsed, setElapsed] = useState(0)
  const [hasSave, setHasSave] = useState(null)
  const [best, setBest] = useState(loadBest)
  const [stats, setStats] = useState(loadStats)
  const [overInfo, setOverInfo] = useState(null)
  const [pausedAuto, setPausedAuto] = useState(false)
  const [note, setNote] = useState('')

  const engineRef = useRef(null)
  const canvasRef = useRef(null)
  const ctxRef = useRef(null)
  const stateRef = useRef('start')
  const rafRef = useRef(0)
  const elapsedRef = useRef(0)
  const elapsedShownRef = useRef(0)
  const saveTimerRef = useRef(null)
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

  const flushStats = useCallback(() => {
    if (statTimerRef.current) { clearTimeout(statTimerRef.current); statTimerRef.current = null }
    if (!statDirtyRef.current) return
    statDirtyRef.current = false
    try { localStorage.setItem(SH.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
  }, [])

  const queueStats = useCallback(() => {
    statDirtyRef.current = true
    if (statTimerRef.current) clearTimeout(statTimerRef.current)
    statTimerRef.current = setTimeout(flushStats, STAT_DEBOUNCE_MS)
  }, [flushStats])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const eng = engineRef.current
    const cam = eng ? eng.cameraX : 0

    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#0b1226')
    bg.addColorStop(0.55, '#141d36')
    bg.addColorStop(1, '#0a0f1e')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)'
    for (const s of STARS) {
      ctx.beginPath()
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.beginPath()
    ctx.arc(296, 64, 22, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255, 236, 180, 0.12)'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(296, 64, 14, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255, 236, 180, 0.9)'
    ctx.fill()

    const abyss = ctx.createLinearGradient(0, GROUND, 0, H)
    abyss.addColorStop(0, 'rgba(8, 12, 24, 0.15)')
    abyss.addColorStop(1, 'rgba(3, 5, 10, 0.9)')
    ctx.fillStyle = abyss
    ctx.fillRect(0, GROUND, W, H - GROUND)

    if (!eng) return

    drawPlatform(ctx, eng.current.x - cam, eng.current.width)
    drawPlatform(ctx, eng.next.x - cam, eng.next.width)

    if (eng.stickLength > 0) {
      const px = eng.pivotX - cam
      const a = eng.stickAngle
      ctx.beginPath()
      ctx.moveTo(px, GROUND)
      ctx.lineTo(px + Math.cos(a) * eng.stickLength, GROUND - Math.sin(a) * eng.stickLength)
      ctx.lineWidth = 6
      ctx.lineCap = 'round'
      ctx.strokeStyle = '#f2c94c'
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(px, GROUND, 4, 0, Math.PI * 2)
      ctx.fillStyle = '#f2c94c'
      ctx.fill()
    }

    drawHero(ctx, eng.heroX - cam, eng.heroY)
  }, [])

  // ---------- 结算：最佳 / 埋点 / 番茄钟 ----------
  const settleGame = useCallback((info, diff) => {
    const durSec = Math.max(0, Math.floor(elapsedRef.current))
    const prevBest = bestRef.current[diff]
    const isRecord = !prevBest || info.score > prevBest.score
    if (isRecord) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { score: info.score, perfects: info.perfects, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(SH.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      crossings: prevStats.crossings + info.crossings,
      perfects: prevStats.perfects + info.perfects,
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')

    if (!sessionSettledRef.current && durSec >= SH.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'stick-hero',
            win: false,
            level: `${SH.DIFFICULTIES[diff].label} · ${info.score} 分`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new StickHeroEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      setHud((prev) => (
        prev.score === snap.score && prev.perfects === snap.perfects && prev.phase === snap.phase
          ? prev
          : { score: snap.score, perfects: snap.perfects, phase: snap.phase }
      ))
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'cross') {
          setNote(evt.perfect ? `完美落点！+${evt.gain} 分` : `稳稳搭上，+${evt.gain} 分`)
        } else if (evt.type === 'fall') {
          setNote(evt.reason === 'short' ? '木棍太短，掉进缺口了' : '木棍太长，冲过平台了')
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
    elapsedRef.current = 0
    elapsedShownRef.current = 0
    setElapsed(0)
    engine.start()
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
    elapsedRef.current = shown
    elapsedShownRef.current = shown
    setElapsed(shown)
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
    elapsedRef.current = 0
    elapsedShownRef.current = 0
    setHasSave(null)
    changeScreen('start')
  }

  const handlePause = () => {
    autoPauseRef.current = false
    engineRef.current?.pause()
  }

  const handleResume = () => {
    autoPauseRef.current = false
    setPausedAuto(false)
    setNote('')
    engineRef.current?.resume()
  }

  const handleHoldStart = () => {
    const engine = engineRef.current
    if (!engine || engine.state !== SH.STATE.PLAYING) return
    engine.pressStart()
  }

  const handleHoldEnd = () => {
    const engine = engineRef.current
    if (!engine || engine.state !== SH.STATE.PLAYING) return
    engine.pressEnd()
  }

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

  // 单 rAF：playing 时推进引擎、计时并逐帧重绘
  useEffect(() => {
    if (screen !== 'playing') return
    let last = 0
    const loop = (ts) => {
      if (!last) last = ts
      const dt = Math.min(ts - last, 100)
      last = ts
      if (stateRef.current === 'playing') {
        engineRef.current?.tick(dt)
        elapsedRef.current += dt / 1000
        const sec = Math.floor(elapsedRef.current)
        if (sec !== elapsedShownRef.current) {
          elapsedShownRef.current = sec
          setElapsed(sec)
        }
        draw()
      }
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
  }, [screen, draw])

  useEffect(() => {
    if (screen !== 'start' && screen !== 'error') draw()
  }, [screen, draw])

  // 存档防抖：只在蓄力前（aim）落盘，避免行走中退出被当成新回合
  useEffect(() => {
    if (screen !== 'playing' && screen !== 'paused') return
    const engine = engineRef.current
    if (!engine) return
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      if (engine.state !== SH.STATE.PLAYING && engine.state !== SH.STATE.PAUSED) return
      if (engine.phase !== SH.PHASE.AIM) return
      try {
        const snap = engine.getSnapshot()
        snap.elapsed = Math.max(0, Math.floor(elapsedRef.current))
        const str = JSON.stringify(snap)
        if (str.length <= SH.SAVE_MAX_CHARS) localStorage.setItem(SH.SAVE_KEY, str)
      } catch { /* ignore */ }
    }, SAVE_DEBOUNCE_MS)
    return () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current) }
  }, [screen, hud.score, hud.phase])

  // pagehide：暂停并冲刷埋点
  useEffect(() => {
    const flush = () => {
      const engine = engineRef.current
      if (engine && engine.state === SH.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(SH.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
        statDirtyRef.current = false
      }
    }
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [])

  // 双路自动暂停（visibilitychange + blur 去重）
  useEffect(() => {
    const autoPause = () => {
      const engine = engineRef.current
      if (!engine || engine.state !== SH.STATE.PLAYING) return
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

  // 指针松手统一在 window 上兜底，避免移出画布后卡在蓄力态
  useEffect(() => {
    const onUp = () => {
      const engine = engineRef.current
      if (engine && engine.state === SH.STATE.PLAYING) engine.pressEnd()
    }
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [])

  // ---------- 键盘：空格/Enter 蓄力，Esc 暂停，R 重开 ----------
  useEffect(() => {
    const isButtonTarget = (target) => {
      const tag = target?.tagName
      return tag === 'BUTTON' || tag === 'A'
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
      if (e.key === ' ' || e.key === 'Enter') {
        if (isButtonTarget(e.target)) return
        e.preventDefault()
        if (!e.repeat) handleHoldStart()
      }
    }
    const onKeyUp = (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return
      if (isButtonTarget(e.target)) return
      e.preventDefault()
      handleHoldEnd()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = SH.DIFFICULTIES[difficulty]
  const phaseHint = hud.phase === 'stretch'
    ? '松开手指 / 按键，让木棍搭过去'
    : hud.phase === 'aim'
      ? '按住画面蓄力，松开搭棍'
      : hud.phase === 'walk'
        ? '前进中…'
        : '木棍正在放平…'

  return (
    <div className="sh-wrap">
      <header className="sh-header">
        <Link to="/" className="sh-back">← 返回首页</Link>
        <h1>棍子英雄 · Stick Hero</h1>
      </header>

      {screen === 'start' && (
        <div className="sh-start">
          <h2>按住蓄力 · 松手搭桥</h2>
          <p className="sh-rule">
            小人站在平台边缘，按住画面让木棍向上生长，松手后木棍放平搭向右侧缺口。
            木棍尖端落在下一块平台上即可走过去；太短或太长都会掉下去。落点越靠近平台中心，
            越容易触发「完美」额外加分。
          </p>

          {hasSave && (
            <div className="sh-save-card">
              <span>
                发现未完成对局（{SH.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.score} 分）
              </span>
              <span className="sh-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="sh-option-group">
            <label>难度</label>
            <div className="sh-option-btns">
              {Object.entries(SH.DIFFICULTIES).map(([key, item]) => (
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
          </div>

          <div className="sh-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(SH.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="sh-best-label">{item.label}</span>
                    <span>{rec ? `${rec.score} 分 · ${rec.perfects} 完美${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="sh-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="sh-hint">
            <p>键盘：按住空格/Enter 蓄力，松开搭棍 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 搭桥 {stats.crossings} 次 · 完美 {stats.perfects} 次</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="sh-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="sh-primary sh-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="sh-hud">
            <div className="sh-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="sh-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="sh-hud-item">
              <span className="label">完美</span>
              <span className="value">{hud.perfects}</span>
            </div>
            <div className="sh-hud-item">
              <span className="label">用时</span>
              <span className="value">{fmtElapsed(elapsed)}</span>
            </div>
            <div className="sh-hud-item">
              <span className="label">最佳</span>
              <span className="value">{best[difficulty]?.score ?? 0}</span>
            </div>
          </div>

          <div className="sh-board-wrap" onPointerDown={handleHoldStart}>
            <canvas
              ref={canvasRef}
              className="sh-canvas"
              role="img"
              aria-label={`棍子英雄：${conf.label}难度，得分 ${hud.score}，完美 ${hud.perfects} 次`}
            />
          </div>

          <div className="sh-hold-row">
            <button
              type="button"
              className="sh-hold-btn"
              disabled={screen !== 'playing'}
              onPointerDown={(e) => { e.preventDefault(); handleHoldStart() }}
              onPointerUp={(e) => { e.preventDefault(); handleHoldEnd() }}
              onPointerCancel={handleHoldEnd}
              onKeyDown={(e) => {
                if (e.key !== ' ' && e.key !== 'Enter') return
                e.preventDefault()
                if (!e.repeat) handleHoldStart()
              }}
              onKeyUp={(e) => {
                if (e.key !== ' ' && e.key !== 'Enter') return
                e.preventDefault()
                handleHoldEnd()
              }}
            >
              {hud.phase === 'stretch' ? '松开搭棍' : '按住蓄力（空格）'}
            </button>
          </div>

          <p className={`sh-note ${hud.phase === 'aim' || hud.phase === 'stretch' ? 'sh-note-live' : ''}`} role="status">
            {note || phaseHint}
          </p>

          <div className="sh-actions">
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="sh-overlay">
          <div className="sh-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="sh-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="sh-overlay">
          <div className="sh-overlay-card">
            <h3>{overInfo.reason === 'short' ? '差一点，没搭上' : '冲过头了'}</h3>
            <p>本局得分 <strong>{overInfo.score}</strong> · 完美 {overInfo.perfects} 次</p>
            <p>搭桥 {overInfo.crossings} 次 · 用时 {fmtElapsed(elapsed)}</p>
            {overInfo.isRecord && <p className="sh-new-record">新纪录！</p>}
            <button type="button" className="sh-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}，完美 ${hud.perfects} 次，${phaseHint}` : ''}
        {screen === 'over' && overInfo ? `游戏结束，得分 ${overInfo.score}，完美 ${overInfo.perfects} 次` : ''}
      </div>
    </div>
  )
}
