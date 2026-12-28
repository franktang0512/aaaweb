#!/usr/bin/env node
/**
 * 用本機的 Chrome / Edge（無頭模式）開啟網址並執行無障礙檢測。
 * 不需要安裝任何 npm 套件（需要 Node.js 22 以上）。
 *
 * 用法：
 *   node check.mjs <網址> [選項]                 檢測一個網址
 *   node check.mjs --list=抽查清單.csv [選項]     檢測清單中的所有網址，並產生總表
 *
 * 選項：
 *   --level=AAA|AA|A    目標等級（預設 AAA）
 *   --wait=3000         網頁載入後再等多久才檢測（毫秒）
 *   --scope=選擇器       只檢查網頁中的某個區塊，例如 --scope=#noticeview_to_print
 *   --content=選擇器     作者編寫的內文區塊，例如 --content=.htmldisplay；報告會標示問題出在內文還是網站版型
 *   --out=資料夾         報告存放位置（預設 reports）
 *   --concurrency=3     同時檢測幾個網頁（清單模式預設 3）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, parseArgs, parseCsv, toCsv, sleep } from './lib/chrome.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { opt, pos } = parseArgs(process.argv.slice(2));
const level = String(opt.level || 'AAA').toUpperCase();
const waitMs = Number(opt.wait || 3000);
const scope = typeof opt.scope === 'string' ? opt.scope : '';
const content = typeof opt.content === 'string' ? opt.content : '';
const outRoot = path.resolve(String(opt.out || path.join(__dirname, 'reports')));
const RANK = { A: 1, AA: 2, AAA: 3 };
const checkerSrc = fs.readFileSync(path.join(__dirname, 'aaa-checker.js'), 'utf8');

if (!pos[0] && !opt.list) {
  console.log(`用法：
  node check.mjs <網址> [--level=AAA|AA|A] [--wait=3000] [--scope=CSS選擇器]
  node check.mjs --list=抽查清單.csv [--level=AA] [--scope=CSS選擇器]`);
  process.exit(1);
}
if (!RANK[level]) { console.error('--level 只能是 A、AA 或 AAA'); process.exit(1); }

/* ---------- 準備要檢測的網址 ---------- */
let items;
if (opt.list) {
  const file = path.resolve(String(opt.list));
  const text = fs.readFileSync(file, 'utf8');
  if (/\.csv$/i.test(file)) {
    const rows = parseCsv(text);
    const head = rows[0].map(h => h.trim());
    const ui = head.findIndex(h => /^(網址|url)$/i.test(h));
    if (ui < 0) { console.error('CSV 第一列需要有「網址」欄位。'); process.exit(1); }
    items = rows.slice(1).filter(r => (r[ui] || '').trim()).map(r => {
      const o = {};
      head.forEach((h, i) => { o[h] = (r[i] || '').trim(); });
      o.url = o[head[ui]];
      return o;
    });
  } else {
    items = text.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(url => ({ url }));
  }
} else {
  items = [{ url: pos[0] }];
}
if (!items.length) { console.error('清單中沒有網址。'); process.exit(1); }

const batch = items.length > 1 || !!opt.list;
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = opt.dir ? path.resolve(String(opt.dir)) : batch ? path.join(outRoot, `抽查-${stamp}`) : outRoot;
const concurrency = Math.max(1, Math.min(6, Number(opt.concurrency || (batch ? 3 : 1))));
fs.mkdirSync(outDir, { recursive: true });

/* ---------- 開始檢測（可同時開數個分頁） ---------- */
const chrome = await launchChrome();
const done = new Array(items.length);
let next = 0, finished = 0;
async function worker() {
  while (next < items.length) {
    const i = next++;
    const it = items[i];
    const label = [it['科室'], it['標題']].filter(Boolean).join('｜') || it.url;
    try {
      const report = await checkUrl(it.url);
      report.level = level;
      report.meta = it;
      const host = (new URL(report.url || it.url).hostname || 'local').replace(/[^\w.-]/g, '_');
      const name = batch ? `${String(i + 1).padStart(3, '0')}-${(it['科室'] || host).replace(/[\\/:*?"<>|\s]/g, '_')}.json` : `${host}-${stamp}.json`;
      const file = path.join(outDir, name);
      fs.writeFileSync(file, JSON.stringify(report, null, 2), 'utf8');
      done[i] = { it, report, file };
      const s = report.summary[level];
      finished++;
      console.log(`${batch ? `[${finished}/${items.length}] ` : ''}${label} … ${report.scopeFound ? `未通過 ${s.fail} 項、需確認 ${s.warn} 項` : `⚠ 找不到 ${scope} 區塊（網頁可能不存在或已下架）`}`);
      if (!batch) { printReport(report, level); console.log(`\n報告已存到：${file}\n可在 index.html 按「開啟報告檔」載入，查看完整清單。`); }
    } catch (e) {
      finished++;
      console.log(`${batch ? `[${finished}/${items.length}] ` : ''}${label} … 失敗：${e.message}`);
      done[i] = { it, error: e.message };
    }
  }
}
try {
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
} finally {
  chrome.close();
}

if (batch) writeSummary();

/* ---------- 檢測單一網址 ---------- */
async function checkUrl(url) {
  const page = await chrome.newPage();
  try {
    await page.goto(url);
    await sleep(waitMs); // 等待 Vue / React 等前端框架渲染
    await page.scrollThrough(800, 250); // 讓捲動到才載入的內容（圖片、區塊）都載入
    await sleep(500);
    const json = await page.eval(`(function(){ ${checkerSrc}\n; return JSON.stringify(AAACheckerFactory().run(document, ${JSON.stringify({ scope: scope || undefined, content: content || undefined })})); })()`);
    const report = JSON.parse(json);
    report.tool = 'check.mjs';
    // 重排（1.4.10）：最後才縮成 320px 量測，避免網站切換成手機版影響其他檢測
    if (!scope) {
      await page.setSize(320, 640);
      await sleep(1000);
      const reflow = await page.eval('({width: innerWidth, scrollWidth: Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0)})');
      const c = report.criteria.find(x => x.sc === '1.4.10');
      if (reflow.scrollWidth > reflow.width + 2) {
        report.results.push({ sc: '1.4.10', level: 'AA', name: '重排', type: 'fail', msg: `在 ${reflow.width}px 寬度（相當於 1280px 放大 400%）時出現水平捲軸，內容寬度 ${reflow.scrollWidth}px。`, selector: '', snippet: '' });
        Object.assign(c, { status: 'fail', fails: 1 });
      } else if (c.status === 'manual') c.status = 'pass-partial';
      report.summary = summarize(report.criteria);
    }
    return report;
  } finally {
    await page.close();
  }
}

function summarize(status) {
  const s = {};
  for (const t of ['A', 'AA', 'AAA']) {
    const c = status.filter(x => RANK[x.level] <= RANK[t]);
    s[t] = {
      total: c.length,
      fail: c.filter(x => x.status === 'fail').length,
      warn: c.filter(x => x.status === 'warn').length,
      pass: c.filter(x => x.status === 'pass' || x.status === 'pass-partial').length,
      manual: c.filter(x => x.status === 'manual').length
    };
  }
  return s;
}

/* ---------- 單一網址：在終端機印出結果 ---------- */
function printReport(report, target) {
  const s = report.summary[target];
  const inScope = report.results.filter(r => RANK[r.level] <= RANK[target]);
  console.log(`\n=== ${report.title || report.url} ===`);
  if (report.scope) console.log(`只檢查區塊：${report.scope}`);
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
  if (report.attachments?.length) {
    console.log(`\n--- 附件（${report.attachments.length} 個，需人工確認是否可被螢幕閱讀器讀取） ---`);
    report.attachments.slice(0, 10).forEach(a => console.log(`  · [${a.type}] ${a.name}`));
  }
  if (report.urls?.length) {
    console.log(`\n--- 校內規定：內文直接出現網址（${report.urls.length} 處，應改用文字設定超連結） ---`);
    report.urls.slice(0, 10).forEach(u => console.log(`  · ${u.text}${u.linked ? '' : '（未設連結）'}`));
  }
}

/* ---------- 多個網址：產生總表 ---------- */
function issueText(report, type) {
  const by = {};
  report.results.filter(r => r.type === type && RANK[r.level] <= RANK[level]).forEach(r => {
    (by[r.sc] ??= { name: r.name, level: r.level, n: 0 }).n++;
  });
  return Object.entries(by).map(([sc, v]) => `${sc} ${v.name}（${v.level}）×${v.n}`).join('；');
}

function writeSummary() {
  const metaCols = [...new Set(done.flatMap(d => Object.keys(d.it)).filter(k => k !== 'url' && !/^(網址|url)$/i.test(k)))];
  const rows = [[...metaCols, '網址', '結論', '未通過準則數', '需確認準則數', '未通過的項目', '需確認的項目', '附件數', '附件類型', '內文出現的網址（校內規定）', '報告檔']];
  for (const d of done) {
    const meta = metaCols.map(k => d.it[k] || '');
    if (d.error) { rows.push([...meta, d.it.url, '檢測失敗：' + d.error, '', '', '', '', '', '', '', '']); continue; }
    const r = d.report;
    if (!r.scopeFound) { rows.push([...meta, d.it.url, '找不到內文區塊（可能已下架）', '', '', '', '', '', '', '', path.basename(d.file)]); continue; }
    const s = r.summary[level];
    const types = [...new Set((r.attachments || []).map(a => a.type))].join('、');
    rows.push([...meta, d.it.url, s.fail ? `未符合 ${level}` : '自動檢測未發現錯誤', s.fail, s.warn,
      issueText(r, 'fail'), issueText(r, 'warn'), (r.attachments || []).length, types, (r.urls || []).map(u => u.text).join('；'), path.basename(d.file)]);
  }
  const csvFile = path.join(outDir, '總表.csv');
  fs.writeFileSync(csvFile, toCsv(rows), 'utf8');

  // 終端機摘要：依科室統計
  const ok = done.filter(d => d.report && d.report.scopeFound);
  console.log(`\n================ 抽查摘要（目標等級 ${level}） ================`);
  console.log(`共檢測 ${done.length} 頁：未符合 ${ok.filter(d => d.report.summary[level].fail).length} 頁、自動檢測未發現錯誤 ${ok.filter(d => !d.report.summary[level].fail).length} 頁、無法檢測 ${done.length - ok.length} 頁`);
  if (metaCols.includes('科室')) {
    const byUnit = {};
    ok.forEach(d => (byUnit[d.it['科室']] ??= []).push(d));
    console.log('\n' + padW('科室', 14) + '  抽查  未符合  主要問題');
    for (const [u, ds] of Object.entries(byUnit)) {
      const cnt = {};
      ds.forEach(d => d.report.results.filter(r => r.type === 'fail' && RANK[r.level] <= RANK[level]).forEach(r => { cnt[r.sc + ' ' + r.name] = (cnt[r.sc + ' ' + r.name] || 0) + 1; }));
      const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]).join('、') || '—';
      const bad = ds.filter(d => d.report.summary[level].fail).length;
      console.log(`${padW(u, 14)}  ${String(ds.length).padStart(4)}  ${String(bad).padStart(6)}  ${top}`);
    }
  }
  console.log(`\n總表（可用 Excel 開啟）：${csvFile}`);
  console.log(`各頁詳細報告：${outDir}`);
  console.log('（可在 index.html 按「開啟報告檔」一次選取多個 .json 檔，逐頁檢視）');
}

function padW(s, w) { const wide = [...s].filter(c => /[\u2E80-\uFFEF]/.test(c)).length; return s.padEnd(Math.max(0, w - wide)); }
