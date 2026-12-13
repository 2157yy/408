/**
 * 3-Tier Book Page Acceleration Engine:
 *   L0: Synchronous in-memory ObjectURL LRU cache (0ms page flips, safe memory cap for mobile/iPad)
 *   L1: Persistent browser Cache Storage (`kaoyan-book-pages-v1`) across reloads & sessions
 *   L2: Current-page-first network fetch + single-request multi-page binary batch prefetch (`/api/book-batch`)
 */

const CACHE_STORAGE_NAME = 'kaoyan-book-pages-v1';
const MAX_CACHE_STORAGE_ENTRIES = 180;
const REGISTRY_STORAGE_KEY = 'kaoyan-books-registry-v2';

const isDevEnv = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);

function getMaxMemoryEntries(): number {
  if (typeof window === 'undefined') return 48;
  return window.innerWidth <= 960 ? 32 : 64;
}

function getBatchSize(): number {
  if (typeof window === 'undefined') return 6;
  return window.innerWidth <= 768 ? 5 : 8;
}

// L0: Synchronous LRU cache: key ("bookId:page") -> blob ObjectURL
const memoryUrlCache = new Map<string, string>();
// In-flight singleflight deduplication per page
const inFlightPageLoads = new Map<string, Promise<string>>();
// In-flight batch deduplication
const inFlightBatches = new Set<string>();
// Track cache storage prune throttling
let cacheWritesSincePrune = 0;

export function getPageCacheKey(bookId: string, page: number): string {
  return `${bookId}:${page}`;
}

export function getPageNetworkUrl(bookId: string, page: number): string {
  if (isDevEnv) {
    const padded = String(page).padStart(4, '0');
    return `/study-pages/${bookId}/p${padded}.jpg`;
  }
  return `/api/book-page/${encodeURIComponent(bookId)}/${page}`;
}

function getStorageRequestKey(bookId: string, page: number): string {
  return `/__book-page-cache__/${encodeURIComponent(bookId)}/${page}`;
}

export function getCachedPageUrlSync(bookId: string, page: number): string | null {
  const key = getPageCacheKey(bookId, page);
  const hit = memoryUrlCache.get(key);
  if (!hit) return null;
  // Refresh LRU recency
  memoryUrlCache.delete(key);
  memoryUrlCache.set(key, hit);
  return hit;
}

function putMemoryUrl(bookId: string, page: number, blob: Blob): string {
  const key = getPageCacheKey(bookId, page);
  const existing = memoryUrlCache.get(key);
  if (existing) {
    memoryUrlCache.delete(key);
    memoryUrlCache.set(key, existing);
    return existing;
  }
  const objectUrl = URL.createObjectURL(blob);
  const maxEntries = getMaxMemoryEntries();
  while (memoryUrlCache.size >= maxEntries) {
    const oldestKey = memoryUrlCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestUrl = memoryUrlCache.get(oldestKey);
    memoryUrlCache.delete(oldestKey);
    if (oldestUrl) {
      // Delay revoke slightly so any active <img> finishes painting cleanly
      window.setTimeout(() => URL.revokeObjectURL(oldestUrl), 4000);
    }
  }
  memoryUrlCache.set(key, objectUrl);
  return objectUrl;
}

async function openPageCacheStorage(): Promise<Cache | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    return await window.caches.open(CACHE_STORAGE_NAME);
  } catch {
    return null;
  }
}

async function readFromCacheStorage(bookId: string, page: number): Promise<Blob | null> {
  const cache = await openPageCacheStorage();
  if (!cache) return null;
  try {
    const resp = await cache.match(getStorageRequestKey(bookId, page));
    if (!resp || !resp.ok) return null;
    const blob = await resp.blob();
    return blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}

async function writeToCacheStorage(bookId: string, page: number, blob: Blob): Promise<void> {
  if (blob.size <= 0) return;
  const cache = await openPageCacheStorage();
  if (!cache) return;
  try {
    await cache.put(
      getStorageRequestKey(bookId, page),
      new Response(blob, {
        status: 200,
        headers: {
          'Content-Type': 'image/jpeg',
          'Content-Length': String(blob.size),
        },
      })
    );
    cacheWritesSincePrune += 1;
    if (cacheWritesSincePrune >= 24) {
      cacheWritesSincePrune = 0;
      const keys = await cache.keys();
      if (keys.length > MAX_CACHE_STORAGE_ENTRIES) {
        const excess = keys.length - MAX_CACHE_STORAGE_ENTRIES;
        for (let i = 0; i < excess; i++) {
          await cache.delete(keys[i]);
        }
      }
    }
  } catch {
    // Ignore storage quota errors (e.g. private browsing)
  }
}

async function isPageStoredAnywhere(bookId: string, page: number): Promise<boolean> {
  if (memoryUrlCache.has(getPageCacheKey(bookId, page))) return true;
  const cache = await openPageCacheStorage();
  if (!cache) return false;
  try {
    const hit = await cache.match(getStorageRequestKey(bookId, page));
    return Boolean(hit);
  } catch {
    return false;
  }
}

export async function loadBookPageUrl(
  bookId: string,
  page: number,
  options?: { force?: boolean; highPriority?: boolean }
): Promise<string> {
  const key = getPageCacheKey(bookId, page);
  if (!options?.force) {
    const memHit = getCachedPageUrlSync(bookId, page);
    if (memHit) return memHit;
  } else {
    const prev = memoryUrlCache.get(key);
    if (prev) {
      memoryUrlCache.delete(key);
      window.setTimeout(() => URL.revokeObjectURL(prev), 1500);
    }
  }

  const existingPromise = inFlightPageLoads.get(key);
  if (existingPromise && !options?.force) {
    return existingPromise;
  }

  const loadPromise = (async () => {
    // L1: Persistent Cache Storage
    if (!options?.force) {
      const diskBlob = await readFromCacheStorage(bookId, page);
      if (diskBlob) {
        return putMemoryUrl(bookId, page, diskBlob);
      }
    }

    // L2: Network fetch (current page gets high fetch priority)
    const url = getPageNetworkUrl(bookId, page);
    const fetchOpts: RequestInit & { priority?: 'high' | 'low' | 'auto' } = {
      cache: options?.force ? 'reload' : 'force-cache',
    };
    if (options?.highPriority) {
      fetchOpts.priority = 'high';
    }
    const resp = await fetch(url, fetchOpts);
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const blob = await resp.blob();
    if (blob.size <= 0) {
      throw new Error('Empty page response');
    }
    const objectUrl = putMemoryUrl(bookId, page, blob);
    void writeToCacheStorage(bookId, page, blob);
    return objectUrl;
  })().finally(() => {
    inFlightPageLoads.delete(key);
  });

  inFlightPageLoads.set(key, loadPromise);
  return loadPromise;
}

async function fetchBatchIntoCache(bookId: string, startPage: number, count: number): Promise<boolean> {
  if (isDevEnv) return false;
  const batchKey = `${bookId}:${startPage}:${count}`;
  if (inFlightBatches.has(batchKey)) return true;
  inFlightBatches.add(batchKey);

  try {
    const resp = await fetch(
      `/api/book-batch/${encodeURIComponent(bookId)}/${startPage}/${count}`,
      { cache: 'force-cache' }
    );
    if (!resp.ok) return false;

    const buf = await resp.arrayBuffer();
    if (buf.byteLength < 8) return false;
    const view = new DataView(buf);
    const headerLen = view.getUint32(0, false);
    if (headerLen <= 0 || 4 + headerLen > buf.byteLength) return false;

    const headerStr = new TextDecoder().decode(new Uint8Array(buf, 4, headerLen));
    const header = JSON.parse(headerStr) as { pages?: Array<{ p: number; l: number }> };
    if (!Array.isArray(header.pages) || header.pages.length === 0) return false;

    let offset = 4 + headerLen;
    for (const item of header.pages) {
      if (offset + item.l > buf.byteLength) break;
      const slice = buf.slice(offset, offset + item.l);
      offset += item.l;
      const blob = new Blob([slice], { type: 'image/jpeg' });
      putMemoryUrl(bookId, item.p, blob);
      void writeToCacheStorage(bookId, item.p, blob);
    }
    return true;
  } catch {
    return false;
  } finally {
    inFlightBatches.delete(batchKey);
  }
}

/**
 * Prefetch upcoming pages AFTER the visible page is ready so we never compete with Page 1 bandwidth.
 * Uses ONE contiguous binary batch request in production (unpacking 5–8 pages at once) + previous page!
 */
export async function prefetchNeighborPages(
  bookId: string,
  currentPage: number,
  totalPages?: number
): Promise<void> {
  const batchSize = getBatchSize();
  const maxPage = totalPages && totalPages > 0 ? totalPages : currentPage + batchSize;

  // Find the first uncached forward page within the lookahead window
  let firstForwardMissing = -1;
  const forwardLimit = Math.min(maxPage, currentPage + batchSize);
  for (let p = currentPage + 1; p <= forwardLimit; p++) {
    if (!(await isPageStoredAnywhere(bookId, p))) {
      firstForwardMissing = p;
      break;
    }
  }

  if (firstForwardMissing !== -1) {
    const remaining = Math.min(batchSize, maxPage - firstForwardMissing + 1);
    const batchOk = await fetchBatchIntoCache(bookId, firstForwardMissing, remaining);
    if (!batchOk) {
      // Dev mode or fallback: gently prefetch next 2 pages sequentially
      const fallbackLimit = Math.min(maxPage, firstForwardMissing + 1);
      for (let p = firstForwardMissing; p <= fallbackLimit; p++) {
        try {
          await loadBookPageUrl(bookId, p);
        } catch {
          break;
        }
      }
    }
  }

  // Also ensure previous page is warm for instant back-flip
  if (currentPage > 1 && !(await isPageStoredAnywhere(bookId, currentPage - 1))) {
    try {
      await loadBookPageUrl(bookId, currentPage - 1);
    } catch {
      // ignore background prefetch error
    }
  }
}

// Fast stale-while-revalidate registry loader
export interface CachedBookRegistryItem {
  id: string;
  title: string;
  group: string;
  sub?: string;
  pages: number;
  w: number;
  h: number;
  heights?: number[];
  outline: Array<{ title: string; page: number; level: number }>;
}

let booksRegistryCache: CachedBookRegistryItem[] | null = null;
let booksRegistryPromise: Promise<CachedBookRegistryItem[]> | null = null;

export function getBooksRegistrySync(): CachedBookRegistryItem[] | null {
  if (booksRegistryCache) return booksRegistryCache;
  try {
    const raw = localStorage.getItem(REGISTRY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CachedBookRegistryItem[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        booksRegistryCache = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function loadBooksRegistryCached(): Promise<CachedBookRegistryItem[]> {
  if (!booksRegistryPromise) {
    booksRegistryPromise = fetch('/study-data/books.json', { cache: 'no-cache' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<CachedBookRegistryItem[]>;
      })
      .then((list) => {
        booksRegistryCache = list;
        try {
          localStorage.setItem(REGISTRY_STORAGE_KEY, JSON.stringify(list));
        } catch {
          // ignore quota
        }
        return list;
      })
      .catch((err) => {
        booksRegistryPromise = null;
        const fallback = getBooksRegistrySync();
        if (fallback) return fallback;
        throw err;
      });
  }
  return booksRegistryPromise;
}

// Intent-based pre-warming on hover / touchstart / focus (throttled per book+page)
const warmedIntents = new Set<string>();
let readerChunkPreloaded = false;

export function warmBookReader(bookId: string, page = 1): void {
  if (!bookId) return;
  if (!readerChunkPreloaded) {
    readerChunkPreloaded = true;
    void import('./BookReader').catch(() => {});
  }
  void loadBooksRegistryCached().catch(() => {});

  const intentKey = `${bookId}:${page}`;
  if (warmedIntents.has(intentKey)) return;
  warmedIntents.add(intentKey);

  // Warm the target page immediately into L0/L1 cache
  void loadBookPageUrl(bookId, Math.max(1, page), { highPriority: true }).catch(() => {
    warmedIntents.delete(intentKey);
  });
}
