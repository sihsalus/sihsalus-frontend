import type { Readable } from 'node:stream';
import { entries } from 'tar';

export interface PackageFiles {
  [file: string]: Buffer;
}

export async function untar(stream: Readable): Promise<PackageFiles> {
  const files: PackageFiles = {};
  for await (const entry of entries(stream)) {
    files[entry.path] = Buffer.from(await entry.bytes());
  }
  return files;
}
