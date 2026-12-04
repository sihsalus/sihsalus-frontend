import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { create, WriteEntry } from 'tar';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { extractModule } from './module-archive';

function npmArchive(manifest: object, files: Record<string, string | Uint8Array>, extra: WriteEntry[] = []) {
  const entries = [
    new WriteEntry({ path: 'package/', type: 'Directory' }),
    new WriteEntry({ path: 'package/package.json' }, JSON.stringify(manifest)),
    ...Object.entries(files).map(([path, content]) => new WriteEntry({ path: `package/${path}` }, content)),
    ...extra,
  ];
  return new Response(create({ gzip: true }, entries)).arrayBuffer().then((archive) => Buffer.from(archive));
}

describe('extractModule', () => {
  let directory: string;
  let prefix: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'openmrs-module-'));
    prefix = join(directory, 'frontend');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it.each([
    { browser: './dist/index.js', module: 'other.js' },
    { module: 'dist/index.js', main: 'other.js' },
    { browser: {}, main: './dist/index.js' },
  ])('extracts the selected distribution and its binary chunks (%o)', async (entry) => {
    const chunk = Buffer.from([0, 127, 255]);
    const archive = await npmArchive(
      { ...entry, version: '1.0.3' },
      {
        'dist/index.js': 'entry',
        'dist/assets/image.bin': chunk,
        'dist/routes.json': '{}',
        'dist-extra/debug.js': 'other',
      },
    );
    await expect(extractModule(archive, prefix)).resolves.toEqual({
      fileName: 'index.js',
      version: '1.0.3',
    });
    const output = `${prefix}-1.0.3`;
    expect((await readdir(output)).sort()).toEqual(['assets', 'index.js', 'routes.json']);
    expect(await readFile(join(output, 'index.js'), 'utf8')).toBe('entry');
    expect(await readFile(join(output, 'assets/image.bin'))).toEqual(chunk);
  });

  it('copies a root entry without publishing other package files', async () => {
    const archive = await npmArchive({ main: 'index.js' }, { 'index.js': 'entry', 'README.md': 'documentation' });
    await expect(extractModule(archive, prefix)).resolves.toEqual({
      fileName: 'index.js',
      version: '0.0.0',
    });
    expect(await readdir(`${prefix}-0.0.0`)).toEqual(['index.js']);
  });

  it('rejects a manifest without a valid package version', async () => {
    const archive = await npmArchive({ main: 'index.js', version: 'invalid' }, { 'index.js': 'entry' });
    await expect(extractModule(archive, prefix)).rejects.toThrow('invalid package version');
  });

  it('requires the current archive to contain its entry when a previous bundle exists', async () => {
    const manifest = { main: 'dist/index.js' };
    await extractModule(await npmArchive(manifest, { 'dist/index.js': 'first' }), prefix);
    const archive = await npmArchive(manifest, { 'dist/style.css': 'body{}' });
    await expect(extractModule(archive, prefix)).rejects.toThrow();
    expect(await readFile(join(`${prefix}-0.0.0`, 'index.js'), 'utf8')).toBe('first');
  });

  it('publishes regular module files and ignores link entries', async () => {
    const manifest = { main: 'dist/index.js' };
    const links = [
      new WriteEntry({ path: 'package/dist/shortcut.js', type: 'SymbolicLink', linkpath: 'index.js' }),
      new WriteEntry({ path: 'package/dist/alias.js', type: 'Link', linkpath: 'package/dist/index.js' }),
    ];
    const archive = await npmArchive(manifest, { 'dist/index.js': 'entry' }, links);
    await extractModule(archive, prefix);
    expect(await readdir(`${prefix}-0.0.0`)).toEqual(['index.js']);

    const changedManifest = { main: 'dist/shortcut.js' };
    await extractModule(await npmArchive(changedManifest, { 'dist/shortcut.js': 'prior regular entry' }), prefix);
    await expect(
      extractModule(await npmArchive(changedManifest, { 'dist/index.js': 'entry' }, links), prefix),
    ).rejects.toThrow('regular file');
  });

  it('rejects an incomplete gzip stream', async () => {
    await expect(extractModule(Buffer.from([0x1f, 0x8b, 0x08, 0x00]), prefix)).rejects.toThrow();
  });
});
