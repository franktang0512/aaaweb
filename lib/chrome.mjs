/**
 * 啟動本機的 Chrome / Edge（無頭模式），並提供極簡的 DevTools Protocol 操作。
 * 不需要任何 npm 套件（Node.js 22 以上內建 WebSocket）。
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].filter(Boolean);

export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function launchChrome({ extraArgs = [] } = {}) {
  const chromePath = CANDIDATES.find(p => fs.existsSync(p));
  if (!chromePath) throw new Error('找不到 Chrome 或 Edge，請用環境變數 CHROME_PATH 指定路徑。');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aaa-check-'));
  const proc = spawn(chromePath, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
    '--lang=zh-TW', ...extraArgs, 'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('Chrome 啟動逾時')), 20000);
    proc.stderr.on('data', d => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(t); resolve(m[1]); }
    });
    proc.on('exit', c => reject(new Error('Chrome 已結束，代碼 ' + c)));
  });

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else if (msg.method) listeners.forEach(l => l(msg));
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

  /** 開一個新分頁，回傳操作這個分頁的函式 */
  async function newPage({ width = 1280, height = 900 } = {}) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId);
    await S('Page.enable');
    await S('Runtime.enable');
    await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

    const waitEvent = (method, timeout) => new Promise(resolve => {
      const l = msg => { if (msg.method === method && msg.sessionId === sessionId) { clearTimeout(t); listeners.delete(l); resolve(msg); } };
      const t = setTimeout(() => { listeners.delete(l); resolve(null); }, timeout);
      listeners.add(l);
    });

    return {
      send: S,
      async goto(url, timeout = 45000) {
        const loaded = waitEvent('Page.loadEventFired', timeout);
        const nav = await S('Page.navigate', { url });
        if (nav.errorText) throw new Error('無法開啟網頁：' + nav.errorText);
        await loaded;
      },
      async eval(expression) {
        const r = await S('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      /** 慢慢捲到頁面底部再回到頂端，讓「捲動到才載入」的內容都載入 */
      async scrollThrough(step = 500, delay = 400) {
        for (let i = 0; i < 60; i++) {
          const atEnd = await this.eval(`(() => { const y = scrollY; scrollBy(0, ${step}); return scrollY === y || innerHeight + scrollY >= document.documentElement.scrollHeight - 2; })()`);
          await sleep(delay);
          if (atEnd) break;
        }
        await this.eval('scrollTo(0, 0)');
      },
      setSize: (w, h) => S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }),
      /** 記錄網頁發出的 XHR / fetch 請求 */
      async recordRequests() {
        await S('Network.enable');
        const reqs = [];
        const l = msg => {
          if (msg.sessionId === sessionId && msg.method === 'Network.requestWillBeSent' && ['XHR', 'Fetch'].includes(msg.params.type)) {
            reqs.push({ method: msg.params.request.method, url: msg.params.request.url, body: msg.params.request.postData || '' });
          }
        };
        listeners.add(l);
        return { requests: reqs, stop: () => listeners.delete(l) };
      },
      close: () => send('Target.closeTarget', { targetId }).catch(() => {})
    };
  }

  function close() {
    try { ws.close(); } catch {}
    try { proc.kill(); } catch {}
    setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch {} }, 800);
  }

  return { newPage, close, send, onEvent: l => listeners.add(l) };
}

/** 解析 --key=value 參數 */
export function parseArgs(argv) {
  const opt = {}, pos = [];
  for (const a of argv) {
    if (a.startsWith('--')) {
      const i = a.indexOf('=');
      if (i < 0) opt[a.slice(2)] = true;
      else opt[a.slice(2, i)] = a.slice(i + 1);
    } else pos.push(a);
  }
  return { opt, pos };
}

/** 簡易 CSV 讀寫（支援雙引號） */
export function parseCsv(text) {
  text = text.replace(/^\ufeff/, '');
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(x => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some(x => x.trim())) rows.push(row);
  return rows;
}

export function toCsv(rows) {
  return '\ufeff' + rows.map(r => r.map(c => {
    const s = String(c ?? '');
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\r\n') + '\r\n';
}
