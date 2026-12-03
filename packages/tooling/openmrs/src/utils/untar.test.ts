import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { create } from 'tar';
import { expect, it } from 'vitest';

import { untar } from './untar';

it('reads files from a gzipped package archive', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'openmrs-untar-'));
  try {
    const manifestPath = 'package/package.json';
    const modulePath = 'package/dist/index.js';
    const manifest = Buffer.from('{"version":"1.0.0","main":"dist/index.js"}');
    const module = Buffer.from('export default "OpenMRS";');

    await mkdir(join(cwd, 'package', 'dist'), { recursive: true });
    await writeFile(join(cwd, manifestPath), manifest);
    await writeFile(join(cwd, modulePath), module);

    const archive = create({ cwd, gzip: true }, [manifestPath, modulePath]);

    await expect(untar(Readable.from(archive))).resolves.toEqual({
      [manifestPath]: manifest,
      [modulePath]: module,
    });
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

it('rejects when the archive stream fails', async () => {
  const error = new Error('Archive read failed');
  const stream = new Readable({
    read() {
      this.destroy(error);
    },
  });

  await expect(untar(stream)).rejects.toThrow(error.message);
});
