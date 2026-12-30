import { convertToCurrency, getCurrencySymbol } from './functions';

const read = (amount: number, currency: string) => convertToCurrency(amount, currency).replace(/\s/g, ' ');

describe('Amounts', () => {
  afterEach(() => {
    globalThis.i18next.language = 'en';
  });

  it.each([
    ['es', 'PEN', 'S/ 10.00', 'S/'],
    ['es', 'USD', '$10.00', '$'],
    ['es', 'EUR', '10,00 €', '€'],
    ['en', 'PEN', 'PEN 10.00', 'PEN'],
    ['en', 'KES', 'Ksh 10.00', 'Ksh'],
  ])('are written in "%s" as in the country of %s', (language, currency, amount, symbol) => {
    globalThis.i18next.language = language;

    expect(read(10, currency)).toBe(amount);
    expect(getCurrencySymbol(currency)).toBe(symbol);
  });

  it('go between brackets when they are negative', () => {
    globalThis.i18next.language = 'es';

    expect(read(-1234.5, 'PEN')).toBe('(S/ 1,234.50)');
  });
});
