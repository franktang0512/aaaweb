/*!
 * AAA 無障礙檢測引擎
 * 依據 WCAG 2.1（台灣《網站無障礙規範》的基礎）A / AA / AAA 成功準則做自動化檢測。
 *
 * 用法：
 *   const report = AAAChecker.run(document);      // 檢測任一 Document
 *   AAAChecker.runOnPage();                       // 在目前頁面執行並顯示浮動報告
 *
 * 注意：自動檢測只能涵蓋部分準則，其餘必須人工檢查（報告中會列出）。
 */
function AAACheckerFactory() {
  'use strict';

  /* ---------- 成功準則清單（WCAG 2.1，共 78 項） ---------- */
  // mode: auto = 可大致自動判斷；partial = 可部分自動判斷，仍需人工；manual = 只能人工
  var CRITERIA_RAW = [
    ['1.1.1', 'A', '非文字內容', 'partial'],
    ['1.2.1', 'A', '純音訊與純視訊（預錄）', 'manual'],
    ['1.2.2', 'A', '字幕（預錄）', 'partial'],
    ['1.2.3', 'A', '口述影像或媒體替代（預錄）', 'manual'],
    ['1.2.4', 'AA', '字幕（直播）', 'manual'],
    ['1.2.5', 'AA', '口述影像（預錄）', 'manual'],
    ['1.2.6', 'AAA', '手語（預錄）', 'partial'],
    ['1.2.7', 'AAA', '延伸口述影像（預錄）', 'manual'],
    ['1.2.8', 'AAA', '媒體替代（預錄）', 'partial'],
    ['1.2.9', 'AAA', '純音訊（直播）', 'manual'],
    ['1.3.1', 'A', '資訊與關係', 'partial'],
    ['1.3.2', 'A', '有意義的順序', 'manual'],
    ['1.3.3', 'A', '感官特性', 'partial'],
    ['1.3.4', 'AA', '方向', 'manual'],
    ['1.3.5', 'AA', '識別輸入目的', 'partial'],
    ['1.3.6', 'AAA', '識別目的', 'manual'],
    ['1.4.1', 'A', '色彩使用', 'partial'],
    ['1.4.2', 'A', '聲音控制', 'partial'],
    ['1.4.3', 'AA', '對比（最低）', 'auto'],
    ['1.4.4', 'AA', '調整文字大小', 'partial'],
    ['1.4.5', 'AA', '文字圖像', 'manual'],
    ['1.4.6', 'AAA', '對比（加強）', 'auto'],
    ['1.4.7', 'AAA', '低背景音或無背景音', 'manual'],
    ['1.4.8', 'AAA', '視覺呈現', 'partial'],
    ['1.4.9', 'AAA', '文字圖像（無例外）', 'partial'],
    ['1.4.10', 'AA', '重排', 'partial'],
    ['1.4.11', 'AA', '非文字對比', 'manual'],
    ['1.4.12', 'AA', '文字間距', 'manual'],
    ['1.4.13', 'AA', '滑鼠移入或聚焦的內容', 'manual'],
    ['2.1.1', 'A', '鍵盤', 'partial'],
    ['2.1.2', 'A', '無鍵盤陷阱', 'manual'],
    ['2.1.3', 'AAA', '鍵盤（無例外）', 'partial'],
    ['2.1.4', 'A', '字元快速鍵', 'manual'],
    ['2.2.1', 'A', '可調整時間', 'partial'],
    ['2.2.2', 'A', '暫停、停止、隱藏', 'partial'],
    ['2.2.3', 'AAA', '無時間限制', 'partial'],
    ['2.2.4', 'AAA', '中斷', 'partial'],
    ['2.2.5', 'AAA', '重新驗證', 'manual'],
    ['2.2.6', 'AAA', '逾時', 'manual'],
    ['2.3.1', 'A', '三次閃爍或低於閾值', 'manual'],
    ['2.3.2', 'AAA', '三次閃爍', 'partial'],
    ['2.3.3', 'AAA', '互動動畫', 'partial'],
    ['2.4.1', 'A', '略過區塊', 'partial'],
    ['2.4.2', 'A', '網頁標題', 'auto'],
    ['2.4.3', 'A', '焦點順序', 'partial'],
    ['2.4.4', 'A', '連結目的（上下文）', 'partial'],
    ['2.4.5', 'AA', '多種方式', 'partial'],
    ['2.4.6', 'AA', '標題與標籤', 'partial'],
    ['2.4.7', 'AA', '焦點可見', 'partial'],
    ['2.4.8', 'AAA', '位置', 'partial'],
    ['2.4.9', 'AAA', '連結目的（僅連結）', 'partial'],
    ['2.4.10', 'AAA', '章節標題', 'partial'],
    ['2.5.1', 'A', '指標手勢', 'manual'],
    ['2.5.2', 'A', '指標取消', 'manual'],
    ['2.5.3', 'A', '名稱中的標籤', 'auto'],
    ['2.5.4', 'A', '動作啟動', 'manual'],
    ['2.5.5', 'AAA', '目標尺寸', 'auto'],
    ['2.5.6', 'AAA', '並行輸入機制', 'manual'],
    ['3.1.1', 'A', '網頁語言', 'auto'],
    ['3.1.2', 'AA', '局部語言', 'partial'],
    ['3.1.3', 'AAA', '罕用詞', 'manual'],
    ['3.1.4', 'AAA', '縮寫', 'partial'],
    ['3.1.5', 'AAA', '閱讀程度', 'manual'],
    ['3.1.6', 'AAA', '發音', 'manual'],
    ['3.2.1', 'A', '聚焦', 'manual'],
    ['3.2.2', 'A', '輸入', 'partial'],
    ['3.2.3', 'AA', '一致的導覽', 'manual'],
    ['3.2.4', 'AA', '一致的識別', 'manual'],
    ['3.2.5', 'AAA', '應要求才變更', 'partial'],
    ['3.3.1', 'A', '錯誤識別', 'manual'],
    ['3.3.2', 'A', '標籤或說明', 'auto'],
    ['3.3.3', 'AA', '錯誤建議', 'manual'],
    ['3.3.4', 'AA', '錯誤預防（法律、財務、資料）', 'manual'],
    ['3.3.5', 'AAA', '協助', 'partial'],
    ['3.3.6', 'AAA', '錯誤預防（全部）', 'partial'],
    ['4.1.1', 'A', '剖析', 'auto'],
    ['4.1.2', 'A', '名稱、角色、值', 'auto'],
    ['4.1.3', 'AA', '狀態訊息', 'manual']
  ];
  var CRITERIA = CRITERIA_RAW.map(function (c) {
    return { sc: c[0], level: c[1], name: c[2], mode: c[3] };
  });
  var CRIT = {};
  CRITERIA.forEach(function (c) { CRIT[c.sc] = c; });
  var LEVEL_RANK = { A: 1, AA: 2, AAA: 3 };

  /* ---------- 小工具 ---------- */
  function norm(s) { return (s || '').replace(/\s+/g, ' ').trim(); }
  function truncate(s, n) { s = norm(s); return s.length > n ? s.slice(0, n) + '…' : s; }

  function cssPath(el) {
    if (!el || el.nodeType !== 1) return '';
    var parts = [];
    while (el && el.nodeType === 1 && parts.length < 8) {
      var tag = el.tagName.toLowerCase();
      if (el.id && /^[A-Za-z][\w-]*$/.test(el.id)) {
        var doc = el.ownerDocument;
        if (doc.querySelectorAll('#' + el.id).length === 1) { parts.unshift('#' + el.id); break; }
      }
      var parent = el.parentElement;
      if (!parent) { parts.unshift(tag); break; }
      var same = Array.prototype.filter.call(parent.children, function (c) { return c.tagName === el.tagName; });
      parts.unshift(same.length > 1 ? tag + ':nth-of-type(' + (same.indexOf(el) + 1) + ')' : tag);
      el = parent;
    }
    return parts.join(' > ');
  }

  function snippet(el) {
    if (!el || !el.outerHTML) return '';
    var html = el.outerHTML;
    var end = html.indexOf('>') + 1;
    var open = html.slice(0, end);
    if (open.length > 220) open = open.slice(0, 220) + '…>';
    var text = truncate(el.textContent, 60);
    return open + (text && !/^(img|input|br|hr|meta|link|area)$/i.test(el.tagName) ? text + '…' : '');
  }

  function style(el) { return el.ownerDocument.defaultView.getComputedStyle(el); }

  function isRendered(el) {
    if (!el.getClientRects || el.getClientRects().length === 0) return false;
    var cs = style(el);
    if (cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
    for (var p = el; p && p.nodeType === 1; p = p.parentElement) {
      var s = style(p);
      if (s.display === 'none' || parseFloat(s.opacity) === 0) return false;
    }
    return true;
  }

  function isAriaHidden(el) {
    for (var p = el; p && p.nodeType === 1; p = p.parentElement) {
      if (p.getAttribute('aria-hidden') === 'true' || p.hidden) return true;
    }
    return false;
  }

  /** 視覺上被藏起來但仍可被螢幕閱讀器讀到（sr-only 之類） */
  function isVisuallyHiddenText(el) {
    var r = el.getBoundingClientRect();
    if (r.width <= 2 || r.height <= 2) return true;
    var cs = style(el);
    if (cs.clip && cs.clip !== 'auto' && /rect\(\s*0/.test(cs.clip)) return true;
    if (cs.clipPath && /inset\(\s*50%/.test(cs.clipPath)) return true;
    var doc = el.ownerDocument, win = doc.defaultView;
    var sw = Math.max(doc.documentElement.scrollWidth, win.innerWidth);
    if (r.right < -1000 || r.left > sw + 1000 || r.bottom < -5000) return true;
    return false;
  }

  /* ---------- 可及名稱（簡化版 accname） ---------- */
  function textFromIds(doc, ids) {
    return norm(ids.split(/\s+/).map(function (id) {
      var t = doc.getElementById(id);
      return t ? nameFromContent(t, true) : '';
    }).join(' '));
  }

  function nameFromContent(el, includeHidden) {
    var out = '';
    el.childNodes.forEach(function (n) {
      if (n.nodeType === 3) out += n.nodeValue;
      else if (n.nodeType === 1) {
        if (!includeHidden && isAriaHidden(n)) return;
        var tag = n.tagName;
        if (tag === 'IMG' || (tag === 'INPUT' && n.type === 'image') || tag === 'AREA') out += ' ' + (n.getAttribute('aria-label') || n.getAttribute('alt') || '') + ' ';
        else if (tag === 'SVG' || tag === 'svg') {
          var t = n.querySelector('title');
          out += ' ' + (n.getAttribute('aria-label') || (t ? t.textContent : '')) + ' ';
        } else if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE') { /* skip */ }
        else if (n.getAttribute('aria-label')) out += ' ' + n.getAttribute('aria-label') + ' ';
        else out += ' ' + nameFromContent(n, includeHidden) + ' ';
      }
    });
    return norm(out);
  }

  function accName(el) {
    var doc = el.ownerDocument;
    var lb = el.getAttribute('aria-labelledby');
    if (lb) { var t = textFromIds(doc, lb); if (t) return t; }
    var al = norm(el.getAttribute('aria-label'));
    if (al) return al;
    var tag = el.tagName;
    if (tag === 'IMG' || tag === 'AREA' || (tag === 'INPUT' && el.type === 'image')) {
      if (el.hasAttribute('alt')) return norm(el.getAttribute('alt'));
    }
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
      var labels = el.labels ? Array.prototype.slice.call(el.labels) : [];
      var lt = norm(labels.map(function (l) { return nameFromContent(l); }).join(' '));
      if (lt) return lt;
      if (tag === 'INPUT' && /^(submit|reset|button)$/.test(el.type)) {
        if (el.value) return norm(el.value);
        if (el.type === 'submit') return '送出';
        if (el.type === 'reset') return '重設';
      }
    }
    if (/^(A|BUTTON|H[1-6]|SUMMARY|LEGEND|CAPTION|TH|TD|LI|LABEL|OPTION)$/.test(tag) ||
        /^(button|link|tab|menuitem|heading|option|checkbox|radio|switch|treeitem|cell)$/.test(el.getAttribute('role') || '')) {
      var c = nameFromContent(el);
      if (c) return c;
    }
    var title = norm(el.getAttribute('title'));
    if (title) return title;
    if (el.getAttribute('placeholder')) return norm(el.getAttribute('placeholder'));
    return '';
  }

  /* ---------- 色彩與對比 ---------- */
  function parseColor(str) {
    if (!str) return null;
    var m = str.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/);
    if (!m) {
      if (str === 'transparent') return [0, 0, 0, 0];
      return null;
    }
    var a = m[4] === undefined ? 1 : (m[4].slice(-1) === '%' ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
    return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), a];
  }
  function blend(fg, bg) { // fg over bg (bg opaque)
    var a = fg[3];
    return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1];
  }
  function luminance(c) {
    var v = [c[0], c[1], c[2]].map(function (x) {
      x /= 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function contrast(a, b) {
    var l1 = luminance(a), l2 = luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }
  function toHex(c) {
    return '#' + [c[0], c[1], c[2]].map(function (x) { var h = Math.round(x).toString(16); return h.length < 2 ? '0' + h : h; }).join('');
  }

  /** 取得元素實際背景色。若遇到背景圖片/漸層，回傳 {image:true} */
  function effectiveBackground(el) {
    var layers = [];
    for (var p = el; p && p.nodeType === 1; p = p.parentElement) {
      var cs = style(p);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return { image: true, el: p };
      var c = parseColor(cs.backgroundColor);
      if (c && c[3] > 0) {
        layers.push(c);
        if (c[3] >= 1) break;
      }
    }
    var bg = [255, 255, 255, 1]; // 畫布預設白色
    for (var i = layers.length - 1; i >= 0; i--) bg = blend(layers[i], bg);
    return { color: bg };
  }

  /* ---------- 主程式 ---------- */
  var GENERIC_LINK = /^(點這裡|點此|按這裡|按此|請點此|請點選|點選|這裡|此處|更多|更多\.*|more|more\.\.\.|read more|click here|click|here|link|連結|詳細|詳細內容|詳情|了解更多|閱讀更多|看更多|繼續閱讀|下載|download|>>|»|›|\+|\.\.\.|…)$/i;
  var SENSORY = /(左側|右側|左邊|右邊|左方|右方|上方|下方|紅色|綠色|藍色|黃色|圓形|方形|三角形)的?(按鈕|按鍵|圖示|圖案|欄位|連結|區塊|選項|方框)/;
  var NEW_WINDOW_HINT = /(新視窗|另開|新分頁|開新|new window|new tab|opens in)/i;
  var FOCUSABLE_SEL = 'a[href], area[href], button, input:not([type=hidden]), select, textarea, iframe, summary, [tabindex], [contenteditable=""], [contenteditable=true]';
  var CJK = /[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/;

  function run(doc, options) {
    options = options || {};
    doc = doc || document;
    var win = doc.defaultView;
    var results = [];
    var checked = {};   // 有執行過自動檢測的準則

    function mark(sc) { checked[sc] = true; }
    function add(sc, type, msg, el, extra) {
      mark(sc);
      var c = CRIT[sc];
      var r = {
        sc: sc, level: c.level, name: c.name, type: type, msg: msg,
        selector: el ? cssPath(el) : '', snippet: el ? snippet(el) : ''
      };
      if (extra) for (var k in extra) r[k] = extra[k];
      if (options.content) r.origin = el && el.closest && el.closest(options.content) ? 'content' : 'template';
      Object.defineProperty(r, 'el', { value: el || null, enumerable: false });
      results.push(r);
    }
    var body = doc.body;
    var scoped = !!options.scope;
    var root = scoped ? doc.querySelector(options.scope) : body;
    function all(sel) { return root ? Array.prototype.slice.call(root.querySelectorAll(sel)) : []; }
    var attachments = [];
    if (!body || !root) return finish();

    /* === 文件層級（只檢查部分區塊時略過） === */
    if (!scoped) {
    mark('2.4.2');
    var title = norm(doc.title);
    if (!title) add('2.4.2', 'fail', '網頁缺少 <title>，或標題是空的。', null);
    else if (/^(untitled|document|無標題|新網頁|index|home|page)$/i.test(title)) add('2.4.2', 'warn', '網頁標題「' + title + '」無法說明頁面主題。', null);

    mark('3.1.1');
    var lang = doc.documentElement.getAttribute('lang') || doc.documentElement.getAttribute('xml:lang');
    if (!lang) add('3.1.1', 'fail', '<html> 缺少 lang 屬性（中文網站應設定 lang="zh-Hant-TW" 或 "zh-TW"）。', doc.documentElement);
    else if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(lang)) add('3.1.1', 'fail', 'lang 屬性值「' + lang + '」不是有效的語言代碼。', doc.documentElement);

    mark('3.1.2');
    all('[lang]').forEach(function (el) {
      var l = el.getAttribute('lang');
      if (l && !/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(l)) add('3.1.2', 'fail', '局部語言 lang="' + l + '" 不是有效的語言代碼。', el);
    });

    // meta viewport
    mark('1.4.4');
    Array.prototype.slice.call(doc.querySelectorAll('meta[name=viewport]')).forEach(function (m) {
      var c = (m.getAttribute('content') || '').toLowerCase().replace(/\s/g, '');
      var max = c.match(/maximum-scale=([\d.]+)/);
      if (/user-scalable=(no|0)/.test(c) || (max && parseFloat(max[1]) < 2)) add('1.4.4', 'fail', 'meta viewport 禁止或限制使用者縮放（' + c + '）。', m);
    });

    // meta refresh
    mark('2.2.1'); mark('3.2.5'); mark('2.2.3');
    Array.prototype.slice.call(doc.querySelectorAll('meta[http-equiv]')).forEach(function (m) {
      if ((m.getAttribute('http-equiv') || '').toLowerCase() !== 'refresh') return;
      var c = m.getAttribute('content') || '';
      var sec = parseFloat(c);
      if (sec > 0) {
        add('2.2.1', 'fail', '使用 meta refresh 在 ' + sec + ' 秒後自動更新或轉址，使用者無法調整時間。', m);
        add('2.2.3', 'fail', '有時間限制的自動更新（meta refresh ' + sec + ' 秒）。', m);
      }
      add('3.2.5', 'fail', '使用 meta refresh 自動更新或轉址，不是由使用者主動觸發的變更。', m);
    });
    } // end !scoped

    // marquee / blink
    mark('2.2.2'); mark('2.3.2');
    all('marquee, blink').forEach(function (el) {
      add('2.2.2', 'fail', '使用 <' + el.tagName.toLowerCase() + '> 產生自動移動或閃爍的內容，且無法暫停。', el);
    });

    /* === 沒有翻譯的程式代碼（例如 title="mainPart.GA017_001"） === */
    mark('4.1.2');
    all('[title], [alt], [aria-label], [placeholder], [value]').forEach(function (el) {
      ['aria-label', 'alt', 'title', 'placeholder'].concat(/^(submit|button|reset)$/i.test(el.type || '') ? ['value'] : []).forEach(function (attr) {
        var v = norm(el.getAttribute(attr));
        if (v && /^[A-Za-z][\w-]*(\.[A-Za-z_][\w-]*)+$/.test(v) && /[._]\w*\d|[a-z][A-Z]|\.[a-z]+[A-Z_]/.test(v) && !/\.(com|tw|org|net|gov|edu|html?|php|aspx?|jpe?g|png|gif|svg|pdf|docx?|xlsx?)$/i.test(v)) {
          var target = el.matches('input, select, textarea') ? '3.3.2' : '4.1.2';
          add(target, 'fail', attr + '="' + v + '" 看起來是沒有翻譯的程式代碼（多語系鍵值），螢幕閱讀器會直接念出這串代碼。', el);
        }
      });
    });

    /* === 重複的 id 與 ARIA 參照 === */
    mark('4.1.1'); mark('4.1.2');
    var idMap = {};
    all('[id]').forEach(function (el) { (idMap[el.id] = idMap[el.id] || []).push(el); });
    Object.keys(idMap).forEach(function (id) {
      if (id && idMap[id].length > 1) add('4.1.1', 'fail', 'id="' + id + '" 重複出現 ' + idMap[id].length + ' 次。', idMap[id][1]);
    });
    all('[aria-labelledby], [aria-describedby], [aria-controls]').forEach(function (el) {
      ['aria-labelledby', 'aria-describedby', 'aria-controls'].forEach(function (attr) {
        var v = el.getAttribute(attr);
        if (!v) return;
        v.split(/\s+/).forEach(function (id) {
          if (id && !doc.getElementById(id)) add('4.1.2', 'fail', attr + ' 參照的 id="' + id + '" 不存在。', el);
        });
      });
    });

    /* === 圖片與非文字內容 === */
    mark('1.1.1'); mark('1.4.9');
    var textImages = 0;
    all('img').forEach(function (img) {
      if (isAriaHidden(img)) return;
      var role = img.getAttribute('role');
      if (role === 'presentation' || role === 'none') return;
      if (!img.hasAttribute('alt') && !img.getAttribute('aria-label') && !img.getAttribute('aria-labelledby')) {
        add('1.1.1', 'fail', '圖片缺少 alt 屬性（裝飾性圖片請用 alt=""）。', img);
        return;
      }
      var alt = norm(img.getAttribute('alt'));
      var src = (img.getAttribute('src') || '').split(/[?#]/)[0].split('/').pop();
      if (alt && (/\.(png|jpe?g|gif|svg|webp|bmp)$/i.test(alt) || (src && alt === src))) add('1.1.1', 'fail', '替代文字是檔名「' + alt + '」，沒有描述圖片內容。', img);
      else if (/^(圖片|圖|image|img|photo|picture|照片|icon|圖示|banner|logo)$/i.test(alt)) add('1.1.1', 'warn', '替代文字「' + alt + '」過於籠統，請描述圖片的內容或用途。', img);
      else if (alt.length > 150) add('1.1.1', 'warn', '替代文字過長（' + alt.length + ' 字），較長的說明建議改用文字段落或 aria-describedby。', img);
      if (alt && isRendered(img)) textImages++;
    });
    if (textImages > 0) add('1.4.9', 'warn', '頁面上有 ' + textImages + ' 張帶有替代文字的圖片。AAA 要求除了標誌（Logo）以外不得使用「文字圖像」，請逐一確認這些圖片不是用圖片呈現文字（例如圖片按鈕、橫幅標語）。', null);

    all('input[type=image]').forEach(function (el) {
      if (!accName(el)) add('1.1.1', 'fail', '圖片按鈕 <input type="image"> 缺少 alt。', el);
    });
    all('area').forEach(function (el) {
      if (el.hasAttribute('href') && !accName(el)) add('1.1.1', 'fail', '影像地圖 <area> 缺少 alt。', el);
    });
    all('[role=img]').forEach(function (el) {
      if (!isAriaHidden(el) && !accName(el) && !(el.tagName.toLowerCase() === 'svg' && el.querySelector('title'))) add('1.1.1', 'fail', 'role="img" 的元素缺少替代文字（aria-label 或 <title>）。', el);
    });
    all('object, embed').forEach(function (el) {
      if (isAriaHidden(el)) return;
      if (!accName(el) && !norm(el.textContent)) add('1.1.1', 'warn', '<' + el.tagName.toLowerCase() + '> 沒有替代內容。', el);
    });
    all('canvas').forEach(function (el) {
      if (isAriaHidden(el) || !isRendered(el)) return;
      if (!accName(el) && !norm(el.textContent)) add('1.1.1', 'warn', '<canvas> 沒有替代內容，若含有資訊（例如圖表）需提供文字說明。', el);
    });

    /* === 多媒體 === */
    mark('1.2.2'); mark('1.2.6'); mark('1.2.8'); mark('1.4.2'); mark('2.2.4');
    all('video').forEach(function (v) {
      var hasCap = v.querySelector('track[kind=captions], track[kind=subtitles]');
      if (!hasCap) add('1.2.2', 'warn', '<video> 沒有字幕軌（<track kind="captions">）。若影片有聲音，需提供同步字幕。', v);
      add('1.2.6', 'warn', '預錄影片需提供手語翻譯（AAA）。請確認此影片有手語版本。', v);
      add('1.2.8', 'warn', '預錄影片需提供完整的文字替代稿（AAA）。', v);
      if (v.autoplay && !v.muted) {
        add('1.4.2', 'fail', '影片會自動播放且有聲音，必須提供暫停或關閉聲音的方式（建議不要自動播放）。', v);
        add('2.2.4', 'fail', '自動播放的影片會干擾使用者（AAA 要求可延後或關閉干擾）。', v);
      }
    });
    all('audio').forEach(function (a) {
      if (a.autoplay) add('1.4.2', 'fail', '<audio> 會自動播放，必須提供停止或調整音量的機制（建議不要自動播放）。', a);
      add('1.2.8', 'warn', '預錄音訊需提供文字稿。', a);
    });
    all('iframe').forEach(function (f) {
      var src = f.getAttribute('src') || '';
      if (/youtube|youtu\.be|vimeo|facebook\.com\/plugins\/video/i.test(src)) {
        add('1.2.2', 'warn', '嵌入的影片：請確認有同步字幕。', f);
        add('1.2.6', 'warn', '嵌入的影片：請確認有手語翻譯（AAA）。', f);
        add('1.2.8', 'warn', '嵌入的影片：請確認有完整文字稿（AAA）。', f);
        if (/autoplay=1/.test(src)) add('1.4.2', 'fail', '嵌入影片設定 autoplay=1 自動播放。', f);
      }
    });

    /* === iframe === */
    all('iframe, frame').forEach(function (f) {
      if (isAriaHidden(f)) return;
      if (!norm(f.getAttribute('title')) && !accName(f)) add('4.1.2', 'fail', '<' + f.tagName.toLowerCase() + '> 缺少 title 屬性來說明其內容。', f);
    });

    /* === 表單 === */
    mark('3.3.2'); mark('1.3.5'); mark('3.2.2'); mark('1.3.1');
    var controls = all('input, select, textarea').filter(function (el) {
      return !/^(hidden|submit|reset|button|image)$/i.test(el.type || '') && !isAriaHidden(el);
    });
    controls.forEach(function (el) {
      var name = accName(el);
      var hasRealLabel = (el.labels && el.labels.length && norm(Array.prototype.map.call(el.labels, function (l) { return l.textContent; }).join(''))) ||
                         el.getAttribute('aria-label') || el.getAttribute('aria-labelledby');
      if (!name) add('3.3.2', 'fail', '表單欄位缺少標籤（請用 <label for> 或 aria-label）。', el);
      else if (!hasRealLabel && el.getAttribute('title')) add('3.3.2', 'warn', '表單欄位只用 title 當標籤，畫面上看不到標籤文字。', el);
      else if (!hasRealLabel && el.getAttribute('placeholder')) add('3.3.2', 'fail', '表單欄位只有 placeholder，沒有真正的標籤；輸入後提示就會消失。', el);

      var type = (el.type || '').toLowerCase();
      var nm = ((el.name || '') + ' ' + (el.id || '')).toLowerCase();
      var wantsAuto = type === 'email' || type === 'tel' || /(^|[\W_])(e?mail|phone|tel|mobile|name|username|address|zip|postal)([\W_]|$)/.test(nm);
      if (wantsAuto && !el.getAttribute('autocomplete') && type !== 'password') add('1.3.5', 'warn', '個人資料欄位建議設定 autocomplete（例如 email、tel、name）。', el);
    });
    all('select[onchange]').forEach(function (el) {
      add('3.2.2', 'warn', '<select> 有 onchange 事件：若選擇後會自動跳頁或送出，屬於未經確認的情境變更。', el);
    });
    var radioGroups = {};
    all('input[type=radio], input[type=checkbox]').forEach(function (el) {
      if (!el.name) return;
      var key = el.type + ':' + el.name;
      (radioGroups[key] = radioGroups[key] || []).push(el);
    });
    Object.keys(radioGroups).forEach(function (k) {
      var g = radioGroups[k];
      if (g.length < 2) return;
      var grouped = g[0].closest('fieldset, [role=radiogroup], [role=group]');
      if (!grouped) add('1.3.1', 'warn', '一組選項（name="' + g[0].name + '"）沒有用 <fieldset> + <legend> 群組並說明題目。', g[0]);
    });
    var forms = all('form');
    forms.forEach(function (f) {
      var hasSubmit = f.querySelector('button:not([type=button]):not([type=reset]), input[type=submit], input[type=image]');
      if (!hasSubmit) add('3.2.2', 'warn', '表單沒有送出按鈕，可能依賴輸入時自動送出。', f);
    });
    if (forms.length || controls.length) {
      mark('3.3.5'); mark('3.3.6');
      add('3.3.5', 'warn', '頁面有表單：AAA 要求提供依情境的協助（例如欄位填寫說明、範例格式）。', forms[0] || controls[0]);
      add('3.3.6', 'warn', '頁面有表單：AAA 要求所有送出資料的表單都可以檢查、確認或撤回。', forms[0] || controls[0]);
    }

    /* === 按鈕與連結 === */
    mark('2.4.4'); mark('2.4.9'); mark('2.5.3'); mark('2.1.1'); mark('2.1.3');
    all('button, [role=button], input[type=submit], input[type=button], input[type=reset]').forEach(function (el) {
      if (isAriaHidden(el)) return;
      if (!accName(el)) add('4.1.2', 'fail', '按鈕沒有可及名稱（沒有文字、aria-label 或 title）。', el);
    });
    var linkTexts = {};
    all('a[href], area[href], [role=link]').forEach(function (a) {
      if (isAriaHidden(a) || a.tagName === 'AREA') return;
      var name = accName(a);
      var visible = norm(a.textContent);
      if (!name) { add('2.4.4', 'fail', '連結沒有文字（也沒有圖片 alt 或 aria-label），無法得知連結目的。', a); return; }
      if (GENERIC_LINK.test(visible) && GENERIC_LINK.test(name)) {
        add('2.4.9', 'fail', '連結文字「' + visible + '」無法單獨說明目的（AAA 要求只看連結文字就能理解）。', a);
        add('2.4.4', 'warn', '連結文字「' + visible + '」過於籠統，請確認上下文能說明目的。', a);
      }
      var href = a.getAttribute('href');
      if (href && !/^(#|javascript:)/i.test(href)) {
        var key = name.toLowerCase();
        (linkTexts[key] = linkTexts[key] || {}); linkTexts[key][a.href] = a;
      }
      if (/^javascript:/i.test(href || '') && !a.getAttribute('role')) add('4.1.2', 'warn', '使用 href="javascript:" 的連結，實際上是按鈕，建議改用 <button>。', a);
      if (a.getAttribute('target') === '_blank') {
        var hint = name + ' ' + (a.getAttribute('title') || '');
        if (!NEW_WINDOW_HINT.test(hint)) add('3.2.5', 'warn', '連結會開啟新視窗（target="_blank"），但沒有事先告知使用者（例如在文字或 title 加上「另開新視窗」）。', a);
      }
    });
    Object.keys(linkTexts).forEach(function (t) {
      var hrefs = Object.keys(linkTexts[t]);
      if (hrefs.length > 1 && t.length < 30) add('2.4.9', 'warn', '相同的連結文字「' + t + '」指向 ' + hrefs.length + ' 個不同網址，使用者無法區分。', linkTexts[t][hrefs[1]]);
    });
    // 名稱中的標籤
    all('a[aria-label], button[aria-label], [role=button][aria-label], [role=link][aria-label]').forEach(function (el) {
      var visible = norm(el.textContent);
      var label = norm(el.getAttribute('aria-label'));
      if (visible && visible.length <= 40 && label.toLowerCase().indexOf(visible.toLowerCase()) === -1) add('2.5.3', 'fail', 'aria-label「' + label + '」沒有包含畫面上看到的文字「' + visible + '」，語音控制使用者會無法操作。', el);
    });
    // 只能用滑鼠的互動
    all('[onclick], [onmousedown], [onmouseup], [ondblclick]').forEach(function (el) {
      if (el.matches(FOCUSABLE_SEL) || el.tagName === 'LABEL' || el.tagName === 'BODY' || el.tagName === 'HTML' || el.tagName === 'OPTION') return;
      if (el.closest('a[href], button, label')) return;
      add('2.1.1', 'fail', '<' + el.tagName.toLowerCase() + '> 有滑鼠點擊事件，但無法用鍵盤聚焦或操作（請改用 <button>，或加上 tabindex="0"、role 與鍵盤事件）。', el);
      add('2.1.3', 'fail', '有無法用鍵盤操作的功能（AAA 不允許任何例外）。', el);
    });
    all('[onmouseover]').forEach(function (el) {
      if (!el.getAttribute('onfocus') && !el.matches(FOCUSABLE_SEL)) add('2.1.1', 'warn', '使用 onmouseover 顯示內容，請確認鍵盤使用者也能取得相同內容（onfocus）。', el);
    });

    /* === 焦點順序與焦點可見 === */
    mark('2.4.3'); mark('2.4.7');
    all('[tabindex]').forEach(function (el) {
      var t = parseInt(el.getAttribute('tabindex'), 10);
      if (t > 0) add('2.4.3', 'warn', 'tabindex="' + t + '" 大於 0 會打亂自然的焦點順序。', el);
    });
    if (!scoped) checkFocusStyles(doc, add);

    /* === 略過區塊、地標 === */
    if (!scoped) {
    mark('2.4.1');
    var hasMain = doc.querySelector('main, [role=main]');
    var firstLinks = all('a[href]').slice(0, 5);
    var skip = firstLinks.filter(function (a) { var h = a.getAttribute('href'); return h && h.charAt(0) === '#' && h.length > 1; })[0];
    var accesskey = doc.querySelector('[accesskey]');
    if (skip) {
      var target = doc.getElementById(decodeURIComponent(skip.getAttribute('href').slice(1))) || doc.getElementsByName(decodeURIComponent(skip.getAttribute('href').slice(1)))[0];
      if (!target) add('2.4.1', 'fail', '跳到主要內容的連結指向「' + skip.getAttribute('href') + '」，但頁面上找不到這個錨點。', skip);
    }
    if (!skip && !accesskey) add('2.4.1', 'fail', '頁面開頭沒有「跳到主要內容」的連結，也沒有導盲磚（accesskey）。', null);
    if (!hasMain) add('1.3.1', 'warn', '頁面沒有 <main> 地標，螢幕閱讀器使用者無法快速跳到主要內容。', null);
    } // end !scoped

    /* === 標題結構 === */
    mark('2.4.6'); mark('2.4.10');
    var headings = all('h1, h2, h3, h4, h5, h6, [role=heading]').filter(function (h) { return !isAriaHidden(h); });
    if (!headings.length) { if (!scoped) add('2.4.10', 'fail', '頁面沒有任何標題（h1–h6），內容沒有用章節標題組織。', null); }
    else {
      if (!scoped && !headings.some(function (h) { return h.tagName === 'H1' || h.getAttribute('aria-level') === '1'; })) add('1.3.1', 'warn', '頁面沒有 <h1> 主標題。', null);
      var prev = 0;
      headings.forEach(function (h) {
        var lvl = h.tagName.charAt(0) === 'H' ? parseInt(h.tagName.charAt(1), 10) : parseInt(h.getAttribute('aria-level') || '2', 10);
        if (!accName(h)) add('2.4.6', 'fail', '<' + h.tagName.toLowerCase() + '> 標題是空的。', h);
        if (prev && lvl > prev + 1) add('1.3.1', 'warn', '標題層級跳級：從 h' + prev + ' 直接跳到 h' + lvl + '。', h);
        prev = lvl;
      });
    }

    /* === 表格、清單 === */
    all('table').forEach(function (t) {
      var role = t.getAttribute('role');
      if (role === 'presentation' || role === 'none') return;
      var rows = t.rows ? t.rows.length : 0;
      var hasTh = t.querySelector('th, [role=columnheader], [role=rowheader]');
      if (rows > 1 && !hasTh) add('1.3.1', 'warn', '資料表格沒有標題儲存格 <th>。若是排版用表格，請加上 role="presentation"。', t);
      if (hasTh && t.querySelector('table')) add('1.3.1', 'warn', '表格內又有巢狀表格，結構難以理解。', t);
    });
    all('li').forEach(function (li) {
      var p = li.parentElement;
      if (p && !/^(UL|OL|MENU)$/.test(p.tagName) && !/^(list|menu|menubar|tablist)$/.test(p.getAttribute('role') || '')) add('1.3.1', 'fail', '<li> 不在 <ul>、<ol> 或 <menu> 裡面。', li);
    });
    all('dt, dd').forEach(function (el) {
      var p = el.parentElement;
      if (p && p.tagName !== 'DL' && !(p.tagName === 'DIV' && p.parentElement && p.parentElement.tagName === 'DL')) add('1.3.1', 'fail', '<' + el.tagName.toLowerCase() + '> 不在 <dl> 裡面。', el);
    });

    /* === 位置、多種方式 === */
    if (!scoped) {
    mark('2.4.8'); mark('2.4.5');
    var crumb = doc.querySelector('[aria-label*=breadcrumb i], [aria-label*=麵包屑], [aria-label*=目前位置], [aria-label*=您在這裡], [class*=breadcrumb i], [id*=breadcrumb i], [class*=crumb i], [aria-current=page], [aria-current=location]');
    var crumbText = /(目前位置|您的位置|現在位置|您在這裡|所在位置|首頁\s*[>›»\/])/;
    if (!crumb && !crumbText.test(body.innerText || body.textContent || '')) add('2.4.8', 'fail', '找不到麵包屑或「目前位置」資訊，使用者無法得知自己在網站中的位置（AAA）。', null);
    var search = doc.querySelector('[role=search], input[type=search], form[action*=search i], input[name*=search i], input[name*=keyword i], input[name=q]');
    var sitemap = Array.prototype.slice.call(doc.querySelectorAll('a[href]')).some(function (a) { return /(網站導覽|網站地圖|sitemap|site map)/i.test(norm(a.textContent) + ' ' + (a.getAttribute('href') || '')); });
    if (!search && !sitemap) add('2.4.5', 'warn', '找不到站內搜尋或網站導覽（Sitemap），請確認有多種方式可以找到頁面。', null);
    } // end !scoped

    /* === 縮寫 === */
    mark('3.1.4');
    all('abbr').forEach(function (el) {
      if (!el.getAttribute('title')) add('3.1.4', 'warn', '<abbr> 沒有 title 說明完整名稱。', el);
    });

    /* === 文字層級：對比、視覺呈現、感官特性 === */
    mark('1.4.3'); mark('1.4.6'); mark('1.4.8'); mark('1.3.3'); mark('1.4.1');
    var textEls = collectTextElements(doc, root);
    var bgImageCount = 0, bgImageExample = null;
    var abbrSet = {};
    var limit = options.maxTextElements || 4000;
    textEls.slice(0, limit).forEach(function (el) {
      var cs = style(el);
      var text = directText(el);
      if (el.closest('[disabled], [aria-disabled=true]')) return;

      // --- 對比 ---
      var fg = parseColor(cs.color);
      if (fg && !isVisuallyHiddenText(el)) {
        var bgInfo = effectiveBackground(el);
        if (bgInfo.image) {
          bgImageCount++; if (!bgImageExample) bgImageExample = el;
        } else {
          var fgc = fg[3] < 1 ? blend(fg, bgInfo.color) : fg;
          var ratio = contrast(fgc, bgInfo.color);
          var fs = parseFloat(cs.fontSize);
          var bold = parseInt(cs.fontWeight, 10) >= 700 || cs.fontWeight === 'bold';
          var large = fs >= 24 || (bold && fs >= 18.66);
          var aa = large ? 3 : 4.5, aaa = large ? 4.5 : 7;
          var info = '文字 ' + toHex(fgc) + ' / 背景 ' + toHex(bgInfo.color) + '，對比 ' + ratio.toFixed(2) + ':1（' + (large ? '大字' : '一般文字') + ' ' + fs.toFixed(0) + 'px）';
          var extra = { ratio: Math.round(ratio * 100) / 100, fg: toHex(fgc), bg: toHex(bgInfo.color) };
          if (ratio < aa) {
            add('1.4.3', 'fail', info + '，低於 AA 標準 ' + aa + ':1。', el, extra);
            add('1.4.6', 'fail', info + '，低於 AAA 標準 ' + aaa + ':1。', el, extra);
          } else if (ratio < aaa) {
            add('1.4.6', 'fail', info + '，低於 AAA 標準 ' + aaa + ':1。', el, extra);
          }
        }
      }

      // --- 連結僅靠顏色區分 ---
      if (el.tagName === 'A' && cs.display === 'inline' && !hasUnderline(el) && !el.querySelector('img')) {
        var par = el.parentElement;
        if (par && norm(directText(par)).length > 20) {
          var pcs = style(par);
          var pc = parseColor(pcs.color), ac = parseColor(cs.color);
          if (pc && ac && contrast(pc, ac) < 3 && parseInt(cs.fontWeight, 10) === parseInt(pcs.fontWeight, 10)) add('1.4.1', 'fail', '段落中的連結沒有底線，且與周圍文字的色差不足 3:1，只能靠顏色辨識。', el);
        }
      }

      // --- 感官特性 ---
      var m = text.match(SENSORY);
      if (m) add('1.3.3', 'warn', '說明文字「' + m[0] + '」依賴位置、顏色或形狀，請另外加上文字名稱。', el);

      // --- 縮寫收集 ---
      if (!el.closest('abbr, code, pre, script, style')) {
        (text.match(/\b[A-Z]{2,6}s?\b/g) || []).forEach(function (w) { if (!abbrSet[w]) abbrSet[w] = el; });
      }
    });
    if (bgImageCount) add('1.4.3', 'warn', '有 ' + bgImageCount + ' 處文字放在背景圖片或漸層上，無法自動計算對比，請人工確認（AA 4.5:1、AAA 7:1）。', bgImageExample);
    var abbrs = Object.keys(abbrSet);
    if (abbrs.length) add('3.1.4', 'warn', '偵測到可能的英文縮寫：' + abbrs.slice(0, 20).join('、') + (abbrs.length > 20 ? ' 等 ' + abbrs.length + ' 個' : '') + '。AAA 要求提供縮寫的完整名稱（例如 <abbr title="…">）。', abbrSet[abbrs[0]]);

    // --- 視覺呈現 1.4.8（段落） ---
    var blocks = all('p, li, dd, blockquote, td, article > div, section > div, .content, [class*=content]').filter(function (el) {
      if (!isRendered(el) || isAriaHidden(el)) return false;
      var t = norm(el.innerText || el.textContent);
      if (t.length < 40) return false;
      // 版面容器（裡面主要是其他區塊）不是段落
      if (el.tagName !== 'P' && directText(el).length < 20) return false;
      return true;
    });
    var justifyN = 0, lhN = 0, widthN = 0, spacingN = 0;
    var justifyEx, lhEx, widthEx, spacingEx;
    blocks.forEach(function (el) {
      var cs = style(el);
      var fs = parseFloat(cs.fontSize) || 16;
      if (cs.textAlign === 'justify') { justifyN++; justifyEx = justifyEx || el; }
      var lh = cs.lineHeight === 'normal' ? 1.2 * fs : parseFloat(cs.lineHeight);
      if (lh / fs < 1.45) { lhN++; lhEx = lhEx || el; }
      var w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var t = norm(el.innerText || el.textContent);
      var cjk = CJK.test(t.slice(0, 50));
      var maxEm = 40; // 約 80 個英文字元或 40 個中日韓文字
      if (w / fs > maxEm + 1 && t.length > (cjk ? 40 : 80) && el.getClientRects().length && el.getBoundingClientRect().height > lh * 1.5) { widthN++; widthEx = widthEx || el; }
      if (el.tagName === 'P' && el.nextElementSibling && el.nextElementSibling.tagName === 'P') {
        var gap = Math.max(parseFloat(cs.marginBottom) || 0, parseFloat(style(el.nextElementSibling).marginTop) || 0);
        if (gap < lh * 0.5) { spacingN++; spacingEx = spacingEx || el; }
      }
    });
    if (justifyN) add('1.4.8', 'fail', justifyN + ' 個段落使用左右對齊（text-align: justify），會造成字距不均，AAA 不允許。', justifyEx);
    if (lhN) add('1.4.8', 'fail', lhN + ' 個段落行距小於 1.5 倍（AAA 要求段落內行距至少 1.5 倍）。', lhEx);
    if (widthN) add('1.4.8', 'fail', widthN + ' 個段落每行過寬（超過約 80 個英文字元或 40 個中文字），AAA 要求每行不超過此寬度。', widthEx);
    if (spacingN) add('1.4.8', 'warn', spacingN + ' 個段落之間的間距過小（AAA 要求段落間距至少為行距的 1.5 倍）。', spacingEx);

    /* === 目標尺寸 2.5.5 === */
    mark('2.5.5');
    var small = [];
    all('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=checkbox], [role=radio], [role=tab], [role=menuitem], [onclick]').forEach(function (el) {
      if (isAriaHidden(el) || !isRendered(el)) return;
      var r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.width >= 44 && r.height >= 44) return;
      var cs = style(el);
      // 例外：段落內的行內連結
      if (el.tagName === 'A' && cs.display === 'inline') {
        var p = el.parentElement;
        if (p && norm(directText(p)).length > 0) return;
      }
      if (isVisuallyHiddenText(el)) return;
      // checkbox / radio 若有 label 包住且 label 夠大，視為通過
      if ((el.type === 'checkbox' || el.type === 'radio') && el.labels && el.labels.length) {
        var lr = el.labels[0].getBoundingClientRect();
        if (lr.width >= 44 && lr.height >= 44) return;
      }
      small.push({ el: el, w: Math.round(r.width), h: Math.round(r.height) });
    });
    small.forEach(function (s) {
      add('2.5.5', 'fail', '可點擊目標只有 ' + s.w + '×' + s.h + ' px，AAA 要求至少 44×44 px。', s.el);
    });

    /* === 動畫 2.3.3 === */
    mark('2.3.3');
    if (!scoped) try {
      var anims = doc.getAnimations ? doc.getAnimations() : [];
      var running = anims.filter(function (a) { return a.playState === 'running'; });
      if (running.length && !hasReducedMotionRule(doc)) {
        var t = running[0].effect && running[0].effect.target;
        add('2.3.3', 'warn', '頁面有 ' + running.length + ' 個正在執行的動畫，但 CSS 沒有 @media (prefers-reduced-motion) 設定，使用者無法關閉動畫。', t && t.nodeType === 1 ? t : null);
      }
    } catch (e) { /* ignore */ }

    /* === 文字圖像 1.4.5：大張圖片常是海報、公文截圖 === */
    mark('1.4.5');
    var bigImgs = all('img').filter(function (img) {
      if (isAriaHidden(img) || !isRendered(img)) return false;
      var r = img.getBoundingClientRect();
      return r.width >= 200 && r.height >= 150 && !img.closest('header, nav, [class*=logo i], [class*=carousel i], [class*=banner i]');
    });
    if (scoped) bigImgs.forEach(function (img) {
      add('1.4.5', 'warn', '內文有一張 ' + Math.round(img.getBoundingClientRect().width) + '×' + Math.round(img.getBoundingClientRect().height) + ' 的圖片。如果圖片裡是文字（海報、公文、表格截圖），內文必須另外提供相同的文字內容。替代文字：「' + truncate(img.getAttribute('alt') || '（無）', 60) + '」', img);
    });
    else if (bigImgs.length) add('1.4.5', 'warn', '頁面上有 ' + bigImgs.length + ' 張較大的圖片，請確認不是用圖片呈現文字（海報、公文截圖等）。', bigImgs[0]);

    /* === 附件（PDF、Word 等，需人工確認） === */
    all('a[href]').forEach(function (a) {
      var href = a.getAttribute('href') || '';
      var name = norm(a.textContent) || href;
      var m = (href.split(/[?#]/)[0] + ' ' + name).match(/\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|zip|rar|7z|jpe?g|png)\b/i);
      if (m) attachments.push({ type: m[1].toLowerCase().replace('jpeg', 'jpg'), name: truncate(name, 80), href: a.href });
    });

    /* === 校內規定：公告內文不可直接出現網址，應以文字設定超連結（不是 WCAG 準則，另外列出） === */
    var urls = findUrls(options.content && !(root.matches && root.matches(options.content))
      ? Array.prototype.slice.call(root.querySelectorAll(options.content)) : [root]);

    /* === 重排 1.4.10（需由外部在 320px 寬度量測後傳入） === */
    if (options.reflow && !scoped) {
      mark('1.4.10');
      if (options.reflow.scrollWidth > options.reflow.width + 2) add('1.4.10', 'fail', '在 ' + options.reflow.width + 'px 寬度（相當於 1280px 放大 400%）時出現水平捲軸，內容寬度 ' + options.reflow.scrollWidth + 'px。', null);
    }

    /* === 輪播與自動更新的內容（常見於首頁） === */
    all('[class*=carousel i], [class*=slider i], [class*=swiper i], [class*=slick i], [class*=marquee i], [class*=ticker i]').slice(0, 1).forEach(function (el) {
      if (!isRendered(el)) return;
      var hasPause = Array.prototype.some.call(el.querySelectorAll('button, [role=button], a'), function (b) {
          return /(暫停|停止|pause|stop)/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('title') || '') + ' ' + b.className);
        }) ||
        /(暫停|停止|pause|stop)/i.test(norm(el.textContent).slice(0, 2000));
      if (!hasPause) add('2.2.2', 'warn', '偵測到輪播／跑馬燈區塊，請確認它會自動輪播時有提供暫停按鈕。', el);
    });

    return finish();

    function finish() {
      var order = { fail: 0, warn: 1 };
      results.sort(function (a, b) {
        return compareSc(a.sc, b.sc) || order[a.type] - order[b.type];
      });
      var status = CRITERIA.map(function (c) {
        var rs = results.filter(function (r) { return r.sc === c.sc; });
        var st;
        if (rs.some(function (r) { return r.type === 'fail'; })) st = 'fail';
        else if (rs.length) st = 'warn';
        else if (checked[c.sc] && c.mode === 'auto') st = 'pass';
        else if (checked[c.sc]) st = 'pass-partial';
        else st = 'manual';
        return { sc: c.sc, level: c.level, name: c.name, mode: c.mode, status: st,
          fails: rs.filter(function (r) { return r.type === 'fail'; }).length,
          warns: rs.filter(function (r) { return r.type === 'warn'; }).length };
      });
      return {
        url: (doc.location && doc.location.href) || '',
        title: norm(doc.title),
        scope: options.scope || '',
        scopeFound: !options.scope || !!root,
        attachments: attachments,
        urls: urls || [],
        date: new Date().toISOString(),
        results: results,
        criteria: status,
        summary: summarize(status)
      };
    }
  }

  function summarize(status) {
    var s = {};
    ['A', 'AA', 'AAA'].forEach(function (target) {
      var inScope = status.filter(function (c) { return LEVEL_RANK[c.level] <= LEVEL_RANK[target]; });
      s[target] = {
        total: inScope.length,
        fail: inScope.filter(function (c) { return c.status === 'fail'; }).length,
        warn: inScope.filter(function (c) { return c.status === 'warn'; }).length,
        pass: inScope.filter(function (c) { return c.status === 'pass' || c.status === 'pass-partial'; }).length,
        manual: inScope.filter(function (c) { return c.status === 'manual'; }).length
      };
    });
    return s;
  }

  function compareSc(a, b) {
    var x = a.split('.').map(Number), y = b.split('.').map(Number);
    for (var i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
    return 0;
  }

  // 連結是否看得到底線：連結本身、連結裡的文字（<a><u>…</u></a>）或外層（<u><a>…</a></u>）有底線都算
  function hasUnderline(a) {
    var ul = function (e) { return style(e).textDecorationLine.indexOf('underline') !== -1; };
    if (ul(a)) return true;
    for (var p = a.parentElement, i = 0; p && i < 3 && !/^(P|DIV|LI|TD|BODY)$/.test(p.tagName); p = p.parentElement, i++) if (ul(p)) return true;
    var kids = a.querySelectorAll('*');
    if (!kids.length) return false;
    var txt = norm(a.textContent), covered = '';
    Array.prototype.forEach.call(kids, function (k) { if (ul(k)) covered += norm(k.textContent); });
    return covered.length >= txt.length * 0.8;
  }

  // 找出文字中直接出現的網址（含全形冒號、短網址，以及 xxx.gov.tw/… 這類沒有 http 的寫法）
  var URL_TAIL = '[^\\s<>"\'()（）「」『』【】，。、；！？]';
  var URL_RE = new RegExp([
    '(?:https?\\s*[:：]\\s*[/／]{2}|www\\.)' + URL_TAIL + '+',
    '\\b[a-z0-9-]+(?:\\.[a-z0-9-]+)+\\.(?:tw|com|org|net|gov|edu|io|cc|me)\\b(?:/' + URL_TAIL + '*)?',
    '\\b[a-z0-9-]+\\.(?:com|org|net|tw|gle|ly|cc|gl|io|is|gd|me)/' + URL_TAIL + '*'
  ].join('|'), 'gi');
  function findUrls(roots) {
    var out = [], seen = {};
    roots.forEach(function (r) {
      var doc = r.ownerDocument;
      var w = doc.createTreeWalker(r, 4 /* NodeFilter.SHOW_TEXT */, null);
      for (var n = w.nextNode(); n; n = w.nextNode()) {
        var el = n.parentElement;
        if (!el || el.closest('script, style, noscript, [hidden], [aria-hidden=true]') || !isRendered(el)) continue;
        var t = n.nodeValue, m;
        URL_RE.lastIndex = 0;
        while ((m = URL_RE.exec(t))) {
          if (t.charAt(m.index - 1) === '@' || t.charAt(m.index + m[0].length) === '@') continue; // 電子郵件
          var u = m[0].replace(/[.:：/]+$/, '');
          if (u.length < 6) continue;
          var link = el.closest('a[href]');
          var key = cssPath(el) + '|' + u;
          if (seen[key]) continue;
          seen[key] = 1;
          out.push({ text: truncate(u, 120), linked: !!link, selector: cssPath(link || el), snippet: snippet(link || el) });
        }
      }
    });
    return out;
  }

  function directText(el) {
    var t = '';
    el.childNodes.forEach(function (n) { if (n.nodeType === 3) t += n.nodeValue; });
    return norm(t);
  }

  function collectTextElements(doc, root) {
    var out = [];
    var walker = doc.createTreeWalker(root || doc.body, 1 /* SHOW_ELEMENT */, null);
    var el = walker.currentNode;
    while (el) {
      if (el.nodeType === 1 && !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|svg|OPTION|TITLE)$/.test(el.tagName) && directText(el) && !isAriaHidden(el) && isRendered(el)) out.push(el);
      el = walker.nextNode();
    }
    return out;
  }

  function eachRule(doc, fn) {
    Array.prototype.forEach.call(doc.styleSheets, function (sheet) {
      var rules;
      try { rules = sheet.cssRules; } catch (e) { return; } // 跨網域樣式表無法讀取
      if (!rules) return;
      (function walk(list, media) {
        Array.prototype.forEach.call(list, function (r) {
          if (r.cssRules && r.type !== 1) walk(r.cssRules, r.conditionText || (r.media && r.media.mediaText) || media);
          else fn(r, media);
          if (r.type === 4 || r.type === 12) fn(r, r.conditionText || (r.media && r.media.mediaText));
        });
      })(rules, '');
    });
  }

  function hasReducedMotionRule(doc) {
    var found = false;
    eachRule(doc, function (r, media) { if (media && /prefers-reduced-motion/.test(media)) found = true; });
    return found;
  }

  function checkFocusStyles(doc, add) {
    var bad = [];
    eachRule(doc, function (r) {
      if (r.type !== 1 || !r.selectorText || !r.style) return;
      var st = r.style;
      var removes = st.outlineStyle === 'none' || st.outline === 'none' || st.outline === '0' || st.outlineWidth === '0px' || st.outline === '0px';
      if (!removes) return;
      var sel = r.selectorText;
      var global = /(^|,)\s*(\*|a|button|input|:focus)\s*(,|$)/.test(sel);
      if (/:focus(?!-visible)/.test(sel) || global) {
        var replacement = st.boxShadow || st.borderColor || st.backgroundColor || st.textDecoration || st.borderBottom;
        if (!replacement) bad.push(sel);
      }
    });
    if (bad.length) add('2.4.7', 'warn', 'CSS 移除了聚焦外框（outline: none），同一條規則內沒有替代樣式（請確認其他規則有提供明顯的焦點樣式）：' + bad.slice(0, 5).join('、') + (bad.length > 5 ? ' 等 ' + bad.length + ' 條規則' : '') + '。鍵盤使用者會看不到焦點位置。', null);
  }

  /* ---------- 在目前頁面執行並顯示浮動報告 ---------- */
  function runOnPage(target) {
    target = target || 'AAA';
    var report = run(document);
    var inScope = report.results.filter(function (r) { return LEVEL_RANK[r.level] <= LEVEL_RANK[target]; });
    var old = document.getElementById('__aaa_panel');
    if (old) old.remove();
    var panel = document.createElement('div');
    panel.id = '__aaa_panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '無障礙檢測報告');
    panel.style.cssText = 'all:initial;position:fixed;z-index:2147483647;top:12px;right:12px;width:min(460px,95vw);max-height:85vh;overflow:auto;background:#fff;color:#111;border:2px solid #111;border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,.35);font:15px/1.6 system-ui,"Microsoft JhengHei",sans-serif;padding:16px;';
    var s = report.summary[target];
    var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var html = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><strong style="font-size:18px">' + target + ' 無障礙檢測</strong>' +
      '<button type="button" id="__aaa_close" style="min-width:44px;min-height:44px;font:inherit;border:1px solid #111;background:#fff;border-radius:6px;cursor:pointer">關閉</button></div>' +
      '<p style="margin:8px 0">準則：<b style="color:#a00">未通過 ' + s.fail + '</b>、<b style="color:#7a4b00">需確認 ' + s.warn + '</b>、<b style="color:#05601f">自動檢測通過 ' + s.pass + '</b>、需人工檢查 ' + s.manual + '（共 ' + s.total + ' 項）</p>' +
      '<p style="margin:0 0 8px;font-size:13px">點選項目可在頁面上標示元素。完整清單也已輸出到主控台（console）。</p><ol style="padding-left:20px;margin:0">';
    inScope.forEach(function (r, i) {
      html += '<li style="margin:6px 0"><a href="#" data-i="' + i + '" style="color:' + (r.type === 'fail' ? '#a00' : '#7a4b00') + ';text-decoration:underline">' +
        '[' + (r.type === 'fail' ? '未通過' : '需確認') + '] ' + r.sc + ' ' + esc(r.name) + '（' + r.level + '）</a><br><span>' + esc(r.msg) + '</span></li>';
    });
    html += '</ol>';
    panel.innerHTML = html;
    document.body.appendChild(panel);
    panel.querySelector('#__aaa_close').onclick = function () { panel.remove(); clearHighlight(); };
    panel.querySelectorAll('a[data-i]').forEach(function (a) {
      a.onclick = function (e) {
        e.preventDefault();
        var r = inScope[+a.getAttribute('data-i')];
        if (r.el) highlight(r.el);
      };
    });
    if (window.console && console.table) {
      console.table(inScope.map(function (r) { return { 準則: r.sc, 等級: r.level, 名稱: r.name, 結果: r.type === 'fail' ? '未通過' : '需確認', 說明: r.msg, 元素: r.selector }; }));
    }
    return report;
  }

  var lastHl = null;
  function clearHighlight() {
    if (lastHl) { lastHl.el.style.outline = lastHl.outline; lastHl.el.style.outlineOffset = lastHl.offset; lastHl = null; }
  }
  function highlight(el) {
    clearHighlight();
    lastHl = { el: el, outline: el.style.outline, offset: el.style.outlineOffset };
    el.style.outline = '4px solid #e00';
    el.style.outlineOffset = '2px';
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  return { run: run, runOnPage: runOnPage, highlight: highlight, clearHighlight: clearHighlight, CRITERIA: CRITERIA, LEVEL_RANK: LEVEL_RANK, version: '1.0.0' };
}

if (typeof window !== 'undefined') window.AAAChecker = AAACheckerFactory();
