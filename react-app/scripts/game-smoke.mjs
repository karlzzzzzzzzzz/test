#!/usr/bin/env node
/**
 * 单游戏交互冒烟（零依赖，headless Chrome + CDP + vite preview）
 *
 * 替代「派 browser_use 子代理点一点」：固定脚本、固定断言、固定步数，几秒出结果。
 * 只验证「新游戏/新路由」三类关键行为，不做视觉审查：
 *   1) 开始屏 → 点击开始按钮 → canvas 挂载且已绘制（非空白）；
 *   2) 画面持续变化（rAF 主循环在跑，未卡死/未自动暂停）；
 *   3) 指针按下 + 拖动后，跟踪色质心随指针方向移动（触控/鼠标操作可用）。
 *
 * 用法（在 react-app 目录，需先 npm run build；未起服务会自动拉 vite preview）：
 *   npm run smoke:game -- --route /fruit-catch --start-text 开始游戏 --track-color b5763a
 *   npm run smoke:game -- --route /fruit-catch --url http://127.0.0.1:5199
 *   npm run smoke:game -- --route /some-page --start-text 开始 --no-track   # 只查渲染+动画
 *
 * 退出码：0 通过；1 失败。找不到 Chrome 时打印跳过说明并退出 0。
 */

import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const APP_DIR = path.resolve(__dirname, '..')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const argv = process.argv.slice(2)
const valueOf = (name, fallback) => {
  const i = argv.indexOf(name)
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback
}
const opts = {
  route: valueOf('--route', '/'),
  url: valueOf('--url', ''),
  startText: valueOf('--start-text', '开始游戏'),
  resumeText: valueOf('--resume-text', '继续'),
  canvas: valueOf('--canvas', 'canvas'),
  board: valueOf('--board', ''),
  trackColor: valueOf('--track-color', ''),
  trackBand: valueOf('--track-band', '0.88,0.94').split(',').map(Number),
  timeout: Number(valueOf('--timeout', '20000')),
  pointer: !argv.includes('--no-track') && !!valueOf('--track-color', ''),
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
    server.on('error', reject)
  })
}

function findChrome() {
  const candidates = [
    path.join(process.env.PROGRAMFILES || '', 'Google/Chrome/Application/chrome.exe'),
    path.join(process.env['PROGRAMFILES(X86)'] || '', 'Google/Chrome/Application/chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'),
    path.join(process.env.PROGRAMFILES || '', 'Microsoft/Edge/Application/msedge.exe'),
  ]
  return candidates.find((p) => p && fs.existsSync(p)) || ''
}

async function startPreview() {
  const viteBin = path.join(APP_DIR, 'node_modules/vite/bin/vite.js')
  if (!fs.existsSync(viteBin)) throw new Error('未找到 vite，请先 npm install')
  if (!fs.existsSync(path.join(APP_DIR, 'dist/index.html'))) {
    throw new Error('dist/index.html 不存在，先 npm run build')
  }
  const port = await freePort()
  const base = `http://127.0.0.1:${port}`
  const child = spawn(process.execPath, [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: APP_DIR,
    stdio: 'ignore',
  })
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error(`vite preview 退出（code ${child.exitCode}）`)
    try {
      const res = await fetch(`${base}/`)
      if (res.ok) return { child, base }
    } catch {}
    await sleep(250)
  }
  try { child.kill() } catch {}
  throw new Error(`vite preview 未在 ${base} 就绪`)
}

class Cdp {
  static async launch(chrome) {
    const profile = path.join(os.tmpdir(), `game-smoke-${crypto.randomBytes(4).toString('hex')}`)
    fs.mkdirSync(profile, { recursive: true })
    const child = spawn(chrome, [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--disable-gpu',
      '--mute-audio',
      'about:blank',
    ], { stdio: 'ignore' })

    const portFile = path.join(profile, 'DevToolsActivePort')
    let port = 0
    for (let i = 0; i < 100; i++) {
      if (fs.existsSync(portFile)) {
        port = Number(fs.readFileSync(portFile, 'utf8').split(/\r?\n/)[0])
        if (port) break
      }
      if (child.exitCode !== null) break
      await sleep(200)
    }
    if (!port) throw new Error('Chrome 启动失败（无法连接 DevTools）')

    let target = null
    for (let i = 0; i < 40; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
        target = list.find((t) => t.type === 'page')
        if (target) break
      } catch {}
      await sleep(200)
    }
    if (!target) throw new Error('Chrome 未创建页面目标')

    const ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      ws.onopen = resolve
      ws.onerror = () => reject(new Error('DevTools WebSocket 连接失败'))
    })
    return new Cdp(ws, child, profile)
  }

  constructor(ws, child, profile) {
    this.ws = ws
    this.child = child
    this.profile = profile
    this.seq = 0
    this.pending = new Map()
    this.errors = []
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(msg.error.message || 'CDP error'))
        else resolve(msg.result)
        return
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        this.errors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || '页面异常')
      }
      if (msg.method === 'Log.entryAdded' && msg.params.entry?.level === 'error') {
        this.errors.push(msg.params.entry.text)
      }
    })
  }

  send(method, params = {}, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const id = ++this.seq
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`CDP ${method} 超时`))
      }, timeoutMs)
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v) },
        reject: (e) => { clearTimeout(timer); reject(e) },
      })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || '页面脚本执行失败')
    return res.result.value
  }

  async waitFor(expression, predicate, timeoutMs, label) {
    const deadline = Date.now() + timeoutMs
    let last
    while (Date.now() < deadline) {
      try {
        last = await this.evaluate(expression)
        if (predicate(last)) return last
      } catch {}
      await sleep(120)
    }
    throw new Error(`等待超时：${label}（最后值 ${JSON.stringify(last)}）`)
  }

  async close() {
    try { this.ws.close() } catch {}
    try { this.child.kill() } catch {}
    await sleep(300)
    try { fs.rmSync(this.profile, { recursive: true, force: true }) } catch {}
  }
}

/** 画面指纹：抽样像素哈希，用于判断「画布已绘制」和「画面在动」 */
const signatureExpr = `(() => {
  const c = document.querySelector(${JSON.stringify(opts.canvas)});
  if (!c || !c.width || !c.height) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  let h = 0, n = 0, distinct = new Set();
  for (let i = 0; i < d.length; i += 389) {
    const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    if (distinct.size < 64) distinct.add(k);
    h = (h * 31 + k) >>> 0;
    n++;
  }
  return { hash: h, samples: n, distinct: distinct.size };
})()`

// 跟踪色匹配条件：传了 --track-color 时按 ±45 容差匹配该色，否则回退棕色篮子判定
const trackRgb = parseHex(opts.trackColor) ? hexToRgb(parseHex(opts.trackColor)) : null
const colorCond = trackRgb
  ? `Math.abs(r - ${trackRgb.r}) <= 45 && Math.abs(g - ${trackRgb.g}) <= 45 && Math.abs(b - ${trackRgb.b}) <= 45`
  : `r >= 100 && r <= 230 && g >= 60 && g <= 190 && b >= 20 && b <= 110 && (g - b) >= 30 && r > g`

/** 跟踪色质心：在指定纵向带内按颜色条件求 x 比例，用于验证篮子/挡板跟随指针 */
const centroidExpr = `(() => {
  const c = document.querySelector(${JSON.stringify(opts.canvas)});
  if (!c || !c.width || !c.height) return -1;
  const ctx = c.getContext('2d');
  if (!ctx) return -1;
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const y0 = Math.floor(c.height * ${opts.trackBand[0]});
  const y1 = Math.floor(c.height * ${opts.trackBand[1]});
  let sx = 0, n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (${colorCond}) {
        sx += x; n++;
      }
    }
  }
  return n ? sx / n / c.width : -1;
})()`

const clickExpr = (text) => `(() => {
  const target = ${JSON.stringify(text)};
  const btn = [...document.querySelectorAll('button, a')].find((el) => (el.textContent || '').trim().includes(target));
  if (!btn) return false;
  btn.click();
  return true;
})()`

const pointerExpr = (xRatio, type) => `(() => {
  const board = document.querySelector(${JSON.stringify(opts.board || opts.canvas)}) || document.querySelector(${JSON.stringify(opts.canvas)});
  if (!board) return false;
  const host = ${JSON.stringify(type)} === 'pointerdown' ? board : window;
  const r = (board.getBoundingClientRect ? board : document.body).getBoundingClientRect();
  const init = {
    bubbles: true, cancelable: true, composed: true,
    clientX: r.left + r.width * ${xRatio},
    clientY: r.top + r.height * 0.6,
    pointerId: 1, pointerType: 'mouse', isPrimary: true,
    buttons: ${JSON.stringify(type)} === 'pointerup' ? 0 : 1,
  };
  const evt = new PointerEvent(${JSON.stringify(type)}, init);
  host.dispatchEvent(evt);
  return true;
})()`

function parseHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '')
  return m ? m[1].toLowerCase() : ''
}

function hexToRgb(hex) {
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
  }
}

async function main() {
  const chrome = findChrome()
  if (!chrome) {
    console.log('⚠ 未找到 Chrome/Edge，跳过交互冒烟（安装 Chrome 后自动生效）')
    return
  }
  if (opts.trackColor && !parseHex(opts.trackColor)) throw new Error('--track-color 需为 6 位十六进制，如 b5763a')

  let preview = null
  let cdp = null
  const checks = []
  const pass = (name, detail) => { checks.push({ name, ok: true, detail }); console.log(`✓ ${name}${detail ? ` — ${detail}` : ''}`) }
  const fail = (name, detail) => { checks.push({ name, ok: false, detail }); console.log(`✗ ${name} — ${detail}`) }

  try {
    let base = opts.url
    if (!base) {
      const started = await startPreview()
      preview = started.child
      base = started.base
    }
    const url = `${base.replace(/\/$/, '')}/#${opts.route}`

    cdp = await Cdp.launch(chrome)
    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')
    await cdp.send('Log.enable').catch(() => {})
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {})
    await cdp.send('Page.navigate', { url })
    await cdp.waitFor('document.querySelector("#root") ? document.querySelector("#root").children.length : 0', (v) => v > 0, opts.timeout, '#root 渲染')
    await cdp.send('Page.bringToFront').catch(() => {})

    const clicked = await cdp.waitFor(clickExpr(opts.startText), (v) => v === true, opts.timeout, `按钮「${opts.startText}」`)
    pass('进入对局', `已点击「${opts.startText}」`)
    if (!clicked) throw new Error('开始按钮点击失败')

    await cdp.waitFor(`(() => { const c = document.querySelector(${JSON.stringify(opts.canvas)}); return c ? c.width * c.height : 0 })()`, (v) => v > 0, opts.timeout, 'canvas 挂载')
    await sleep(500)
    pass('画布挂载', `canvas ${opts.canvas} 已就绪`)

    const sig1 = await cdp.evaluate(signatureExpr)
    if (!sig1 || sig1.distinct < 4) throw new Error(`画布疑似空白（distinct=${sig1 ? sig1.distinct : 'null'}）`)
    pass('画布已绘制', `抽样 ${sig1.samples} 点，颜色数 ${sig1.distinct}`)

    // 首颗坠落物要等一个生成间隔（约 1s）才出现，间隔需大于生成周期才能判定「画面在动」
    await sleep(1200)
    let sig2 = await cdp.evaluate(signatureExpr)
    if (!sig2 || sig2.hash === sig1.hash) {
      // headless 下窗口失焦会触发页面的「双路自动暂停」，先尝试恢复一次再判定
      const resumed = await cdp.evaluate(clickExpr(opts.resumeText))
      if (resumed) {
        await sleep(500)
        sig2 = await cdp.evaluate(signatureExpr)
      }
      if (sig2 && sig2.hash === sig1.hash) {
        const diag = await cdp.evaluate(`({ visibility: document.visibilityState, focus: document.hasFocus(), overlay: (document.querySelector('.fc-overlay') || {}).innerText || '', buttons: [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).slice(0, 8) })`)
        throw new Error(`画面未变化：主循环可能未启动或已暂停 ${JSON.stringify(diag)}`)
      }
    }
    pass('主循环运行', '两次抽样画面不同')

    if (opts.pointer) {
      await cdp.evaluate(pointerExpr(0.2, 'pointerdown'))
      await cdp.evaluate(pointerExpr(0.2, 'pointermove'))
      await sleep(260)
      const left = await cdp.evaluate(centroidExpr)
      await cdp.evaluate(pointerExpr(0.8, 'pointermove'))
      await sleep(260)
      const right = await cdp.evaluate(centroidExpr)
      await cdp.evaluate(pointerExpr(0.8, 'pointerup'))
      if (left < 0 || right < 0) throw new Error(`跟踪色未在画面中命中（left=${left}, right=${right}）`)
      const detail = `质心 ${left.toFixed(2)} → ${right.toFixed(2)}`
      if (!(left < 0.5 && right > 0.5 && right - left > 0.15)) {
        fail('指针拖动跟随', `${detail}（预期左移<0.5、右移>0.5、位移>0.15）`)
      } else {
        pass('指针拖动跟随', detail)
      }
      const sig3 = await cdp.evaluate(signatureExpr)
      if (!sig3 || sig3.hash === sig2.hash) fail('拖动后仍在运行', '画面停滞，可能被自动暂停')
      else pass('拖动后仍在运行', '画面持续变化')
    }

    const errors = cdp.errors.filter((e) => !/favicon|hitokoto|net::ERR/i.test(e))
    if (errors.length) fail('控制台', errors[0].slice(0, 200))
    else pass('控制台', '无异常 / console.error')
  } catch (error) {
    fail('流程', error.message)
  } finally {
    if (cdp) await cdp.close()
    if (preview) {
      try { preview.kill() } catch {}
      await sleep(300)
    }
  }

  const failed = checks.filter((c) => !c.ok)
  console.log(`\n交互冒烟：${checks.length - failed.length}/${checks.length} 通过（route ${opts.route}）`)
  if (failed.length) process.exitCode = 1
}

main().catch((error) => {
  console.error(`交互冒烟失败：${error.message}`)
  process.exitCode = 1
})
