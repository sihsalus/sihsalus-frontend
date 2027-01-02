// @vitest-environment happy-dom
import i18n from 'i18next';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../translations/en.json';
import es from '../translations/es.json';
import { getCoreTranslation, translateFrom } from './index';

describe('framework translations', () => {
  beforeAll(async () => {
    vi.stubGlobal('i18next', i18n);
    await i18n.init({
      lng: 'es-PE',
      fallbackLng: false,
      ns: ['other'],
      defaultNS: 'other',
      resources: {
        es: { core: es, other: { save: 'Otro' }, viewer: { save: 'Guardar copia' } },
        en: { core: en },
      },
    });
  });

  beforeEach(async () => {
    await i18n.changeLanguage('es-PE');
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('loads the core namespace on initialization and resolves regional languages', () => {
    expect(i18n.options.ns).toContain('core');
    expect(getCoreTranslation('save')).toBe('Guardar');
    expect(translateFrom('viewer', 'save')).toBe('Guardar copia');
    expect(translateFrom('absent', 'save', 'Fallback')).toBe('Fallback');
  });

  it('uses the active language after switching and interpolates parameters', async () => {
    expect(getCoreTranslation('recordNewEntry', undefined, { displayText: 'FUA' })).toBe('Registrar FUA');
    await i18n.changeLanguage('en');
    expect(getCoreTranslation('recordNewEntry', undefined, { displayText: 'FUA' })).toBe('Record FUA');
  });

  it('uses the caller fallback or built-in core text when the locale is unavailable', async () => {
    await i18n.changeLanguage('zz');
    expect(getCoreTranslation('save', 'Save changes')).toBe('Save changes');
    expect(getCoreTranslation('save')).toBe('Save');
  });

  it.each(['connectionStatusTitle', 'connectionOffline', 'connectionOnline'] as const)(
    'keeps %s available in both startup catalogs',
    (key) => {
      expect(en[key]?.trim()).toBeTruthy();
      expect(es[key]?.trim()).toBeTruthy();
      expect(getCoreTranslation(key)).toBe(es[key]);
    },
  );
});
