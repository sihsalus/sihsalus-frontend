const { readFile } = require('node:fs/promises');
const npa = require('npm-package-arg');
const pickManifest = require('npm-pick-manifest');
const registryFetch = require('npm-registry-fetch');
const ssri = require('ssri');

async function downloadModuleArchive(name, selector, options = {}) {
  const requested = npa.resolve(name, selector || '*');
  const spec = requested.subSpec || requested;
  if (spec.type === 'file') return readFile(spec.fetchSpec);
  if (spec.type === 'remote') {
    const response = await fetch(spec.fetchSpec);
    if (!response.ok) throw new Error(`Failed to download archive for ${name} (HTTP ${response.status})`);
    return Buffer.from(await response.arrayBuffer());
  }
  if (!spec.registry) {
    throw new Error(`Package a ${spec.type} source as a .tgz before assembling ${name}`);
  }
  if (options.verifySignatures || options.verifyAttestations) {
    throw new Error('This assembler does not support signed registry verification');
  }

  const registry = registryFetch.pickRegistry(spec, options);
  const fetchOptions = { ...options, registry, spec };
  const metadata = await registryFetch.json(`/${spec.escapedName}`, fetchOptions);
  const { dist } = pickManifest(metadata, spec.fetchSpec, options);
  const integrity = dist?.integrity
    ? ssri.parse(dist.integrity)
    : /^[a-f0-9]{40}$/i.test(dist?.shasum)
      ? ssri.fromHex(dist.shasum, 'sha1')
      : null;
  if (!dist?.tarball || !integrity) {
    throw new Error(`Missing archive URL or integrity for ${spec.name}@${spec.rawSpec}`);
  }

  const archive = new URL(dist.tarball);
  if (!['http:', 'https:'].includes(archive.protocol)) throw new Error('Expected an HTTP(S) registry archive');
  // npm mirrors may return a tarball URL on the public registry.
  const replaceHost = options.replaceRegistryHost || 'npmjs';
  const rehost =
    replaceHost === 'always' || (replaceHost === 'npmjs' ? 'registry.npmjs.org' : replaceHost) === archive.host;
  const mirror = new URL(registry.endsWith('/') ? registry : registry + '/');
  const url =
    rehost && archive.origin !== mirror.origin
      ? new URL(archive.pathname.replace(/^\/+/, '') + archive.search, mirror)
      : archive;
  const response = await registryFetch(url.href, {
    ...fetchOptions,
    integrity: integrity.toString(),
  });
  return Buffer.from(await response.arrayBuffer());
}

module.exports = { downloadModuleArchive };
