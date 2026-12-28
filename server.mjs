#!/usr/bin/env node
/**
 * 每月公告抽查工具（本機網站）
 *
 * 用法：node server.mjs        然後用瀏覽器開啟 http://localhost:8321/
 * 或直接對「啟動抽查工具.bat」按兩下。
 *
 * 只在本機（127.0.0.1）提供服務，其他電腦連不到。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseCsv, toCsv } from './lib/chrome.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { opt } = parseArgs(process.argv.slice(2));
const PORT = Number(opt.port || 8321);
const REPORTS = path.join(__dirname, 'reports');
fs.mkdirSync(REPORTS, { recursive: true });
const RANK = { A: 1, AA: 2, AAA: 3 };

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

/* ---------- 目前的抽查工作（一次只跑一個） ---------- */
let job = null; // { id, name, dir, status, log: [], startedAt, step, total, finished }

function startJob(p) {
  const site = String(p.site || '').trim();
  if (!/^https?:\/\//i.test(site)) throw new Error('請輸入以 http:// 或 https:// 開頭的學校網址。');
  const month = String(p.month || '');
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('請選擇月份。');
  const level = RANK[p.level] ? p.level : 'AA';
  const mode = p.mode === 'sample' ? 'sample' : 'all';
  const per = Math.max(1, Math.min(50, Number(p.per || 3)));
  const scope = String(p.scope ?? '#noticeview_to_print').trim();
  const content = String(p.content ?? '.htmldisplay').trim();
  if (job && job.status === 'running') throw new Error('已經有一個抽查正在進行，請等它完成。');

  const host = new URL(site).hostname;
  const stamp = new Date(Date.now() + 8 * 3600000).toISOString().replace(/[:.]/g, '').replace('T', '-').slice(0, 15);
  const name = `${month}_${host}_${stamp}`;
  const dir = path.join(REPORTS, name);
  fs.mkdirSync(dir, { recursive: true });
  const info = { site, month, level, mode, per, scope, content, createdAt: new Date().toISOString(), status: 'running' };
  fs.writeFileSync(path.join(dir, '抽查資訊.json'), JSON.stringify(info, null, 2), 'utf8');

  job = { id: stamp, name, dir, status: 'running', log: [], step: '抽樣', total: 0, finished: 0, info };
  const log = line => { job.log.push(line); if (job.log.length > 2000) job.log.shift(); };
  const run = (args) => new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd: __dirname });
    job.child = child;
    let buf = '';
    const onData = d => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1);
        if (!line.trim()) continue;
        log(line);
        const m = line.match(/^\[(\d+)\/(\d+)\]/);
        if (m) { job.finished = +m[1]; job.total = +m[2]; }
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('close', code => { if (buf.trim()) log(buf.trim()); resolve(code); });
  });

  (async () => {
    const listFile = path.join(dir, '抽查清單.csv');
    log(`▶ 抽樣：${site}，${month}，${mode === 'all' ? '該月全部公告' : `每個科室隨機抽 ${per} 則`}`);
    const sArgs = ['sample.mjs', site, `--month=${month}`, `--out=${listFile}`, mode === 'all' ? '--all' : `--per=${per}`];
    let code = await run(sArgs);
    if (job.status === 'cancelled') return finish('cancelled');
    if (code !== 0 || !fs.existsSync(listFile)) return finish('error', '抽樣失敗，請看下方紀錄。');
    const rows = parseCsv(fs.readFileSync(listFile, 'utf8'));
    if (rows.length < 2) return finish('empty', `${month} 沒有找到任何公告。`);
    job.step = '檢測'; job.total = rows.length - 1; job.finished = 0;
    log(`▶ 檢測 ${job.total} 則公告（目標等級 ${level}）`);
    const cArgs = ['check.mjs', `--list=${listFile}`, `--level=${level}`, `--dir=${dir}`, '--concurrency=2'];
    if (scope) cArgs.push(`--scope=${scope}`);
    if (content) cArgs.push(`--content=${content}`);
    code = await run(cArgs);
    if (job.status === 'cancelled') return finish('cancelled');
    finish(code === 0 ? 'done' : 'error', code === 0 ? '' : '檢測過程有錯誤，請看下方紀錄。');
  })().catch(e => finish('error', e.message));

  function finish(status, message = '') {
    job.status = status; job.message = message; job.child = null;
    info.status = status; info.message = message; info.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(dir, '抽查資訊.json'), JSON.stringify(info, null, 2), 'utf8');
    log(status === 'done' ? '✔ 完成' : `■ ${message || status}`);
  }
  return job;
}

/* ---------- 讀取抽查紀錄 ---------- */
function safeAuditDir(name) {
  if (!name || /[\\/]|\.\./.test(name)) return null;
  const dir = path.join(REPORTS, name);
  return fs.existsSync(path.join(dir, '抽查資訊.json')) ? dir : null;
}

function readNotes(dir) {
  const f = path.join(dir, '人工判定.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
}

function loadAudit(name) {
  const dir = safeAuditDir(name);
  if (!dir) return null;
  const info = JSON.parse(fs.readFileSync(path.join(dir, '抽查資訊.json'), 'utf8'));
  const level = info.level || 'AA';
  const notes = readNotes(dir);
  const files = fs.readdirSync(dir).filter(f => /^\d{3}-.*\.json$/.test(f)).sort();
  const rows = files.map(f => {
    const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const m = r.meta || {};
    const inScope = r.results.filter(x => RANK[x.level] <= RANK[level]);
    const group = type => {
      const by = {};
      inScope.filter(x => x.type === type).forEach(x => {
        const origin = x.origin || 'content';
        (by[x.sc + origin] ??= { sc: x.sc, name: x.name, level: x.level, n: 0, msg: x.msg, origin }).n++;
      });
      return Object.values(by);
    };
    return {
      file: f, unit: m['科室'] || '', title: m['標題'] || r.title, date: m['發布日期'] || '', url: m.url || r.url,
      found: r.scopeFound !== false, fails: group('fail'), warns: group('warn'),
      attachments: r.attachments || [], urls: r.urls || [], note: notes[f] || { verdict: '', text: '' }
    };
  });
  // 清單中有但沒有報告的（檢測失敗）
  const listFile = path.join(dir, '抽查清單.csv');
  let planned = 0;
  if (fs.existsSync(listFile)) planned = Math.max(0, parseCsv(fs.readFileSync(listFile, 'utf8')).length - 1);
  return { name, info, rows, planned };
}

function listAudits() {
  return fs.readdirSync(REPORTS).filter(n => safeAuditDir(n)).sort().reverse().map(n => {
    const dir = path.join(REPORTS, n);
    const info = JSON.parse(fs.readFileSync(path.join(dir, '抽查資訊.json'), 'utf8'));
    const files = fs.readdirSync(dir).filter(f => /^\d{3}-.*\.json$/.test(f));
    let bad = 0;
    for (const f of files) {
      try {
        const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        const lv = info.level || 'AA';
        if (r.scopeFound !== false && r.results.some(x => x.type === 'fail' && RANK[x.level] <= RANK[lv] && x.origin !== 'template')) bad++;
      } catch {}
    }
    return { name: n, info, pages: files.length, bad };
  });
}

function auditCsv(name) {
  const a = loadAudit(name);
  const out = [['科室', '標題', '發布日期', '網址', '自動檢測結論', '未通過：內文（科室負責）', '未通過：平台版型（廠商負責）', '需確認的項目', '附件數', '附件類型', '內文出現的網址（校內規定）', '人工判定', '抽查備註']];
  for (const r of a.rows) {
    out.push([r.unit, r.title, r.date, r.url,
      !r.found ? '找不到內文（可能已下架）' : r.fails.some(x => x.origin !== 'template') ? `內文未符合 ${a.info.level}` : '內文未發現錯誤',
      r.fails.filter(x => x.origin !== 'template').map(x => `${x.sc} ${x.name}（${x.level}）×${x.n}`).join('；'),
      r.fails.filter(x => x.origin === 'template').map(x => `${x.sc} ${x.name}（${x.level}）×${x.n}`).join('；'),
      r.warns.map(x => `${x.sc} ${x.name}（${x.level}）×${x.n}${x.origin === 'template' ? '〔平台版型〕' : ''}`).join('；'),
      r.attachments.length, [...new Set(r.attachments.map(x => x.type))].join('、'),
      r.urls.map(x => x.text + (x.linked ? '' : '（未設連結）')).join('；'),
      r.note.verdict, r.note.text]);
  }
  return toCsv(out);
}

/* ---------- HTTP ---------- */
function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = '';
    req.on('data', d => { b += d; if (b.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch (e) { reject(e); } });
  });
}

const server = http.createServer(async (req, res) => {
  try {
    // 只接受本機的請求，避免其他網站透過瀏覽器呼叫
    const origin = req.headers.origin;
    if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return send(res, 403, { error: 'forbidden' });
    const u = new URL(req.url, `http://localhost:${PORT}`);
    const p = decodeURIComponent(u.pathname);

    if (p === '/api/job' && req.method === 'GET') {
      if (!job) return send(res, 200, { job: null });
      const since = Number(u.searchParams.get('since') || 0);
      return send(res, 200, { job: { name: job.name, status: job.status, message: job.message, step: job.step, total: job.total, finished: job.finished, info: job.info, logStart: since, log: job.log.slice(since), logLength: job.log.length } });
    }
    if (p === '/api/job' && req.method === 'POST') {
      const body = await readBody(req);
      try { const j = startJob(body); return send(res, 200, { name: j.name }); }
      catch (e) { return send(res, 400, { error: e.message }); }
    }
    if (p === '/api/job/cancel' && req.method === 'POST') {
      if (job && job.status === 'running') {
        job.status = 'cancelled';
        const pid = job.child?.pid;
        // 連同子程序（Chrome）一起結束
        if (pid) process.platform === 'win32' ? exec(`taskkill /pid ${pid} /T /F`) : (() => { try { job.child.kill(); } catch {} })();
      }
      return send(res, 200, { ok: true });
    }
    if (p === '/api/audits' && req.method === 'GET') return send(res, 200, { audits: listAudits() });
    let m = p.match(/^\/api\/audits\/([^/]+)$/);
    if (m && req.method === 'GET') {
      const a = loadAudit(m[1]);
      return a ? send(res, 200, a) : send(res, 404, { error: '找不到這次抽查紀錄' });
    }
    if (m && req.method === 'DELETE') {
      const dir = safeAuditDir(m[1]);
      if (!dir) return send(res, 404, { error: 'not found' });
      if (job && job.status === 'running' && job.dir === dir) return send(res, 400, { error: '這次抽查還在進行中' });
      fs.rmSync(dir, { recursive: true, force: true });
      return send(res, 200, { ok: true });
    }
    m = p.match(/^\/api\/audits\/([^/]+)\/notes$/);
    if (m && req.method === 'POST') {
      const dir = safeAuditDir(m[1]);
      if (!dir) return send(res, 404, { error: 'not found' });
      const body = await readBody(req);
      if (!/^\d{3}-.*\.json$/.test(body.file || '')) return send(res, 400, { error: 'bad file' });
      const notes = readNotes(dir);
      notes[body.file] = { verdict: String(body.verdict || '').slice(0, 20), text: String(body.text || '').slice(0, 2000), at: new Date().toISOString() };
      fs.writeFileSync(path.join(dir, '人工判定.json'), JSON.stringify(notes, null, 2), 'utf8');
      return send(res, 200, { ok: true });
    }
    m = p.match(/^\/api\/audits\/([^/]+)\/csv$/);
    if (m && req.method === 'GET') {
      if (!safeAuditDir(m[1])) return send(res, 404, { error: 'not found' });
      const fname = encodeURIComponent(`無障礙抽查-${m[1]}.csv`);
      return send(res, 200, auditCsv(m[1]), 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename*=UTF-8''${fname}` });
    }

    // 靜態檔案
    let rel = p === '/' ? 'audit.html' : p.replace(/^\/+/, '');
    const file = path.resolve(__dirname, rel);
    if (!file.startsWith(__dirname + path.sep) || /(^|[\\/])\.|node_modules/.test(path.relative(__dirname, file))) return send(res, 403, 'forbidden', 'text/plain');
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, '找不到檔案', 'text/plain; charset=utf-8');
    return send(res, 200, fs.readFileSync(file), MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

server.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    console.log(`抽查工具已經在執行中：http://localhost:${PORT}/`);
    if (!opt['no-open']) openBrowser();
    setTimeout(() => process.exit(0), 500);
  } else { console.error(e); process.exit(1); }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`抽查工具已啟動：http://localhost:${PORT}/`);
  console.log('使用期間請不要關閉這個視窗；要結束時直接關閉即可。');
  if (!opt['no-open']) openBrowser();
});

function openBrowser() {
  const url = `http://localhost:${PORT}/`;
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd);
}
