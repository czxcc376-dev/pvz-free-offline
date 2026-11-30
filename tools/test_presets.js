// 用最小假 IndexedDB 验证 presets.js 的注入逻辑
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'app/src/main/assets/toy/draw-and-grow');
const presets = JSON.parse(fs.readFileSync(path.join(ASSETS, 'offline/presets.json'), 'utf8'));

function makeStore(keyPath) {
  const data = new Map();
  return {
    keyPath,
    put(value) { data.set(value[keyPath], value); },
    delete(key) { data.delete(key); },
    getAll() {
      const result = [...data.values()];
      const req = {};
      setTimeout(() => { req.result = result; req.onsuccess && req.onsuccess(); }, 0);
      return req;
    },
    _data: data,
  };
}

function makeDb(version) {
  const stores = { cards: makeStore('id'), draft: makeStore('key'), campaign: makeStore('key') };
  return {
    version,
    objectStoreNames: { contains: (n) => n in stores },
    transaction(names, mode) {
      const list = Array.isArray(names) ? names : [names];
      const tx = {
        error: null,
        oncomplete: null,
        onerror: null,
        onabort: null,
        objectStore(name) { return stores[name]; },
      };
      setTimeout(() => { tx.oncomplete && tx.oncomplete(); }, 0);
      return tx;
    },
    close() {},
    _stores: stores,
  };
}

let dbInstance = makeDb(2);

global.indexedDB = {
  open(name, version) {
    const req = {};
    setTimeout(() => {
      req.result = dbInstance;
      req.onsuccess && req.onsuccess();
    }, 0);
    return req;
  },
};

const responses = {
  'offline/presets.json': { ok: true, json: async () => presets },
};
global.fetch = async (url) => responses[url] || { ok: false, json: async () => null };

global.window = global;
global.document = { readyState: 'complete' };
global.window.addEventListener = () => {};
global.setTimeout = setTimeout;

// 载入被测脚本
const code = fs.readFileSync(path.join(ASSETS, 'offline/presets.js'), 'utf8');
new Function('window', 'document', 'indexedDB', 'fetch', 'setTimeout', code)(
  global.window, global.document, global.indexedDB, global.fetch, setTimeout
);

(async () => {
  await new Promise((r) => setTimeout(r, 100));
  const api = global.window.OfflinePresets;
  if (!api) {
    console.log('失败：OfflinePresets 未挂载');
    process.exit(1);
  }

  const first = await api.inject();
  console.log('首次注入:', first, '| 库内卡片数:', dbInstance._stores.cards._data.size);

  const second = await api.inject();
  console.log('二次注入:', second, '| 库内卡片数:', dbInstance._stores.cards._data.size);

  const stored = [...dbInstance._stores.cards._data.values()];
  const checks = stored.every((c) =>
    c.schema_version === 1 &&
    c.animation && c.animation.selection_pending === false &&
    typeof c.story === 'string' && c.story.trim() &&
    Array.isArray(c.mechanics) && c.mechanics.length > 0
  );
  console.log('字段校验:', checks ? '全部合格' : '存在问题');

  // 模拟玩家自己的一张卡，确认不会被删
  dbInstance._stores.cards.put({ id: 'player-own', name: '我的卡', schema_version: 1 });
  const removed = await api.clear();
  console.log('清除预设:', removed, '| 剩余:', [...dbInstance._stores.cards._data.keys()].join(','));
})();
