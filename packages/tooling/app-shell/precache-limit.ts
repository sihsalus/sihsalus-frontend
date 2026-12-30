const maximumDownloads = 8;
const contentHashedAsset = /[.-][0-9a-f]{8,}\.(?:js|css|woff2?|svg|png)$/;

/**
 * To prepare offline use, the upstream worker calls cache.add() for every file of
 * every app at once. The browser then rejects requests with
 * ERR_INSUFFICIENT_RESOURCES. Queue those downloads and skip files already stored
 * under a content-hashed name, whose contents cannot change.
 */
export function limitCacheDownloads(cachePrototype: Pick<Cache, 'add' | 'match'>, limit = maximumDownloads) {
  const add = cachePrototype.add;
  const waiting: Array<() => void> = [];
  let active = 0;

  cachePrototype.add = async function (this: Cache, request: RequestInfo | URL) {
    // A finished download hands its slot to the next one, so the count stays exact.
    if (active < limit) active++;
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      const url = new URL(request instanceof Request ? request.url : request, self.location.href);
      if (contentHashedAsset.test(url.pathname) && (await this.match(request))) return;
      await add.call(this, request);
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}

limitCacheDownloads(Cache.prototype);
