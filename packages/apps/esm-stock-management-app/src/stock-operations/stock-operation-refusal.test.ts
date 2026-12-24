import { type TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';
import { describeRefusal } from './stock-operation-refusal';

const t = ((_key: string, text: string, values: Record<string, unknown> = {}) =>
  Object.entries(values).reduce(
    (sentence, [name, value]) => sentence.replace(`{{${name}}}`, String(value)),
    text,
  )) as unknown as TFunction;

const refusal = (message: string) => ({ responseBody: { error: { message: `[${message}]` } } });

describe('describeRefusal', () => {
  it('says which batches do not have enough', () => {
    const answer =
      'Item PARACETAMOL 120 mg/5 mL (Paracetamol) batch L-100 will have a negative balance of  -5 Caja after operation., ' +
      'Item GUANTES batch  7 will have a negative balance of -1,200   mL after operation.';

    expect(describeRefusal(t, refusal(answer))).toBe(
      'There is not enough PARACETAMOL 120 mg/5 mL (Paracetamol), batch L-100. Missing: 5 Caja. ' +
        'There is not enough GUANTES, batch 7. Missing: 1,200 mL.',
    );
  });

  it('names the unit as the forms do', () => {
    const answer =
      'Item GUANTES batch G-1 will have a negative balance of  -5 Unidad de empaque de inventario: Caja after operation.';
    const getUnitName = (unit: string) => (unit === 'Unidad de empaque de inventario: Caja' ? 'Caja' : unit);

    expect(describeRefusal(t, refusal(answer), getUnitName)).toBe(
      'There is not enough GUANTES, batch G-1. Missing: 5 Caja.',
    );
  });

  it('leaves out a unit that the server does not know', () => {
    expect(
      describeRefusal(t, refusal('Item GUANTES batch G-1 will have a negative balance of  -5 null after operation.')),
    ).toBe('There is not enough GUANTES, batch G-1. Missing: 5.');
  });

  it.each([
    ['Stock operation can not be modified', /Somebody else changed this operation/],
    ['Stock operation can not be dispatched', /Somebody else changed this operation/],
    ['Action is only allowed for submitted stock operations', /Somebody else changed this operation/],
    [
      'You do not have permission to create nor update the stock operation type for the given location',
      /do not have permission for this type of operation in this place/,
    ],
    ['User is not authenticated', /^Try again in a moment\.$/],
  ])('explains "%s"', (message, explanation) => {
    expect(describeRefusal(t, refusal(message))).toMatch(explanation);
  });
});
