import type { FuaEstado } from '../hooks/useFuaRequests';

export const setiSentStatus = 'Enviado a SETI-SIS';

export function normalizeEstadoName(name: string | null | undefined) {
  return typeof name === 'string' ? name.trim().toLowerCase() : '';
}

/** Numeric IDs and the set of available states vary by installation. */
export function findActiveEstado(states: FuaEstado[], name: string) {
  const key = normalizeEstadoName(name);
  if (!key) return undefined;
  const matches = states.filter((state) => state?.activo !== false && normalizeEstadoName(state?.nombre) === key);
  const unique = matches.length === 1 ? matches[0] : undefined;
  return unique &&
    Number.isSafeInteger(unique.id) &&
    unique.id > 0 &&
    states.filter((state) => state?.id === unique.id).length === 1
    ? unique
    : undefined;
}

// Preserve the existing manual workflow only for names present in this installation.
// In particular, EMITIDO is never an alias for RECHAZADO.
const manualTransitions = new Map<string, string[]>([
  ['', ['Pendiente', 'En Proceso']],
  ['pendiente', ['En Proceso', 'Cancelado']],
  ['en proceso', ['Completado', 'Cancelado']],
  ['completado', [setiSentStatus, 'Cancelado']],
  ['enviado a seti-sis', ['Rechazado']],
  ['rechazado', ['Pendiente']],
]);

export function manualEstadoOptions(states: FuaEstado[], current: FuaEstado | null | undefined) {
  const name = normalizeEstadoName(current?.nombre);
  if (current && (current.activo === false || !name || findActiveEstado(states, name)?.id !== current.id)) return [];
  return (manualTransitions.get(name) ?? [])
    .map((target) => findActiveEstado(states, target))
    .filter((state): state is FuaEstado => state !== undefined);
}
