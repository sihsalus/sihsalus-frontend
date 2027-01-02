import type { TFunction } from 'i18next';

// openmrsFetch wraps the response. FuaGenerationError exposes its status directly.
export function isFuaConflict(error: unknown): boolean {
  const response = error && typeof error === 'object' && 'response' in error ? error.response : error;
  return !!response && typeof response === 'object' && 'status' in response && response.status === 409;
}

export function fuaConflictMessage(t: TFunction) {
  return t('fuaConflict', 'Actualice la lista. Si persiste, consulte a Seguros.');
}
