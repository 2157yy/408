/**
 * Cloudflare Pages Functions API for Multi-User Auth & D1 Cloud Sync
 * Routes under /api/*:
 *   GET  /api/health
 *   GET  /api/auth/me
 *   POST /api/auth/register
 *   POST /api/auth/login
 *   POST /api/auth/logout
 *   GET  /api/sync/english
 *   PUT  /api/sync/english
 *   GET  /api/sync/408
 *   PUT  /api/sync/408
 */

import { BOOK_PACK_SHARDS } from './bookPackIndex';

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success: boolean; meta: Record<string, unknown> }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface R2ObjectBody {
  arrayBuffer(): Promise<ArrayBuffer>;
}

interface R2Bucket {
  get(key: string, options?: { range?: { offset: number; length: number } }): Promise<R2ObjectBody | null>;
}

interface Env {
  DB: D1Database;
  BOOKS_BUCKET?: R2Bucket;
}

interface PagesContext {
  request: Request;
  env: Env;
  params: { route?: string | string[] };
  waitUntil?: (p: Promise<unknown>) => void;
}

const RELEASE_BASE = 'https://github.com/2157yy/408/releases/download/books-v1';
const REDIRECT_TTL_MS = 4 * 60 * 1000; // GitHub Azure Blob SAS URLs expire ~5 min; refresh at 4 min to avoid 403 retries
const MAX_MEM_CACHE_BYTES = 12 * 1024 * 1024; // 12 MB in-isolate L1 LRU cache (works even on *.pages.dev)
const MAX_BATCH_PAGES = 10;
const MAX_BATCH_BYTES = 1_600_000;

const redirectUrlCache = new Map<string, { url: string; exp: number }>();
const redirectInFlight = new Map<string, Promise<string>>();
const pageInFlight = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();
const pageMemCache = new Map<string, Uint8Array<ArrayBuffer>>();
let pageMemCacheBytes = 0;
let readerNotesTableReady = false;
let userNotesTablesReady = false;

const MAX_READER_NOTES_BYTES = 1_500_000;
const MAX_USER_NOTE_BYTES = 450_000;
const MAX_NOTE_IMG_JSON_BYTES = 900_000;
const MAX_NOTE_IMG_B64_CHARS = 760_000;
const ALLOWED_NOTE_IMG_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

async function ensureUserNotesTables(db: D1Database): Promise<void> {
  if (userNotesTablesReady) return;
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS user_notes (
       id TEXT PRIMARY KEY,
       user_id TEXT NOT NULL,
       subject TEXT NOT NULL DEFAULT '408',
       category TEXT NOT NULL DEFAULT '手写拍照',
       title TEXT NOT NULL,
       tags_json TEXT NOT NULL DEFAULT '[]',
       content TEXT NOT NULL DEFAULT '',
       pinned INTEGER NOT NULL DEFAULT 0,
       created_at TEXT NOT NULL,
       updated_at TEXT NOT NULL
     )`
  ).run();
  await db.prepare(
    `CREATE INDEX IF NOT EXISTS idx_user_notes_user_subj
       ON user_notes (user_id, subject, updated_at DESC)`
  ).run();
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS user_note_images (
       id TEXT PRIMARY KEY,
       user_id TEXT NOT NULL,
       mime TEXT NOT NULL,
       data_b64 TEXT NOT NULL,
       size_bytes INTEGER NOT NULL,
       created_at TEXT NOT NULL
     )`
  ).run();
  await db.prepare(
    `CREATE INDEX IF NOT EXISTS idx_user_note_images_user
       ON user_note_images (user_id, created_at DESC)`
  ).run();
  userNotesTablesReady = true;
}

function base64ToUint8Array(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const buf = new ArrayBuffer(bin.length);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function memCacheGet(key: string): Uint8Array<ArrayBuffer> | null {
  const hit = pageMemCache.get(key);
  if (!hit) return null;
  pageMemCache.delete(key);
  pageMemCache.set(key, hit);
  return hit;
}

function memCacheSet(key: string, data: Uint8Array<ArrayBuffer>): void {
  if (data.byteLength <= 0 || data.byteLength > 2_000_000) return;
  const existing = pageMemCache.get(key);
  if (existing) {
    pageMemCacheBytes -= existing.byteLength;
    pageMemCache.delete(key);
  }
  while (pageMemCacheBytes + data.byteLength > MAX_MEM_CACHE_BYTES && pageMemCache.size > 0) {
    const oldestKey = pageMemCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestVal = pageMemCache.get(oldestKey);
    pageMemCache.delete(oldestKey);
    if (oldestVal) pageMemCacheBytes -= oldestVal.byteLength;
  }
  pageMemCache.set(key, data);
  pageMemCacheBytes += data.byteLength;
}

function resolvePageShard(
  bookId: string,
  pageNum: number
): { assetName: string; offset: number; len: number } | null {
  const shards = BOOK_PACK_SHARDS[bookId];
  if (!shards || !Number.isInteger(pageNum) || pageNum < 1) return null;
  let rem = pageNum - 1;
  for (const [assetName, lens] of shards) {
    if (rem < lens.length) {
      let offset = 0;
      for (let i = 0; i < rem; i++) offset += lens[i];
      const len = lens[rem];
      return len > 0 ? { assetName, offset, len } : null;
    }
    rem -= lens.length;
  }
  return null;
}

function resolveBatchShard(
  bookId: string,
  startPage: number,
  requestedCount: number
): {
  assetName: string;
  offset: number;
  totalLen: number;
  pages: Array<{ p: number; l: number }>;
} | null {
  const shards = BOOK_PACK_SHARDS[bookId];
  if (!shards || !Number.isInteger(startPage) || startPage < 1) return null;
  const count = Math.max(1, Math.min(MAX_BATCH_PAGES, Math.floor(requestedCount || 6)));
  let rem = startPage - 1;
  for (const [assetName, lens] of shards) {
    if (rem < lens.length) {
      let offset = 0;
      for (let i = 0; i < rem; i++) offset += lens[i];
      const pages: Array<{ p: number; l: number }> = [];
      let totalLen = 0;
      for (let i = rem; i < lens.length && pages.length < count; i++) {
        const l = lens[i];
        if (l <= 0) break;
        if (pages.length > 0 && totalLen + l > MAX_BATCH_BYTES) break;
        pages.push({ p: startPage + (i - rem), l });
        totalLen += l;
      }
      return pages.length > 0 ? { assetName, offset, totalLen, pages } : null;
    }
    rem -= lens.length;
  }
  return null;
}

async function resolveGitHubBlobUrl(assetName: string, forceRefresh = false): Promise<string> {
  const nowMs = Date.now();
  if (!forceRefresh) {
    const cached = redirectUrlCache.get(assetName);
    if (cached && cached.exp > nowMs) return cached.url;
  } else {
    redirectUrlCache.delete(assetName);
  }

  const inflight = redirectInFlight.get(assetName);
  if (inflight) return inflight;

  const promise = (async () => {
    const ghUrl = `${RELEASE_BASE}/${encodeURIComponent(assetName)}`;
    const r1 = await fetch(ghUrl, {
      redirect: 'manual',
      headers: { 'User-Agent': 'Kaoyan408Reader/2.0' },
    });
    const loc = r1.headers.get('location');
    void r1.body?.cancel().catch(() => {});
    if (r1.status >= 300 && r1.status < 400 && loc) {
      redirectUrlCache.set(assetName, { url: loc, exp: Date.now() + REDIRECT_TTL_MS });
      return loc;
    }
    return ghUrl;
  })().finally(() => {
    redirectInFlight.delete(assetName);
  });

  redirectInFlight.set(assetName, promise);
  return promise;
}

async function fetchShardBytes(
  assetName: string,
  offset: number,
  length: number,
  env: Env
): Promise<{ bytes: Uint8Array<ArrayBuffer>; source: 'r2' | 'gh-range' }> {
  // Optional ultra-fast Cloudflare R2 path when BOOKS_BUCKET is bound (~15ms edge read)
  if (env.BOOKS_BUCKET) {
    try {
      const obj =
        (await env.BOOKS_BUCKET.get(`book-packs/${assetName}`, { range: { offset, length } })) ||
        (await env.BOOKS_BUCKET.get(assetName, { range: { offset, length } }));
      if (obj) {
        const buf = new Uint8Array(await obj.arrayBuffer());
        if (buf.byteLength === length) {
          return { bytes: buf, source: 'r2' };
        }
      }
    } catch {
      // Fallback transparently to GitHub Release shard
    }
  }

  const rangeHeader = `bytes=${offset}-${offset + length - 1}`;
  const doRangeFetch = (target: string) =>
    fetch(target, {
      headers: { Range: rangeHeader, 'User-Agent': 'Kaoyan408Reader/2.0' },
    });

  let blobUrl = await resolveGitHubBlobUrl(assetName, false);
  let upstream = await doRangeFetch(blobUrl);
  if (upstream.status === 401 || upstream.status === 403 || upstream.status === 404) {
    void upstream.body?.cancel().catch(() => {});
    blobUrl = await resolveGitHubBlobUrl(assetName, true);
    upstream = await doRangeFetch(blobUrl);
  }
  if (!upstream.ok && upstream.status !== 206) {
    void upstream.body?.cancel().catch(() => {});
    throw new HttpError(502, `Book page upstream error (${upstream.status})`);
  }

  const raw = new Uint8Array(await upstream.arrayBuffer());
  // Safety guard: if an upstream proxy ignored Range and returned 200 (full shard), slice cleanly
  if (upstream.status === 200 && raw.byteLength > length && raw.byteLength >= offset + length) {
    return { bytes: raw.slice(offset, offset + length), source: 'gh-range' };
  }
  return { bytes: raw, source: 'gh-range' };
}

function packBatchEnvelope(
  bookId: string,
  pages: Array<{ p: number; l: number }>,
  payload: Uint8Array
): Uint8Array<ArrayBuffer> {
  const headerBytes = new TextEncoder().encode(JSON.stringify({ bookId, pages }));
  const out = new Uint8Array(new ArrayBuffer(4 + headerBytes.byteLength + payload.byteLength));
  const view = new DataView(out.buffer);
  view.setUint32(0, headerBytes.byteLength, false);
  out.set(headerBytes, 4);
  out.set(payload, 4 + headerBytes.byteLength);
  return out;
}

interface AuthUser {
  id: string;
  username: string;
  displayName: string;
}

interface UserRow {
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  password_salt: string;
}

interface SessionUserRow {
  user_id: string;
  username: string;
  display_name: string;
  expires_at: string;
}

const SESSION_COOKIE = 'kaoyan_session';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 90; // 90 days
const MAX_ENGLISH_STATE_BYTES = 900_000;
const MAX_408_STATE_BYTES = 100_000;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const arr = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < arr.length; i++) {
    arr[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return arr;
}

function randomHex(byteLen: number): string {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return toHex(buf);
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return toHex(new Uint8Array(digest));
}

async function hashPassword(password: string, saltHex: string): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: fromHex(saltHex),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return toHex(new Uint8Array(bits));
}

async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const subtle = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (x: ArrayBuffer | ArrayBufferView, y: ArrayBuffer | ArrayBufferView) => boolean;
  };
  if (typeof subtle.timingSafeEqual === 'function') {
    return subtle.timingSafeEqual(ha, hb);
  }
  const va = new Uint8Array(ha);
  const vb = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < va.length; i++) diff |= va[i] ^ vb[i];
  return diff === 0;
}

function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

function buildSessionCookie(request: Request, token: string, maxAgeSec: number): string {
  const isHttps = new URL(request.url).protocol === 'https:';
  const attrs = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(extraHeaders || {}),
    },
  });
}

async function readBoundedJson<T>(request: Request, maxBytes: number): Promise<T> {
  const contentLen = request.headers.get('Content-Length');
  if (contentLen && Number(contentLen) > maxBytes) {
    throw new HttpError(413, '同步数据体积超出限制');
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new HttpError(413, '同步数据体积超出限制');
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, '请求 JSON 格式无效');
  }
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function resolveSessionUser(request: Request, db: D1Database): Promise<AuthUser | null> {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || token.length < 32) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT s.user_id, s.expires_at, u.username, u.display_name
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .bind(tokenHash)
    .first<SessionUserRow>();

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  return {
    id: row.user_id,
    username: row.username,
    displayName: row.display_name,
  };
}

async function createSession(request: Request, db: D1Database, userId: string): Promise<string> {
  const token = randomHex(32);
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_MAX_AGE_SEC * 1000);
  await db
    .prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(tokenHash, userId, now.toISOString(), expires.toISOString())
    .run();
  return buildSessionCookie(request, token, SESSION_MAX_AGE_SEC);
}

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

function validateCredentials(usernameRaw: string, password: string): { username: string; displayName: string } {
  const displayName = (usernameRaw || '').trim();
  const username = normalizeUsername(displayName);
  if (username.length < 2 || username.length > 24) {
    throw new HttpError(400, '账号长度需在 2–24 个字符之间');
  }
  if (!/^[\u4e00-\u9fa5a-z0-9_.-]+$/i.test(displayName)) {
    throw new HttpError(400, '账号仅支持中文、字母、数字及 _ . -');
  }
  if (!password || password.length < 6 || password.length > 128) {
    throw new HttpError(400, '密码长度需在 6–128 位之间');
  }
  return { username, displayName };
}

  // Helper: smart conflict-free merge when two devices edit concurrently (row.revision > baseRevision)
function mergeEnglishStates(cloud: Record<string, unknown>, incoming: Record<string, unknown>): Record<string, unknown> {
  const out = structuredClone(cloud);
  const cVocab = (out.vocab && typeof out.vocab === 'object' ? out.vocab : {}) as Record<string, Record<string, unknown>>;
  const iVocab = (incoming.vocab && typeof incoming.vocab === 'object' ? incoming.vocab : {}) as Record<string, Record<string, unknown>>;
  const rank: Record<string, number> = { new: 0, learning: 1, mastered: 2 };

  for (const [word, inc] of Object.entries(iVocab)) {
    const ex = cVocab[word];
    if (!ex) {
      cVocab[word] = structuredClone(inc);
    } else {
      const exM = String(ex.mastery || 'new');
      const incM = String(inc.mastery || 'new');
      ex.mastery = (rank[incM] ?? 0) > (rank[exM] ?? 0) ? incM : exM;
      ex.starred = Boolean(ex.starred) || Boolean(inc.starred);
      ex.clickCount = Math.max(Number(ex.clickCount || 1), Number(inc.clickCount || 1));
      ex.reviewCount = Math.max(Number(ex.reviewCount || 0), Number(inc.reviewCount || 0));
      if (!ex.note && inc.note) ex.note = inc.note;
      const exTs = String(ex.lastClickedAt || '');
      const incTs = String(inc.lastClickedAt || '');
      if (incTs > exTs) ex.lastClickedAt = incTs;
      const exCtx = Array.isArray(ex.contexts) ? (ex.contexts as Array<Record<string, unknown>>) : [];
      const incCtx = Array.isArray(inc.contexts) ? (inc.contexts as Array<Record<string, unknown>>) : [];
      for (const ctx of incCtx) {
        if (!exCtx.some((c) => c.year === ctx.year && c.sentence === ctx.sentence)) {
          exCtx.push(ctx);
        }
      }
      ex.contexts = exCtx.slice(0, 8);
    }
  }
  out.vocab = cVocab;

  // Merge sentences
  const cSent = Array.isArray(out.sentences) ? (out.sentences as Array<Record<string, unknown>>) : [];
  const iSent = Array.isArray(incoming.sentences) ? (incoming.sentences as Array<Record<string, unknown>>) : [];
  for (const s of iSent) {
    const existing = cSent.find((x) => x.sentence === s.sentence && x.year === s.year);
    if (!existing) {
      cSent.push(structuredClone(s));
    } else {
      existing.mastered = Boolean(existing.mastered) || Boolean(s.mastered);
      existing.starred = Boolean(existing.starred) || Boolean(s.starred);
      if (!existing.note && s.note) existing.note = s.note;
    }
  }
  out.sentences = cSent;

  // Merge attempts by id
  const cAtt = Array.isArray(out.attempts) ? (out.attempts as Array<Record<string, unknown>>) : [];
  const iAtt = Array.isArray(incoming.attempts) ? (incoming.attempts as Array<Record<string, unknown>>) : [];
  const attIds = new Set(cAtt.map((a) => String(a.id)));
  for (const a of iAtt) {
    if (!attIds.has(String(a.id))) {
      cAtt.push(structuredClone(a));
      attIds.add(String(a.id));
    }
  }
  cAtt.sort((a, b) => String(a.submittedAt || '').localeCompare(String(b.submittedAt || '')));
  out.attempts = cAtt;

  // Merge questionLogs by id
  const cLogs = Array.isArray(out.questionLogs) ? (out.questionLogs as Array<Record<string, unknown>>) : [];
  const iLogs = Array.isArray(incoming.questionLogs) ? (incoming.questionLogs as Array<Record<string, unknown>>) : [];
  const logIds = new Set(cLogs.map((l) => String(l.id)));
  for (const l of iLogs) {
    if (!logIds.has(String(l.id))) {
      cLogs.push(structuredClone(l));
      logIds.add(String(l.id));
    }
  }
  out.questionLogs = cLogs;

  // Merge unlockedTranslations
  const cUnl = (out.unlockedTranslations && typeof out.unlockedTranslations === 'object'
    ? out.unlockedTranslations
    : {}) as Record<string, string[]>;
  const iUnl = (incoming.unlockedTranslations && typeof incoming.unlockedTranslations === 'object'
    ? incoming.unlockedTranslations
    : {}) as Record<string, string[]>;
  for (const [yr, scopes] of Object.entries(iUnl)) {
    cUnl[yr] = [...new Set([...(cUnl[yr] || []), ...(Array.isArray(scopes) ? scopes : [])])];
  }
  out.unlockedTranslations = cUnl;

  // Merge drafts per year
  const cDrafts = (out.drafts && typeof out.drafts === 'object' ? out.drafts : {}) as Record<string, Record<string, unknown>>;
  const iDrafts = (incoming.drafts && typeof incoming.drafts === 'object' ? incoming.drafts : {}) as Record<string, Record<string, unknown>>;
  for (const [yr, idr] of Object.entries(iDrafts)) {
    const cdr = cDrafts[yr];
    if (!cdr) {
      cDrafts[yr] = structuredClone(idr);
    } else {
      cdr.answers = { ...((cdr.answers as Record<string, string>) || {}), ...((idr.answers as Record<string, string>) || {}) };
      cdr.submittedScopes = { ...((cdr.submittedScopes as Record<string, string>) || {}), ...((idr.submittedScopes as Record<string, string>) || {}) };
      cdr.elapsedSeconds = Math.max(Number(cdr.elapsedSeconds || 0), Number(idr.elapsedSeconds || 0));
      const cSubj = (cdr.subjective as Record<string, string>) || {};
      const iSubj = (idr.subjective as Record<string, string>) || {};
      cdr.subjective = {
        translation: (iSubj.translation || '').length >= (cSubj.translation || '').length ? (iSubj.translation || '') : (cSubj.translation || ''),
        writingA: (iSubj.writingA || '').length >= (cSubj.writingA || '').length ? (iSubj.writingA || '') : (cSubj.writingA || ''),
        writingB: (iSubj.writingB || '').length >= (cSubj.writingB || '').length ? (iSubj.writingB || '') : (cSubj.writingB || ''),
      };
    }
  }
  out.drafts = cDrafts;

  // Merge AI reports by id
  const cRep = Array.isArray(out.aiReports) ? (out.aiReports as Array<Record<string, unknown>>) : [];
  const iRep = Array.isArray(incoming.aiReports) ? (incoming.aiReports as Array<Record<string, unknown>>) : [];
  const repIds = new Set(cRep.map((r) => String(r.id)));
  for (const r of iRep) {
    if (!repIds.has(String(r.id))) {
      cRep.push(structuredClone(r));
      repIds.add(String(r.id));
    }
  }
  cRep.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  out.aiReports = cRep.slice(0, 50);

  // Merge referenceChecks
  const cRef = (out.referenceChecks && typeof out.referenceChecks === 'object' ? out.referenceChecks : {}) as Record<string, boolean>;
  const iRef = (incoming.referenceChecks && typeof incoming.referenceChecks === 'object' ? incoming.referenceChecks : {}) as Record<string, boolean>;
  out.referenceChecks = { ...cRef, ...iRef };

  // Keep latest settings
  if (incoming.settings && typeof incoming.settings === 'object') {
    out.settings = { ...((out.settings as Record<string, unknown>) || {}), ...(incoming.settings as Record<string, unknown>) };
  }

  return out;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '');
  const method = request.method.toUpperCase();

  try {
    // 0. Public edge-cached image proxy for CSDN textbook diagrams inside 408 notes (strict host allowlist!)
    if (route === 'img-proxy' && method === 'GET') {
      const targetRaw = url.searchParams.get('url') || '';
      let targetUrl: URL;
      try {
        targetUrl = new URL(targetRaw);
      } catch {
        return jsonResponse({ error: 'Invalid image URL' }, 400);
      }
      const allowedHosts = new Set(['img-blog.csdnimg.cn', 'i-blog.csdnimg.cn']);
      if (targetUrl.protocol !== 'https:' || !allowedHosts.has(targetUrl.hostname)) {
        return jsonResponse({ error: 'Host not allowed' }, 403);
      }
      const upstream = await fetch(targetUrl.toString(), {
        headers: {
          Referer: 'https://blog.csdn.net/',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        },
      });
      if (!upstream.ok) {
        return new Response('Upstream image error', { status: upstream.status });
      }
      const ct = upstream.headers.get('content-type') || 'image/png';
      return new Response(upstream.body, {
        status: 200,
        headers: {
          'Content-Type': ct,
          'Cache-Control': 'public, max-age=2592000, immutable',
        },
      });
    }

    // 0b. Edge-cached Range-sliced book page JPEG server (L1 isolate LRU + L2 edge Cache API + optional R2 + singleflight GH Range)
    if (route.startsWith('book-page/') && method === 'GET') {
      const parts = route.split('/');
      const bookId = decodeURIComponent(parts[1] || '');
      const pageNum = Number(parts[2] || '0');
      const spec = resolvePageShard(bookId, pageNum);
      if (!spec) {
        return jsonResponse({ error: 'Book page not found' }, 404);
      }

      const memKey = `${bookId}/${pageNum}`;
      const memHit = memCacheGet(memKey);
      if (memHit) {
        return new Response(memHit, {
          status: 200,
          headers: {
            'Content-Type': 'image/jpeg',
            'Content-Length': String(memHit.byteLength),
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Book-Page': memKey,
            'Server-Timing': 'page;desc="l1-mem"',
          },
        });
      }

      const cfCaches = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
      const edgeCache = cfCaches?.default;
      const cacheKey = new Request(url.toString(), { method: 'GET' });
      if (edgeCache) {
        const hit = await edgeCache.match(cacheKey);
        if (hit) return hit;
      }

      // Optional direct R2 per-page file lookup if user uploaded study-pages/ directly
      if (env.BOOKS_BUCKET) {
        try {
          const padded = String(pageNum).padStart(4, '0');
          const direct = await env.BOOKS_BUCKET.get(`study-pages/${bookId}/p${padded}.jpg`);
          if (direct) {
            const bytes = new Uint8Array(await direct.arrayBuffer());
            memCacheSet(memKey, bytes);
            const resp = new Response(bytes, {
              status: 200,
              headers: {
                'Content-Type': 'image/jpeg',
                'Content-Length': String(bytes.byteLength),
                'Cache-Control': 'public, max-age=31536000, immutable',
                'X-Book-Page': memKey,
                'Server-Timing': 'page;desc="r2-direct"',
              },
            });
            if (edgeCache) {
              const putP = edgeCache.put(cacheKey, resp.clone());
              if (context.waitUntil) context.waitUntil(putP);
              else await putP;
            }
            return resp;
          }
        } catch {
          // Fall through to shard fetch
        }
      }

      let sourceLabel = 'gh-range';
      let fetchPromise = pageInFlight.get(memKey);
      if (!fetchPromise) {
        fetchPromise = fetchShardBytes(spec.assetName, spec.offset, spec.len, env)
          .then(({ bytes, source }) => {
            sourceLabel = source;
            memCacheSet(memKey, bytes);
            return bytes;
          })
          .finally(() => {
            pageInFlight.delete(memKey);
          });
        pageInFlight.set(memKey, fetchPromise);
      }

      const bytes = await fetchPromise;
      const resp = new Response(bytes, {
        status: 200,
        headers: {
          'Content-Type': 'image/jpeg',
          'Content-Length': String(bytes.byteLength),
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Book-Page': memKey,
          'Server-Timing': `page;desc="${sourceLabel}"`,
        },
      });
      if (edgeCache) {
        const putP = edgeCache.put(cacheKey, resp.clone());
        if (context.waitUntil) context.waitUntil(putP);
        else await putP;
      }
      return resp;
    }

    // 0c. Multi-page contiguous Range batch endpoint (/api/book-batch/:bookId/:startPage/:count)
    // Fetches up to 10 consecutive pages in ONE upstream Range request and packs them into a compact binary frame
    if (route.startsWith('book-batch/') && method === 'GET') {
      const parts = route.split('/');
      const bookId = decodeURIComponent(parts[1] || '');
      const startPage = Number(parts[2] || '0');
      const reqCount = Number(parts[3] || '6');
      const batch = resolveBatchShard(bookId, startPage, reqCount);
      if (!batch) {
        return jsonResponse({ error: 'Book batch not found' }, 404);
      }

      // Fast path: if every page in the batch is already in L1 isolate memory cache, pack immediately
      const cachedSlices: Uint8Array[] = [];
      let allInMem = true;
      for (const item of batch.pages) {
        const hit = memCacheGet(`${bookId}/${item.p}`);
        if (!hit || hit.byteLength !== item.l) {
          allInMem = false;
          break;
        }
        cachedSlices.push(hit);
      }
      if (allInMem) {
        const combined = new Uint8Array(batch.totalLen);
        let pos = 0;
        for (const s of cachedSlices) {
          combined.set(s, pos);
          pos += s.byteLength;
        }
        const framed = packBatchEnvelope(bookId, batch.pages, combined);
        return new Response(framed, {
          status: 200,
          headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Length': String(framed.byteLength),
            'Cache-Control': 'public, max-age=31536000, immutable',
            'Server-Timing': 'batch;desc="l1-mem"',
          },
        });
      }

      const cfCaches = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
      const edgeCache = cfCaches?.default;
      const cacheKey = new Request(url.toString(), { method: 'GET' });
      if (edgeCache) {
        const hit = await edgeCache.match(cacheKey);
        if (hit) return hit;
      }

      const { bytes, source } = await fetchShardBytes(batch.assetName, batch.offset, batch.totalLen, env);

      // Populate L1 memory cache for every individual page inside this batch
      let cursor = 0;
      const validPages: Array<{ p: number; l: number }> = [];
      for (const item of batch.pages) {
        if (cursor + item.l > bytes.byteLength) break;
        memCacheSet(`${bookId}/${item.p}`, bytes.slice(cursor, cursor + item.l));
        validPages.push(item);
        cursor += item.l;
      }

      const framed = packBatchEnvelope(bookId, validPages, bytes.subarray(0, cursor));
      const resp = new Response(framed, {
        status: 200,
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(framed.byteLength),
          'Cache-Control': 'public, max-age=31536000, immutable',
          'Server-Timing': `batch;desc="${source}"`,
        },
      });
      if (edgeCache) {
        const putP = edgeCache.put(cacheKey, resp.clone());
        if (context.waitUntil) context.waitUntil(putP);
        else await putP;
      }
      return resp;
    }

    if (!env.DB) {
      return jsonResponse({ error: '云端数据库尚未绑定，请先绑定 D1 数据库 DB' }, 503);
    }

    // 1. Health check
    if (route === 'health' && method === 'GET') {
      const ping = await env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
      return jsonResponse({ ok: ping?.ok === 1, database: 'kaoyan-408-db' });
    }

    // 2. Auth: current user
    if (route === 'auth/me' && method === 'GET') {
      const user = await resolveSessionUser(request, env.DB);
      return jsonResponse({ user });
    }

    // 3. Auth: register
    if (route === 'auth/register' && method === 'POST') {
      const body = await readBoundedJson<{ username?: string; password?: string }>(request, 4096);
      const { username, displayName } = validateCredentials(body.username || '', body.password || '');

      const existing = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first<{ id: string }>();
      if (existing) {
        throw new HttpError(409, '该账号已被注册，请直接登录或换一个账号名');
      }

      const userId = crypto.randomUUID();
      const salt = randomHex(16);
      const hash = await hashPassword(body.password || '', salt);
      const now = new Date().toISOString();

      await env.DB.prepare(
        'INSERT INTO users (id, username, display_name, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
        .bind(userId, username, displayName, hash, salt, now)
        .run();

      const cookie = await createSession(request, env.DB, userId);
      return jsonResponse(
        { user: { id: userId, username, displayName } },
        201,
        { 'Set-Cookie': cookie }
      );
    }

    // 4. Auth: login
    if (route === 'auth/login' && method === 'POST') {
      const body = await readBoundedJson<{ username?: string; password?: string }>(request, 4096);
      const username = normalizeUsername(body.username || '');
      const password = body.password || '';
      if (!username || !password) {
        throw new HttpError(400, '请输入账号和密码');
      }

      const row = await env.DB.prepare(
        'SELECT id, username, display_name, password_hash, password_salt FROM users WHERE username = ?'
      )
        .bind(username)
        .first<UserRow>();

      if (!row) {
        throw new HttpError(401, '账号或密码不正确');
      }

      const candidateHash = await hashPassword(password, row.password_salt);
      const ok = await constantTimeEqual(candidateHash, row.password_hash);
      if (!ok) {
        throw new HttpError(401, '账号或密码不正确');
      }

      const cookie = await createSession(request, env.DB, row.id);
      return jsonResponse(
        { user: { id: row.id, username: row.username, displayName: row.display_name } },
        200,
        { 'Set-Cookie': cookie }
      );
    }

    // 5. Auth: logout
    if (route === 'auth/logout' && method === 'POST') {
      const token = getCookie(request, SESSION_COOKIE);
      if (token) {
        const tokenHash = await sha256Hex(token);
        await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
      }
      return jsonResponse(
        { ok: true },
        200,
        { 'Set-Cookie': buildSessionCookie(request, '', 0) }
      );
    }

    // 5b. Auth: change password (requires active session + current password)
    if (route === 'auth/change-password' && method === 'POST') {
      const user = await resolveSessionUser(request, env.DB);
      if (!user) throw new HttpError(401, '请先登录账号');
      const body = await readBoundedJson<{ currentPassword?: string; newPassword?: string }>(request, 4096);
      const curPwd = body.currentPassword || '';
      const newPwd = body.newPassword || '';
      if (!newPwd || newPwd.length < 6 || newPwd.length > 128) {
        throw new HttpError(400, '新密码长度需在 6–128 位之间');
      }
      const row = await env.DB.prepare('SELECT password_hash, password_salt FROM users WHERE id = ?')
        .bind(user.id)
        .first<{ password_hash: string; password_salt: string }>();
      if (!row) throw new HttpError(404, '账号不存在');
      const curHash = await hashPassword(curPwd, row.password_salt);
      if (!(await constantTimeEqual(curHash, row.password_hash))) {
        throw new HttpError(401, '当前密码不正确');
      }
      const nextSalt = randomHex(16);
      const nextHash = await hashPassword(newPwd, nextSalt);
      await env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?')
        .bind(nextHash, nextSalt, user.id)
        .run();
      return jsonResponse({ ok: true });
    }

    // 6. Sync English state (vocab, sentences, drafts, attempts, questionLogs, aiReports, referenceChecks)
    if (route === 'sync/english') {
      const user = await resolveSessionUser(request, env.DB);
      if (!user) throw new HttpError(401, '请先登录账号');

      if (method === 'GET') {
        const row = await env.DB.prepare(
          'SELECT state_json, updated_at, revision FROM user_english_state WHERE user_id = ?'
        )
          .bind(user.id)
          .first<{ state_json: string; updated_at: string; revision: number }>();

        if (!row) {
          return jsonResponse({ state: null, updatedAt: null, revision: 0 });
        }
        return jsonResponse({
          state: JSON.parse(row.state_json),
          updatedAt: row.updated_at,
          revision: row.revision,
        });
      }

      if (method === 'PUT') {
        const body = await readBoundedJson<{ state?: unknown; baseRevision?: number }>(request, MAX_ENGLISH_STATE_BYTES);
        if (!body.state || typeof body.state !== 'object') {
          throw new HttpError(400, '缺少有效的英语同步数据');
        }

        // Check existing revision for multi-device conflict-free merge
        const existing = await env.DB.prepare(
          'SELECT state_json, revision FROM user_english_state WHERE user_id = ?'
        )
          .bind(user.id)
          .first<{ state_json: string; revision: number }>();

        let finalState = body.state as Record<string, unknown>;
        let merged = false;
        if (existing && typeof body.baseRevision === 'number' && existing.revision > body.baseRevision) {
          const cloudObj = JSON.parse(existing.state_json) as Record<string, unknown>;
          finalState = mergeEnglishStates(cloudObj, finalState);
          merged = true;
        }

        const stateStr = JSON.stringify(finalState);
        if (new TextEncoder().encode(stateStr).byteLength > MAX_ENGLISH_STATE_BYTES) {
          throw new HttpError(413, '数据体积超过云端上限');
        }
        const now = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO user_english_state (user_id, state_json, updated_at, revision)
           VALUES (?, ?, ?, 1)
           ON CONFLICT(user_id) DO UPDATE SET
             state_json = excluded.state_json,
             updated_at = excluded.updated_at,
             revision = user_english_state.revision + 1`
        )
          .bind(user.id, stateStr, now)
          .run();

        const meta = await env.DB.prepare('SELECT revision, updated_at FROM user_english_state WHERE user_id = ?')
          .bind(user.id)
          .first<{ revision: number; updated_at: string }>();

        return jsonResponse({
          ok: true,
          merged,
          state: merged ? finalState : undefined,
          updatedAt: meta?.updated_at || now,
          revision: meta?.revision || 1,
        });
      }
    }

    // 7. Sync 408 mastered questions
    if (route === 'sync/408') {
      const user = await resolveSessionUser(request, env.DB);
      if (!user) throw new HttpError(401, '请先登录账号');

      if (method === 'GET') {
        const row = await env.DB.prepare('SELECT mastered_json, updated_at FROM user_408_state WHERE user_id = ?')
          .bind(user.id)
          .first<{ mastered_json: string; updated_at: string }>();
        return jsonResponse({
          mastered: row ? (JSON.parse(row.mastered_json) as string[]) : null,
          updatedAt: row?.updated_at || null,
        });
      }

      if (method === 'PUT') {
        const body = await readBoundedJson<{ mastered?: unknown; merge?: boolean }>(request, MAX_408_STATE_BYTES);
        if (!Array.isArray(body.mastered)) {
          throw new HttpError(400, 'mastered 必须是题号数组');
        }
        let cleanList = body.mastered.filter((x): x is string => typeof x === 'string').slice(0, 2000);
        if (body.merge) {
          const existing = await env.DB.prepare('SELECT mastered_json FROM user_408_state WHERE user_id = ?')
            .bind(user.id)
            .first<{ mastered_json: string }>();
          if (existing) {
            const prev = JSON.parse(existing.mastered_json) as string[];
            cleanList = [...new Set([...prev, ...cleanList])].slice(0, 2000);
          }
        }
        const now = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO user_408_state (user_id, mastered_json, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET
             mastered_json = excluded.mastered_json,
             updated_at = excluded.updated_at`
        )
          .bind(user.id, JSON.stringify(cleanList), now)
          .run();
        return jsonResponse({ ok: true, mastered: cleanList, updatedAt: now });
      }
    }

    // 8. Sync in-page book reader annotations & bookmarks (per user + bookId)
    if (route === 'sync/reader-notes') {
      const user = await resolveSessionUser(request, env.DB);
      if (!user) throw new HttpError(401, '请先登录账号');

      if (!readerNotesTableReady) {
        await env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS user_reader_notes (
             user_id TEXT NOT NULL,
             book_id TEXT NOT NULL,
             notes_json TEXT NOT NULL,
             updated_at TEXT NOT NULL,
             PRIMARY KEY (user_id, book_id)
           )`
        ).run();
        readerNotesTableReady = true;
      }

      const bookId = (url.searchParams.get('bookId') || '').trim();
      if (!bookId || bookId.length > 64 || !/^[a-z0-9_-]+$/i.test(bookId)) {
        throw new HttpError(400, '无效的书目编号');
      }

      if (method === 'GET') {
        const row = await env.DB.prepare(
          'SELECT notes_json, updated_at FROM user_reader_notes WHERE user_id = ? AND book_id = ?'
        )
          .bind(user.id, bookId)
          .first<{ notes_json: string; updated_at: string }>();
        return jsonResponse({
          notes: row ? JSON.parse(row.notes_json) : null,
          updatedAt: row?.updated_at || null,
        });
      }

      if (method === 'PUT') {
        const body = await readBoundedJson<{ notes?: unknown }>(request, MAX_READER_NOTES_BYTES);
        if (!body.notes || typeof body.notes !== 'object') {
          throw new HttpError(400, 'notes 必须是合法对象');
        }
        const now = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO user_reader_notes (user_id, book_id, notes_json, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(user_id, book_id) DO UPDATE SET
             notes_json = excluded.notes_json,
             updated_at = excluded.updated_at`
        )
          .bind(user.id, bookId, JSON.stringify(body.notes), now)
          .run();
        return jsonResponse({ ok: true, updatedAt: now });
      }
    }

    // 9. Personal Obsidian-style User Notes (Cloudflare D1, per user)
    if (route === 'notes' || route.startsWith('notes/')) {
      const user = await resolveSessionUser(request, env.DB);
      if (!user) throw new HttpError(401, '请先登录账号');
      await ensureUserNotesTables(env.DB);

      const noteIdParam = route.startsWith('notes/') ? route.slice('notes/'.length).trim() : '';

      if (route === 'notes' && method === 'GET') {
        const subjectParam = (url.searchParams.get('subject') || '').trim();
        type NoteRow = {
          id: string;
          subject: string;
          category: string;
          title: string;
          tags_json: string;
          content: string;
          pinned: number;
          created_at: string;
          updated_at: string;
        };
        const res = subjectParam
          ? await env.DB.prepare(
              `SELECT id, subject, category, title, tags_json, content, pinned, created_at, updated_at
               FROM user_notes WHERE user_id = ? AND subject = ?
               ORDER BY pinned DESC, updated_at DESC LIMIT 300`
            )
              .bind(user.id, subjectParam.slice(0, 24))
              .all<NoteRow>()
          : await env.DB.prepare(
              `SELECT id, subject, category, title, tags_json, content, pinned, created_at, updated_at
               FROM user_notes WHERE user_id = ?
               ORDER BY pinned DESC, updated_at DESC LIMIT 300`
            )
              .bind(user.id)
              .all<NoteRow>();

        const notes = (res.results || []).map((row) => {
          let tags: string[] = [];
          try {
            const parsed = JSON.parse(row.tags_json);
            if (Array.isArray(parsed)) tags = parsed.filter((t): t is string => typeof t === 'string');
          } catch {
            tags = [];
          }
          return {
            id: row.id,
            subject: row.subject,
            category: row.category,
            title: row.title,
            tags,
            content: row.content,
            pinned: Boolean(row.pinned),
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          };
        });
        return jsonResponse({ notes });
      }

      if ((route === 'notes' && method === 'POST') || (noteIdParam && method === 'PUT')) {
        const body = await readBoundedJson<{
          id?: unknown;
          subject?: unknown;
          category?: unknown;
          title?: unknown;
          tags?: unknown;
          content?: unknown;
          pinned?: unknown;
          createdAt?: unknown;
        }>(request, MAX_USER_NOTE_BYTES);

        const rawId = noteIdParam || (typeof body.id === 'string' ? body.id.trim() : '');
        const id = rawId || `un_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
        if (!/^[a-z0-9_-]{4,64}$/i.test(id)) {
          throw new HttpError(400, '无效的笔记 ID');
        }

        const existing = await env.DB.prepare('SELECT user_id, created_at FROM user_notes WHERE id = ?')
          .bind(id)
          .first<{ user_id: string; created_at: string }>();
        if (existing && existing.user_id !== user.id) {
          throw new HttpError(403, '无权修改该笔记');
        }

        const subject =
          typeof body.subject === 'string' && body.subject.trim()
            ? body.subject.trim().slice(0, 24)
            : '408';
        const category =
          typeof body.category === 'string' && body.category.trim()
            ? body.category.trim().slice(0, 32)
            : '手写拍照';
        const title =
          typeof body.title === 'string' && body.title.trim()
            ? body.title.trim().slice(0, 120)
            : '未命名笔记';
        const content = typeof body.content === 'string' ? body.content.slice(0, 380_000) : '';
        const tags = Array.isArray(body.tags)
          ? [...new Set(body.tags.filter((t): t is string => typeof t === 'string').map((t) => t.trim().replace(/^#+/, '').slice(0, 24)).filter(Boolean))].slice(0, 16)
          : [];
        const pinned = body.pinned ? 1 : 0;
        const now = new Date().toISOString();
        const createdAt =
          existing?.created_at ||
          (typeof body.createdAt === 'string' && !Number.isNaN(Date.parse(body.createdAt))
            ? body.createdAt
            : now);

        await env.DB.prepare(
          `INSERT INTO user_notes (id, user_id, subject, category, title, tags_json, content, pinned, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             subject = excluded.subject,
             category = excluded.category,
             title = excluded.title,
             tags_json = excluded.tags_json,
             content = excluded.content,
             pinned = excluded.pinned,
             updated_at = excluded.updated_at`
        )
          .bind(id, user.id, subject, category, title, JSON.stringify(tags), content, pinned, createdAt, now)
          .run();

        return jsonResponse({
          ok: true,
          note: {
            id,
            subject,
            category,
            title,
            tags,
            content,
            pinned: Boolean(pinned),
            createdAt,
            updatedAt: now,
          },
        });
      }

      if (noteIdParam && method === 'DELETE') {
        if (!/^[a-z0-9_-]{4,64}$/i.test(noteIdParam)) {
          throw new HttpError(400, '无效的笔记 ID');
        }
        await env.DB.prepare('DELETE FROM user_notes WHERE id = ? AND user_id = ?')
          .bind(noteIdParam, user.id)
          .run();
        return jsonResponse({ ok: true, id: noteIdParam });
      }
    }

    // 10. Private Note Images (handwritten photos & desktop screenshots stored in D1)
    if (route === 'note-img' && method === 'POST') {
      const user = await resolveSessionUser(request, env.DB);
      if (!user) throw new HttpError(401, '请先登录账号后再上传云端图片');
      await ensureUserNotesTables(env.DB);

      const body = await readBoundedJson<{ mime?: unknown; dataB64?: unknown }>(request, MAX_NOTE_IMG_JSON_BYTES);
      const mime = typeof body.mime === 'string' ? body.mime.trim().toLowerCase() : '';
      if (!ALLOWED_NOTE_IMG_MIMES.has(mime)) {
        throw new HttpError(400, '仅支持 JPEG / PNG / WebP 图片');
      }
      if (typeof body.dataB64 !== 'string') {
        throw new HttpError(400, '缺少图片数据');
      }
      const cleanedB64 = body.dataB64.replace(/^data:image\/[a-z+.-]+;base64,/i, '').replace(/\s+/g, '');
      if (!cleanedB64 || cleanedB64.length > MAX_NOTE_IMG_B64_CHARS || !/^[A-Za-z0-9+/=]+$/.test(cleanedB64)) {
        throw new HttpError(413, '压缩后的图片仍然过大或格式无效，请重试');
      }
      const sizeBytes = Math.floor((cleanedB64.length * 3) / 4);
      const id = `ni_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
      const now = new Date().toISOString();

      await env.DB.prepare(
        `INSERT INTO user_note_images (id, user_id, mime, data_b64, size_bytes, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
        .bind(id, user.id, mime, cleanedB64, sizeBytes, now)
        .run();

      return jsonResponse({
        ok: true,
        id,
        url: `/api/note-img/${id}`,
        mime,
        sizeBytes,
      });
    }

    if (route.startsWith('note-img/')) {
      const imgId = route.slice('note-img/'.length).trim();
      if (!/^ni_[a-z0-9]{8,24}$/i.test(imgId)) {
        return jsonResponse({ error: '无效的图片编号' }, 400);
      }
      const user = await resolveSessionUser(request, env.DB);
      if (!user) return jsonResponse({ error: '请先登录查看私人笔记图片' }, 401);
      await ensureUserNotesTables(env.DB);

      if (method === 'GET') {
        const row = await env.DB.prepare('SELECT user_id, mime, data_b64 FROM user_note_images WHERE id = ?')
          .bind(imgId)
          .first<{ user_id: string; mime: string; data_b64: string }>();
        if (!row || row.user_id !== user.id) {
          return jsonResponse({ error: '图片不存在' }, 404);
        }
        const bytes = base64ToUint8Array(row.data_b64);
        return new Response(bytes, {
          status: 200,
          headers: {
            'Content-Type': row.mime,
            'Cache-Control': 'private, max-age=31536000, immutable',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }

      if (method === 'DELETE') {
        await env.DB.prepare('DELETE FROM user_note_images WHERE id = ? AND user_id = ?')
          .bind(imgId, user.id)
          .run();
        return jsonResponse({ ok: true, id: imgId });
      }
    }

    return jsonResponse({ error: 'Not Found' }, 404);
  } catch (err) {
    if (err instanceof HttpError) {
      return jsonResponse({ error: err.message }, err.status);
    }
    const message = err instanceof Error ? err.message : 'Internal server error';
    console.error(JSON.stringify({ level: 'error', route, method, message }));
    return jsonResponse({ error: '服务器内部错误，请稍后重试' }, 500);
  }
}
