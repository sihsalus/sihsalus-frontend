import { openmrsFetch } from '@openmrs/esm-framework';
import { apiBasePath } from './constants';

export const post = (path: string, body: Record<string, unknown>) =>
  openmrsFetch(`${apiBasePath}${path}`, { body, headers: { 'Content-Type': 'application/json' }, method: 'POST' });

/** The server keeps the reason, and for most records it refuses to remove them without one. */
export const remove = (path: string, reason = '') =>
  openmrsFetch(`${apiBasePath}${path}${reason ? `?reason=${encodeURIComponent(reason)}` : ''}`, { method: 'DELETE' });
