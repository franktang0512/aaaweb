/*!
 * 每月公告無障礙抽查（書籤版）
 * 在學校網站上按下書籤後執行：找出指定月份的公告，逐則在隱藏的框架中開啟並檢測，
 * 完成後把結果交給 GitHub Pages 上的抽查結果網頁（audit.html）保存與檢視。
 * 適用臺北市校園網站平台（網址中有 /nss/ 的網站）。
 *
 * 所有檢測都在使用者自己的瀏覽器中進行，結果只存在使用者自己的瀏覽器。
 */
(function () {
  'use strict';
  if (window.__aaaScan) { window.__aaaScan.show(); return; }

  var me = document.currentScript;
  var BASE = me && me.src ? new URL('.', me.src).href : 'https://franktang0512.github.io/aaaweb/';
  var ORIGIN = new URL(BASE).origin;
  var SCOPE = '#noticeview_to_print', CONTENT = '.htmldisplay';
  var RANK = { A: 1, AA: 2, AAA: 3 };
  var CONCURRENCY = 2, PAGE_TIMEOUT = 30000;
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* ---------- 面板（Shadow DOM，避免和學校網站的樣式互相影響） ---------- */
  var host = document.createElement('div');
  host.id = '__aaa_scan';
  host.style.cssText = 'position:fixed;top:12px;right:12px;z-index:2147483647;';
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML =
    '<style>' +
    ':host{all:initial}' +
    '.p{box-sizing:border-box;width:400px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);overflow:auto;background:#fff;color:#111;border:3px solid #0b3d91;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.35);font:16px/1.6 system-ui,"Microsoft JhengHei","PingFang TC",sans-serif;padding:16px}' +
    '.p *{box-sizing:border-box}' +
    'h2{font-size:1.2rem;margin:0 0 8px;line-height:1.5;color:#0b3d91}' +
    '.top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}' +
    'label,.lb{font-weight:600;display:block;margin:8px 0 4px}' +
    'input,select{font:inherit;min-height:44px;padding:6px 10px;border:2px solid #6b7280;border-radius:6px;background:#fff;color:#111;width:100%}' +
    'input[type=radio]{width:22px;height:22px;min-height:0;margin:0}' +
    'input[type=number]{width:5em}' +
    '.ch{display:flex;align-items:center;gap:8px;min-height:44px;font-weight:400;margin:0;cursor:pointer}' +
    'fieldset{border:0;margin:8px 0 0;padding:0}legend{font-weight:600;padding:0}' +
    'button{font:inherit;min-height:44px;min-width:44px;padding:6px 14px;border-radius:6px;border:2px solid #0b3d91;background:#fff;color:#0b3d91;cursor:pointer}' +
    'a.btn{font:inherit;display:inline-flex;align-items:center;min-height:44px;padding:6px 14px;border-radius:6px;border:2px solid #0b3d91;text-decoration:underline}' +
    'a.btn.pr{background:#0b3d91;color:#fff}' +
    'button.pr{background:#0b3d91;color:#fff}button.dg{border-color:#9b0000;color:#9b0000}' +
    'button:disabled{border-color:#6b7280;color:#333;background:#eee;cursor:not-allowed}' +
    ':focus-visible{outline:3px solid #111;outline-offset:2px;box-shadow:0 0 0 6px #ffbf00}' +
    '.bar{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}' +
    '.st{font-weight:700;margin:12px 0 4px}.err{color:#9b0000}' +
    'progress{width:100%;height:20px}' +
    '.hint{color:#333;font-size:.92rem;margin:4px 0 0}' +
    'ol.log{margin:8px 0 0;padding-left:1.4em;max-height:180px;overflow:auto;font-size:.9rem;background:#f4f6f8;border:1px solid #6b7280;border-radius:6px}' +
    'ol.log li{margin:2px 0}' +
    '.sum{background:#f4f6f8;border:1px solid #6b7280;border-radius:6px;padding:8px 12px;margin-top:8px}' +
    '[hidden]{display:none!important}' +
    '</style>' +
    '<section class="p" role="dialog" aria-labelledby="t" aria-modal="false">' +
    '<div class="top"><h2 id="t" tabindex="-1">公告無障礙抽查</h2><button type="button" id="x" aria-label="關閉抽查面板">✕</button></div>' +
    '<p class="hint" id="site"></p>' +
    '<div id="wrong" hidden><p class="st err">這裡不是學校網站，無法抽查。請先打開學校網站首頁，再按一次書籤。</p>' +
    '<div class="bar"><a class="btn pr" href="https://www.ck.tp.edu.tw/nss/p/index">打開建國中學網站</a></div></div>' +
    '<form id="f">' +
    '<label for="m">抽查月份</label><input type="month" id="m" required>' +
    '<label for="lv">目標等級</label><select id="lv"><option value="AA" selected>AA</option><option value="A">A</option><option value="AAA">AAA</option></select>' +
    '<fieldset><legend>抽查方式</legend>' +
    '<label class="ch"><input type="radio" name="md" value="all" checked> 該月全部公告</label>' +
    '<label class="ch"><input type="radio" name="md" value="sample"> 每個科室隨機抽 <input type="number" id="per" min="1" max="50" value="3" aria-label="每個科室抽幾則"> 則</label>' +
    '</fieldset>' +
    '<div class="bar"><button type="submit" class="pr" id="go">開始抽查</button></div>' +
    '</form>' +
    '<div id="run" hidden>' +
    '<p class="st" id="s" role="status" aria-live="polite"></p>' +
    '<progress id="pg" max="100" value="0" aria-labelledby="s"></progress>' +
    '<p class="hint">抽查進行時，請讓這個分頁保持開啟並顯示在前景；切換到其他分頁會讓抽查變慢。</p>' +
    '<div class="bar"><button type="button" class="dg" id="stop">取消抽查</button></div>' +
    '<ol class="log" id="log" aria-label="執行紀錄" tabindex="0"></ol>' +
    '</div>' +
    '<div id="done" hidden>' +
    '<div class="sum" id="sum"></div>' +
    '<div class="bar"><button type="button" class="pr" id="open">開啟抽查結果</button><button type="button" id="dl">下載結果檔</button><button type="button" id="again">再抽查一次</button></div>' +
    '<p class="hint" id="open-msg" role="status"></p>' +
    '</div>' +
    '</section>';
  document.documentElement.appendChild(host);
  var $ = function (s) { return root.querySelector(s); };
  var now = new Date();
  $('#m').value = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  $('#site').textContent = '網站：' + location.host;
  $('#per').addEventListener('focus', function () { root.querySelector('input[name=md][value=sample]').checked = true; });

  var running = false, cancelled = false, AUDIT = null;
  function show() { host.hidden = false; $('#t').focus(); }
  $('#x').addEventListener('click', function () {
    if (running && !confirm('抽查還在進行中，關閉面板會取消抽查。確定要關閉嗎？')) return;
    cancelled = true;
    host.remove();
    delete window.__aaaScan;
  });
  window.__aaaScan = { show: show };
  // 在抽查工具網頁或其他不是校園網站平台的網頁上按書籤：提示先打開學校網站
  if (location.origin === ORIGIN || !/\/nss\//.test(location.pathname)) { $('#f').hidden = true; $('#wrong').hidden = false; }
  show();

  function status(t, isErr) { var s = $('#s'); s.textContent = t; s.className = 'st' + (isErr ? ' err' : ''); }
  function log(t) {
    var ol = $('#log'), li = document.createElement('li');
    li.textContent = t; ol.appendChild(li);
    while (ol.children.length > 300) ol.removeChild(ol.firstChild);
    ol.scrollTop = ol.scrollHeight;
  }
  function leaveGuard(e) { e.preventDefault(); e.returnValue = ''; }

  /* ---------- 載入檢測引擎 ---------- */
  function loadChecker() {
    if (window.AAAChecker) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = BASE + 'aaa-checker.js?v=' + Date.now();
      s.onload = function () { window.AAAChecker ? resolve() : reject(new Error('檢測引擎載入失敗')); };
      s.onerror = function () { reject(new Error('無法載入檢測引擎（' + BASE + '），請確認網路連線。')); };
      document.documentElement.appendChild(s);
    });
  }

  /* ---------- 找出公告資料來源 ---------- */
  function getSources() {
    return fetch(BASE + 'sites.json?v=' + Date.now()).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })
      .then(function (cache) {
        var list = cache[location.host] || [];
        var local = [];
        try { local = JSON.parse(localStorage.getItem('__aaa_sources') || '[]'); } catch (e) {}
        var seen = {}, out = [];
        list.concat(local).forEach(function (s) { var k = s.sid + '|' + s.classId; if (!seen[k]) { seen[k] = 1; out.push(s); } });
        if (out.length) return out;
        return discover();
      });
  }
  // 沒有記錄過的網站：監看網頁載入公告時送出的請求，並自動往下捲動讓公告區塊載入
  function discover() {
    status('第一次抽查這個網站，正在尋找公告區塊（約 20 秒）…');
    log('沒有這個網站的公告區塊紀錄，自動偵測中。請在學校首頁執行。');
    var found = {};
    function note(url, body) {
      var m = String(url).match(/\/nss\/site\/[^/]+\/storage\/([^/]+)\/([^/]+)\/find/);
      var c = String(body || '').match(/"classId":"([^"]+)"/);
      if (m && c) found[m[2] + '|' + c[1]] = { siteId: m[1], sid: m[2], classId: c[1], api: '/nss/site/main/storage/' + m[1] + '/' + m[2] + '/find' };
    }
    var oOpen = XMLHttpRequest.prototype.open, oSend = XMLHttpRequest.prototype.send, oFetch = window.fetch;
    XMLHttpRequest.prototype.open = function (method, url) { this.__aaaUrl = url; return oOpen.apply(this, arguments); };
    XMLHttpRequest.prototype.send = function (body) { try { note(this.__aaaUrl, body); } catch (e) {} return oSend.apply(this, arguments); };
    window.fetch = function (input, init) { try { note(typeof input === 'string' ? input : input.url, init && init.body); } catch (e) {} return oFetch.apply(this, arguments); };
    var restore = function () { XMLHttpRequest.prototype.open = oOpen; XMLHttpRequest.prototype.send = oSend; window.fetch = oFetch; };
    var y0 = scrollY;
    return (async function () {
      for (var round = 0; round < 3; round++) {
        for (var y = 0; y < document.documentElement.scrollHeight; y += 600) { scrollTo(0, y); await sleep(250); }
        await sleep(3000);
      }
      scrollTo(0, y0);
      restore();
      var list = Object.keys(found).map(function (k) { return found[k]; });
      if (!list.length) throw new Error('找不到公告資料來源。請先打開學校「首頁」再按書籤；這個網站也可能不是臺北市校園網站平台。');
      localStorage.setItem('__aaa_sources', JSON.stringify(list));
      log('找到 ' + list.length + ' 個公告區塊。');
      return list;
    })().catch(function (e) { restore(); throw e; });
  }

  /* ---------- 下載公告清單 ---------- */
  async function fetchList(src, minTime) {
    var api = location.origin + (src.api.charAt(0) === '/' ? src.api : new URL(src.api).pathname);
    var out = [];
    for (var p = 1; p <= 500 && !cancelled; p++) {
      var body = { option: { number: 20, page: p, sort: { stime: -1, ctime: -1 },
        query: [{ match: { classId: src.classId, released: true, status: 'passed', show: true }, between: { max: 'dtime', min: 'stime', value: 'now' } }] },
        vector: 'private', static: false };
      var j = null, lastErr = '';
      for (var t = 0; t < 6 && !j && !cancelled; t++) {
        if (t) { log('學校網站沒有回應，' + (5 * t) + ' 秒後重試…'); await sleep(5000 * t); }
        try {
          var res = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
          j = JSON.parse(await res.text());
        } catch (e) { lastErr = e.message; }
      }
      if (cancelled) break;
      if (!j) throw new Error('學校網站的資料介面暫時沒有回應（' + lastErr.slice(0, 60) + '），請稍後再試。');
      var rs = (j.data && j.data.result) || [];
      rs.forEach(function (r) {
        var d = r.data || {};
        out.push({ id: r._id, sid: r.sid || src.sid, siteId: src.siteId, name: d.name || '', stime: d.stime,
          unit: (d.annoName || (Array.isArray(r.keyword) && typeof r.keyword[2] === 'string' ? r.keyword[2] : '') || '').trim() || '（未標示單位）' });
      });
      var total = j.data && j.data.options && j.data.options.count;
      if (!rs.length || (total && out.length >= total)) break;
      var oldest = rs[rs.length - 1].data && rs[rs.length - 1].data.stime;
      if (minTime && oldest && oldest < minTime) break;
      await sleep(300);
    }
    return out;
  }

  /* ---------- 在隱藏框架中開啟公告並檢測 ---------- */
  function scanOne(it, level) {
    return new Promise(function (resolve) {
      var f = document.createElement('iframe');
      f.setAttribute('aria-hidden', 'true');
      f.setAttribute('tabindex', '-1');
      f.title = '抽查用的隱藏框架';
      f.style.cssText = 'position:fixed;left:-30000px;top:0;width:1280px;height:900px;border:0;visibility:visible;';
      var t0 = Date.now(), finished = false, iv;
      function end(rep) {
        if (finished) return; finished = true; clearInterval(iv);
        try { f.src = 'about:blank'; } catch (e) {}
        setTimeout(function () { f.remove(); }, 200);
        resolve(rep);
      }
      function runCheck(d) {
        var rep;
        try {
          rep = d ? window.AAAChecker.run(d, { scope: SCOPE, content: CONTENT }) : null;
          rep = rep ? JSON.parse(JSON.stringify(rep)) : null;
        } catch (e) { rep = null; log('檢測時發生錯誤：' + e.message); }
        rep = rep || { url: it.url, title: '', scope: SCOPE, scopeFound: false, results: [], attachments: [] };
        rep.url = it.url;
        rep.level = level;
        rep.meta = { '科室': it.unit, '標題': it.name, '發布日期': it.date, url: it.url };
        end(rep);
      }
      async function settle(d) {
        await sleep(1500);
        var w = d.defaultView;
        if (w) { for (var y = 0; y < d.documentElement.scrollHeight; y += 800) { w.scrollTo(0, y); await sleep(150); } w.scrollTo(0, 0); }
        await sleep(400);
        runCheck(d);
      }
      iv = setInterval(function () {
        if (cancelled) return end(null);
        var d = null;
        try { d = f.contentDocument; } catch (e) {}
        var ok = d && d.location && d.location.href !== 'about:blank';
        var el = ok && d.querySelector(SCOPE);
        if (el && (el.querySelector(CONTENT) || el.textContent.trim().length > 20)) { clearInterval(iv); settle(d); }
        else if (Date.now() - t0 > PAGE_TIMEOUT) { clearInterval(iv); runCheck(ok ? d : null); }
      }, 400);
      f.src = it.url;
      document.body.appendChild(f);
    });
  }

  /* ---------- 整理成抽查結果 ---------- */
  function summarize(rep, level) {
    var inScope = (rep.results || []).filter(function (x) { return RANK[x.level] <= RANK[level]; });
    function group(type) {
      var by = {};
      inScope.filter(function (x) { return x.type === type; }).forEach(function (x) {
        var origin = x.origin || 'content', k = x.sc + origin;
        (by[k] = by[k] || { sc: x.sc, name: x.name, level: x.level, n: 0, msg: x.msg, origin: origin }).n++;
      });
      return Object.keys(by).map(function (k) { return by[k]; });
    }
    return { fails: group('fail'), warns: group('warn') };
  }
  var fmtDate = function (t) { return t ? new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }) : ''; };
  var stamp = function () { return new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Taipei' }).replace(' ', '-').replace(/:/g, '').slice(0, 15); };

  /* ---------- 主流程 ---------- */
  $('#f').addEventListener('submit', function (e) {
    e.preventDefault();
    if (running) return;
    var month = $('#m').value;
    if (!/^\d{4}-\d{2}$/.test(month)) { $('#m').focus(); return; }
    var level = $('#lv').value;
    var mode = root.querySelector('input[name=md]:checked').value;
    var per = Math.max(1, Math.min(50, +$('#per').value || 3));
    start(month, level, mode, per);
  });

  async function start(month, level, mode, per) {
    running = true; cancelled = false; AUDIT = null;
    $('#f').hidden = true; $('#done').hidden = true; $('#run').hidden = false;
    $('#log').innerHTML = ''; $('#pg').value = 0; $('#stop').hidden = false;
    window.addEventListener('beforeunload', leaveGuard);
    var info = { site: location.origin + '/', month: month, level: level, mode: mode, per: per, scope: SCOPE,
      createdAt: new Date().toISOString(), status: 'running', via: 'bookmarklet' };
    var id = month + '_' + location.host + '_' + stamp();
    var rows = [], reports = {}, planned = 0;
    try {
      status('載入檢測引擎…');
      await loadChecker();
      status('尋找公告資料來源…');
      var sources = await getSources();

      var ym = month.split('-').map(Number);
      var startT = Date.UTC(ym[0], ym[1] - 1, 1) - 8 * 3600000, endT = Date.UTC(ym[0], ym[1], 1) - 8 * 3600000;
      var all = [];
      for (var i = 0; i < sources.length && !cancelled; i++) {
        status('下載公告清單（第 ' + (i + 1) + ' / ' + sources.length + ' 個公告區塊）…');
        var items = await fetchList(sources[i], startT);
        log('公告區塊 ' + (i + 1) + '：讀到 ' + items.length + ' 則。');
        all = all.concat(items);
      }
      if (cancelled) throw new Error('已取消抽查。');
      var seen = {};
      all = all.filter(function (x) { return x.id && !seen[x.id] && (seen[x.id] = 1) && x.stime >= startT && x.stime < endT; });
      all.forEach(function (x) { x.url = location.origin + '/nss/main/freeze/' + x.siteId + '/' + x.sid + '/' + x.id; x.date = fmtDate(x.stime); });

      var byUnit = {};
      all.forEach(function (x) { (byUnit[x.unit] = byUnit[x.unit] || []).push(x); });
      var picked = [];
      Object.keys(byUnit).sort(function (a, b) { return byUnit[b].length - byUnit[a].length; }).forEach(function (u) {
        var list = byUnit[u].slice();
        if (mode === 'sample') {
          for (var k = list.length - 1; k > 0; k--) { var r = Math.floor(Math.random() * (k + 1)); var tmp = list[k]; list[k] = list[r]; list[r] = tmp; }
          list = list.slice(0, per);
        }
        list.sort(function (a, b) { return (b.stime || 0) - (a.stime || 0); });
        picked = picked.concat(list);
      });
      planned = picked.length;
      log(month + ' 共 ' + all.length + ' 則公告、' + Object.keys(byUnit).length + ' 個科室；這次檢測 ' + planned + ' 則。');
      if (!planned) { info.status = 'empty'; throw new Error(month + ' 沒有公告。'); }

      var next = 0, doneN = 0;
      picked.forEach(function (x, k) { x.file = String(k + 1).padStart(3, '0'); });
      async function worker() {
        while (next < picked.length && !cancelled) {
          var it = picked[next++];
          var rep = await scanOne(it, level);
          if (!rep) continue;
          var s = summarize(rep, level);
          reports[it.file] = rep;
          rows.push({ file: it.file, unit: it.unit, title: it.name, date: it.date, url: it.url, found: rep.scopeFound !== false,
            fails: s.fails, warns: s.warns, attachments: rep.attachments || [], urls: rep.urls || [], note: { verdict: '', text: '' } });
          doneN++;
          var bad = s.fails.filter(function (x) { return x.origin !== 'template'; }).length;
          log('[' + doneN + '/' + planned + '] ' + it.unit + '｜' + it.name + ' … ' + (rep.scopeFound === false ? '找不到內文' : bad ? '內文未符合 ' + bad + ' 項' : '內文未發現錯誤'));
          $('#pg').value = Math.round(100 * doneN / planned);
          status('正在檢測公告：已完成 ' + doneN + ' / ' + planned + ' 則（' + $('#pg').value + '%）');
        }
      }
      var ws = [];
      for (var c = 0; c < Math.min(CONCURRENCY, picked.length); c++) ws.push(worker());
      await Promise.all(ws);
      info.status = cancelled ? 'cancelled' : 'done';
    } catch (err) {
      if (info.status === 'running') info.status = cancelled ? 'cancelled' : 'error';
      info.message = err.message;
      status(err.message, info.status === 'error');
      log(err.message);
    }
    running = false;
    window.removeEventListener('beforeunload', leaveGuard);
    rows.sort(function (a, b) { return a.file < b.file ? -1 : 1; });
    $('#run').hidden = !(info.status === 'error' || info.status === 'empty');
    $('#f').hidden = false;
    if (!rows.length) { if (info.status === 'cancelled') status('已取消抽查。'); $('#run').hidden = false; $('#stop').hidden = true; return; }
    AUDIT = { id: id, info: info, planned: planned, rows: rows, reports: reports };
    var found = rows.filter(function (r) { return r.found; });
    var bad = found.filter(function (r) { return r.fails.some(function (f) { return f.origin !== 'template'; }); });
    $('#sum').innerHTML = '';
    var p = document.createElement('p');
    p.style.margin = '0';
    p.textContent = (info.status === 'done' ? '抽查完成' : '抽查已中止（保留已完成的部分）') + '：' + month + ' 共檢測 ' + rows.length + ' 則，' +
      '內文未符合 ' + bad.length + ' 則，找不到內文 ' + (rows.length - found.length) + ' 則。' +
      '請按「開啟抽查結果」，在結果網頁中查看與做人工判定。';
    $('#sum').appendChild(p);
    $('#run').hidden = true; $('#f').hidden = true; $('#done').hidden = false;
    $('#open').focus();
  }

  $('#stop').addEventListener('click', function () {
    if (!confirm('確定要取消這次抽查嗎？已檢測的結果會保留。')) return;
    cancelled = true;
    status('正在取消…');
  });
  $('#again').addEventListener('click', function () {
    if (AUDIT && !confirm('目前的結果如果還沒開啟或下載，會遺失。確定要再抽查一次嗎？')) return;
    $('#done').hidden = true; $('#run').hidden = true; $('#f').hidden = false; $('#stop').hidden = false;
    $('#m').focus();
  });

  /* ---------- 交給結果網頁 ---------- */
  $('#open').addEventListener('click', function () {
    if (!AUDIT) return;
    var msg = $('#open-msg');
    var w = window.open(BASE + 'audit.html#import', '_blank');
    if (!w) { msg.textContent = '瀏覽器擋住了新視窗。請允許這個網站開啟彈出式視窗後再按一次，或改按「下載結果檔」再到結果網頁匯入。'; return; }
    msg.textContent = '正在把結果傳到結果網頁…';
    var timer = setTimeout(function () { msg.textContent = '結果網頁沒有回應。請改按「下載結果檔」，再到結果網頁按「匯入抽查結果檔」。'; }, 20000);
    function onMsg(e) {
      if (e.source !== w || e.origin !== ORIGIN || !e.data) return;
      if (e.data.type === 'aaa-ready') w.postMessage({ type: 'aaa-audit', audit: AUDIT }, ORIGIN);
      if (e.data.type === 'aaa-saved') {
        clearTimeout(timer);
        window.removeEventListener('message', onMsg);
        msg.textContent = e.data.ok ? '已存到結果網頁（存在這台電腦的瀏覽器中）。' : '結果網頁儲存失敗：' + (e.data.error || '') + '。請改按「下載結果檔」。';
      }
    }
    window.addEventListener('message', onMsg);
  });
  $('#dl').addEventListener('click', function () {
    if (!AUDIT) return;
    var blob = new Blob([JSON.stringify(AUDIT)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '無障礙抽查-' + AUDIT.id + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    $('#open-msg').textContent = '已下載結果檔。到結果網頁按「匯入抽查結果檔」即可查看。';
  });
})();
