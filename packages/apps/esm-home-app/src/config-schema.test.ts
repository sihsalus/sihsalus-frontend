import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { configSchema } from './config-schema';

const { _default: links, _elements: linkSchema } = configSchema.clinicalReferenceLinks;

describe('default reference links', () => {
  it('only accepts absolute https addresses, which cannot resolve inside SIH Salus', () => {
    const [validateUrl] = linkSchema.url._validators;

    for (const { url } of links) {
      expect(validateUrl(url)).toBeUndefined();
    }

    for (const url of ['/openmrs/spa/home', 'http://www.gob.pe/sis', 'www.gob.pe/sis', undefined]) {
      expect(validateUrl(url)).toEqual(expect.stringContaining('https://'));
    }
  });

  it('does not repeat a site', () => {
    expect(new Set(links.map(({ url }) => url)).size).toBe(links.length);
    expect(new Set(links.map(({ label }) => label)).size).toBe(links.length);
  });

  it('uses a different icon for each site, all of them registered in the shared library', () => {
    const registration = readFileSync(
      path.resolve(process.cwd(), '../../libs/esm-styleguide/src/icons/icon-registration.ts'),
      'utf8',
    );

    for (const { icon } of links) {
      expect(registration).toContain(`addIconSvg('${icon}',`);
    }
    expect(new Set(links.map(({ icon }) => icon)).size).toBe(links.length);
  });
});
