import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import BullsCowsEngine, { BC, validateBullsCowsSave } from '../game/BullsCowsEngine'
import './BullsCows.css'

const SAVE_KEY = BC.SAVE_KEY
const BEST_KEY = BC.BEST_KEY
const STATS_KEY = BC.STATS_KEY
const SAVE_DEBOUNCE_MS = 800
const STAT_DEBOUNCE_MS = 1000
const EMPTY_STATS = { plays: 0, wins: 0, losses: 0, totalGuesses: 0, updatedAt: 0 }
const EMPTY_BEST = { easy: null, normal: null, hard: null }

function fmtElapsed(sec) {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

function today() {
  try { return new Date().toISOString().slice(0, 10) } catch { return '' }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    if (raw.length > BC.SAVE_MAX_CHARS) { localStorage.removeItem(SAVE_KEY); return null }
    const data = JSON.parse(raw)
    if (!validateBullsCowsSave(data)) { localStorage.removeItem(SAVE_KEY); return null }
    if (Date.now() - Number(data.ts) > BC.SAVE_TTL_MS) { localStorage.removeItem(SAVE_KEY); return null }
    return data
  } catch {
    try { localStorage.removeItem(SAVE_KEY) } catch { /* ignore */ }
    return null
  }
}

function loadStats() {
  try {
    const raw = localStorage.getItem(STATS_KEY)
    const data = raw ? JSON.parse(raw) : null
    if (!data || typeof data !== 'object') return EMPTY_STATS
    return {
      plays: Math.max(0, Math.floor(Number(data.plays) || 0)),
      wins: Math.max(0, Math.floor(Number(data.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(data.losses) || 0)),
      totalGuesses: Math.max(0, Math.floor(Number(data.totalGuesses) || 0)),
      updatedAt: Number(data.updatedAt) || 0,
    }
  } catch { return EMPTY_STATS }
}

function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY)
    const data = raw ? JSON.parse(raw) : null
    if (!data || typeof data !== 'object') return EMPTY_BEST
    const out = { ...EMPTY_BEST }
    for (const key of Object.keys(EMPTY_BEST)) {
      const rec = data[key]
      if (!rec || typeof rec !== 'object') continue
      const guesses = Math.floor(Number(rec.guesses))
      const timeSec = Math.floor(Number(rec.timeSec))
      if (!Number.isFinite(guesses) || guesses <= 0 || !Number.isFinite(timeSec) || timeSec < 0) continue
      out[key] = { guesses, timeSec, date: typeof rec.date === 'string' ? rec.date : '' }
    }
    return out
  } catch { return EMPTY_BEST }
}

function isBetterRecord(prev, guesses, timeSec) {
  if (!prev) return true
  if (guesses !== prev.guesses) return guesses < prev.guesses
  return timeSec < prev.timeSec
}

function persistSnapshot(engine, elapsed) {
  try {
    const snap = engine.getSnapshot()
    snap.elapsed = Math.max(0, Math.floor(elapsed || 0))
    const str = JSON.stringify(snap)
    if (str.length > BC.SAVE_MAX_CHARS) return
    localStorage.setItem(SAVE_KEY, str)
  } catch { /* quota / privacy */ }
}

function clearSave() {
  try { localStorage.removeItem(SAVE_KEY) } catch { /* ignore */ }
}

function appendPomodoro({ startTs, durSec, win, level }) {
  try {
    const raw = localStorage.getItem('pomodoro-sessions-v1')
    const arr = raw ? JSON.parse(raw) : []
    if (!Array.isArray(arr)) return
    arr.push({
      startTs,
      endTs: Date.now(),
      durSec: Math.floor(durSec),
      game: 'bulls-cows',
      win,
      level,
      mode: 'focus',
    })
    const cutoff = Date.now() - 14 * 86400000
    localStorage.setItem('pomodoro-sessions-v1', JSON.stringify(arr.filter((x) => x && x.endTs > cutoff)))
  } catch { /* ignore */ }
}

const REASON_TEXT = {
  empty: '请输入数字',
  length: '位数不对',
  digits: '只能输入 0-9 的数字',
  repeat: '数字不能重复',
  duplicate: '这组数字已经猜过了',
  'not-playing': '当前不可提交',
}

export default function BullsCows() {
  const [initialSave] = useState(loadSaved)
  const [screen, setScreen] = useState('start')
  const [difficulty, setDifficulty] = useState(() => (initialSave ? initialSave.difficulty : 'normal'))
  const [engineState, setEngineState] = useState({ state: BC.STATE.IDLE, steps: 0, remaining: 0, guesses: [] })
  const [elapsed, setElapsed] = useState(0)
  const [hasSave, setHasSave] = useState(initialSave)
  const [stats, setStats] = useState(loadStats)
  const [best, setBest] = useState(loadBest)
  const [overInfo, setOverInfo] = useState(null)
  const [newRecord, setNewRecord] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [pauseReason, setPauseReason] = useState('manual')

  const engineRef = useRef(null)
  const rafRef = useRef(null)
  const lastTsRef = useRef(0)
  const elapsedRef = useRef(0)
  const saveTimerRef = useRef(null)
  const statTimerRef = useRef(null)
  const pendingStatsRef = useRef(null)
  const sessionSettledRef = useRef(false)
  const statsRef = useRef(stats)
  const bestRef = useRef(best)
  const inputRef = useRef(null)

  const conf = BC.DIFFICULTIES[difficulty]
  const length = conf.length
  const maxGuesses = conf.maxGuesses

  useEffect(() => { elapsedRef.current = elapsed }, [elapsed])
  useEffect(() => { statsRef.current = stats }, [stats])
  useEffect(() => { bestRef.current = best }, [best])

  const flushStats = useCallback(() => {
    if (statTimerRef.current) { clearTimeout(statTimerRef.current); statTimerRef.current = null }
    if (!pendingStatsRef.current) return
    const value = pendingStatsRef.current
    pendingStatsRef.current = null
    try { localStorage.setItem(STATS_KEY, JSON.stringify(value)) } catch { /* ignore */ }
  }, [])

  const queueStats = useCallback((value) => {
    pendingStatsRef.current = value
    if (statTimerRef.current) clearTimeout(statTimerRef.current)
    statTimerRef.current = setTimeout(flushStats, STAT_DEBOUNCE_MS)
  }, [flushStats])

  // ---- 结算：胜/负 -> 统计 + 最佳记录 + 番茄钟 ----
  const settleGame = useCallback((info, diff) => {
    const won = !!info.won
    const durSec = Math.max(0, Math.floor(elapsedRef.current))
    const steps = info.steps
    clearSave()
    setOverInfo(info)
    setScreen('over')

    const prevStats = statsRef.current
    const nextStats = {
      plays: prevStats.plays + 1,
      wins: prevStats.wins + (won ? 1 : 0),
      losses: prevStats.losses + (won ? 0 : 1),
      totalGuesses: prevStats.totalGuesses + steps,
      updatedAt: Date.now(),
    }
    setStats(nextStats)
    queueStats(nextStats)

    if (won && isBetterRecord(bestRef.current[diff], steps, durSec)) {
      const nextBest = {
        ...bestRef.current,
        [diff]: { guesses: steps, timeSec: durSec, date: today() },
      }
      setBest(nextBest)
      try { localStorage.setItem(BEST_KEY, JSON.stringify(nextBest)) } catch { /* ignore */ }
      setNewRecord(true)
    } else {
      setNewRecord(false)
    }

    if (!sessionSettledRef.current && durSec >= BC.POMODORO_MIN) {
      sessionSettledRef.current = true
      appendPomodoro({
        startTs: Date.now() - durSec * 1000,
        durSec,
        win: won,
        level: BC.DIFFICULTIES[diff].label,
      })
    }
  }, [queueStats])

  const startGame = useCallback((diff = difficulty) => {
    engineRef.current?.dispose?.()
    const eng = new BullsCowsEngine({
      difficulty: diff,
      onState: (s) => setEngineState({ ...s, guesses: [...s.guesses] }),
      onGameOver: (info) => settleGame(info, diff),
    })
    engineRef.current = eng
    eng.start()
    clearSave()
    setElapsed(0)
    setInput('')
    setError('')
    setOverInfo(null)
    setNewRecord(false)
    setPauseReason('manual')
    sessionSettledRef.current = false
    setScreen('playing')
  }, [difficulty, settleGame])

  const resumeGame = useCallback(() => {
    const save = loadSaved()
    if (!save) { setHasSave(null); return }
    engineRef.current?.dispose?.()
    const eng = new BullsCowsEngine({
      difficulty: save.difficulty,
      onState: (s) => setEngineState({ ...s, guesses: [...s.guesses] }),
      onGameOver: (info) => settleGame(info, save.difficulty),
    })
    engineRef.current = eng
    if (eng.restore(save)) {
      setDifficulty(save.difficulty)
      setElapsed(Math.max(0, Number(save.elapsed) || 0))
      setInput('')
      setError('')
      setOverInfo(null)
      setNewRecord(false)
      setPauseReason('manual')
      sessionSettledRef.current = false
      setScreen('paused')
    }
  }, [settleGame])

  // ---- 用时循环（仅 playing 推进，按秒粒度更新） ----
  useEffect(() => {
    if (screen !== 'playing') {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = null
      return
    }
    const tick = (ts) => {
      if (!lastTsRef.current) lastTsRef.current = ts
      const dt = Math.max(0, ts - lastTsRef.current) / 1000
      lastTsRef.current = ts
      setElapsed((prev) => {
        const next = prev + dt
        return Math.floor(next) === Math.floor(prev) ? prev : next
      })
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current) }
  }, [screen])

  // ---- 输入框聚焦 ----
  useEffect(() => {
    if (screen === 'playing') inputRef.current?.focus()
  }, [screen])

  // ---- 存档防抖 ----
  useEffect(() => {
    if (screen !== 'playing' || !engineRef.current) return
    const timer = setTimeout(() => {
      if (engineRef.current) persistSnapshot(engineRef.current, elapsedRef.current)
    }, SAVE_DEBOUNCE_MS)
    saveTimerRef.current = timer
    return () => clearTimeout(timer)
  }, [engineState.steps, screen])

  // ---- 自动暂停：visibilitychange + blur 双路去重 ----
  useEffect(() => {
    const pauseNow = (reason) => {
      const eng = engineRef.current
      if (eng && eng.state === BC.STATE.PLAYING) {
        persistSnapshot(eng, elapsedRef.current)
        eng.pause()
        setPauseReason(reason)
        setScreen('paused')
      }
    }
    const onHide = () => { if (document.visibilityState === 'hidden') pauseNow('hidden') }
    const onBlur = () => pauseNow('blur')
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  // ---- pagehide / 卸载冲刷 ----
  useEffect(() => {
    const flush = () => {
      flushStats()
      const eng = engineRef.current
      if (eng && eng.state === BC.STATE.PLAYING) {
        persistSnapshot(eng, elapsedRef.current)
        eng.pause()
      }
    }
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flushStats()
    }
  }, [flushStats])

  const handleSubmit = (e) => {
    e?.preventDefault?.()
    if (!engineRef.current || engineState.state !== BC.STATE.PLAYING) return
    const res = engineRef.current.submit(input)
    if (!res.ok) {
      setError(REASON_TEXT[res.reason] || '输入有误，请重试')
      inputRef.current?.focus()
      return
    }
    setInput('')
    setError('')
    inputRef.current?.focus()
  }

  const handlePause = () => {
    if (engineState.state === BC.STATE.PLAYING) {
      persistSnapshot(engineRef.current, elapsedRef.current)
      engineRef.current.pause()
      setPauseReason('manual')
      setScreen('paused')
    }
  }

  const handleResume = () => {
    if (engineState.state === BC.STATE.PAUSED) {
      engineRef.current?.resume()
      lastTsRef.current = 0
      setScreen('playing')
    }
  }

  const handleRestart = () => {
    startGame(difficulty)
  }

  const handleBack = () => {
    clearSave()
    flushStats()
    setScreen('start')
    engineRef.current?.dispose?.()
    engineRef.current = null
    setElapsed(0)
    setInput('')
    setError('')
    setOverInfo(null)
    setHasSave(null)
  }

  // ---- 键盘：Esc 暂停；非输入焦点时 R 重开 ----
  useEffect(() => {
    if (screen !== 'playing') return
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); handlePause(); return }
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.key === 'r' || e.key === 'R') handleRestart()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screen, engineState.state]) // eslint-disable-line react-hooks/exhaustive-deps

  const guesses = engineState.guesses || []
  const last = guesses.length ? guesses[guesses.length - 1] : null
  const playing = screen === 'playing' || screen === 'paused' || screen === 'over'
  const inputDisabled = engineState.state !== BC.STATE.PLAYING || engineState.remaining <= 0

  return (
    <div className="bc-wrap">
      <header className="bc-header">
        <Link to="/" className="bc-back">← 返回首页</Link>
        <h1>猜数字 · Bulls &amp; Cows</h1>
      </header>

      {screen === 'start' && (
        <div className="bc-start">
          <h2>数字推理</h2>
          <p className="bc-rule">
            谜底是一串互不重复的数字。每次提交一组猜测，会得到 <b>A</b>（数字与位置都对）与 <b>B</b>（数字对但位置错）的反馈；
            在限定步数内猜中全部 A 即获胜。首位可以是 0。
          </p>

          {hasSave && (
            <div className="bc-save-card">
              <span>
                发现未完成对局（{BC.DIFFICULTIES[hasSave.difficulty]?.label} · {hasSave.guesses?.length || 0} 步）
              </span>
              <span className="bc-save-actions">
                <button onClick={resumeGame}>继续上次</button>
                <button onClick={() => { clearSave(); setHasSave(null) }}>放弃</button>
              </span>
            </div>
          )}

          <div className="bc-option-group">
            <label>难度</label>
            <div className="bc-option-btns">
              {Object.entries(BC.DIFFICULTIES).map(([key, item]) => (
                <button
                  key={key}
                  className={difficulty === key ? 'active' : ''}
                  onClick={() => setDifficulty(key)}
                >
                  {item.label} · {item.length} 位 / {item.maxGuesses} 步
                </button>
              ))}
            </div>
          </div>

          <div className="bc-best">
            <h3>最佳记录</h3>
            <ul>
              {Object.entries(BC.DIFFICULTIES).map(([key, item]) => {
                const rec = best[key]
                return (
                  <li key={key}>
                    <span className="bc-best-label">{item.label}</span>
                    <span>{rec ? `${rec.guesses} 步 · ${fmtElapsed(rec.timeSec)}${rec.date ? ` · ${rec.date}` : ''}` : '暂无记录'}</span>
                  </li>
                )
              })}
            </ul>
          </div>

          <button className="bc-primary" onClick={() => startGame(difficulty)}>开始游戏</button>

          <div className="bc-hint">
            <p>键盘：输入数字后 Enter 提交 · Esc 暂停 · 输入框外按 R 重开</p>
            <p>累计：{stats.plays} 局 · 胜 {stats.wins} · 负 {stats.losses}</p>
          </div>
        </div>
      )}

      {playing && (
        <>
          <div className="bc-hud">
            <span className="hud-label">难度</span>
            <span>{conf.label}</span>
            <span className="hud-label">步数</span>
            <span>{engineState.steps}/{maxGuesses}</span>
            <span className="hud-label">剩余</span>
            <span>{engineState.remaining}</span>
            <span className="hud-label">用时</span>
            <span>{fmtElapsed(elapsed)}</span>
          </div>

          <div className="bc-panel">
            <div className="bc-panel-head">
              <span>猜测历史</span>
              <span className="bc-legend">A 猜中位置 · B 猜中数字</span>
            </div>
            <div className="bc-history" role="list" aria-label="猜测历史">
              {guesses.length === 0 && (
                <p className="bc-empty">还没有猜测，输入第一组 {length} 位数字吧</p>
              )}
              {[...guesses].reverse().map((g, idx) => (
                <div
                  key={g.digits}
                  role="listitem"
                  className={`bc-row ${idx === 0 ? 'bc-latest' : ''}`}
                >
                  <span className="bc-index">#{guesses.length - idx}</span>
                  <span className="bc-digits">{g.digits}</span>
                  <span className="bc-fb">
                    <b className="bc-a">{g.a}A</b>
                    <b className="bc-b">{g.b}B</b>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <form className="bc-input-row" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              className="bc-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              spellCheck="false"
              maxLength={length}
              value={input}
              disabled={inputDisabled}
              onChange={(e) => {
                setInput(e.target.value)
                if (error) setError('')
              }}
              placeholder={inputDisabled ? '本局输入已结束' : `${length} 位不重复数字`}
              aria-label={`输入 ${length} 位互不重复的数字`}
              aria-describedby="bc-input-hint"
            />
            <button type="submit" className="bc-submit" disabled={inputDisabled || input.length !== length}>
              提交
            </button>
          </form>
          <p id="bc-input-hint" className="bc-input-hint">
            输入 {length} 位互不重复的数字，首位可为 0；Enter 直接提交
          </p>
          {error && <p className="bc-error" role="alert">{error}</p>}

          <div className="bc-actions">
            {screen === 'playing' && <button onClick={handlePause}>暂停 (Esc)</button>}
            <button onClick={handleRestart}>重开 (R)</button>
            <button onClick={handleBack}>返回菜单</button>
          </div>
        </>
      )}

      {screen === 'paused' && (
        <div className="bc-overlay">
          <div className="bc-overlay-card">
            <h3>已暂停</h3>
            <p className="bc-pause-reason">
              {pauseReason === 'hidden' ? '页面切到后台，已自动暂停' : pauseReason === 'blur' ? '窗口失去焦点，已自动暂停' : '对局已暂停'}
            </p>
            <button onClick={handleResume} className="bc-primary">继续</button>
            <button onClick={handleBack}>放弃并返回菜单</button>
          </div>
        </div>
      )}

      {screen === 'over' && overInfo && (
        <div className="bc-overlay">
          <div className="bc-overlay-card">
            <h3>{overInfo.won ? '猜中了！' : '步数用尽'}</h3>
            <p>谜底：<strong className="bc-secret">{overInfo.secret}</strong></p>
            <p>用了 {overInfo.steps}/{overInfo.maxGuesses} 步 · {fmtElapsed(elapsed)}</p>
            {overInfo.won && newRecord && <p className="bc-record">新纪录！</p>}
            <button onClick={handleRestart} className="bc-primary">再来一局</button>
            <button onClick={handleBack}>返回菜单</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="sr-only">
        {screen === 'playing' && last ? `第 ${engineState.steps} 步 ${last.digits}：${last.a} 个 A，${last.b} 个 B` : ''}
        {screen === 'over' && overInfo?.won ? `猜中了，谜底 ${overInfo.secret}，共 ${overInfo.steps} 步` : ''}
        {screen === 'over' && overInfo && !overInfo.won ? `步数用尽，谜底 ${overInfo.secret}` : ''}
      </div>
    </div>
  )
}
