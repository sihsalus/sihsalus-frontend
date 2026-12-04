import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { create } from 'tar';
import { describe, expect, it } from 'vitest';
import { untar } from './untar';

describe('untar', () => {
  it('collects the manifest and binary assets from a gzipped npm package', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'openmrs-untar-test-'));
    const manifest = '{"version":"1.0.0"}';
    const image = Buffer.from([0, 127, 255]);
    try {
      await mkdir(join(directory, 'package', 'dist'), { recursive: true });
      await writeFile(join(directory, 'package', 'package.json'), manifest);
      await writeFile(join(directory, 'package', 'dist', 'image.bin'), image);
      const archive = create({ cwd: directory, gzip: true }, ['package']);

      const files = await untar(Buffer.from(await new Response(archive).arrayBuffer()));

      expect(files['package/package.json'].toString('utf8')).toBe(manifest);
      expect(files['package/dist/image.bin']).toEqual(image);
      expect(Object.keys(files)).toHaveLength(2);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('rejects an incomplete gzip stream', async () => {
    await expect(untar(Buffer.from([0x1f, 0x8b, 0x08, 0x00]))).rejects.toThrow();
  });
});
