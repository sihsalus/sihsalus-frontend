const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const source = path.resolve(__dirname, '../app-shell/precache-limit.ts');
const base = 'https://synthetic.example.test/openmrs/spa/';

function loadCache({ stored = [], failing = [] } = {}) {
  const state = { active: 0, peak: 0, downloads: [] };
  class Cache {
    async match(url) {
      return stored.includes(url) ? {} : undefined;
    }
    async add(url) {
      state.downloads.push(url);
      state.peak = Math.max(state.peak, ++state.active);
      await new Promise((resolve) => setImmediate(resolve));
      state.active--;
      if (failing.includes(url)) throw new TypeError('Failed to fetch');
    }
  }
  const javascript = ts.transpileModule(fs.readFileSync(source, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(
    javascript,
    { Cache, Request, URL, exports: {}, self: { location: { href: `${base}service-worker.js` } } },
    { filename: source },
  );
  return { cache: new Cache(), state };
}

test('downloads every file without exceeding the limit', async () => {
  const { cache, state } = loadCache();
  const urls = Array.from({ length: 100 }, (_, index) => `${base}app-${index}.js`);
  await Promise.all(urls.map((url) => cache.add(url)));
  assert.deepEqual(state.downloads, urls);
  assert.equal(state.peak, 8);
});

test('a failed download is reported and does not block the queue', async () => {
  const urls = Array.from({ length: 30 }, (_, index) => `${base}app-${index}.js`);
  const { cache, state } = loadCache({ failing: urls.slice(0, 10) });
  const results = await Promise.allSettled(urls.map((url) => cache.add(url)));
  assert.equal(results.filter(({ status }) => status === 'rejected').length, 10);
  assert.equal(state.downloads.length, 30);
});

test('skips stored hashed files and refreshes files whose contents can change', async () => {
  const hashed = `${base}esm-ward-210-8b3c21e1.js`;
  const missing = `${base}esm-ward-341-793853f0.js`;
  const mutable = `${base}importmap.json`;
  const { cache, state } = loadCache({ stored: [hashed, mutable] });
  await Promise.all([hashed, missing, mutable].map((url) => cache.add(url)));
  assert.deepEqual(state.downloads.toSorted(), [missing, mutable].toSorted());
});
