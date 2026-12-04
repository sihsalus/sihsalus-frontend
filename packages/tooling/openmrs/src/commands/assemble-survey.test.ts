import { PassThrough, Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { selectFrontendModules } from './assemble-survey';

describe('assemble module survey', () => {
  it('returns only the included package names with their selected versions', async () => {
    const packages = [
      { name: '@example/skipped-app', version: '1.0.0' },
      { name: '@example/default-app', version: '2.0.0' },
      { name: '@example/explicit-app', version: '3.0.0' },
    ];
    const input = Readable.from(['\ny\n\nyes\n3.1.0\n']);

    await expect(selectFrontendModules(packages, input, new PassThrough())).resolves.toEqual({
      '@example/default-app': '2.0.0',
      '@example/explicit-app': '3.1.0',
    });
  });

  it('asks again after an invalid selection or version', async () => {
    const packages = [{ name: '@example/retry-app', version: '1.0.0' }];
    const input = Readable.from(['maybe\ny\nlatest\n1.2.3\n']);
    const output = new PassThrough();
    let messages = '';
    output.on('data', (chunk) => {
      messages += chunk.toString();
    });

    await expect(selectFrontendModules(packages, input, output)).resolves.toEqual({ '@example/retry-app': '1.2.3' });
    expect(messages).toContain('Please enter yes or no.');
    expect(messages).toContain('Please enter an exact semantic version');
  });

  it('rejects interrupted input instead of returning a partial selection', async () => {
    const packages = [{ name: '@example/interrupted-app', version: '1.0.0' }];

    await expect(selectFrontendModules(packages, Readable.from(['y\n']), new PassThrough())).rejects.toThrow(
      'Frontend module survey cancelled.',
    );
  });
});
