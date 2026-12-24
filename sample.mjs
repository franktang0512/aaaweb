#!/usr/bin/env node
/**
 * 產生「各科室公告抽查清單」：抓下網站上所有公告，依發布單位（科室）抽樣。
 * 適用臺北市校園網站平台（網址中有 /nss/ 的網站）。
 *
 * 用法：
 *   node sample.mjs <學校首頁網址> [選項]
 *
 * 選項：
 *   --per=3              每個科室抽幾則（預設 3）
 *   --latest             抽最新的幾則（預設是隨機抽）
 *   --days=365           只抽最近幾天內發布的公告（預設不限）
 *   --month=2026-12      只抽某個月份發布的公告
 *   --units=教務處,學務處  只抽這些科室（預設全部）
 *   --all                不抽樣，列出全部公告
 *   --out=抽查清單.csv    輸出檔名
 *   --wait=5000          捲完首頁後再等多久（毫秒）
 *
 * 產生的 CSV 可直接交給 check.mjs：
 *   node check.mjs --list=抽查清單.csv --level=AA --scope=#noticeview_to_print
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, parseArgs, toCsv, sleep } from './lib/chrome.mjs';

const { opt, pos } = parseArgs(process.argv.slice(2));
const site = pos[0];
if (!site) {
  console.log('用法：node sample.mjs <學校首頁網址> [--per=3] [--latest] [--days=365] [--units=教務處,學務處] [--all]');
  process.exit(1);
}
const per = Number(opt.per || 3);
const days = opt.days ? Number(opt.days) : 0;
const month = typeof opt.month === 'string' ? opt.month : '';
if (month && !/^\d{4}-\d{2}$/.test(month)) { console.error('--month 格式要像 2026-12'); process.exit(1); }
const onlyUnits = typeof opt.units === 'string' ? opt.units.split(/[,，、]/).map(s => s.trim()).filter(Boolean) : null;
const outFile = path.resolve(String(opt.out || '抽查清單.csv'));

const chrome = await launchChrome();
let all = [];
try {
  const page = await chrome.newPage();
  const rec = await page.recordRequests();
  console.log(`開啟 ${site}，尋找公告資料來源…`);
  await page.goto(site);

  // 找出載入公告的請求：POST …/storage/<網站代碼>/<模組代碼>/find，內容含 classId
  const host = new URL(site).host;
  const cacheFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sites.json');
  const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {};
  const sources = new Map((cache[host] || []).map(x => [x.api + '|' + x.classId, x]));
  const known = sources.size;
  const collect = () => {
    for (const r of rec.requests) {
      const m = r.url.match(/^(https?:\/\/[^/]+)(\/nss\/site\/[^/]+\/storage\/([^/]+)\/([^/]+))\/find/);
      if (!m || r.method !== 'POST') continue;
      const cls = r.body.match(/"classId":"([^"]+)"/);
      if (!cls) continue;
      const api = m[1] + m[2] + '/find';
      if (!sources.has(api + '|' + cls[1])) sources.set(api + '|' + cls[1], { origin: m[1], api, siteId: m[3], sid: m[4], classId: cls[1] });
    }
    return sources.size;
  };
  // 公告區塊常常是「捲動到才載入」或載入較慢：多捲幾輪，直到沒有新的區塊為止
  await sleep(3000);
  let last = -1;
  for (let round = 0; round < (known ? 1 : 5); round++) {
    await page.scrollThrough();
    await sleep(Number(opt.wait || 4000));
    const n = collect();
    if (n === last && n > 0) break;
    last = n;
  }
  rec.stop();
  if (!sources.size) throw new Error('找不到公告資料來源。這個網站可能不是使用臺北市校園網站平台，請改用手動建立的清單。');
  cache[host] = [...sources.values()];
  fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 2), 'utf8');
  if (sources.size > known && known) console.log(`發現 ${sources.size - known} 個新的公告區塊，已記錄。`);
  console.log(`找到 ${sources.size} 個公告區塊，下載公告清單…`);

  // 最早需要的發布時間：抓到比這個更早的公告就停止，減少對學校網站的負擔
  let minTime = 0;
  if (month) { const [y, m] = month.split('-').map(Number); minTime = Date.UTC(y, m - 1, 1) - 8 * 3600000; }
  else if (days) minTime = Date.now() - days * 86400000;

  for (const src of sources.values()) {
    const items = await page.eval(`(async () => {
      const out = [];
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      for (let p = 1; p <= 100; p++) {
        const body = { option: { number: 100, page: p, sort: { stime: -1, ctime: -1 },
          query: [{ match: { classId: ${JSON.stringify(src.classId)}, released: true, status: 'passed', show: true }, between: { max: 'dtime', min: 'stime', value: 'now' } }] },
          vector: 'private', static: false };
        let j = null, lastErr = '';
        for (let t = 0; t < 4 && !j; t++) {
          if (t) await sleep(2000 * t);
          try {
            const res = await fetch(${JSON.stringify(src.api)}, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
            const text = await res.text();
            j = JSON.parse(text);
          } catch (e) { lastErr = e.message; }
        }
        if (!j) throw new Error('學校網站的資料介面暫時沒有回應（' + lastErr.slice(0, 60) + '），請稍後再試。');
        const rs = (j.data && j.data.result) || [];
        rs.forEach(r => out.push({ id: r._id, sid: r.sid, name: r.data && r.data.name, unit: (r.data && r.data.annoName) || (Array.isArray(r.keyword) && typeof r.keyword[2] === 'string' ? r.keyword[2] : ''), stime: r.data && r.data.stime }));
        const total = j.data && j.data.options && j.data.options.count;
        if (!rs.length || (total && out.length >= total)) break;
        const oldest = rs[rs.length - 1].data && rs[rs.length - 1].data.stime;
        if (${minTime} && oldest && oldest < ${minTime}) break;
        await sleep(300);
      }
      return out;
    })()`);
    items.forEach(x => {
      x.url = `${src.origin}/nss/main/freeze/${src.siteId}/${x.sid || src.sid}/${x.id}`;
      x.unit = (x.unit || '').trim() || '（未標示單位）';
    });
    all.push(...items);
  }
  await page.close();
} finally {
  chrome.close();
}

// 去除重複
const seen = new Set();
all = all.filter(x => x.id && !seen.has(x.id) && seen.add(x.id));
if (days) {
  const since = Date.now() - days * 86400000;
  all = all.filter(x => x.stime && x.stime >= since);
}

if (month) {
  // 以台灣時間（UTC+8）計算月份範圍
  const [y, m] = month.split('-').map(Number);
  const start = Date.UTC(y, m - 1, 1) - 8 * 3600000, end = Date.UTC(y, m, 1) - 8 * 3600000;
  all = all.filter(x => x.stime && x.stime >= start && x.stime < end);
}
if (!all.length) console.log('\n⚠ 沒有符合條件的公告。');

const byUnit = {};
all.forEach(x => (byUnit[x.unit] ??= []).push(x));
let units = Object.keys(byUnit).sort((a, b) => byUnit[b].length - byUnit[a].length);
if (onlyUnits) units = units.filter(u => onlyUnits.includes(u));

const picked = [];
for (const u of units) {
  const list = byUnit[u].slice().sort((a, b) => (b.stime || 0) - (a.stime || 0));
  let chosen;
  if (opt.all) chosen = list;
  else if (opt.latest) chosen = list.slice(0, per);
  else {
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    chosen = list.slice(0, per).sort((a, b) => (b.stime || 0) - (a.stime || 0));
  }
  picked.push(...chosen);
}

const fmt = t => t ? new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }) : '';
const rows = [['科室', '標題', '發布日期', '網址']];
picked.forEach(x => rows.push([x.unit, x.name || '', fmt(x.stime), x.url]));
fs.writeFileSync(outFile, toCsv(rows), 'utf8');

const method = opt.all ? '全部列出' : opt.latest ? `每個科室取最新 ${per} 則` : `每個科室隨機抽 ${per} 則`;
console.log(`\n共 ${all.length} 則公告，${units.length} 個科室；${method}，共 ${picked.length} 則。\n`);
console.log(padW('科室', 16) + '  公告數  抽查數');
for (const u of units) {
  const n = picked.filter(x => x.unit === u).length;
  console.log(`${padW(u, 16)}  ${String(byUnit[u].length).padStart(6)}  ${String(n).padStart(6)}`);
}
console.log(`\n抽查清單已存到：${outFile}`);
console.log('下一步，執行：');
console.log(`  node check.mjs --list="${path.basename(outFile)}" --level=AA --scope=#noticeview_to_print`);

function padW(s, w) { const wide = [...s].filter(c => /[\u2E80-\uFFEF]/.test(c)).length; return s.padEnd(Math.max(0, w - wide)); }
