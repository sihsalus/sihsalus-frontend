// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FeatureFlagsStore } from './feature-flags';

// Each import must read storage into a fresh store, as it does on a new page.
vi.mock('@openmrs/esm-state', async (importOriginal) => {
  const { getGlobalStore } = await importOriginal<typeof import('@openmrs/esm-state')>();
  let instance = 0;
  return {
    getGlobalStore: (name: string, initial: FeatureFlagsStore) => getGlobalStore(name + '-' + ++instance, initial),
  };
});

describe('feature flags', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('starts disabled and retains the chosen value when a module updates its labels', async () => {
    const { registerFeatureFlag, getFeatureFlag, setFeatureFlag, featureFlagsStore } = await import('./feature-flags');
    registerFeatureFlag('preview', 'Preview', 'Original');
    expect(getFeatureFlag('preview')).toBe(false);

    setFeatureFlag('preview', true);
    registerFeatureFlag('preview', 'Viewer', 'Updated');
    expect(featureFlagsStore.getState().flags.preview).toEqual({
      enabled: true,
      label: 'Viewer',
      description: 'Updated',
    });
    expect(localStorage.getItem('openmrs:feature-flag:preview')).toBe('true');
    expect(JSON.parse(localStorage.getItem('openmrs:feature-flag-meta:preview') ?? 'null')).toEqual({
      label: 'Viewer',
      description: 'Updated',
    });
  });

  it('restores the stored booleans and keeps other flags usable if one metadata entry is corrupt', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    localStorage.setItem('openmrs:feature-flag:preview', 'true');
    localStorage.setItem('openmrs:feature-flag-meta:preview', '{');
    localStorage.setItem('openmrs:feature-flag:extra', 'false');
    localStorage.setItem('openmrs:feature-flag-meta:extra', JSON.stringify({ label: 'Extra', description: 'Detail' }));

    const { featureFlagsStore, getFeatureFlag } = await import('./feature-flags');
    expect(getFeatureFlag('preview')).toBe(true);
    expect(featureFlagsStore.getState().flags.extra).toEqual({ enabled: false, label: 'Extra', description: 'Detail' });
    expect(localStorage.getItem('openmrs:feature-flag-meta:preview')).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('delivers changes to subscribers and keeps other flag values independent', async () => {
    const { registerFeatureFlag, subscribeToFeatureFlag, setFeatureFlag, getFeatureFlag } = await import(
      './feature-flags'
    );
    registerFeatureFlag('preview', 'Preview', '');
    registerFeatureFlag('extra', 'Extra', '');
    const observe = vi.fn();
    subscribeToFeatureFlag('preview', observe);
    setFeatureFlag('preview', true);
    expect(observe).toHaveBeenLastCalledWith(true);
    setFeatureFlag('preview', false);
    expect(observe).toHaveBeenLastCalledWith(false);
    expect(getFeatureFlag('extra')).toBe(false);
  });

  it('cleans only obsolete flags and their metadata', async () => {
    const { registerFeatureFlag, cleanupObsoleteFeatureFlags } = await import('./feature-flags');
    registerFeatureFlag('preview', 'Preview', '');
    localStorage.setItem('openmrs:feature-flag:obsolete', 'true');
    localStorage.setItem('openmrs:feature-flag-meta:obsolete', '{}');
    localStorage.setItem('other', 'keep');
    cleanupObsoleteFeatureFlags();
    expect(localStorage.getItem('openmrs:feature-flag:obsolete')).toBeNull();
    expect(localStorage.getItem('openmrs:feature-flag-meta:obsolete')).toBeNull();
    expect(localStorage.getItem('openmrs:feature-flag:preview')).toBe('false');
    expect(localStorage.getItem('other')).toBe('keep');
  });
});
