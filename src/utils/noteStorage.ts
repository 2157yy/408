import type { StudyNoteDoc } from '../components/MarkdownNoteViewer';

export interface UserNote {
  id: string;
  subject: string;
  category: string;
  title: string;
  tags: string[];
  content: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export const NOTE_CATEGORIES = [
  '手写拍照',
  '电脑截屏',
  '数据结构',
  '计算机组成原理',
  '操作系统',
  '计算机网络',
  '408 真题复盘',
] as const;

export const PRESET_TAGS = [
  '手写笔记',
  '截屏错题',
  '高频易错',
  '算法模板',
  '考前必看',
  '真题复盘',
] as const;

const LOCAL_NOTES_KEY_PREFIX = 'kaoyan-user-notes-v1:';
const IDB_NAME = 'kaoyan-guest-images-v1';
const IDB_STORE = 'images';
const MAX_B64_CHARS = 540_000; // ~405 KB binary, safely under Cloudflare D1 1MB row limit

const objectUrlCache = new Map<string, string>();

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function formatShortTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function countImagesInMarkdown(md: string): number {
  const matches = (md || '').match(/!\[[^\]]*\]\([^)\n]+\)/g);
  return matches ? matches.length : 0;
}

export function extractHeadingsFromMarkdown(md: string): string[] {
  const out: string[] = [];
  for (const line of (md || '').split('\n')) {
    const m = line.trim().match(/^#{1,3}\s+(.+)$/);
    if (m) out.push(m[1].trim());
  }
  return out;
}

export function userNoteToStudyDoc(note: UserNote): StudyNoteDoc {
  const cleanText = note.content.replace(/!\[[^\]]*\]\([^)\n]+\)/g, '').trim();
  return {
    id: note.id,
    title: note.title || '未命名笔记',
    category: note.category || '手写拍照',
    subtitle: [
      note.tags.length > 0 ? note.tags.map((t) => `#${t}`).join(' ') : '',
      note.updatedAt ? `更新于 ${formatShortTime(note.updatedAt)}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
    charCount: cleanText.length,
    imageCount: countImagesInMarkdown(note.content),
    headings: extractHeadingsFromMarkdown(note.content),
    content: note.content,
  };
}

export function createBlankNote(preset?: Partial<UserNote>): UserNote {
  const now = new Date();
  const iso = now.toISOString();
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateLabel = `${now.getMonth() + 1}月${now.getDate()}日`;
  const defaultTitle =
    preset?.category === '手写拍照'
      ? `408 手写笔记 · ${dateLabel} ${pad(now.getHours())}:${pad(now.getMinutes())}`
      : preset?.category === '电脑截屏'
        ? `408 截屏整理 · ${dateLabel} ${pad(now.getHours())}:${pad(now.getMinutes())}`
        : `408 笔记 · ${dateLabel}`;

  return {
    id: makeId('un'),
    subject: preset?.subject || '408',
    category: preset?.category || '手写拍照',
    title: preset?.title || defaultTitle,
    tags: preset?.tags ? [...preset.tags] : [],
    content: preset?.content ?? '',
    pinned: Boolean(preset?.pinned),
    createdAt: iso,
    updatedAt: iso,
  };
}

// ==================== Local Storage Cache ====================

export function loadLocalUserNotes(subject = '408'): UserNote[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_NOTES_KEY_PREFIX}${subject}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((n): n is UserNote => Boolean(n && typeof n === 'object' && typeof n.id === 'string'))
      .map((n) => ({
        id: n.id,
        subject: typeof n.subject === 'string' ? n.subject : subject,
        category: typeof n.category === 'string' ? n.category : '手写拍照',
        title: typeof n.title === 'string' ? n.title : '未命名笔记',
        tags: Array.isArray(n.tags) ? n.tags.filter((t): t is string => typeof t === 'string') : [],
        content: typeof n.content === 'string' ? n.content : '',
        pinned: Boolean(n.pinned),
        createdAt: typeof n.createdAt === 'string' ? n.createdAt : new Date().toISOString(),
        updatedAt: typeof n.updatedAt === 'string' ? n.updatedAt : new Date().toISOString(),
      }))
      .sort(sortNotes);
  } catch {
    return [];
  }
}

export function saveLocalUserNotes(notes: UserNote[], subject = '408'): void {
  try {
    const sorted = [...notes].sort(sortNotes);
    localStorage.setItem(`${LOCAL_NOTES_KEY_PREFIX}${subject}`, JSON.stringify(sorted));
  } catch {
    // ignore quota error
  }
}

export function sortNotes(a: UserNote, b: UserNote): number {
  if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
  return (b.updatedAt || '').localeCompare(a.updatedAt || '');
}

// ==================== IndexedDB for Guest Mode Images ====================

function openGuestImageDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function saveGuestImage(blob: Blob, mime: string): Promise<string> {
  const id = makeId('li');
  const db = await openGuestImageDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put({ id, mime, blob, createdAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
  });
  const uri = `local-img://${id}`;
  const objUrl = URL.createObjectURL(blob);
  objectUrlCache.set(uri, objUrl);
  return uri;
}

export async function getGuestImageBlob(localUri: string): Promise<{ blob: Blob; mime: string } | null> {
  if (!localUri.startsWith('local-img://')) return null;
  const id = localUri.slice('local-img://'.length);
  try {
    const db = await openGuestImageDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => {
        const val = req.result as { blob?: Blob; mime?: string } | undefined;
        if (val?.blob) {
          resolve({ blob: val.blob, mime: val.mime || val.blob.type || 'image/jpeg' });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function resolveGuestImageUrl(localUri: string): Promise<string | null> {
  if (!localUri.startsWith('local-img://')) return localUri;
  const cached = objectUrlCache.get(localUri);
  if (cached) return cached;
  const found = await getGuestImageBlob(localUri);
  if (!found) return null;
  const url = URL.createObjectURL(found.blob);
  objectUrlCache.set(localUri, url);
  return url;
}

// ==================== Client-Side Image Compression ====================

async function loadImageSource(file: Blob): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file);
      return {
        width: bmp.width,
        height: bmp.height,
        draw: (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h),
        cleanup: () => bmp.close(),
      };
    } catch {
      // fallback to HTMLImageElement
    }
  }
  const objUrl = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('无法读取该图片，请确认是有效的图片文件'));
    el.src = objUrl;
  });
  return {
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
    cleanup: () => URL.revokeObjectURL(objUrl),
  };
}

function dataUrlToBlob(dataUrl: string, mime: string): { blob: Blob; b64: string } {
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return { blob: new Blob([arr], { type: mime }), b64 };
}

export async function compressImageFile(file: Blob): Promise<{
  mime: string;
  dataB64: string;
  blob: Blob;
  width: number;
  height: number;
  sizeBytes: number;
}> {
  const source = await loadImageSource(file);
  try {
    const attempts: Array<{ maxDim: number; quality: number }> = [
      { maxDim: 1440, quality: 0.78 },
      { maxDim: 1440, quality: 0.66 },
      { maxDim: 1280, quality: 0.58 },
      { maxDim: 1080, quality: 0.52 },
      { maxDim: 920, quality: 0.45 },
    ];

    let best: { mime: string; dataB64: string; blob: Blob; width: number; height: number; sizeBytes: number } | null = null;

    for (const attempt of attempts) {
      const scale = Math.min(1, attempt.maxDim / Math.max(source.width, source.height, 1));
      const w = Math.max(1, Math.round(source.width * scale));
      const h = Math.max(1, Math.round(source.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('浏览器不支持图片压缩画布');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      source.draw(ctx, w, h);

      const mime = 'image/jpeg';
      const dataUrl = canvas.toDataURL(mime, attempt.quality);
      const { blob, b64 } = dataUrlToBlob(dataUrl, mime);
      best = { mime, dataB64: b64, blob, width: w, height: h, sizeBytes: blob.size };
      if (b64.length <= MAX_B64_CHARS) {
        return best;
      }
    }

    if (!best) throw new Error('图片压缩失败');
    return best;
  } finally {
    source.cleanup();
  }
}

// ==================== Cloud API Wrappers ====================

async function postCompressedImageToCloud(mime: string, dataB64: string): Promise<{ url: string; id: string; sizeBytes: number }> {
  const res = await fetch('/api/note-img', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mime, dataB64 }),
  });
  const data = (await res.json().catch(() => ({}))) as { url?: string; id?: string; sizeBytes?: number; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || `图片上传失败 (${res.status})`);
  }
  return { url: data.url, id: data.id || '', sizeBytes: data.sizeBytes || 0 };
}

export async function uploadNoteImage(
  file: Blob,
  preferCloud: boolean
): Promise<{ url: string; cloud: boolean; sizeBytes: number; width: number; height: number }> {
  const compressed = await compressImageFile(file);
  if (preferCloud) {
    try {
      const uploaded = await postCompressedImageToCloud(compressed.mime, compressed.dataB64);
      return {
        url: uploaded.url,
        cloud: true,
        sizeBytes: compressed.sizeBytes,
        width: compressed.width,
        height: compressed.height,
      };
    } catch {
      // Fallback to guest IndexedDB if offline or session expired so user never loses their photo!
    }
  }
  const localUrl = await saveGuestImage(compressed.blob, compressed.mime);
  return {
    url: localUrl,
    cloud: false,
    sizeBytes: compressed.sizeBytes,
    width: compressed.width,
    height: compressed.height,
  };
}

export async function fetchCloudUserNotes(subject = '408'): Promise<UserNote[] | null> {
  try {
    const res = await fetch(`/api/notes?subject=${encodeURIComponent(subject)}`, {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { notes?: UserNote[] };
    if (!Array.isArray(data.notes)) return null;
    return data.notes.sort(sortNotes);
  } catch {
    return null;
  }
}

export async function promoteLocalImagesInContent(content: string): Promise<{
  content: string;
  uploadedCount: number;
}> {
  if (!content.includes('local-img://')) {
    return { content, uploadedCount: 0 };
  }
  let nextContent = content;
  let uploadedCount = 0;
  const matches = [...new Set(nextContent.match(/local-img:\/\/[a-z0-9_-]+/gi) || [])];
  for (const localUri of matches) {
    const found = await getGuestImageBlob(localUri);
    if (!found) continue;
    try {
      const compressed = await compressImageFile(found.blob);
      const up = await postCompressedImageToCloud(compressed.mime, compressed.dataB64);
      nextContent = nextContent.split(localUri).join(up.url);
      uploadedCount++;
    } catch {
      // keep local URI if upload fails
    }
  }
  return { content: nextContent, uploadedCount };
}

export async function saveUserNoteCloud(
  note: UserNote,
  opts?: { keepalive?: boolean }
): Promise<{ ok: true; note: UserNote } | { ok: false; error: string }> {
  try {
    const payload = JSON.stringify(note);
    const res = await fetch(`/api/notes/${encodeURIComponent(note.id)}`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: Boolean(opts?.keepalive && payload.length < 60_000),
    });
    const data = (await res.json().catch(() => ({}))) as { note?: UserNote; error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error || `HTTP ${res.status}` };
    }
    return { ok: true, note: data.note || note };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : '网络异常' };
  }
}

export async function deleteUserNoteCloud(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * 登录后自动把本地离线/访客笔记与 local-img:// 图片上传合并到云端 D1，保证跨端不丢数据
 */
export async function syncAndMergeUserNotes(subject = '408'): Promise<{
  notes: UserNote[];
  uploadedNotes: number;
  uploadedImages: number;
}> {
  const localNotes = loadLocalUserNotes(subject);
  const cloudNotes = await fetchCloudUserNotes(subject);
  if (!cloudNotes) {
    return { notes: localNotes, uploadedNotes: 0, uploadedImages: 0 };
  }

  const cloudById = new Map(cloudNotes.map((n) => [n.id, n]));
  let uploadedNotes = 0;
  let uploadedImages = 0;
  const mergedMap = new Map<string, UserNote>();

  for (const cn of cloudNotes) {
    mergedMap.set(cn.id, cn);
  }

  for (const ln of localNotes) {
    const existingCloud = cloudById.get(ln.id);
    const hasLocalImages = ln.content.includes('local-img://');
    const localIsNewer = !existingCloud || ln.updatedAt > existingCloud.updatedAt;

    if (!localIsNewer && !hasLocalImages) {
      continue;
    }

    const promoted = await promoteLocalImagesInContent(ln.content);
    uploadedImages += promoted.uploadedCount;

    const toPush: UserNote = { ...ln, content: promoted.content };
    const saved = await saveUserNoteCloud(toPush);
    if (saved.ok) {
      mergedMap.set(saved.note.id, saved.note);
      uploadedNotes++;
    } else {
      mergedMap.set(toPush.id, toPush);
    }
  }

  const merged = [...mergedMap.values()].sort(sortNotes);
  saveLocalUserNotes(merged, subject);
  return { notes: merged, uploadedNotes, uploadedImages };
}
