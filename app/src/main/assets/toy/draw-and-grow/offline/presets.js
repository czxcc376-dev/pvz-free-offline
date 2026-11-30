/*
 * 预设角色注入：把内置卡片写入游戏自己的 IndexedDB。
 * 只在数据库已存在且缺少预设时写入，不覆盖玩家已有卡片。
 * 出问题删掉 index.html 里引入它的 <script> 即可，游戏回到原样。
 */
(function () {
  "use strict";

  var DB_NAME = "draw-and-grow-toy";
  var DB_VERSION = 2;
  var STORE = "cards";
  var PRESETS_URL = "offline/presets.json";
  var MARK = "preset-";

  function isPreset(id) {
    return typeof id === "string" && id.indexOf(MARK) === 0;
  }

  function openExisting() {
    return new Promise(function (resolve) {
      var req = indexedDB.open(DB_NAME);
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { resolve(null); };
    });
  }

  function readAll(db) {
    return new Promise(function (resolve) {
      if (!db.objectStoreNames.contains(STORE)) {
        resolve([]);
        return;
      }
      var tx = db.transaction(STORE, "readonly");
      var req = tx.objectStore(STORE).getAll();
      req.onsuccess = function () { resolve(req.result || []); };
      req.onerror = function () { resolve([]); };
    });
  }

  function write(db, cards) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, "readwrite");
      var store = tx.objectStore(STORE);
      for (var i = 0; i < cards.length; i++) {
        store.put(cards[i]);
      }
      tx.oncomplete = function () { resolve(true); };
      tx.onerror = function () { reject(tx.error); };
      tx.onabort = function () { reject(tx.error); };
    });
  }

  function inject() {
    return fetch(PRESETS_URL, { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (presets) {
        if (!Array.isArray(presets) || !presets.length) {
          return "no-presets";
        }
        return openExisting().then(function (db) {
          if (!db) {
            return "no-database";
          }
          return readAll(db).then(function (existing) {
            var have = {};
            for (var i = 0; i < existing.length; i++) {
              have[existing[i] && existing[i].id] = true;
            }
            var missing = presets.filter(function (card) {
              return !have[card.id];
            });
            if (!missing.length) {
              db.close();
              return "up-to-date";
            }
            return write(db, missing).then(function () {
              db.close();
              return "injected:" + missing.length;
            }, function () {
              db.close();
              return "write-failed";
            });
          });
        });
      })
      .catch(function (error) {
        return "error:" + (error && error.message ? error.message : error);
      });
  }

  window.OfflinePresets = {
    inject: inject,
    // 玩家想重置预设时调用：只删预设，不动自己的卡
    clear: function () {
      return openExisting().then(function (db) {
        if (!db || !db.objectStoreNames.contains(STORE)) {
          return 0;
        }
        return readAll(db).then(function (existing) {
          var targets = existing.filter(function (card) {
            return card && isPreset(card.id);
          });
          if (!targets.length) {
            db.close();
            return 0;
          }
          return new Promise(function (resolve) {
            var tx = db.transaction(STORE, "readwrite");
            var store = tx.objectStore(STORE);
            for (var i = 0; i < targets.length; i++) {
              store.delete(targets[i].id);
            }
            tx.oncomplete = function () { db.close(); resolve(targets.length); };
            tx.onerror = function () { db.close(); resolve(0); };
          });
        });
      });
    }
  };

  // 等游戏自己把数据库建好再注入，避免抢先建出错误版本
  function schedule() {
    var attempts = 0;
    function tick() {
      attempts += 1;
      openExisting().then(function (db) {
        var ready = db && db.version >= DB_VERSION && db.objectStoreNames.contains(STORE);
        if (db) {
          db.close();
        }
        if (ready) {
          inject().then(function (result) {
            window.__OFFLINE_PRESET_RESULT__ = result;
          });
          return;
        }
        if (attempts < 40) {
          setTimeout(tick, 500);
        }
      });
    }
    setTimeout(tick, 1500);
  }

  if (document.readyState === "complete") {
    schedule();
  } else {
    window.addEventListener("load", schedule);
  }
})();
