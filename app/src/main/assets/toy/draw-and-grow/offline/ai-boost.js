/*
 * AI 增强层：包装页面的 fetch，对 OpenAI 兼容请求做提示词增强、重试、缓存与降级。
 * 不改动游戏本身的打包产物，出问题删掉引入它的 <script> 即可完全还原。
 */
(function () {
  "use strict";

  var nativeFetch = window.fetch.bind(window);
  var CONFIG_URL = "offline/ai-presets.json";
  var MARK = "[[offline-ai-boost]]";
  var STYLE_KEY = "drawgrow:offline-style";
  var DB_NAME = "ai-boost-cache";
  var DB_STORE = "responses";
  var LOG_LIMIT = 200;

  var config = null;
  var logEntries = [];
  var cacheDb = null;

  function log(kind, detail) {
    var entry = { at: Date.now(), kind: kind, detail: detail };
    logEntries.push(entry);
    if (logEntries.length > LOG_LIMIT) {
      logEntries.shift();
    }
  }

  function loadConfig() {
    return fetch(CONFIG_URL, { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function activeStyle() {
    var chosen = null;
    try { chosen = localStorage.getItem(STYLE_KEY); } catch (e) { chosen = null; }
    var styles = (config && config.styles) || {};
    var key = chosen && styles[chosen] ? chosen : (config && config.style);
    return styles[key] || null;
  }

  function isChat(url) {
    return /\/chat\/completions/i.test(url);
  }

  function isImageEdit(url) {
    return /\/images\/(edits|generations)/i.test(url);
  }

  function augmentChat(body) {
    var constraint = (config && config.chatConstraint) || "";
    var style = activeStyle();
    if (style && style.chatSuffix) {
      constraint += "\n" + style.chatSuffix;
    }
    if (!constraint) {
      return body;
    }
    var parsed;
    try { parsed = JSON.parse(body); } catch (e) { return body; }
    if (!parsed || !Array.isArray(parsed.messages)) {
      return body;
    }
    var joined = JSON.stringify(parsed.messages);
    if (joined.indexOf(MARK) >= 0) {
      return body;
    }
    parsed.messages.unshift({ role: "system", content: MARK + "\n" + constraint });
    return JSON.stringify(parsed);
  }

  function augmentImage(body) {
    if (!(body instanceof FormData)) {
      return body;
    }
    var style = activeStyle();
    if (!style) {
      return body;
    }
    var prompt = body.get("prompt");
    if (typeof prompt !== "string" || prompt.indexOf(MARK) >= 0) {
      return body;
    }
    var extra = MARK + (style.imageSuffix || "");
    if (style.negative) {
      extra += "\n避免：" + style.negative;
    }
    body.set("prompt", prompt + "\n" + extra);
    return body;
  }

  function hashKey(url, body) {
    var text = url + "|" + (typeof body === "string" ? body : "");
    var hash = 5381;
    for (var i = 0; i < text.length; i++) {
      hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
    }
    return "k" + (hash >>> 0);
  }

  function openDb() {
    if (cacheDb) {
      return Promise.resolve(cacheDb);
    }
    return new Promise(function (resolve) {
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        req.result.createObjectStore(DB_STORE);
      };
      req.onsuccess = function () {
        cacheDb = req.result;
        resolve(cacheDb);
      };
      req.onerror = function () { resolve(null); };
    });
  }

  function cacheGet(key) {
    return openDb().then(function (db) {
      if (!db) { return null; }
      return new Promise(function (resolve) {
        var tx = db.transaction(DB_STORE, "readonly");
        var req = tx.objectStore(DB_STORE).get(key);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
      });
    });
  }

  function cachePut(key, text) {
    openDb().then(function (db) {
      if (!db) { return; }
      var tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).put({ at: Date.now(), body: text }, key);
    });
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function shouldRetry(status) {
    return status === 429 || status === 408 || status >= 500;
  }

  function requestWithTimeout(input, init, timeoutMs) {
    if (!timeoutMs || typeof AbortController !== "function") {
      return nativeFetch(input, init);
    }
    var controller = new AbortController();
    var merged = Object.assign({}, init, { signal: controller.signal });
    var timer = setTimeout(function () { controller.abort(); }, timeoutMs);
    return nativeFetch(input, merged).then(function (response) {
      clearTimeout(timer);
      return response;
    }, function (error) {
      clearTimeout(timer);
      throw error;
    });
  }

  function cloneForRetry(init) {
    var copy = Object.assign({}, init);
    if (init && init.body instanceof FormData) {
      copy.body = init.body;
    }
    return copy;
  }

  function runWithRetry(url, init) {
    var retry = (config && config.retry) || {};
    var attempts = retry.attempts || 3;
    var delay = retry.baseDelayMs || 800;
    var timeout = retry.timeoutMs || 120000;
    var attempt = 0;

    function next() {
      return requestWithTimeout(url, cloneForRetry(init), timeout).then(function (response) {
        if (response.ok || !shouldRetry(response.status) || attempt >= attempts - 1) {
          return response;
        }
        attempt += 1;
        log("retry", { url: url, status: response.status, attempt: attempt });
        return sleep(delay * Math.pow(2, attempt - 1)).then(next);
      }, function (error) {
        if (attempt >= attempts - 1) {
          throw error;
        }
        attempt += 1;
        log("retry-network", { url: url, attempt: attempt });
        return sleep(delay * Math.pow(2, attempt - 1)).then(next);
      });
    }
    return next();
  }

  function rewriteForFallback(url, init, index) {
    var fallback = ((config && config.fallback) || [])[index];
    if (!fallback || !fallback.base_url) {
      return null;
    }
    var replaced = url.replace(/^https?:\/\/[^/]+/, fallback.base_url.replace(/\/+$/, ""));
    var headers = new Headers(init && init.headers ? init.headers : {});
    if (fallback.api_key) {
      headers.set("Authorization", "Bearer " + fallback.api_key);
    }
    var nextInit = Object.assign({}, init, { headers: headers });
    if (typeof nextInit.body === "string" && fallback.image_model && /"model"/.test(nextInit.body)) {
      nextInit.body = nextInit.body.replace(/"model"\s*:\s*"[^"]*"/, '"model": "' + fallback.image_model + '"');
    }
    return { url: replaced, init: nextInit };
  }

  function handle(input, init) {
    var request = typeof input === "string" ? input : (input && input.url) || "";
    var options = init || {};
    var url = request;
    var body = options.body;

    if (!config || config.enabled === false) {
      return nativeFetch(input, init);
    }

    if (isChat(url) && typeof body === "string") {
      options = Object.assign({}, options, { body: augmentChat(body) });
      body = options.body;
    } else if (isImageEdit(url)) {
      options = Object.assign({}, options, { body: augmentImage(body) });
    }

    var cacheEnabled = !(config.cache && config.cache.enabled === false);
    var key = cacheEnabled ? hashKey(url, options.body) : null;

    function performFallback(index) {
      return runWithRetry(url, options).then(function (response) {
        if (response.ok || !config.fallback || index >= config.fallback.length) {
          return response;
        }
        var rewritten = rewriteForFallback(url, options, index);
        if (!rewritten) {
          return response;
        }
        log("fallback", { from: url, to: rewritten.url, index: index });
        return runWithRetry(rewritten.url, rewritten.init);
      }).catch(function (error) {
        var rewritten = rewriteForFallback(url, options, index);
        if (!rewritten || index >= ((config.fallback || []).length)) {
          throw error;
        }
        log("fallback-error", { from: url, index: index });
        return runWithRetry(rewritten.url, rewritten.init);
      });
    }

    if (!cacheEnabled || !key) {
      return performFallback(0);
    }

    return cacheGet(key).then(function (hit) {
      if (hit && config.cache && config.cache.ttlMs && Date.now() - hit.at > config.cache.ttlMs) {
        hit = null;
      }
      if (hit) {
        log("cache-hit", { url: url });
        return new Response(hit.body, {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
      return performFallback(0).then(function (response) {
        if (!response.ok) {
          return response;
        }
        return response.clone().text().then(function (text) {
          cachePut(key, text);
          return response;
        }, function () { return response; });
      });
    });
  }

  window.fetch = function (input, init) {
    try {
      return handle(input, init).catch(function (error) {
        log("error", String(error && error.message ? error.message : error));
        return nativeFetch(input, init);
      });
    } catch (error) {
      log("error", String(error && error.message ? error.message : error));
      return nativeFetch(input, init);
    }
  };

  window.OfflineAI = {
    styles: function () {
      var styles = (config && config.styles) || {};
      return Object.keys(styles).map(function (id) {
        return { id: id, label: styles[id].label || id };
      });
    },
    getStyle: function () {
      var chosen = null;
      try { chosen = localStorage.getItem(STYLE_KEY); } catch (e) { chosen = null; }
      return chosen || (config && config.style);
    },
    setStyle: function (id) {
      try { localStorage.setItem(STYLE_KEY, id); } catch (e) { /* 忽略存储失败 */ }
    },
    log: function () { return logEntries.slice(); },
    clearCache: function () {
      return openDb().then(function (db) {
        if (!db) { return; }
        var tx = db.transaction(DB_STORE, "readwrite");
        tx.objectStore(DB_STORE).clear();
      });
    }
  };

  loadConfig().then(function (loaded) {
    config = loaded;
    log("ready", config ? config.style : "no-config");
  });
})();
