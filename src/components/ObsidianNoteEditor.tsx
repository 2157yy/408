import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { MarkdownNoteViewer } from './MarkdownNoteViewer';
import {
  NOTE_CATEGORIES,
  PRESET_TAGS,
  formatShortTime,
  uploadNoteImage,
  userNoteToStudyDoc,
  type UserNote,
} from '../utils/noteStorage';
import './obsidian-notes.css';

export type EditorViewMode = 'read' | 'split' | 'edit';

interface ObsidianNoteEditorProps {
  note: UserNote;
  allNoteTitles: string[];
  isLoggedIn: boolean;
  saveStatus: 'saved' | 'saving' | 'local' | 'error';
  initialMode?: EditorViewMode;
  onChange: (updated: UserNote) => void;
  onSaveNow: (current: UserNote) => Promise<{ ok: boolean; cloud: boolean; message: string }>;
  onDelete: (id: string) => void;
  onOpenWikiLink: (title: string) => void;
}

function defaultViewMode(preferred?: EditorViewMode): EditorViewMode {
  if (preferred) {
    if (preferred === 'split' && typeof window !== 'undefined' && window.innerWidth < 1024) {
      return 'edit';
    }
    return preferred;
  }
  if (typeof window !== 'undefined' && window.innerWidth >= 1024) return 'split';
  return 'edit';
}

function timeHHMM(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ObsidianNoteEditor({
  note,
  allNoteTitles,
  isLoggedIn,
  saveStatus,
  initialMode,
  onChange,
  onSaveNow,
  onDelete,
  onOpenWikiLink,
}: ObsidianNoteEditorProps) {
  const [mode, setMode] = useState<EditorViewMode>(() => defaultViewMode(initialMode));
  const [tagDraft, setTagDraft] = useState('');
  const [showWikiPicker, setShowWikiPicker] = useState(false);
  const [uploadingInfo, setUploadingInfo] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [manualSaving, setManualSaving] = useState(false);
  const [hasUnsavedEdit, setHasUnsavedEdit] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string>('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const noteRef = useRef(note);
  noteRef.current = note;

  // Reset confirmDelete & wiki picker when switching notes
  useEffect(() => {
    setConfirmDelete(false);
    setShowWikiPicker(false);
    setHasUnsavedEdit(false);
    setLastSavedAt('');
    if (initialMode) {
      setMode(defaultViewMode(initialMode));
    }
  }, [note.id, initialMode]);

  useEffect(() => {
    if (saveStatus === 'saved') {
      setHasUnsavedEdit(false);
    }
  }, [saveStatus]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3600);
  }, []);

  const patchNote = useCallback(
    (patch: Partial<UserNote>) => {
      const cur = noteRef.current;
      setHasUnsavedEdit(true);
      onChange({
        ...cur,
        ...patch,
        updatedAt: new Date().toISOString(),
      });
    },
    [onChange]
  );

  const handleManualSave = useCallback(
    async (switchToRead = false) => {
      if (manualSaving) return;
      setManualSaving(true);
      try {
        const res = await onSaveNow(noteRef.current);
        if (res.ok) {
          setHasUnsavedEdit(false);
          setLastSavedAt(timeHHMM());
          if (switchToRead) setMode('read');
        }
        showToast(res.message);
      } finally {
        setManualSaving(false);
      }
    },
    [manualSaving, onSaveNow, showToast]
  );

  // Cmd/Ctrl + S saves immediately; Cmd/Ctrl + E toggles Read / Edit just like Obsidian
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleManualSave(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setMode((prev) => {
          if (prev === 'read') return window.innerWidth >= 1024 ? 'split' : 'edit';
          return 'read';
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleManualSave]);

  const insertAtCursor = useCallback(
    (snippet: string, selectOffset?: { start: number; end: number }) => {
      const cur = noteRef.current;
      const el = textareaRef.current;
      if (!el) {
        const sep = cur.content && !cur.content.endsWith('\n') ? '\n\n' : '';
        patchNote({ content: `${cur.content}${sep}${snippet}` });
        return;
      }
      const start = el.selectionStart ?? cur.content.length;
      const end = el.selectionEnd ?? cur.content.length;
      const before = cur.content.slice(0, start);
      const after = cur.content.slice(end);
      const next = `${before}${snippet}${after}`;
      patchNote({ content: next });

      requestAnimationFrame(() => {
        if (!textareaRef.current) return;
        textareaRef.current.focus();
        const s = selectOffset ? start + selectOffset.start : start + snippet.length;
        const e = selectOffset ? start + selectOffset.end : start + snippet.length;
        textareaRef.current.setSelectionRange(s, e);
      });
    },
    [patchNote]
  );

  const wrapSelection = useCallback(
    (prefix: string, suffix: string, placeholder: string) => {
      const cur = noteRef.current;
      const el = textareaRef.current;
      if (!el) {
        insertAtCursor(`${prefix}${placeholder}${suffix}`);
        return;
      }
      const start = el.selectionStart ?? cur.content.length;
      const end = el.selectionEnd ?? cur.content.length;
      const selected = cur.content.slice(start, end) || placeholder;
      const replacement = `${prefix}${selected}${suffix}`;
      const next = `${cur.content.slice(0, start)}${replacement}${cur.content.slice(end)}`;
      patchNote({ content: next });
      requestAnimationFrame(() => {
        if (!textareaRef.current) return;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
      });
    },
    [insertAtCursor, patchNote]
  );

  const handleUploadFiles = useCallback(
    async (files: File[] | Blob[], sourceLabel: '408 手写笔记' | '电脑截屏' | '笔记配图') => {
      const imageFiles = files.filter((f) => !f.type || f.type.startsWith('image/'));
      if (imageFiles.length === 0) {
        showToast('未检测到图片文件');
        return;
      }

      // If currently in read-only mode, switch to split/edit so user sees their upload immediately
      setMode((cur) => (cur === 'read' ? (window.innerWidth >= 1024 ? 'split' : 'edit') : cur));

      const insertedLines: string[] = [];
      let totalKB = 0;
      let anyCloud = false;
      let anyLocal = false;

      for (let i = 0; i < imageFiles.length; i++) {
        const f = imageFiles[i];
        setUploadingInfo(`正在压缩并保存第 ${i + 1}/${imageFiles.length} 张图片…`);
        try {
          const res = await uploadNoteImage(f, isLoggedIn);
          totalKB += Math.max(1, Math.round(res.sizeBytes / 1024));
          if (res.cloud) anyCloud = true;
          else anyLocal = true;
          const caption =
            imageFiles.length > 1
              ? `${sourceLabel} ${timeHHMM()} #${i + 1}`
              : `${sourceLabel} ${timeHHMM()}`;
          insertedLines.push(`![${caption}](${res.url})`);
        } catch (err) {
          showToast(err instanceof Error ? err.message : '图片处理失败，请重试');
        }
      }

      setUploadingInfo(null);
      if (insertedLines.length > 0) {
        const block = `\n\n${insertedLines.join('\n\n')}\n\n`;
        insertAtCursor(block);
        const where = anyCloud && !anyLocal ? '云端同步库' : '本机缓存（登录后自动同步到云端）';
        showToast(`✓ 已插入 ${insertedLines.length} 张图片（${totalKB} KB · ${where}）`);
      }
    },
    [insertAtCursor, isLoggedIn, showToast]
  );

  const handlePaste = useCallback(
    (e: ReactClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageBlobs: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) imageBlobs.push(f);
        }
      }
      if (imageBlobs.length > 0) {
        e.preventDefault();
        void handleUploadFiles(imageBlobs, '电脑截屏');
      }
    },
    [handleUploadFiles]
  );

  const handleReadClipboardButton = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.read === 'function') {
      try {
        const clipItems = await navigator.clipboard.read();
        const blobs: Blob[] = [];
        for (const ci of clipItems) {
          const imgType = ci.types.find((t) => t.startsWith('image/'));
          if (imgType) {
            blobs.push(await ci.getType(imgType));
          }
        }
        if (blobs.length > 0) {
          await handleUploadFiles(blobs, '电脑截屏');
          return;
        }
        showToast('剪贴板里还没有截图，截屏后直接按 ⌘V / Ctrl+V 即可粘贴');
      } catch {
        // Browser denied clipboard.read() permission — focus textarea for native Ctrl+V / Cmd+V
        if (mode === 'read') setMode(window.innerWidth >= 1024 ? 'split' : 'edit');
        requestAnimationFrame(() => textareaRef.current?.focus());
        showToast('已定位到编辑区，直接按 ⌘V / Ctrl+V 即可粘贴电脑截屏');
      }
    } else {
      if (mode === 'read') setMode(window.innerWidth >= 1024 ? 'split' : 'edit');
      requestAnimationFrame(() => textareaRef.current?.focus());
      showToast('直接按 ⌘V / Ctrl+V 即可将电脑截屏粘贴进笔记');
    }
  }, [handleUploadFiles, mode, showToast]);

  const handleDragOver = (e: ReactDragEvent) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      if (!isDragging) setIsDragging(true);
    }
  };

  const handleDragLeave = (e: ReactDragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: ReactDragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer?.files || []).filter((f) => f.type.startsWith('image/'));
    if (files.length > 0) {
      void handleUploadFiles(files, '电脑截屏');
    }
  };

  const handleTextareaKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      insertAtCursor('  ');
    }
  };

  const handleAddTag = (raw: string) => {
    const clean = raw.trim().replace(/^#+/, '').slice(0, 24);
    if (!clean) return;
    if (!note.tags.includes(clean)) {
      patchNote({ tags: [...note.tags, clean].slice(0, 16) });
    }
    setTagDraft('');
  };

  const handleRemoveTag = (tag: string) => {
    patchNote({ tags: note.tags.filter((t) => t !== tag) });
  };

  const handleToggleTask = useCallback(
    (taskIndex: number) => {
      let seen = 0;
      const lines = noteRef.current.content.split('\n');
      const updatedLines = lines.map((line) => {
        const m = line.match(/^(\s*[-*+]\s+\[)( |x|X)(\]\s+.*)$/);
        if (!m) return line;
        if (seen === taskIndex) {
          seen++;
          const nextMark = m[2].toLowerCase() === 'x' ? ' ' : 'x';
          return `${m[1]}${nextMark}${m[3]}`;
        }
        seen++;
        return line;
      });
      patchNote({ content: updatedLines.join('\n') });
    },
    [patchNote]
  );

  const handleExportMarkdown = () => {
    const frontmatter = [
      '---',
      `title: "${(note.title || '未命名笔记').replace(/"/g, '\\"')}"`,
      `category: "${note.category}"`,
      `tags: [${note.tags.map((t) => `"${t}"`).join(', ')}]`,
      `updated: "${note.updatedAt}"`,
      '---',
      '',
    ].join('\n');
    const blob = new Blob([`${frontmatter}${note.content}`], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(note.title || '408-note').replace(/[\\/:*?"<>|]/g, '_')}.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('已导出 Obsidian 兼容 .md 文件');
  };

  const studyDoc = useMemo(() => userNoteToStudyDoc(note), [note]);

  const statusText =
    manualSaving || saveStatus === 'saving'
      ? '正在保存…'
      : saveStatus === 'error'
        ? '⚠ 云端未同步（点保存重试）'
        : isLoggedIn
          ? lastSavedAt
            ? `☁️ 已存云端 ${lastSavedAt}`
            : '☁️ 云端自动保存已开启'
          : lastSavedAt
            ? `💾 已存本机 ${lastSavedAt}`
            : '💾 已存本机（登录可跨端同步）';

  return (
    <div
      className={`obs-shell ${isDragging ? 'is-dragging' : ''}`}
      onPaste={handlePaste}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden native inputs for Mobile Camera & Multi-Photo Picker */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = '';
          if (files.length > 0) void handleUploadFiles(files, '408 手写笔记');
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = '';
          if (files.length > 0) void handleUploadFiles(files, '408 手写笔记');
        }}
      />

      {/* Top Obsidian Mode & Sync Bar */}
      <div className="obs-topbar">
        <div className="obs-mode-tabs" role="tablist" aria-label="视图模式">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'edit'}
            className={mode === 'edit' ? 'active' : ''}
            onClick={() => setMode('edit')}
          >
            ✎ 编辑
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'split'}
            className={`obs-split-only ${mode === 'split' ? 'active' : ''}`}
            onClick={() => setMode('split')}
          >
            ◫ 双栏实时预览
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'read'}
            className={mode === 'read' ? 'active' : ''}
            onClick={() => setMode('read')}
          >
            📖 阅读视图
          </button>
        </div>

        <div className="obs-topbar-right">
          <button
            type="button"
            className={`obs-save-btn ${hasUnsavedEdit || saveStatus === 'error' ? 'dirty' : ''}`}
            onClick={() => void handleManualSave(false)}
            disabled={manualSaving}
            title="立即保存笔记（快捷键 ⌘S / Ctrl+S）"
          >
            {manualSaving ? '保存中…' : saveStatus === 'error' ? '💾 重试保存' : hasUnsavedEdit ? '💾 保存笔记 *' : '💾 保存笔记'}
          </button>
          <span className={`obs-sync-pill ${saveStatus}`} title={formatShortTime(note.updatedAt)}>
            {statusText}
          </span>
          <button
            type="button"
            className={`obs-icon-btn ${note.pinned ? 'active' : ''}`}
            onClick={() => patchNote({ pinned: !note.pinned })}
            title={note.pinned ? '取消置顶' : '置顶该笔记'}
          >
            {note.pinned ? '📌 已置顶' : '📌 置顶'}
          </button>
          <button type="button" className="obs-icon-btn" onClick={handleExportMarkdown} title="导出为 Obsidian .md">
            ⬇ .md
          </button>
          {confirmDelete ? (
            <span className="obs-confirm-del">
              <button type="button" className="obs-del-yes" onClick={() => onDelete(note.id)}>
                确认删除
              </button>
              <button type="button" className="obs-icon-btn" onClick={() => setConfirmDelete(false)}>
                取消
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="obs-icon-btn danger"
              onClick={() => setConfirmDelete(true)}
              title="删除此笔记"
            >
              🗑
            </button>
          )}
        </div>
      </div>

      {/* Prominent Dual-Device Photo / Screenshot Intake Strip */}
      <div className="obs-capture-strip">
        <button
          type="button"
          className="obs-capture-btn camera"
          onClick={() => cameraInputRef.current?.click()}
          disabled={Boolean(uploadingInfo)}
        >
          <span aria-hidden="true">📷</span>
          <div>
            <strong>手机拍照上传</strong>
            <small>直接拍 408 手写纸质笔记</small>
          </div>
        </button>

        <button
          type="button"
          className="obs-capture-btn gallery"
          onClick={() => galleryInputRef.current?.click()}
          disabled={Boolean(uploadingInfo)}
        >
          <span aria-hidden="true">🖼</span>
          <div>
            <strong>相册 / 多图上传</strong>
            <small>一次选多页手写照片或图解</small>
          </div>
        </button>

        <button
          type="button"
          className="obs-capture-btn paste"
          onClick={() => void handleReadClipboardButton()}
          disabled={Boolean(uploadingInfo)}
        >
          <span aria-hidden="true">📋</span>
          <div>
            <strong>粘贴电脑截屏</strong>
            <small>点击读取或直接 ⌘V / Ctrl+V / 拖拽</small>
          </div>
        </button>
      </div>

      {(uploadingInfo || toast) && (
        <div className={`obs-status-banner ${uploadingInfo ? 'loading' : 'ok'}`} role="status">
          {uploadingInfo || toast}
        </div>
      )}

      {/* Read Mode: Clean Obsidian Reading View */}
      {mode === 'read' ? (
        <div className="obs-read-wrap">
          <MarkdownNoteViewer
            note={studyDoc}
            onOpenWikiLink={onOpenWikiLink}
            onToggleTask={handleToggleTask}
            headerActions={
              <button
                type="button"
                className="obs-edit-cta"
                onClick={() => setMode(window.innerWidth >= 1024 ? 'split' : 'edit')}
              >
                ✎ 继续编辑 / 拍图贴图
              </button>
            }
          />
        </div>
      ) : (
        <>
          {/* Obsidian Front-Matter Properties */}
          <div className="obs-meta-box">
            <input
              type="text"
              className="obs-title-input"
              value={note.title}
              onChange={(e) => patchNote({ title: e.target.value })}
              placeholder="输入笔记标题（例如：王道 OS 进程同步 PV 操作手写推导）"
              aria-label="笔记标题"
            />

            <div className="obs-props-row">
              <label className="obs-cat-select-wrap">
                <span>分类</span>
                <select
                  value={note.category}
                  onChange={(e) => patchNote({ category: e.target.value })}
                  aria-label="笔记分类"
                >
                  {NOTE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <div className="obs-tags-box">
                {note.tags.map((t) => (
                  <span key={t} className="obs-tag-chip">
                    #{t}
                    <button type="button" onClick={() => handleRemoveTag(t)} aria-label={`移除标签 ${t}`}>
                      ×
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  className="obs-tag-input"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddTag(tagDraft);
                    }
                  }}
                  onBlur={() => {
                    if (tagDraft.trim()) handleAddTag(tagDraft);
                  }}
                  placeholder="+ 添加 #标签 后回车"
                  aria-label="添加标签"
                />
              </div>
            </div>

            <div className="obs-preset-tags">
              <span>快捷标签：</span>
              {PRESET_TAGS.map((pt) => {
                const has = note.tags.includes(pt);
                return (
                  <button
                    key={pt}
                    type="button"
                    className={has ? 'active' : ''}
                    onClick={() => (has ? handleRemoveTag(pt) : handleAddTag(pt))}
                  >
                    #{pt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Markdown Quick-Format Bar */}
          <div className="obs-md-toolbar">
            <button type="button" onClick={() => insertAtCursor('\n## 二级标题\n', { start: 4, end: 8 })}>
              H2
            </button>
            <button type="button" onClick={() => insertAtCursor('\n### 三级标题\n', { start: 5, end: 9 })}>
              H3
            </button>
            <button type="button" onClick={() => wrapSelection('**', '**', '重点内容')}>
              <strong>B</strong>
            </button>
            <button type="button" onClick={() => wrapSelection('==', '==', '荧光高亮')}>
              荧光笔
            </button>
            <button type="button" onClick={() => wrapSelection('`', '`', '代码/公式')}>
              {'</>'}
            </button>
            <button type="button" onClick={() => insertAtCursor('\n```c\n// 算法核心代码\n```\n')}>
              代码块
            </button>
            <button type="button" onClick={() => insertAtCursor('\n> 易错提醒：')}>
              引用
            </button>
            <button type="button" onClick={() => insertAtCursor('\n- [ ] 待复习考点：')}>
              ☑ 待办
            </button>
            <div className="obs-wiki-wrap">
              <button
                type="button"
                className={showWikiPicker ? 'active' : ''}
                onClick={() => setShowWikiPicker((v) => !v)}
              >
                [[双链]]
              </button>
              {showWikiPicker && (
                <div className="obs-wiki-popover">
                  <div className="obs-wiki-head">插入 [[双向链接]] 跳转到其他笔记</div>
                  <div className="obs-wiki-list">
                    {allNoteTitles
                      .filter((t) => t !== note.title)
                      .slice(0, 24)
                      .map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            insertAtCursor(`[[${t}]]`);
                            setShowWikiPicker(false);
                          }}
                        >
                          [[{t}]]
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
            <span className="obs-toolbar-hint">支持 ⌘V / Ctrl+V 粘贴截图 · ⌘E 切换阅读</span>
          </div>

          {/* Editor / Split Preview Body */}
          <div className={`obs-body-grid ${mode === 'split' ? 'split' : 'single'}`}>
            <div className="obs-editor-pane">
              <textarea
                ref={textareaRef}
                className="obs-textarea"
                value={note.content}
                onChange={(e) => patchNote({ content: e.target.value })}
                onKeyDown={handleTextareaKeyDown}
                placeholder={`像 Obsidian 一样自由记录 408 笔记：\n\n• 手机端：点上方「📷 手机拍照上传」直接拍纸质手写笔记，自动压缩插入\n• 电脑端：微信/系统截屏后，直接在这里按 ⌘V / Ctrl+V 粘贴图片（或把图片拖进来）\n• Markdown 语法：支持 ## 标题、**加粗**、==荧光高亮==、- [ ] 复选框、代码块与 [[笔记双链]]`}
                spellCheck={false}
              />
              {isDragging && (
                <div className="obs-drop-overlay">
                  松开鼠标即可上传并插入图片到当前位置
                </div>
              )}
            </div>

            {mode === 'split' && (
              <div className="obs-preview-pane">
                <div className="obs-preview-label">实时预览（点击图片可放大）</div>
                <MarkdownNoteViewer
                  note={studyDoc}
                  compact
                  onOpenWikiLink={onOpenWikiLink}
                  onToggleTask={handleToggleTask}
                />
              </div>
            )}
          </div>

          <div className="obs-bottom-bar">
            <span className="obs-bottom-tip">
              {isLoggedIn
                ? '每次编辑都会自动保存，也可以点击右侧按钮立即同步到云端（快捷键 ⌘S / Ctrl+S）'
                : '内容已自动保存在当前浏览器；点左侧「登录」后，手机拍照与电脑截屏将自动云端同步'}
            </span>
            <div className="obs-bottom-actions">
              <button
                type="button"
                className="obs-save-btn dirty"
                onClick={() => void handleManualSave(false)}
                disabled={manualSaving}
              >
                {manualSaving ? '保存中…' : '💾 立即保存 (⌘S)'}
              </button>
              <button
                type="button"
                className="obs-icon-btn"
                onClick={() => void handleManualSave(true)}
                disabled={manualSaving}
              >
                ✓ 保存并阅读
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
