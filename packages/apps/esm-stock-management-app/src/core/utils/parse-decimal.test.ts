import { parseDecimal } from './parse-decimal';

describe('parseDecimal', () => {
  it.each([
    ['12', 12],
    [' 12.5 ', 12.5],
    ['12,5', 12.5],
    ['0,05', 0.05],
    ['99999999.99', 99999999.99],
  ])('reads "%s"', (typed, value) => {
    expect(parseDecimal(typed)).toBe(value);
  });

  it.each(['', 'doce', '-2', '1.234', '1,000', '1.000,50', '100000000', '5.'])(
    'does not guess what "%s" means',
    (typed) => {
      expect(parseDecimal(typed)).toBeNull();
    },
  );
});
