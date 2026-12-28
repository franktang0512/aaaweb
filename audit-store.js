/*!
 * 抽查紀錄的瀏覽器儲存（IndexedDB）。
 * 用在 GitHub Pages 版：抽查結果只存在這台電腦的這個瀏覽器裡，不會上傳到任何地方。
 */
var AuditStore = (function () {
  'use strict';
  var DB = 'aaaweb-audits', STORE = 'audits';
  var dbp = null;
  function db() {
    if (!dbp) dbp = new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(STORE, { keyPath: 'id' }); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (resolve, reject) {
        var t = d.transaction(STORE, mode), s = t.objectStore(STORE), out;
        var r = fn(s);
        if (r) r.onsuccess = function () { out = r.result; };
        t.oncomplete = function () { resolve(out); };
        t.onerror = t.onabort = function () { reject(t.error); };
      });
    });
  }
  function get(id) { return tx('readonly', function (s) { return s.get(id); }); }
  function put(a) { return tx('readwrite', function (s) { s.put(a); }); }
  function del(id) { return tx('readwrite', function (s) { s.delete(id); }); }
  function all() { return tx('readonly', function (s) { return s.getAll(); }); }

  // 檢查從學校網站傳來（或匯入檔案）的資料格式，避免壞掉的資料進來
  function valid(a) {
    return a && typeof a.id === 'string' && a.info && typeof a.info.month === 'string' && Array.isArray(a.rows) &&
      a.rows.every(function (r) { return r && typeof r.file === 'string' && Array.isArray(r.fails) && Array.isArray(r.warns) && Array.isArray(r.attachments); });
  }
  // 存入抽查結果；同一次抽查重新匯入時保留原本的人工判定
  function save(a) {
    if (!valid(a)) return Promise.reject(new Error('檔案格式不正確，不是抽查結果檔。'));
    return get(a.id).then(function (old) {
      if (old) {
        var notes = {};
        old.rows.forEach(function (r) { if (r.note && (r.note.verdict || r.note.text)) notes[r.file] = r.note; });
        a.rows.forEach(function (r) { if (notes[r.file] && !(r.note && (r.note.verdict || r.note.text))) r.note = notes[r.file]; });
      }
      a.rows.forEach(function (r) { r.note = r.note || { verdict: '', text: '' }; });
      return put(a).then(function () { return a; });
    });
  }
  function saveNote(id, file, note) {
    return get(id).then(function (a) {
      if (!a) throw new Error('找不到這次抽查紀錄');
      a.rows.forEach(function (r) { if (r.file === file) r.note = { verdict: note.verdict, text: note.text, at: new Date().toISOString() }; });
      return put(a);
    });
  }
  return { get: get, save: save, del: del, all: all, saveNote: saveNote, valid: valid };
})();
