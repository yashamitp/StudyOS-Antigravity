import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import LinkExt from '@tiptap/extension-link';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Placeholder from '@tiptap/extension-placeholder';
import {
  Bold,
  Bookmark,
  Code2,
  Download,
  History,
  Italic,
  Link2,
  List,
  ListOrdered,
  Paperclip,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Table as TableIcon,
  Trash2,
} from 'lucide-react';
import { apiFetch, loadOfflineDraft, saveOfflineDraft, type ApiError } from '../lib/api';
import type { MeResponse } from '../components/AppShell';

interface NoteSummary {
  id: string;
  title: string;
  folder: string;
  tags: string[];
  bookmarked: boolean;
  version: number;
  updatedAt: string;
  backlinks: Array<{ id: string; title: string }>;
}

interface NoteDetail extends NoteSummary {
  contentHtml: string;
  contentMd: string;
  versions: Array<{ id: string; version: number; title: string; createdAt: string }>;
  attachments: Array<{ id: string; originalName: string; mimeType: string; sizeBytes: number }>;
}

export function NotesPage() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(params.get('doc'));
  const [title, setTitle] = useState('');
  const [folder, setFolder] = useState('General');
  const [tagsText, setTagsText] = useState('');
  const [saveStatus, setSaveStatus] = useState('Saved');
  const [conflictMsg, setConflictMsg] = useState('');
  const [showVersions, setShowVersions] = useState(false);

  const { data: me } = useQuery<MeResponse>({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/api/me'),
  });

  const qs = new URLSearchParams();
  if (search.trim()) qs.set('search', search.trim());
  if (folderFilter) qs.set('folder', folderFilter);

  const { data: listData } = useQuery<{ notes: NoteSummary[] }>({
    queryKey: ['notes', search, folderFilter],
    queryFn: () => apiFetch(`/api/notes?${qs.toString()}`),
  });

  const notes = listData?.notes ?? [];
  const activeId = selectedId || notes[0]?.id || null;

  const { data: detailData, refetch: refetchDetail } = useQuery<{ note: NoteDetail }>({
    queryKey: ['note-detail', activeId],
    queryFn: () => apiFetch(`/api/notes/${activeId}`),
    enabled: Boolean(activeId),
  });

  const activeNote = detailData?.note ?? null;

  const editor = useEditor({
    extensions: [
      StarterKit,
      LinkExt.configure({ openOnClick: false }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({ placeholder: 'Write structured notes, code snippets, or [[Backlink title]]...' }),
    ],
    content: activeNote?.contentHtml || '',
    onUpdate: ({ editor: ed }) => {
      if (me?.user.id && activeNote) {
        saveOfflineDraft(me.user.id, `note-${activeNote.id}`, { title, html: ed.getHTML(), text: ed.getText() });
      }
      setSaveStatus('Unsaved changes');
    },
  });

  useEffect(() => {
    if (!activeNote || !editor) return;
    setTitle(activeNote.title);
    setFolder(activeNote.folder);
    setTagsText(activeNote.tags.join(', '));
    const draft = me?.user.id ? loadOfflineDraft<{ html: string }>(me.user.id, `note-${activeNote.id}`) : null;
    editor.commands.setContent(draft?.value?.html || activeNote.contentHtml || '');
    setSaveStatus('Saved');
    setConflictMsg('');
  }, [activeNote?.id, activeNote?.version, editor, me?.user.id]);

  async function handleSave(saveSnapshot = false) {
    if (!activeNote || !editor) return;
    setSaveStatus('Saving…');
    setConflictMsg('');
    try {
      await apiFetch(`/api/notes/${activeNote.id}`, {
        method: 'PATCH',
        json: {
          title: title.trim() || 'Untitled note',
          folder: folder.trim() || 'General',
          tags: tagsText.split(',').map((t) => t.trim()).filter(Boolean),
          contentHtml: editor.getHTML(),
          contentMd: editor.getText(),
          expectedVersion: activeNote.version,
          saveVersionSnapshot: saveSnapshot,
        },
      });
      setSaveStatus('Saved');
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      void refetchDetail();
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === 'VERSION_CONFLICT') {
        setConflictMsg(apiErr.message);
        setSaveStatus('Conflict');
      } else {
        setSaveStatus('Offline draft saved');
      }
    }
  }

  async function handleNewNote() {
    const res = await apiFetch<{ note: { id: string } }>('/api/notes', {
      method: 'POST',
      json: { title: 'New study note', folder: folderFilter || 'Linux', contentHtml: '<p></p>' },
    });
    setSelectedId(res.note.id);
    setParams({ doc: res.note.id });
    queryClient.invalidateQueries({ queryKey: ['notes'] });
  }

  async function handleUploadAttachment(file: File) {
    if (!activeNote) return;
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch(`/api/uploads?documentId=${activeNote.id}`, {
      method: 'POST',
      credentials: 'include',
      body: fd,
    });
    if (res.ok) void refetchDetail();
  }

  function handleExportMarkdown() {
    if (!activeNote || !editor) return;
    const md = `# ${title}\n\nFolder: ${folder}\nTags: ${tagsText}\n\n${editor.getText()}\n`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'note'}.md`;
    a.click();
  }

  const folders = Array.from(new Set(notes.map((n) => n.folder)));

  return (
    <>
      <div className="title between">
        <div>
          <h1>Notes</h1>
          <div className="under">
            Knowledge base with rich formatting, [[backlinks]], private attachments, version history & Markdown/PDF export
          </div>
        </div>
        <button type="button" className="btn primary" onClick={handleNewNote}>
          <Plus size={16} /> New note
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '280px minmax(0, 1fr)', gap: 20 }}>
        {/* Sidebar note list */}
        <div className="card" style={{ padding: 14, alignSelf: 'start' }}>
          <div className="fl gap6" style={{ border: '1px solid var(--border)', borderRadius: 7, padding: '0 9px', height: 34, marginBottom: 10 }}>
            <Search size={14} className="muted" />
            <input
              style={{ border: 0, outline: 0, background: 'transparent', fontSize: 13, width: '100%' }}
              placeholder="Search notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="fl gap6" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
            <button type="button" className={`so-badge${!folderFilter ? ' ac' : ''}`} onClick={() => setFolderFilter('')}>All</button>
            {folders.map((f) => (
              <button key={f} type="button" className={`so-badge${folderFilter === f ? ' ac' : ''}`} onClick={() => setFolderFilter(f)}>
                {f}
              </button>
            ))}
          </div>

          {notes.length === 0 ? (
            <p className="f13 muted" style={{ padding: '16px 4px' }}>No notes yet. Create one to start your knowledge base.</p>
          ) : (
            notes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => { setSelectedId(n.id); setParams({ doc: n.id }); }}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '10px 10px',
                  borderRadius: 8,
                  marginBottom: 4,
                  background: n.id === activeId ? 'var(--peach)' : 'transparent',
                  border: n.id === activeId ? '1px solid var(--peachline)' : '1px solid transparent',
                }}
              >
                <div className="between">
                  <strong className="f13">{n.title}</strong>
                  {n.bookmarked && <Bookmark size={13} className="ac" />}
                </div>
                <div className="f12 muted" style={{ marginTop: 2 }}>{n.folder} · v{n.version}</div>
              </button>
            ))
          )}
        </div>

        {/* Editor pane */}
        <div className="card" style={{ padding: 22 }}>
          {activeNote ? (
            <>
              <div className="between" style={{ gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                <input
                  className="grow"
                  style={{ fontFamily: 'Geist, sans-serif', fontSize: 24, fontWeight: 610, border: 0, outline: 0, background: 'transparent' }}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  aria-label="Note title"
                />
                <div className="fl gap8">
                  <span className="f12 muted">{saveStatus}</span>
                  <button type="button" className="btn sm" onClick={() => setShowVersions((v) => !v)}><History size={14} /> Versions</button>
                  <button type="button" className="btn sm" onClick={handleExportMarkdown}><Download size={14} /> MD</button>
                  <button type="button" className="btn sm" onClick={() => window.print()}><Printer size={14} /> PDF</button>
                  <button type="button" className="btn primary sm" onClick={() => handleSave(true)}>Save</button>
                </div>
              </div>

              <div className="fl gap10" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
                <input className="so-input" style={{ width: 150, padding: '5px 9px' }} value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="Folder" />
                <input className="so-input grow" style={{ padding: '5px 9px' }} value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="Tags (comma separated)" />
                <label className="btn sm" style={{ cursor: 'pointer' }}>
                  <Paperclip size={14} /> Attach
                  <input type="file" hidden onChange={(e) => e.target.files?.[0] && void handleUploadAttachment(e.target.files[0])} />
                </label>
                <button
                  type="button"
                  className="btn sm"
                  onClick={async () => {
                    await apiFetch(`/api/notes/${activeNote.id}`, { method: 'DELETE' });
                    setSelectedId(null);
                    queryClient.invalidateQueries({ queryKey: ['notes'] });
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>

              {conflictMsg && (
                <div className="so-notice between" role="alert">
                  <span>{conflictMsg}</span>
                  <button type="button" className="btn sm" onClick={() => refetchDetail()}>Reload latest</button>
                </div>
              )}

              {/* TipTap Formatting Toolbar */}
              {editor && (
                <div className="editor">
                  <div className="fl gap14 rich">
                    <button type="button" onClick={() => editor.chain().focus().toggleBold().run()} aria-label="Bold"><Bold size={16} /></button>
                    <button type="button" onClick={() => editor.chain().focus().toggleItalic().run()} aria-label="Italic"><Italic size={16} /></button>
                    <button type="button" onClick={() => editor.chain().focus().toggleBulletList().run()} aria-label="Bullet list"><List size={16} /></button>
                    <button type="button" onClick={() => editor.chain().focus().toggleOrderedList().run()} aria-label="Ordered list"><ListOrdered size={16} /></button>
                    <button type="button" onClick={() => editor.chain().focus().toggleCodeBlock().run()} aria-label="Code block"><Code2 size={16} /></button>
                    <button type="button" onClick={() => editor.chain().focus().insertTable({ rows: 2, cols: 2, withHeaderRow: true }).run()} aria-label="Insert table"><TableIcon size={16} /></button>
                    <button
                      type="button"
                      aria-label="Insert link"
                      onClick={() => {
                        const url = window.prompt('Enter URL (https://...)');
                        if (url) editor.chain().focus().setLink({ href: url }).run();
                      }}
                    >
                      <Link2 size={16} />
                    </button>
                  </div>
                  <div style={{ padding: 18 }}>
                    <EditorContent editor={editor} />
                  </div>
                </div>
              )}

              {/* Backlinks & Attachments */}
              <div className="fl gap16" style={{ marginTop: 14, flexWrap: 'wrap' }}>
                {activeNote.backlinks.length > 0 && (
                  <div className="f12 muted">
                    <strong>Backlinks:</strong>{' '}
                    {activeNote.backlinks.map((b) => (
                      <button key={b.id} type="button" className="ac" style={{ marginRight: 8 }} onClick={() => setSelectedId(b.id)}>
                        [[{b.title}]]
                      </button>
                    ))}
                  </div>
                )}
                {activeNote.attachments.length > 0 && (
                  <div className="f12 muted fl gap8">
                    <strong>Attachments:</strong>
                    {activeNote.attachments.map((att) => (
                      <a key={att.id} href={`/api/uploads/${att.id}`} target="_blank" rel="noopener noreferrer" className="so-badge">
                        {att.originalName}
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {/* Version History drawer */}
              {showVersions && (
                <div className="card" style={{ padding: 14, marginTop: 14, background: 'var(--soft)' }}>
                  <strong className="f13">Version history</strong>
                  {activeNote.versions.map((v) => (
                    <div key={v.id} className="between" style={{ padding: '6px 0', borderTop: '1px solid var(--line)' }}>
                      <span className="f12">v{v.version} — {v.title} ({new Date(v.createdAt).toLocaleString()})</span>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={async () => {
                          await apiFetch(`/api/notes/${activeNote.id}/restore/${v.id}`, { method: 'POST' });
                          void refetchDetail();
                        }}
                      >
                        <RotateCcw size={13} /> Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="muted f13">Create or select a note on the left.</p>
          )}
        </div>
      </div>
    </>
  );
}
