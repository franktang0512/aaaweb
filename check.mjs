#!/usr/bin/env node
/**
 * 用本機的 Chrome / Edge（無頭模式）開啟任一網址並執行 AAA 無障礙檢測。
 * 不需要安裝任何 npm 套件（需要 Node.js 22 以上）。
 *
 * 用法：
 *   node check.mjs <網址> [--level=AAA|AA|A] [--wait=3000] [--out=reports]
 *
 * 會輸出：
 *   reports/<網域>-<時間>.json   → 可以在 index.html 的「開啟報告」載入
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => {
  const [k, v] = a.slice(2).split('=');
  return [k, v ?? true];
}));
const url = args.find(a => !a.startsWith('--'));
const level = String(opt.level || 'AAA').toUpperCase();
const waitMs = Number(opt.wait || 3000);
const outDir = path.resolve(String(opt.out || path.join(__dirname, 'reports')));

if (!url) {
  console.log('用法：node check.mjs <網址> [--level=AAA|AA|A] [--wait=3000] [--out=reports]');
  process.exit(1);
}

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].filter(Boolean);
const chromePath = CANDIDATES.find(p => fs.existsSync(p));
if (!chromePath) { console.error('找不到 Chrome 或 Edge，請用環境變數 CHROME_PATH 指定路徑。'); process.exit(1); }

const checkerSrc = fs.readFileSync(path.join(__dirname, 'aaa-checker.js'), 'utf8');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aaa-check-'));

const chrome = spawn(chromePath, [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars',
  '--lang=zh-TW', 'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe'] });

function cleanup() {
  try { chrome.kill(); } catch {}
  setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch {} }, 500);
}

const wsUrl = await new Promise((resolve, reject) => {
  let buf = '';
  const t = setTimeout(() => reject(new Error('Chrome 啟動逾時')), 20000);
  chrome.stderr.on('data', d => {
    buf += d;
    const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(t); resolve(m[1]); }
  });
  chrome.on('exit', c => reject(new Error('Chrome 已結束，代碼 ' + c)));
});

/* ---- 極簡 CDP 用戶端 ---- */
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
const listeners = [];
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
const waitEvent = (method, sessionId, timeout) => new Promise(resolve => {
  const t = setTimeout(() => { done(); resolve(null); }, timeout);
  const l = msg => { if (msg.method === method && msg.sessionId === sessionId) { clearTimeout(t); done(); resolve(msg); } };
  const done = () => listeners.splice(listeners.indexOf(l), 1);
  listeners.push(l);
});

try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Page.enable');
  await S('Runtime.enable');
  const W = 1280, H = 900;
  await S('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });

  console.log(`開啟 ${url} …`);
  const loaded = waitEvent('Page.loadEventFired', sessionId, 45000);
  const nav = await S('Page.navigate', { url });
  if (nav.errorText) throw new Error('無法開啟網頁：' + nav.errorText);
  await loaded;
  await new Promise(r => setTimeout(r, waitMs)); // 等待 Vue / React 等前端框架渲染

  const evalJson = async expr => {
    const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };

  // 先在一般寬度下檢測
  const json = await evalJson(`(function(){ ${checkerSrc}\n; window.__aaa = AAACheckerFactory(); return JSON.stringify(window.__aaa.run(document)); })()`);

  // 再用 320px 寬度量測水平捲動（重排，1.4.10）。放在最後，避免網站切換成手機版畫面影響其他檢測
  await S('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: false });
  await new Promise(r => setTimeout(r, 1000));
  const reflow = await evalJson('({width: innerWidth, scrollWidth: Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0)})');

  const report = JSON.parse(json);
  if (reflow.scrollWidth > reflow.width + 2) {
    report.results.push({ sc: '1.4.10', level: 'AA', name: '重排', type: 'fail', msg: `在 ${reflow.width}px 寬度（相當於 1280px 放大 400%）時出現水平捲軸，內容寬度 ${reflow.scrollWidth}px。`, selector: '', snippet: '' });
  }
  const c1410 = report.criteria.find(c => c.sc === '1.4.10');
  if (c1410) {
    const n = report.results.filter(r => r.sc === '1.4.10' && r.type === 'fail').length;
    c1410.status = n ? 'fail' : 'pass-partial'; c1410.fails = n;
  }
  report.summary = summarize(report.criteria);
  report.level = level;
  report.tool = 'check.mjs';

  fs.mkdirSync(outDir, { recursive: true });
  const host = (new URL(report.url || url).hostname || 'local').replace(/[^\w.-]/g, '_');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const file = path.join(outDir, `${host}-${stamp}.json`);
  fs.writeFileSync(file, JSON.stringify(report, null, 2), 'utf8');

  printReport(report, level);
  console.log(`\n報告已存到：${file}`);
  console.log('可在 index.html 按「開啟報告」載入，查看完整清單。');
} catch (e) {
  console.error('檢測失敗：', e.message);
  process.exitCode = 1;
} finally {
  try { ws.close(); } catch {}
  cleanup();
}

function summarize(status) {
  const rank = { A: 1, AA: 2, AAA: 3 };
  const s = {};
  for (const t of ['A', 'AA', 'AAA']) {
    const c = status.filter(x => rank[x.level] <= rank[t]);
    s[t] = { total: c.length, fail: c.filter(x => x.status === 'fail').length, warn: c.filter(x => x.status === 'warn').length,
      pass: c.filter(x => x.status === 'pass' || x.status === 'pass-partial').length, manual: c.filter(x => x.status === 'manual').length };
  }
  return s;
}

function printReport(report, target) {
  const rank = { A: 1, AA: 2, AAA: 3 };
  const s = report.summary[target];
  const inScope = report.results.filter(r => rank[r.level] <= rank[target]);
  console.log(`\n=== ${report.title || report.url} ===`);
  console.log(`目標等級 ${target}：共 ${s.total} 項準則`);
  console.log(`  未通過 ${s.fail}　需確認 ${s.warn}　自動檢測通過 ${s.pass}　需人工檢查 ${s.manual}`);
  console.log(s.fail ? `結論：未符合 ${target}（有 ${s.fail} 項準則確定未通過）` : `結論：自動檢測未發現確定的錯誤，但仍需人工檢查 ${s.manual + s.warn} 項`);
  const bySc = {};
  inScope.forEach(r => (bySc[r.sc] ??= []).push(r));
  console.log('\n--- 未通過的準則 ---');
  for (const [sc, rs] of Object.entries(bySc)) {
    const fails = rs.filter(r => r.type === 'fail');
    if (!fails.length) continue;
    console.log(`\n✗ ${sc} ${rs[0].name}（${rs[0].level}）— ${fails.length} 處`);
    fails.slice(0, 5).forEach(r => console.log(`    · ${r.msg}${r.selector ? `\n      位置：${r.selector}` : ''}`));
    if (fails.length > 5) console.log(`    …還有 ${fails.length - 5} 處`);
  }
  console.log('\n--- 需人工確認 ---');
  for (const [sc, rs] of Object.entries(bySc)) {
    const warns = rs.filter(r => r.type === 'warn');
    if (!warns.length || rs.some(r => r.type === 'fail')) continue;
    console.log(`? ${sc} ${rs[0].name}（${rs[0].level}）：${warns[0].msg}${warns.length > 1 ? `（共 ${warns.length} 處）` : ''}`);
  }
}
