import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import CupStackEngine, { CUP, validateCupStackSave } from '../game/CupStackEngine'
import './CupStack.css'

const SAVE_INTERVAL_MS = 2000
const STAT_DEBOUNCE_MS = 1000
const W = CUP.W
const H = CUP.H
const EMPTY_STATS = { plays: 0, gamesOver: 0, bestScore: 0, cups: 0, perfects: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

const FALLBACK_QUOTES = [
  '慢一点看清节奏，快一点落下杯子。',
  '连击不是手快，是每次都踩在点上。',
  '失误只会扣时间，不会扣掉再来一次的勇气。',
  '把注意力放在指针，而不是计分板。',
  '一层一层来，塔自然会高。',
]

const DIFF_HINTS = {
  easy: '70 秒 · 目标区较宽 · 指针较慢',
  normal: '60 秒 · 标准目标区 · 中速扫动',
  hard: '50 秒 · 目标区较窄 · 指针更快',
}

// 杯塔几何：4-3-2-1 金字塔，自底向上
const CUP_W = 42
const CUP_H = 36
const CUP_GAP = 8
const BASE_Y = 318
const ROW_H = 44
const BAR_Y = 402
const BAR_X = 30
const BAR_W = W - BAR_X * 2

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(CUP.SAVE_KEY)
    if (!raw) return null
    if (raw.length > CUP.SAVE_MAX_CHARS) { localStorage.removeItem(CUP.SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateCupStackSave(data)) { localStorage.removeItem(CUP.SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > CUP.SAVE_TTL_MS) { localStorage.removeItem(CUP.SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(CUP.SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadBest() {
  try {
    const data = JSON.parse(localStorage.getItem(CUP.BEST_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_BEST }
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const score = Math.floor(Number(rec.score))
      if (!Number.isFinite(score) || score <= 0) continue
      out[key] = {
        score,
        layers: Math.max(0, Math.floor(Number(rec.layers) || 0)),
        maxCombo: Math.max(0, Math.floor(Number(rec.maxCombo) || 0)),
        date: typeof rec.date === 'string' ? rec.date : '',
      }
    }
    return out
  } catch { return { ...EMPTY_BEST } }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(CUP.STATS_KEY) || 'null')
    if (!data || typeof data !== 'object') return { ...EMPTY_STATS }
    const num = (v) => Math.max(0, Math.floor(Number(v) || 0))
    return {
      plays: num(data.plays),
      gamesOver: num(data.gamesOver),
      bestScore: num(data.bestScore),
      cups: num(data.cups),
      perfects: num(data.perfects),
      updatedAt: num(data.updatedAt),
    }
  } catch { return { ...EMPTY_STATS } }
}

function clearSave() {
  try { localStorage.removeItem(CUP.SAVE_KEY) } catch { /* ignore */ }
}

function cupPath(ctx, cx, bottomY) {
  const halfTop = CUP_W / 2
  const halfBottom = CUP_W / 2 - 5
  ctx.beginPath()
  ctx.moveTo(cx - halfTop, bottomY - CUP_H)
  ctx.lineTo(cx + halfTop, bottomY - CUP_H)
  ctx.lineTo(cx + halfBottom, bottomY)
  ctx.lineTo(cx - halfBottom, bottomY)
  ctx.closePath()
}

/** 第 row 行的起始 x（按该行杯数居中） */
function rowStartX(row) {
  const count = CUP.PYRAMID[row]
  const width = count * CUP_W + (count - 1) * CUP_GAP
  return W / 2 - width / 2
}

/**
 * 叠杯子页面壳：引擎快照写入 ref，单 rAF 驱动指针扫动与重绘；
 * 点击画布 / 空格叠杯，Esc 暂停，R 重开。
 * 状态：start | playing | paused | over | error
 */
export default function CupStack() {
  const [screen, setScreen] = useState('start')
  const [hud, setHud] = useState({
    score: 0,
    combo: 0,
    cups: 0,
    layers: 0,
    perfects: 0,
    timeLeft: CUP.DIFFICULTIES.normal.timeLimit,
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
    try { localStorage.setItem(CUP.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
    if (st !== CUP.STATE.PLAYING && st !== CUP.STATE.PAUSED) return
    if (engine.cups <= 0 && engine.layers <= 0) return
    try {
      const str = JSON.stringify(engine.getSnapshot())
      if (str.length <= CUP.SAVE_MAX_CHARS) localStorage.setItem(CUP.SAVE_KEY, str)
    } catch { /* ignore */ }
    lastSaveRef.current = performance.now()
  }, [])

  // ---------- 绘制（只读引擎） ----------
  const draw = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx) return
    const eng = engineRef.current
    const t = performance.now() / 1000

    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#1e293b')
    bg.addColorStop(0.6, '#0f172a')
    bg.addColorStop(1, '#020617')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // 背景光斑随时间缓慢呼吸，保证任何阶段都有持续画面变化
    for (let i = 0; i < 3; i += 1) {
      const cx = 90 + i * 95 + Math.sin(t * 0.6 + i) * 18
      const cy = 120 + i * 70 + Math.cos(t * 0.5 + i) * 14
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 110)
      g.addColorStop(0, 'rgba(56, 189, 248, 0.14)')
      g.addColorStop(1, 'rgba(56, 189, 248, 0)')
      ctx.fillStyle = g
      ctx.fillRect(cx - 110, cy - 110, 220, 220)
    }

    // 桌面
    ctx.fillStyle = 'rgba(148, 163, 184, 0.16)'
    ctx.fillRect(0, BASE_Y, W, 10)

    const placed = eng ? eng.cups : 0
    let index = 0
    for (let row = 0; row < CUP.PYRAMID.length; row += 1) {
      const count = CUP.PYRAMID[row]
      const startX = rowStartX(row)
      const bottomY = BASE_Y - row * ROW_H
      for (let i = 0; i < count; i += 1) {
        const cx = startX + i * (CUP_W + CUP_GAP) + CUP_W / 2
        const filled = index < placed
        if (filled) {
          cupPath(ctx, cx, bottomY)
          ctx.fillStyle = '#38bdf8'
          ctx.fill()
          ctx.fillStyle = 'rgba(224, 242, 254, 0.85)'
          ctx.fillRect(cx - CUP_W / 2, bottomY - CUP_H, CUP_W, 4)
        } else {
          ctx.save()
          ctx.setLineDash([4, 4])
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)'
          ctx.lineWidth = 1.5
          cupPath(ctx, cx, bottomY)
          ctx.stroke()
          ctx.restore()
        }
        index += 1
      }
    }

    // 节奏条
    ctx.fillStyle = 'rgba(148, 163, 184, 0.28)'
    ctx.fillRect(BAR_X, BAR_Y - 7, BAR_W, 14)

    if (eng) {
      const zoneHalf = eng.zoneHalf * BAR_W
      const zoneCx = BAR_X + eng.zoneCenter * BAR_W
      ctx.fillStyle = 'rgba(34, 197, 94, 0.42)'
      ctx.fillRect(zoneCx - zoneHalf, BAR_Y - 11, zoneHalf * 2, 22)
      ctx.strokeStyle = '#22c55e'
      ctx.lineWidth = 2
      ctx.strokeRect(zoneCx - zoneHalf, BAR_Y - 11, zoneHalf * 2, 22)

      const cursorX = BAR_X + eng.cursor * BAR_W
      const cooling = eng.cooldown > 0
      ctx.strokeStyle = cooling ? 'rgba(245, 158, 11, 0.35)' : '#f59e0b'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(cursorX, BAR_Y - 22)
      ctx.lineTo(cursorX, BAR_Y + 22)
      ctx.stroke()
      ctx.fillStyle = cooling ? 'rgba(245, 158, 11, 0.4)' : '#f59e0b'
      ctx.beginPath()
      ctx.arc(cursorX, BAR_Y - 26, 6, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.fillStyle = 'rgba(226, 232, 240, 0.5)'
    ctx.font = '12px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('指针进入绿色目标区时叠杯', W / 2, BAR_Y + 42)
    ctx.textAlign = 'start'

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)'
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
        [diff]: { score: info.score, layers: info.layers, maxCombo: info.maxCombo, date: today() },
      }
      bestRef.current = nextBest
      setBest(nextBest)
      try { localStorage.setItem(CUP.BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
    }

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays,
      gamesOver: prevStats.gamesOver + 1,
      bestScore: Math.max(prevStats.bestScore, info.score),
      cups: prevStats.cups + info.layers * CUP.LAYER_CUPS + info.cups,
      perfects: prevStats.perfects + info.perfects,
      updatedAt: Date.now(),
    }
    statsRef.current = nextStats
    setStats(nextStats)
    queueStats()

    clearSave()
    setOverInfo({ ...info, isRecord, difficulty: diff })
    setNote('')
    fetchQuote()

    if (!sessionSettledRef.current && durSec >= CUP.POMODORO_MIN) {
      sessionSettledRef.current = true
      try {
        const raw = localStorage.getItem('pomodoro-sessions-v1')
        const arr = raw ? JSON.parse(raw) : []
        if (Array.isArray(arr)) {
          arr.push({
            startTs: Date.now() - durSec * 1000,
            endTs: Date.now(),
            durSec,
            game: 'cup-stack',
            win: info.layers > 0,
            level: `${CUP.DIFFICULTIES[diff].label} · ${info.score} 分 · 最高连击 ${info.maxCombo}`,
            mode: 'focus',
          })
          const cutoff = Date.now() - 14 * 86400000
          localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
        }
      } catch { /* ignore */ }
    }
  }, [queueStats, fetchQuote])

  // ---------- 引擎工厂 ----------
  const createEngine = useCallback((diff) => new CupStackEngine({
    difficulty: diff,
    onState: (snap) => {
      if (snap.state !== stateRef.current) {
        stateRef.current = snap.state
        setScreen(snap.state)
      }
      setHud((prev) => {
        const next = {
          score: snap.score,
          combo: snap.combo,
          cups: snap.cups,
          layers: snap.layers,
          perfects: snap.perfects,
          timeLeft: Math.ceil(snap.timeLeft),
        }
        return prev.score === next.score && prev.combo === next.combo
          && prev.cups === next.cups && prev.layers === next.layers
          && prev.perfects === next.perfects && prev.timeLeft === next.timeLeft ? prev : next
      })
      const evt = snap.lastEvent
      if (evt && evt !== lastEventRef.current) {
        lastEventRef.current = evt
        if (evt.type === 'hit') {
          setNote(evt.perfect ? `完美叠杯 · 连击 ${evt.combo} · +${evt.points} 分` : `叠杯成功 · 连击 ${evt.combo} · +${evt.points} 分`)
        } else if (evt.type === 'layer') {
          setNote(`第 ${evt.layers} 层完成 · +${evt.bonus} 分 · 时间 +5s`)
        } else if (evt.type === 'miss') {
          setNote(`空杯 · 连击中断 · 扣 ${evt.penalty}s`)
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
    setQuote({ text: '', from: '' })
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

  const handleTap = useCallback(() => {
    engineRef.current?.tap()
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

  // 单 rAF：playing 时推进引擎、周期存档并重绘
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

  useEffect(() => {
    if (screen === 'paused' || screen === 'over') flushSave()
  }, [screen, flushSave])

  // pagehide：保存进度、暂停并冲刷埋点
  useEffect(() => {
    const flush = () => {
      flushSave()
      const engine = engineRef.current
      if (engine && engine.state === CUP.STATE.PLAYING) engine.pause()
      if (statDirtyRef.current) {
        try { localStorage.setItem(CUP.STATS_KEY, JSON.stringify(statsRef.current)) } catch { /* ignore */ }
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
      if (!engine || engine.state !== CUP.STATE.PLAYING) return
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

  // ---------- 键盘：空格 / Enter 叠杯，Esc 暂停，R 重开 ----------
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
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        handleTap()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps

  const conf = CUP.DIFFICULTIES[difficulty]
  const defaultNote = `剩余 ${fmtClock(hud.timeLeft)} · 指针进入目标区时叠杯`

  return (
    <div className="cs-wrap">
      <header className="cs-header">
        <Link to="/" className="cs-back">← 返回首页</Link>
        <h1>叠杯子 · Cup Stack</h1>
      </header>

      {screen === 'start' && (
        <div className="cs-start">
          <h2>看准节奏 · 叠出一座塔</h2>
          <p className="cs-rule">
            指针在节奏条上来回扫动，当它进入绿色目标区的瞬间点击画面或按空格叠下一只杯子。
            每命中一杯连击 +1、分数递增，落在区中心还能拿到完美奖励；失误会中断连击并扣掉 1.5 秒。
            叠满 10 杯（4-3-2-1 金字塔）即完成一层，额外加分、时间 +5s 且指针更快。
          </p>

          {hasSave && (
            <div className="cs-save-card">
              <span>
                发现未完成对局（{CUP.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.score} 分 · 剩余 {fmtClock(hasSave.timeLeft)}）
              </span>
              <span className="cs-save-actions">
                <button type="button" onClick={resumeGame}>继续上次</button>
                <button type="button" onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="cs-option-group">
            <label>难度</label>
            <div className="cs-option-btns">
              {Object.entries(CUP.DIFFICULTIES).map(([key, item]) => (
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
            <p className="cs-diff-hint">{DIFF_HINTS[difficulty]}</p>
          </div>

          <div className="cs-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(CUP.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="cs-best-label">{item.label}</span>
                    <span>
                      {rec
                        ? `${rec.score} 分 · ${rec.layers} 层 · 最高连击 ${rec.maxCombo}`
                        : '暂无记录'}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button type="button" className="cs-primary" onClick={() => startGame(difficulty)}>
            开始游戏
          </button>

          <div className="cs-hint">
            <p>操作：点击画面 / 空格叠杯 · Esc 暂停 · R 重开</p>
            <p>累计：{stats.plays} 局 · 叠杯 {stats.cups} 只 · 完美 {stats.perfects} 次</p>
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div className="cs-error" role="alert">
          <h2>无法初始化画布</h2>
          <p>当前浏览器不支持 Canvas 2D，游戏无法运行。请更换浏览器或关闭精简模式后重试。</p>
          <Link to="/" className="cs-primary cs-link">返回首页</Link>
        </div>
      )}

      {boardMounted && (
        <>
          <div className="cs-hud">
            <div className="cs-hud-item">
              <span className="label">难度</span>
              <span className="value">{conf.label}</span>
            </div>
            <div className="cs-hud-item">
              <span className="label">得分</span>
              <span className="value">{hud.score}</span>
            </div>
            <div className="cs-hud-item">
              <span className="label">连击</span>
              <span className="value">{hud.combo}</span>
            </div>
            <div className="cs-hud-item">
              <span className="label">本层</span>
              <span className="value">{hud.cups}/{CUP.LAYER_CUPS}</span>
            </div>
            <div className="cs-hud-item">
              <span className="label">层数</span>
              <span className="value">{hud.layers}</span>
            </div>
            <div className="cs-hud-item">
              <span className="label">剩余</span>
              <span className="value">{fmtClock(hud.timeLeft)}</span>
            </div>
          </div>

          <div className="cs-board-wrap" onPointerDown={handleTap}>
            <canvas
              ref={canvasRef}
              className="cs-canvas"
              role="img"
              aria-label={`叠杯子：${conf.label}难度，得分 ${hud.score}，连击 ${hud.combo}，本层 ${hud.cups}/${CUP.LAYER_CUPS}，已完成 ${hud.layers} 层，剩余 ${fmtClock(hud.timeLeft)}`}
            />
          </div>

          <p className={`cs-note ${screen === 'playing' ? 'cs-note-live' : ''}`} role="status">
            {note || defaultNote}
          </p>

          <div className="cs-actions">
            {screen === 'playing' && (
              <button type="button" className="cs-tap" onClick={handleTap}>叠杯 (空格)</button>
            )}
            {screen === 'playing' && <button type="button" onClick={handlePause}>暂停 (Esc)</button>}
            {screen === 'paused' && <button type="button" onClick={handleResume}>继续</button>}
            <button type="button" onClick={handleRestart}>重开 (R)</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="cs-overlay">
          <div className="cs-overlay-card">
            <h3>已暂停</h3>
            <p>{pausedAuto ? '检测到你切换了页面，游戏已自动暂停。' : '游戏已暂停。'}</p>
            <button type="button" className="cs-primary" onClick={handleResume}>继续</button>
            <button type="button" onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="cs-overlay">
          <div className="cs-overlay-card">
            <h3>时间到</h3>
            <p>得分 <strong>{overInfo.score}</strong></p>
            <p>完成 {overInfo.layers} 层 · 完美 {overInfo.perfects} 次 · 最高连击 {overInfo.maxCombo}</p>
            <p>失误 {overInfo.misses} 次 · 用时 {fmtClock(overInfo.elapsed)}</p>
            {overInfo.isRecord && <p className="cs-new-record">新纪录！</p>}
            {quote.text && (
              <p className="cs-quote">
                “{quote.text}”{quote.from ? ` —— ${quote.from}` : ''}
              </p>
            )}
            <button type="button" className="cs-primary" onClick={handleRestart}>再来一局</button>
            <button type="button" onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' ? `得分 ${hud.score}，连击 ${hud.combo}，本层 ${hud.cups} 杯，已完成 ${hud.layers} 层，剩余 ${fmtClock(hud.timeLeft)}` : ''}
        {screen === 'over' && overInfo ? `对局结束，得分 ${overInfo.score}，完成 ${overInfo.layers} 层` : ''}
      </div>
    </div>
  )
}
