import { entries } from 'tar';

export interface PackageFiles {
  [file: string]: Buffer;
}

export async function untar(archive: Buffer): Promise<PackageFiles> {
  const files: PackageFiles = {};
  for await (const entry of entries(archive)) {
    files[entry.path] = Buffer.from(await entry.bytes());
  }
  return files;
}
