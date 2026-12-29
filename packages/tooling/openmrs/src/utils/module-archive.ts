import { lstat, mkdir } from 'node:fs/promises';
import { join, posix } from 'node:path';
import semver from 'semver';
import { entries, extract } from 'tar';

interface ModuleManifest {
  browser?: unknown;
  module?: unknown;
  main?: unknown;
  version?: string;
}

async function readManifest(archive: Buffer): Promise<ModuleManifest> {
  for await (const entry of entries(archive, { strict: true })) {
    if (posix.normalize(entry.path) === 'package/package.json') {
      return JSON.parse(await entry.text());
    }
  }
  throw new Error('Module archive is missing package/package.json');
}

export async function extractModule(archive: Buffer, targetPrefix: string) {
  const manifest = await readManifest(archive);
  const version = manifest.version ?? '0.0.0';
  if (!semver.valid(version)) {
    throw new Error('Module archive has an invalid package version');
  }

  const entryModule = [manifest.browser, manifest.module, manifest.main].find(
    (value): value is string => typeof value === 'string' && value.length > 0,
  );
  if (!entryModule || posix.isAbsolute(entryModule) || entryModule.includes('\\')) {
    throw new Error('Module archive needs a relative browser, module or main entry');
  }
  const entryPath = posix.join('package', entryModule);
  if (!entryPath.startsWith('package/') || entryPath.endsWith('/')) {
    throw new Error('Module entry must be inside the package');
  }

  const sourceDirectory = posix.dirname(entryPath);
  const fileName = posix.basename(entryPath);
  const outputDirectory = `${targetPrefix}-${version}`;
  await mkdir(outputDirectory, { recursive: true });
  // A build directory contains companion chunks and routes. At the package root
  // publish only the entry, as in the image assembler.
  const files = sourceDirectory === 'package' ? [entryPath] : [sourceDirectory, entryPath];
  await extract(
    {
      cwd: outputDirectory,
      input: archive,
      strip: sourceDirectory.split('/').length,
      preserveOwner: false,
      strict: true,
      filter(path, entry) {
        const isFile = ['File', 'OldFile', 'ContiguousFile'].includes(entry.type);
        if (posix.normalize(path) === entryPath && !isFile) {
          throw new Error('Module entry must be a regular file');
        }
        return isFile || entry.type === 'Directory';
      },
    },
    files,
  );
  if (!(await lstat(join(outputDirectory, fileName))).isFile()) {
    throw new Error('Module entry must be a file');
  }
  return { fileName, version };
}
