import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { create, WriteEntry } from 'tar';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { extractModule } from './module-archive';

function npmArchive(manifest: object, files: Record<string, string | Uint8Array>) {
  const entries = [
    new WriteEntry({ path: 'package/', type: 'Directory' }),
    new WriteEntry({ path: 'package/package.json' }, JSON.stringify(manifest)),
    ...Object.entries(files).map(([path, content]) => new WriteEntry({ path: `package/${path}` }, content)),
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

  it('rejects an entry missing from the archive', async () => {
    const archive = await npmArchive({ main: 'dist/index.js' }, { 'dist/style.css': 'body{}' });
    await expect(extractModule(archive, prefix)).rejects.toThrow();
  });

  it('rejects an incomplete gzip stream', async () => {
    await expect(extractModule(Buffer.from([0x1f, 0x8b, 0x08, 0x00]), prefix)).rejects.toThrow();
  });
});
