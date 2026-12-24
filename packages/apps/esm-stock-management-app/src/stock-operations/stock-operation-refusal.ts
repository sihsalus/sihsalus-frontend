import { getUserFacingErrorMessage } from '@openmrs/esm-framework';
import { type TFunction } from 'i18next';
import { extractErrorMessagesFromResponse } from '../constants';

const itemStart = 'Item ';
const batchStart = ' batch ';
const balanceStart = ' will have a negative balance of ';
const balanceEnd = ' after operation';

/** The server fills short values with blanks, and writes "null" for a unit it does not know. */
const tidy = (text: string) =>
  text
    .split(' ')
    .filter((word) => word && word !== 'null')
    .join(' ');

/** Reads every "Item <name> batch <number> will have a negative balance of -<quantity> <unit> after operation." */
const readShortages = (answer: string) =>
  answer.split(balanceEnd).flatMap((sentence) => {
    const [stock, balance] = sentence.split(balanceStart);
    const item = stock.indexOf(itemStart);
    const batch = stock.lastIndexOf(batchStart);

    return balance && item >= 0 && batch > item
      ? [
          {
            batch: tidy(stock.slice(batch + batchStart.length)),
            item: tidy(stock.slice(item + itemStart.length, batch)),
            quantity: tidy(balance).replace('-', ''),
          },
        ]
      : [];
  });

/** Why the server did not accept a change of an operation. The module only says it in English. */
export function describeRefusal(t: TFunction, error: unknown): string {
  const answer = extractErrorMessagesFromResponse(error).join(' ');
  const shortages = readShortages(answer);

  if (shortages.length) {
    return shortages
      .map((shortage) =>
        t('batchNotEnough', 'There is not enough {{item}}, batch {{batch}}. Missing: {{quantity}}.', {
          ...shortage,
          interpolation: { escapeValue: false },
        }),
      )
      .join(' ');
  }
  if (answer.includes('do not have permission')) {
    return t('operationNotAllowedHere', 'You do not have permission for this type of operation in this place.');
  }
  if (
    ['can not be modified', 'can not be dispatched', 'only allowed for', 'only valid for'].some((part) =>
      answer.includes(part),
    )
  ) {
    return t('operationChanged', 'Somebody else changed this operation. Refresh the list to see how it is now.');
  }
  return getUserFacingErrorMessage(error, t('tryAgain', 'Try again in a moment.'));
}
