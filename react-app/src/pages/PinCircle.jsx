import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import PinCircleEngine, { PIN, validatePinSave } from '../game/PinCircleEngine'
import './PinCircle.css'

const SAVE_DEBOUNCE_MS = 800
const STAT_DEBOUNCE_MS = 1000
const W = PIN.W
const H = PIN.H
const CX = PIN.CX
const CY = PIN.CY
const R = PIN.DISC_R
const PIN_LEN = PIN.PIN_LEN
const ORIGIN_TIP = H - 2.8

function fmtElapsed(sec) {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(PIN.SAVE_KEY)
    if (!raw || raw.length > PIN.SAVE_MAX_CHARS) {
      if (raw) localStorage.removeItem(PIN.SAVE_KEY)
      return null
    }
    const data = JSON.parse(raw)
    if (!validatePinSave(data)) return null
    if (Date.now() - (Number(data.ts) || 0) > PIN.SAVE_TTL_MS) {
      localStorage.removeItem(PIN.SAVE_KEY)
      return null
    }
    return data
  } catch {
    try { localStorage.removeItem(PIN.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(PIN.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { bestScore: 0, date: '' }
    return { bestScore: Math.max(0, Math.floor(Number(data.bestScore) || 0)), date: String(data.date || '') }
  } catch {
    return { bestScore: 0, date: '' }
  }
}

function loadStats() {
  const empty = { plays: 0, gamesOver: 0, bestScore: 0, totalPins: 0, levelsCleared: 0, updatedAt: 0 }
  try {
    const data = JSON.parse(localStorage.getItem(PIN.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return empty
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      totalPins: num(data.totalPins),
      levelsCleared: num(data.levelsCleared),
      updatedAt: num(data.updatedAt),
    }
  } catch {
    return empty
  }
}

function clearSave() {
  try { localStorage.removeItem(PIN.SAVE_KEY) } catch { /* ignore */ }
}

/**
 * 见缝插针页面壳
 * 架构参照 BubbleShooter.jsx：引擎快照写入 ref，单 rAF 循环驱动旋转与飞针并逐帧重绘，
 * 不对 React setState 高频施压；状态：start | playing | paused | over | error
 */
export default function PinCircle() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({
    level: 1,
    score: 0,
    inserted: 0,
    required: PIN.BASE_REQUIRED,
    totalPins: 0,
  })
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
  const pinCountRef = useRef(0)
  const levelsRef = useRef(0)
  const statsRef = useRef(stats)

  useEffect(() => { statsRef.current = stats }, [stats])

  const changeScreen = (s) => {
    stateRef.current = s
    setScreen(s)
  }

  // ---------- 绘制（只读引擎，不依赖 React state） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    const engine = engineRef.current
    if (!ctx) return
    ctx.fillStyle = '#0d1224'
    ctx.fillRect(0, 0, W, H)

    // 中心辉光
    const glow = ctx.createRadialGradient(CX, CY, 1, CX, CY, R * 1.9)
    glow.addColorStop(0, 'rgba(80, 130, 255, 0.18)')
    glow.addColorStop(1, 'rgba(13, 18, 36, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, W, H)

    // 圆盘
    ctx.beginPath()
    ctx.arc(CX, CY, R + 0.35, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)'
    ctx.fill()
    const disc = ctx.createRadialGradient(CX - 2, CY - 2.4, 1, CX, CY, R)
    disc.addColorStop(0, '#2b4275')
    disc.addColorStop(1, '#162140')
    ctx.beginPath()
    ctx.arc(CX, CY, R, 0, Math.PI * 2)
    ctx.fillStyle = disc
    ctx.fill()
    ctx.lineWidth = 0.14
    ctx.strokeStyle = 'rgba(150, 180, 255, 0.42)'
    ctx.stroke()

    // 内圈虚线
    ctx.save()
    ctx.setLineDash([0.3, 0.34])
    ctx.lineWidth = 0.08
    ctx.strokeStyle = 'rgba(150, 180, 255, 0.22)'
    ctx.beginPath()
    ctx.arc(CX, CY, R - 0.62, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()

    // 旋转方向指示
    ctx.save()
    ctx.strokeStyle = 'rgba(170, 200, 255, 0.5)'
    ctx.lineWidth = 0.1
    ctx.beginPath()
    ctx.arc(CX, CY, 1.45, 0.35, 2.1)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(CX + Math.cos(2.1) * 1.45, CY + Math.sin(2.1) * 1.45)
    ctx.lineTo(CX + Math.cos(2.1) * 2.05, CY + Math.sin(2.1) * 2.05)
    ctx.stroke()
    ctx.restore()

    const discAngle = engine ? engine.discAngle : 0
    const pins = engine ? engine.pins : []

    // 盘面针
    ctx.lineCap = 'round'
    for (const rel of pins) {
      const a = rel + discAngle
      const x1 = CX + Math.cos(a) * (R - 0.05)
      const y1 = CY + Math.sin(a) * (R - 0.05)
      const x2 = CX + Math.cos(a) * (R + PIN_LEN)
      const y2 = CY + Math.sin(a) * (R + PIN_LEN)
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.lineWidth = 0.24
      ctx.strokeStyle = '#e6efff'
      ctx.stroke()
    }

    // 落针位置标记（圆盘正下方）
    const mx = CX + Math.cos(PIN.AIM_ANGLE) * R
    const my = CY + Math.sin(PIN.AIM_ANGLE) * R
    ctx.beginPath()
    ctx.arc(mx, my, 0.36, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255, 210, 63, 0.85)'
    ctx.fill()

    // 飞针 / 待发针
    const progress = engine ? engine.flightProgress : 0
    const flying = engine ? engine.isFlying : false
    const tipY = flying ? ORIGIN_TIP + (CY + R - ORIGIN_TIP) * progress : ORIGIN_TIP
    ctx.beginPath()
    ctx.moveTo(CX, tipY)
    ctx.lineTo(CX, Math.min(tipY + PIN_LEN, H + 0.5))
    ctx.lineWidth = 0.24
    ctx.strokeStyle = flying ? '#ffffff' : 'rgba(159, 180, 232, 0.85)'
    ctx.stroke()

    // 发射口
    ctx.beginPath()
    ctx.arc(CX, H - 0.5, 0.3, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(159, 180, 232, 0.4)'
    ctx.fill()
  }, [])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback(() => {
    const engine = new PinCircleEngine({
      onState: (snap) => {
        if (snap.state !== stateRef.current) {
          stateRef.current = snap.state
          setScreen(snap.state)
        }
        setHud((prev) =>
          prev.level === snap.level &&
          prev.score === snap.score &&
          prev.inserted === snap.inserted &&
          prev.required === snap.required &&
          prev.totalPins === snap.totalPins
            ? prev
            : {
                level: snap.level,
                score: snap.score,
                inserted: snap.inserted,
                required: snap.required,
                totalPins: snap.totalPins,
              },
        )
        const evt = snap.lastEvent
        if (evt && evt !== lastEventRef.current) {
          lastEventRef.current = evt
          if (evt.type === 'hit') {
            pinCountRef.current += 1
            setNote(`插针成功，+${PIN.SCORE_PIN} 分`)
          } else if (evt.type === 'level') {
            pinCountRef.current += 1
            levelsRef.current += 1
            setNote(`第 ${evt.level} 关达成！速度提升、方向反转`)
          }
        }
      },
      onGameOver: (info) => {
        const isRecord = info.score > loadBest().bestScore
        setOverInfo({ ...info, isRecord })
        setNote('两根针撞在一起了，本局结束')
      },
      onPause: () => setPausedAuto(autoPauseRef.current),
    })
    return engine
  }, [])

  // ---------- 启动 / 继续 / 重开 / 返回 ----------
  const startGame = useCallback(() => {
    engineRef.current?.dispose()
    const engine = createEngine()
    engineRef.current = engine
    autoPauseRef.current = false
    setPausedAuto(false)
    setOverInfo(null)
    setNote('')
    lastEventRef.current = null
    pinCountRef.current = 0
    levelsRef.current = 0
    sessionSettledRef.current = false
    elapsedRef.current = 0
    elapsedShownRef.current = 0
    setElapsed(0)
    engine.start()
    setStats((prev) => {
      const next = { ...prev, plays: prev.plays + 1, updatedAt: Date.now() }
      try { localStorage.setItem(PIN.STATS_KEY, JSON.stringify(next)) } catch { /* ignore */ }
      return next
    })
  }, [createEngine])

  const resumeGame = useCallback(() => {
    const save = loadSaved()
    if (!save) {
      setHasSave(null)
      return
    }
    engineRef.current?.dispose()
    const engine = createEngine()
    engineRef.current = engine
    autoPauseRef.current = false
    setPausedAuto(false)
    setOverInfo(null)
    setNote('')
    lastEventRef.current = null
    pinCountRef.current = 0
    levelsRef.current = 0
    sessionSettledRef.current = false
    if (!engine.restore(save)) {
      setHasSave(null)
      startGame()
      return
    }
    const shown = Math.max(0, Math.floor(Number(save.elapsed) || 0))
    elapsedRef.current = shown
    elapsedShownRef.current = shown
    setElapsed(shown)
  }, [createEngine, startGame])

  const handleRestart = () => {
    clearSave()
    startGame()
  }

  const handleBack = () => {
    clearSave()
    engineRef.current?.dispose()
    engineRef.current = null
    setOverInfo(null)
    setNote('')
    setElapsed(0)
    elapsedRef.current = 0
    elapsedShownRef.current = 0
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

  const handleShoot = () => {
    const engine = engineRef.current
    if (!engine || engine.state !== PIN.STATE.PLAYING) return
    if (!engine.shoot()) setNote('稍等，飞针落位后可继续')
  }

  // 初次挂载：读取存档
  useEffect(() => {
    const save = loadSaved()
    if (save) setHasSave(save)
  }, [])

  // 画布挂载后初始化（start/error 屏不渲染画布）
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

  // 单 rAF：playing 时推进引擎与计时并逐帧重绘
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

  // 暂停/结束态补绘一帧，保证盘面与最新状态一致
  useEffect(() => {
    if (screen !== 'start' && screen !== 'error') draw()
  }, [screen, draw])

  // 存档防抖（playing / paused）
  useEffect(() => {
    if (screen !== 'playing' && screen !== 'paused') return
    const engine = engineRef.current
    if (!engine) return
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      try {
        const snap = engine.getSnapshot()
        snap.elapsed = Math.max(0, Math.floor(elapsedRef.current))
        const str = JSON.stringify(snap)
        if (str.length <= PIN.SAVE_MAX_CHARS) localStorage.setItem(PIN.SAVE_KEY, str)
      } catch { /* ignore */ }
    }, SAVE_DEBOUNCE_MS)
    return () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current) }
  }, [screen, hud.level, hud.inserted, hud.totalPins, elapsed])

  // 结束结算：最佳 / 埋点 / 番茄钟
  useEffect(() => {
    if (screen !== 'over' || !overInfo) return
    const score = overInfo.score
    setBest((prev) => {
      if (score > prev.bestScore) {
        const next = { bestScore: score, date: new Date().toISOString().slice(0, 10) }
        try { localStorage.setItem(PIN.BEST_KEY, JSON.stringify(next)) } catch { /* ignore */ }
        return next
      }
      return prev
    })
    const nextStats = {
      ...statsRef.current,
      gamesOver: statsRef.current.gamesOver + 1,
      bestScore: Math.max(statsRef.current.bestScore, score),
      totalPins: statsRef.current.totalPins + pinCountRef.current,
      levelsCleared: statsRef.current.levelsCleared + levelsRef.current,
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    statDirtyRef.current = true
    if (statTimerRef.current) clearTimeout(statTimerRef.current)
    statTimerRef.current = setTimeout(() => {
      try { localStorage.setItem(PIN.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
      statDirtyRef.current = false
    }, STAT_DEBOUNCE_MS)
    // 番茄钟：对局 ≥120s 且同局仅结算一次
    if (!sessionSettledRef.current && elapsedRef.current >= PIN.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const arr = JSON.parse(localStorage.getItem('pomodoro-sessions-v1') || '[]')
        arr.push({
          startTs: Date.now() - Math.floor(elapsedRef.current) * 1000,
          endTs: Date.now(),
          durSec: Math.floor(elapsedRef.current),
          game: 'pin-circle',
          win: false,
          level: `第${overInfo.level}关`,
          mode: 'focus',
        })
        const cutoff = Date.now() - 14 * 86400000
        localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x.endTs > cutoff)))
      } catch { /* ignore */ }
    }
    clearSave()
  }, [screen, overInfo])

  // pagehide：暂停并冲刷埋点
  useEffect(() => {
    const flush = () => {
      const engine = engineRef.current
      if (engine && engine.state === PIN.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(PIN.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== PIN.STATE.PLAYING) return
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

  // ---------- 键盘：空格/Enter 射针、Esc 暂停、R 重开 ----------
  useEffect(() => {
    const onKey = (e) => {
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
        e.preventDefault()
        handleShoot()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="pc-wrap">
      <header className="pc-header">
        <Link to="/" className="pc-back">← 返回首页</Link>
        <h1>见缝插针 · Pin Circle</h1>
      </header>

      {screen === 'start' && (
        <div className="pc-start">
          <h2>看准缝隙 · 一根一根插</h2>
          <p className="pc-rule">
            圆盘会匀速旋转且每关换向。点击画布、按空格或「插针」按钮，从底部射出一根针，
            针会钉在圆盘正下方；若落点与已有针的夹角太小就会碰撞、本局结束。
            每关插满目标针数即过关，速度提升、方向反转，已插的针会一直留在盘面上。
          </p>

          {hasSave && (
            <div className="pc-save-card">
              <span>
                发现未完成对局（第 {hasSave.level} 关，{hasSave.score} 分，已插 {hasSave.pins.length} 根）
              </span>
              <button type="button" onClick={resumeGame}>继续上次</button>
              <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
            </div>
          )}

          <div className="pc-meta">
            <span>历史最佳：{best.bestScore > 0 ? `${best.bestScore} 分` : '暂无记录'}</span>
            <span>累计：{stats.plays} 局 · 过关 {stats.levelsCleared} 次 · 插针 {stats.totalPins} 根</span>
          </div>

          <button type="button" className="pc-primary" onClick={startGame}>开始游戏</button>

          <div className="pc-hint">
            <p>键盘：空格/Enter 插针 · Esc 暂停 · R 重开</p>
            <p>触控：点击画布任意位置即可插针</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="pc-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="pc-primary pc-link">返回首页</Link>
        </div>
      )}

      {screen !== 'start' && screen !== 'error' && (
        <>
          <div className="pc-hud">
            <div className="pc-hud-item">
              <span className="label">关卡</span>
              <span className="value">{hud.level}</span>
            </div>
            <div className="pc-hud-item">
              <span className="label">本关进度</span>
              <span className="value">{hud.inserted}/{hud.required}</span>
            </div>
            <div className="pc-hud-item">
              <span className="label">盘面针数</span>
              <span className="value">{hud.totalPins}</span>
            </div>
            <div className="pc-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="pc-hud-item">
              <span className="label">用时</span>
              <span className="value">{fmtElapsed(elapsed)}</span>
            </div>
          </div>

          <div className="pc-board-wrap" onPointerDown={handleShoot}>
            <canvas
              ref={canvasRef}
              className="pc-canvas"
              role="img"
              aria-label={`见缝插针圆盘，第 ${hud.level} 关，已插 ${hud.inserted} 根、目标 ${hud.required} 根，得分 ${hud.score}`}
            />
          </div>

          <div className="pc-shoot-row">
            <button type="button" className="pc-shoot-btn" onClick={handleShoot} disabled={screen !== 'playing'}>
              插针（空格）
            </button>
          </div>

          {note && <p className="pc-note" role="status">{note}</p>}

          <div className="pc-actions">
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="pc-overlay">
          <div className="pc-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="pc-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="pc-overlay">
          <div className="pc-overlay-card">
            <h3>针撞上了</h3>
            <p>到达第 <strong>{overInfo.level}</strong> 关，本局得分 <strong>{overInfo.score}</strong></p>
            <p>盘面 {overInfo.pins} 根针 · 用时 {fmtElapsed(elapsed)}</p>
            {overInfo.isRecord && <p className="pc-new-record">新纪录！</p>}
            <button type="button" className="pc-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' && `第 ${hud.level} 关，已插 ${hud.inserted} 根，目标 ${hud.required} 根，得分 ${hud.score}`}
        {screen === 'over' && overInfo ? `游戏结束，到达第 ${overInfo.level} 关，得分 ${overInfo.score}` : ''}
      </div>
    </div>
  )
}
