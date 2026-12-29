import { describe, expect, it } from 'vitest';
import { isValueWithinReferenceRange } from './vitals-biometrics-form.utils';

describe('isValueWithinReferenceRange', () => {
  const check = (value: number, range: Record<string, number | null>) =>
    isValueWithinReferenceRange(undefined, 'concept', value, range as never);

  it('accepts abnormal values inside the absolute limits', () => {
    expect(check(41, { lowAbsolute: 25, hiAbsolute: 47, hiCritical: 39 })).toBe(true);
  });

  it('rejects values outside the absolute limits', () => {
    expect(check(48, { lowAbsolute: 25, hiAbsolute: 47 })).toBe(false);
    expect(check(24, { lowAbsolute: 25, hiAbsolute: 47 })).toBe(false);
  });

  it('applies a single limit when the concept defines only one', () => {
    expect(check(-1, { lowAbsolute: 0, hiAbsolute: null })).toBe(false);
    expect(check(500, { lowAbsolute: 0, hiAbsolute: null })).toBe(true);
  });
});
