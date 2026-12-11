import type registryFetch from 'npm-registry-fetch';

export function downloadModuleArchive(name: string, selector: string, options?: registryFetch.Options): Promise<Buffer>;
