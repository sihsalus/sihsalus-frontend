import { matchesSearch } from './search';

describe('matchesSearch', () => {
  it('finds all the words in any order, with or without accents', () => {
    expect(matchesSearch('Convulsión reciente en paciente consciente', 'reciente convulsion')).toBe(true);
    expect(matchesSearch('QUISPE HUAMAN, MARIA ELENA', 'María Quispe')).toBe(true);
    expect(matchesSearch('Convulsión reciente en paciente consciente', 'convulsión fiebre')).toBe(false);
  });
});
