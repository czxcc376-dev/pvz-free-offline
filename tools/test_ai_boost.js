// 验证 ai-boost.js 的提示词改写、重试与缓存
const fs = require('fs');

const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'app/src/main/assets/toy/draw-and-grow/offline/ai-boost.js');
const CONFIG = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'app/src/main/assets/toy/draw-and-grow/offline/ai-presets.json'), 'utf8')
);

const calls = [];
let failNext = 0;

function makeResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    clone() { return makeResponse(body, status); },
    text: async () => body,
    json: async () => JSON.parse(body),
  };
}

function fakeFetch(input, init) {
  const url = typeof input === 'string' ? input : input.url;
  calls.push({ url, init });
  if (url.indexOf('ai-presets.json') >= 0) {
    return Promise.resolve(makeResponse(JSON.stringify(CONFIG)));
  }
  if (failNext > 0) {
    failNext -= 1;
    return Promise.resolve(makeResponse('{"error":"busy"}', 503));
  }
  return Promise.resolve(makeResponse('{"ok":true}'));
}

// 极简 IndexedDB
const cacheData = new Map();
function fakeDb() {
  return {
    transaction() {
      return {
        objectStore() {
          return {
            get(key) {
              const req = {};
              setTimeout(() => { req.result = cacheData.get(key); req.onsuccess && req.onsuccess(); }, 0);
              return req;
            },
            put(value, key) { cacheData.set(key, value); },
            clear() { cacheData.clear(); },
          };
        },
      };
    },
  };
}
global.indexedDB = {
  open() {
    const req = {};
    setTimeout(() => {
      req.result = fakeDb();
      req.onsuccess && req.onsuccess();
    }, 0);
    return req;
  },
};

global.AbortController = class {
  constructor() { this.signal = { aborted: false }; }
  abort() { this.signal.aborted = true; }
};

global.Response = class {
  constructor(body, opts) {
    this._body = body;
    this.status = (opts && opts.status) || 200;
    this.ok = this.status < 300;
    this.headers = (opts && opts.headers) || {};
  }
  clone() { return this; }
  text() { return Promise.resolve(this._body); }
  json() { return Promise.resolve(JSON.parse(this._body)); }
};

global.Headers = class {
  constructor(init) { this._map = new Map(Object.entries(init || {})); }
  set(k, v) { this._map.set(k, v); }
  get(k) { return this._map.get(k); }
};

global.FormData = class {
  constructor() { this._map = new Map(); }
  get(k) { return this._map.get(k); }
  set(k, v) { this._map.set(k, v); }
  append(k, v) { this._map.set(k, v); }
};

global.localStorage = {
  _v: {},
  getItem(k) { return this._v[k] ?? null; },
  setItem(k, v) { this._v[k] = v; },
};

global.window = global;
global.document = { readyState: 'complete' };
global.setTimeout = setTimeout;
global.window.fetch = fakeFetch;

const code = fs.readFileSync(SRC, 'utf8');
new Function('window', 'document', 'indexedDB', 'fetch', 'setTimeout', 'AbortController',
  'Response', 'Headers', 'FormData', 'localStorage', code)(
  global.window, global.document, global.indexedDB, fakeFetch, setTimeout, global.AbortController,
  global.Response, global.Headers, global.FormData, global.localStorage
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await sleep(80);
  const api = global.window.OfflineAI;
  if (!api) {
    console.log('失败：OfflineAI 未挂载');
    process.exit(1);
  }

  console.log('可用风格:', api.styles().map((s) => s.id).join(','));

  // 1. chat 提示词增强
  await global.fetch('https://api.example.com/v1/chat/completions', {
    method: 'POST',
    body: JSON.stringify({ model: 'x', messages: [{ role: 'user', content: '画了什么' }] }),
  });
  const chatCall = calls.filter((c) => c.url.indexOf('chat/completions') >= 0).pop();
  const chatBody = JSON.parse(chatCall.init.body);
  const injected = chatBody.messages[0];
  console.log('chat 注入 system:', injected.role === 'system' && injected.content.includes('[[offline-ai-boost]]') ? '是' : '否');
  console.log('chat 原始消息保留:', chatBody.messages.length === 2 ? '是' : '否');

  // 2. 生图提示词增强
  const form = new global.FormData();
  form.set('prompt', '一只绿色小芽');
  await global.fetch('https://api.example.com/v1/images/edits', { method: 'POST', body: form });
  console.log('生图追加约束:', form.get('prompt').includes('[[offline-ai-boost]]') ? '是' : '否');
  console.log('生图含负面词:', form.get('prompt').includes('避免') ? '是' : '否');

  // 3. 重试
  failNext = 2;
  const before = calls.length;
  const res = await global.fetch('https://api.example.com/v1/chat/completions', {
    method: 'POST',
    body: JSON.stringify({ model: 'x', messages: [{ role: 'user', content: '重试测试' }] }),
  });
  const tries = calls.length - before;
  console.log('重试后状态:', res.status, '| 请求次数:', tries);

  // 4. 缓存
  cacheData.clear();
  const first = await global.fetch('https://api.example.com/v1/chat/completions', {
    method: 'POST',
    body: JSON.stringify({ model: 'x', messages: [{ role: 'user', content: '缓存测试' }] }),
  });
  await sleep(30);
  const beforeCache = calls.length;
  const second = await global.fetch('https://api.example.com/v1/chat/completions', {
    method: 'POST',
    body: JSON.stringify({ model: 'x', messages: [{ role: 'user', content: '缓存测试' }] }),
  });
  const cachedHits = calls.length - beforeCache;
  console.log('缓存命中:', cachedHits === 0 ? '是' : '否', '| 缓存条目:', cacheData.size);

  // 5. 切换风格
  api.setStyle('cyber');
  const form2 = new global.FormData();
  form2.set('prompt', '测试风格');
  await global.fetch('https://api.example.com/v1/images/edits', { method: 'POST', body: form2 });
  console.log('风格切换生效:', form2.get('prompt').includes('赛博') ? '是' : '否');

  console.log('日志条数:', api.log().length);
})();
