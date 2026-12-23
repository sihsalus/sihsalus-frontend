import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { checkImportmapJson, checkRoutesJson, matchAny } from './importmap';

describe('source directory patterns', () => {
  let baseDir: string;

  beforeAll(() => {
    baseDir = mkdtempSync(join(tmpdir(), 'openmrs-sources-'));
    for (const name of ['esm-b-app', 'esm-a-app', 'other']) {
      mkdirSync(join(baseDir, 'packages', name), { recursive: true });
    }
  });

  afterAll(() => rmSync(baseDir, { recursive: true, force: true }));

  it('keeps the current directory, which is the default source', async () => {
    await expect(matchAny(baseDir, ['.'])).resolves.toEqual(['.']);
  });

  it('expands wildcards in a stable order and ignores missing paths', async () => {
    await expect(matchAny(baseDir, ['packages/esm-*-app', 'missing'])).resolves.toEqual([
      join('packages', 'esm-a-app'),
      join('packages', 'esm-b-app'),
    ]);
  });
});

describe('OpenMRS 10 import map and route validation', () => {
  it('requires an object of imports', () => {
    expect(checkImportmapJson('{"imports":{"@openmrs/esm-framework":"/framework.js"}}')).toBe(true);
    expect(checkImportmapJson('{"imports":null}')).toBe(false);
    expect(checkImportmapJson('{"imports":[]}')).toBe(false);
    expect(checkImportmapJson('null')).toBe(false);
  });

  it('requires a routes registry with object entries', () => {
    expect(checkRoutesJson('{"@openmrs/esm-framework":{"routes":[]}}')).toBe(true);
    expect(checkRoutesJson('{"@openmrs/esm-framework":null}')).toBe(false);
    expect(checkRoutesJson('{"@openmrs/esm-framework":[]}')).toBe(false);
    expect(checkRoutesJson('null')).toBe(false);
  });
});
