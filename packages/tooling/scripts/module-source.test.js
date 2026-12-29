const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const { mkdtemp, rm, writeFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');
const { downloadModuleArchive } = require('openmrs/module-source');

test('downloads published module bytes through a scoped registry with npm resolution and integrity', async (t) => {
  const bytes = Buffer.from('synthetic package bytes');
  const previous = Buffer.from('earlier module');
  const name = '@fixture/frontend';
  const checksum = createHash('sha512').update(bytes).digest('base64');
  const metadata = {
    name,
    'dist-tags': { latest: '1.1.0', previous: '1.0.0' },
    versions: {},
  };
  const server = createServer((req, res) => {
    if (req.url === '/npm/public.tgz') return res.end(bytes);
    if (req.headers.authorization !== 'Bearer test-only') return res.writeHead(401).end();
    if (decodeURIComponent(req.url) === '/npm/' + name) {
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify(metadata));
    }
    if (req.url === '/npm/module.tgz') return res.end(bytes);
    if (req.url === '/npm/previous.tgz') return res.end(previous);
    return res.writeHead(404).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    return new Promise((done) => server.close(done));
  });
  const host = `127.0.0.1:${server.address().port}`;
  const registry = `http://${host}/npm/`;
  const options = {
    registry: 'http://127.0.0.1:1/',
    '@fixture:registry': registry,
    [`//${host}/npm/:_authToken`]: 'test-only',
  };
  const dist = {
    tarball: 'https://registry.npmjs.org/module.tgz',
    integrity: `sha512-${checksum}`,
  };
  metadata.versions['1.1.0'] = { name, version: '1.1.0', dist };
  metadata.versions['1.0.0'] = {
    name,
    version: '1.0.0',
    dist: {
      tarball: registry + 'previous.tgz',
      integrity: 'sha512-' + createHash('sha512').update(previous).digest('base64'),
    },
  };
  for (const [selector, expected] of [
    ['1.0.0', previous],
    ['^1.0.0', bytes],
    ['previous', previous],
    ['', bytes],
    ['*', bytes],
  ]) {
    assert.deepEqual(await downloadModuleArchive(name, selector, options), expected);
  }
  assert.deepEqual(await downloadModuleArchive('alias', 'npm:@fixture/frontend@previous', options), previous);
  assert.deepEqual(await downloadModuleArchive(name, registry + 'public.tgz'), bytes);
  await assert.rejects(downloadModuleArchive(name, registry + 'unpublished.tgz'), /HTTP 401/);
  await assert.rejects(downloadModuleArchive(name, '2.x', options), {
    code: 'ETARGET',
  });
  await assert.rejects(
    downloadModuleArchive(name, '1', {
      ...options,
      [`//${host}/npm/:_authToken`]: '',
    }),
    { code: 'E401' },
  );

  dist.integrity = 'sha512-' + createHash('sha512').update('different bytes').digest('base64');
  await assert.rejects(downloadModuleArchive(name, '1', options), {
    code: 'EINTEGRITY',
  });
  delete dist.integrity;
  await assert.rejects(downloadModuleArchive(name, '1', options), /integrity/);
  dist.shasum = createHash('sha1').update(bytes).digest('hex');
  assert.deepEqual(await downloadModuleArchive(name, '1', options), bytes);
});

test('reads local package archives and requires prebuilt archives for source inputs', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'frontend-source-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, 'module.tgz');
  const bytes = Buffer.from('local archive bytes');
  await writeFile(file, bytes);
  assert.deepEqual(await downloadModuleArchive('example', pathToFileURL(file).href), bytes);
  for (const selector of [pathToFileURL(directory).href, 'git+https://example.invalid/module.git']) {
    await assert.rejects(downloadModuleArchive('example', selector), /as a .tgz/);
  }
});
