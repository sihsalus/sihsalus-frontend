import { describe, expect, it } from 'vitest';
import { getFormTitle } from './form-entry.resources';

describe('getFormTitle', () => {
  it.each([
    ['CRED-001-TAMIZAJE DE ANEMIA', 'TAMIZAJE DE ANEMIA'],
    ['CE-SOAP-001-NOTA SOAP', 'NOTA SOAP'],
    ['INMU-1.3-ANTECEDENTES MENORES DE 18 AÑOS', 'ANTECEDENTES MENORES DE 18 AÑOS'],
    ['(Página 11 y 12) Valoración de Enfermería', 'Valoración de Enfermería'],
    ['Página (30, 31, 32 y 33) EEDP (12 meses)', 'EEDP (12 meses)'],
    ['Formulario Hoja de Referencia', 'Formulario Hoja de Referencia'],
    ['Crecimiento y estado nutricional (registro resumido)', 'Crecimiento y estado nutricional (registro resumido)'],
  ])('shows %s as %s', (display, expected) => {
    expect(getFormTitle({ display, name: 'Synthetic form' })).toBe(expected);
  });

  it('uses the name when there is no display and keeps a name that is only a code', () => {
    expect(getFormTitle({ name: 'CRED-009-EDI' })).toBe('EDI');
    expect(getFormTitle({ name: 'CRED-009-' })).toBe('CRED-009-');
  });
});
