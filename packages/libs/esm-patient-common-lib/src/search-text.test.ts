import { isNameTaken, matchesSearch, toSearchText } from './search-text';

describe('toSearchText', () => {
  it('leaves out accents, capital letters and repeated spaces', () => {
    expect(toSearchText('  Radiografía   de TÓRAX ')).toBe('radiografia de torax');
  });
});

describe('matchesSearch', () => {
  it.each([
    { search: 'torax radiografia', reason: 'words in another order and without accents' },
    { search: 'TÓR', reason: 'the beginning of a word' },
    { search: ' ', reason: 'an empty search' },
  ])('finds $reason', ({ search }) => {
    expect(matchesSearch('Radiografía de tórax', search)).toBe(true);
  });

  it('needs every word of the search', () => {
    expect(matchesSearch('Radiografía de tórax', 'radiografia abdomen')).toBe(false);
  });
});

describe('isNameTaken', () => {
  const places = [{ name: 'Sala Pediátrica', uuid: 'pediatrics' }];

  it('compares the names without accents, capital letters nor repeated spaces', () => {
    expect(isNameTaken(places, ' sala  PEDIATRICA ')).toBe(true);
    expect(isNameTaken(places, 'Sala Neonatal')).toBe(false);
  });

  it('lets a record keep its own name', () => {
    expect(isNameTaken(places, 'Sala pediátrica', 'pediatrics')).toBe(false);
  });
});
