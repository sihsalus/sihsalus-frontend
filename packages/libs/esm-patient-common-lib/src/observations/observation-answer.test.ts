import { formatDatetime } from '@openmrs/esm-framework';
import type { i18n } from 'i18next';

import { getObservationAnswer, getObservationQuestion } from './observation-answer';

beforeAll(() => {
  window.i18next = { language: 'en' } as i18n;
});

describe('getObservationQuestion', () => {
  it.each([
    [
      { concept: { display: 'Vacuna previa: Rubeola' }, display: 'Vacuna previa: Rubeola: Sí' },
      'Vacuna previa: Rubeola',
    ],
    [{ display: 'Peso: 62.5' }, 'Peso'],
    [{}, ''],
  ])('takes the name of the question', (observation, question) => {
    expect(getObservationQuestion(observation)).toBe(question);
  });
});

describe('getObservationAnswer', () => {
  it('reads the time from the value, because the text of the server is in another time zone', () => {
    const value = '2026-12-30T04:10:00.000+0000';

    const answer = getObservationAnswer({
      concept: { display: 'Fecha y hora de parto' },
      display: 'Fecha y hora de parto: 30-dic-2026 4:10:00',
      value,
    });

    expect(answer).toBe(formatDatetime(new Date(value), { noToday: true }));
    expect(answer).not.toContain('4:10:00');
  });

  // The server sends the value of a date without time in one way or the other, depending on its version.
  it.each(['2026-03-05T00:00:00.000+0000', '2026-03-05'])(
    'keeps the day of a date without time, sent as %s',
    (value) => {
      const answer = getObservationAnswer({
        concept: { display: 'Último período menstrual' },
        display: 'Último período menstrual: 2026-03-05',
        value,
      });

      expect(answer).toMatch(/05.*Mar.*2026/);
      expect(answer).not.toMatch(/\d:\d/);
    },
  );

  it('does not mistake part of the question for the answer', () => {
    expect(
      getObservationAnswer({
        concept: { display: 'F (Frecuencia): Número de contracciones' },
        display: 'F (Frecuencia): Número de contracciones: 3 en 10 minutos',
        value: '3 en 10 minutos',
      }),
    ).toBe('3 en 10 minutos');
  });

  it('keeps the whole text of an answer with colons', () => {
    expect(
      getObservationAnswer({ display: 'Nota: Plan: control a las 10:30', value: 'Plan: control a las 10:30' }),
    ).toBe('Plan: control a las 10:30');
  });

  it.each([
    [{ display: 'Peso: 62.5', value: 62.5 }, '62.5'],
    [{ display: 'Presentación: Cefálica', value: { uuid: 'cephalic', display: 'Cefálica' } }, 'Cefálica'],
    [{ display: 'Examen físico', value: null }, ''],
    [{ display: undefined, value: undefined }, ''],
  ])('leaves other answers as the server wrote them', (observation, answer) => {
    expect(getObservationAnswer(observation)).toBe(answer);
  });
});
