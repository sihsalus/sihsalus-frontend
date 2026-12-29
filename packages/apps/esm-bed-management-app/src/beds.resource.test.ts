import { type Bed, getNextNumber } from './beds.resource';

const bedsWith = (...numbers: Array<string>) =>
  numbers.map((number, index) => ({ number, uuid: String(index) })) as Array<Bed>;

describe('getNextNumber', () => {
  it('follows the way in which the beds of a ward are written', () => {
    expect(getNextNumber('V-09', bedsWith('V-09'))).toBe('V-10');
    expect(getNextNumber('12', bedsWith('12'))).toBe('13');
    expect(getNextNumber('Cama 099', bedsWith())).toBe('Cama 100');
  });

  it('skips the numbers that the ward already has', () => {
    expect(getNextNumber('V-01', bedsWith('V-01', 'v-02', 'V-03'))).toBe('V-04');
  });

  it('proposes nothing when there is no number to follow or it would be too long', () => {
    expect(getNextNumber('', bedsWith())).toBe('');
    expect(getNextNumber('Ventana', bedsWith('Ventana'))).toBe('');
    expect(getNextNumber('CAMA-99999', bedsWith('CAMA-99999'))).toBe('');
  });
});
