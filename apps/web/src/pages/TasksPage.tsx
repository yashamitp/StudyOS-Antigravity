import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Check,
  Clock,
  Columns3,
  Link2,
  List,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, type ApiError } from '../lib/api';

interface TaskRecord {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  kind: string;
  estimatedMinutes: number;
  actualMinutes: number;
  dueDate: string | null;
  environment: string | null;
  splittable: boolean;
  tags: string[];
  isBlockedByDependencies: boolean;
  unresolvedDependencies: Array<{ id: string; title: string }>;
  subtasks: Array<{ id: string; title: string; completed: boolean }>;
  subject: { id: string; title: string } | null;
  project: { id: string; title: string } | null;
}

const VIEWS = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'inbox', label: 'Inbox' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'completed', label: 'Completed' },
] as const;

export function TasksPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();

  const view = params.get('view') || 'all';
  const [layout, setLayout] = useState<'list' | 'board'>('list');
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inlineTitle, setInlineTitle] = useState('');
  const [inlineKind, setInlineKind] = useState<'LAB' | 'LESSON' | 'REVIEW' | 'NOTES'>('LAB');
  const [inlineMins, setInlineMins] = useState(45);
  const [editingTask, setEditingTask] = useState<TaskRecord | null>(null);
  const [newSubtask, setNewSubtask] = useState('');
  const [depTargetId, setDepTargetId] = useState('');
  const [correctionMins, setCorrectionMins] = useState(15);
  const [correctionReason, setCorrectionReason] = useState('');
  const [bannerError, setBannerError] = useState('');
  const [lastDeletedId, setLastDeletedId] = useState<string | null>(null);

  const qs = new URLSearchParams();
  if (view !== 'all') qs.set('view', view);
  if (search.trim()) qs.set('search', search.trim());
  if (kindFilter) qs.set('kind', kindFilter);

  const { data, isLoading } = useQuery<{ tasks: TaskRecord[]; todayKey: string }>({
    queryKey: ['tasks', view, search, kindFilter],
    queryFn: () => apiFetch(`/api/tasks?${qs.toString()}`),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['me'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/tasks/${id}`, { method: 'PATCH', json: { status } }),
    onSuccess: () => {
      setBannerError('');
      refresh();
    },
    onError: (err: ApiError) => {
      setBannerError(err.message);
    },
  });

  async function handleInlineCreate(e: FormEvent) {
    e.preventDefault();
    if (!inlineTitle.trim()) return;
    await apiFetch('/api/tasks', {
      method: 'POST',
      json: {
        title: inlineTitle.trim(),
        kind: inlineKind,
        estimatedMinutes: inlineMins,
        status: view === 'inbox' ? 'INBOX' : 'TODO',
        dueDate: view === 'today' ? data?.todayKey : undefined,
      },
    });
    setInlineTitle('');
    refresh();
  }

  async function handleDelete(id: string) {
    await apiFetch(`/api/tasks/${id}`, { method: 'DELETE' });
    setLastDeletedId(id);
    setEditingTask(null);
    refresh();
  }

  async function handleRestoreDeleted() {
    if (!lastDeletedId) return;
    await apiFetch(`/api/tasks/${lastDeletedId}/restore`, { method: 'POST' });
    setLastDeletedId(null);
    refresh();
  }

  async function handleBulk(action: { status?: string; archive?: boolean }) {
    if (selectedIds.length === 0) return;
    await apiFetch('/api/tasks/bulk', { method: 'POST', json: { taskIds: selectedIds, ...action } });
    setSelectedIds([]);
    refresh();
  }

  const tasks = data?.tasks ?? [];

  return (
    <>
      <div className="title between">
        <div>
          <h1>Tasks</h1>
          <div className="under">
            {tasks.length} task{tasks.length === 1 ? '' : 's'} shown
            <span className="dot-sep" />
            Derived actual time from linked focus sessions & audited corrections
          </div>
        </div>
        <div className="fl gap10">
          <div className="seg">
            <button type="button" className={layout === 'list' ? 'on' : ''} onClick={() => setLayout('list')}>
              <List size={14} /> List
            </button>
            <button type="button" className={layout === 'board' ? 'on' : ''} onClick={() => setLayout('board')}>
              <Columns3 size={14} /> Board
            </button>
          </div>
        </div>
      </div>

      {/* View tabs & filters */}
      <div className="between" style={{ flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div className="fl gap6" style={{ flexWrap: 'wrap' }}>
          {VIEWS.map((v) => (
            <button
              key={v.key}
              type="button"
              className={`btn sm${view === v.key ? ' primary' : ''}`}
              onClick={() => setParams(v.key === 'all' ? {} : { view: v.key })}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="fl gap8">
          <div className="fl gap6" style={{ border: '1px solid var(--border)', borderRadius: 7, padding: '0 10px', height: 32, background: 'var(--paper)' }}>
            <Search size={14} className="muted" />
            <input
              style={{ border: 0, outline: 0, background: 'transparent', fontSize: 13, width: 160 }}
              placeholder="Filter tasks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="so-select" style={{ width: 120, height: 32, padding: '0 8px' }} value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
            <option value="">All types</option>
            <option value="LAB">Lab</option>
            <option value="LESSON">Lesson</option>
            <option value="REVIEW">Review</option>
            <option value="NOTES">Notes</option>
          </select>
        </div>
      </div>

      {bannerError && (
        <div className="so-notice between" role="alert" style={{ marginBottom: 14 }}>
          <span>{bannerError}</span>
          <button type="button" onClick={() => setBannerError('')}><X size={15} /></button>
        </div>
      )}

      {lastDeletedId && (
        <div className="so-notice between" role="status" style={{ marginBottom: 14 }}>
          <span>Task moved to trash.</span>
          <button type="button" className="btn sm" onClick={handleRestoreDeleted}>
            <RotateCcw size={13} /> Undo delete
          </button>
        </div>
      )}

      {selectedIds.length > 0 && (
        <div className="card between" style={{ padding: '10px 16px', marginBottom: 14, background: 'var(--peach)' }}>
          <span className="f13 strong">{selectedIds.length} selected</span>
          <div className="fl gap8">
            <button type="button" className="btn sm" onClick={() => handleBulk({ status: 'DONE' })}>Mark done</button>
            <button type="button" className="btn sm" onClick={() => handleBulk({ status: 'TODO' })}>Move to To do</button>
            <button type="button" className="btn sm" onClick={() => handleBulk({ archive: true })}><Archive size={13} /> Archive</button>
          </div>
        </div>
      )}

      {/* Inline quick-add */}
      <form onSubmit={handleInlineCreate} className="card fl gap10" style={{ padding: '10px 14px', marginBottom: 18, flexWrap: 'wrap' }}>
        <Plus size={16} className="muted" />
        <input
          className="grow"
          style={{ border: 0, outline: 0, background: 'transparent', fontSize: 14, minWidth: 200 }}
          placeholder="Add a task (e.g., Practice systemd service units)..."
          value={inlineTitle}
          onChange={(e) => setInlineTitle(e.target.value)}
        />
        <select className="so-select" style={{ width: 110, padding: '5px 8px' }} value={inlineKind} onChange={(e) => setInlineKind(e.target.value as typeof inlineKind)}>
          <option value="LAB">Lab</option>
          <option value="LESSON">Lesson</option>
          <option value="REVIEW">Review</option>
          <option value="NOTES">Notes</option>
        </select>
        <input
          type="number"
          min={5}
          max={240}
          step={5}
          className="so-input"
          style={{ width: 78, padding: '5px 8px' }}
          value={inlineMins}
          onChange={(e) => setInlineMins(Number(e.target.value))}
          aria-label="Estimated minutes"
        />
        <button type="submit" className="btn primary sm">Add</button>
      </form>

      {isLoading ? (
        <p className="muted">Loading tasks…</p>
      ) : layout === 'list' ? (
        <div className="card" style={{ padding: '4px 18px' }}>
          {tasks.length === 0 ? (
            <div style={{ padding: '32px 0', textAlign: 'center' }} className="muted f13">
              No tasks in this view. Add one above or switch filters.
            </div>
          ) : (
            tasks.map((t) => (
              <div key={t.id} className="todoitem fl gap12" style={{ height: 'auto', minHeight: 54, padding: '10px 0' }}>
                <input
                  type="checkbox"
                  checked={selectedIds.includes(t.id)}
                  onChange={(e) =>
                    setSelectedIds((prev) => (e.target.checked ? [...prev, t.id] : prev.filter((x) => x !== t.id)))
                  }
                  aria-label={`Select ${t.title}`}
                />
                <button
                  type="button"
                  className={`check${t.status === 'DONE' ? ' done' : ''}`}
                  aria-label={`Toggle completion for ${t.title}`}
                  onClick={() => toggleStatusMutation.mutate({ id: t.id, status: t.status === 'DONE' ? 'TODO' : 'DONE' })}
                >
                  {t.status === 'DONE' && <Check size={13} strokeWidth={3} className="ico" />}
                </button>

                <button type="button" className="grow" style={{ textAlign: 'left' }} onClick={() => setEditingTask(t)}>
                  <div className={t.status === 'DONE' ? 'strike' : 'med'}>{t.title}</div>
                  <div className="fl gap8 f12 muted" style={{ marginTop: 2, flexWrap: 'wrap' }}>
                    <span>{t.kind}</span>
                    {t.dueDate && <span>Due {t.dueDate}</span>}
                    {t.subject && <span>· {t.subject.title}</span>}
                    {t.isBlockedByDependencies && (
                      <span className="ac">Blocked by {t.unresolvedDependencies.map((d) => d.title).join(', ')}</span>
                    )}
                  </div>
                </button>

                <span className="so-badge num">
                  <Clock size={12} /> {t.actualMinutes}/{t.estimatedMinutes}m
                </span>

                <button
                  type="button"
                  className="btn sm"
                  onClick={async () => {
                    await apiFetch('/api/focus/start', {
                      method: 'POST',
                      json: { taskId: t.id, title: t.title, kind: t.kind, plannedMinutes: t.estimatedMinutes },
                    });
                    navigate('/focus');
                  }}
                >
                  <Play size={13} /> Focus
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
          {(['INBOX', 'TODO', 'IN_PROGRESS', 'DONE'] as const).map((col) => {
            const colTasks = tasks.filter((t) => t.status === col);
            return (
              <div key={col} className="card" style={{ padding: 14 }}>
                <div className="between" style={{ marginBottom: 10 }}>
                  <strong className="f13">{col.replace('_', ' ')}</strong>
                  <span className="so-badge">{colTasks.length}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {colTasks.map((t) => (
                    <div key={t.id} className="card" style={{ padding: 12, background: 'var(--soft)' }}>
                      <button type="button" style={{ textAlign: 'left', width: '100%' }} onClick={() => setEditingTask(t)}>
                        <div className="f13 strong">{t.title}</div>
                        <div className="f12 muted" style={{ marginTop: 4 }}>{t.kind} · {t.estimatedMinutes}m</div>
                      </button>
                      <div className="fl gap6" style={{ marginTop: 8 }}>
                        {col !== 'DONE' && (
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => toggleStatusMutation.mutate({ id: t.id, status: col === 'TODO' ? 'IN_PROGRESS' : 'DONE' })}
                          >
                            Advance →
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Task Detail / Edit / Dependencies / Subtasks / Audited Time Correction Modal */}
      {editingTask && (
        <div className="so-backdrop" onClick={() => setEditingTask(null)}>
          <div className="so-dialog wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Task details">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>{editingTask.title}</h2>
              <button type="button" className="sbtn" onClick={() => setEditingTask(null)} aria-label="Close"><X size={16} /></button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 14 }}>
              <div>
                <label className="so-label">Status</label>
                <select
                  className="so-select"
                  value={editingTask.status}
                  onChange={async (e) => {
                    try {
                      await toggleStatusMutation.mutateAsync({ id: editingTask.id, status: e.target.value });
                      setEditingTask({ ...editingTask, status: e.target.value });
                    } catch {
                      // error shown in banner
                    }
                  }}
                >
                  <option value="INBOX">Inbox</option>
                  <option value="TODO">To do</option>
                  <option value="IN_PROGRESS">In progress</option>
                  <option value="BLOCKED">Blocked</option>
                  <option value="DONE">Done</option>
                </select>
              </div>
              <div>
                <label className="so-label">Priority</label>
                <select
                  className="so-select"
                  value={editingTask.priority}
                  onChange={async (e) => {
                    await apiFetch(`/api/tasks/${editingTask.id}`, { method: 'PATCH', json: { priority: e.target.value } });
                    setEditingTask({ ...editingTask, priority: e.target.value });
                    refresh();
                  }}
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
              <div>
                <label className="so-label">Due date</label>
                <input
                  type="date"
                  className="so-input"
                  value={editingTask.dueDate || ''}
                  onChange={async (e) => {
                    await apiFetch(`/api/tasks/${editingTask.id}`, { method: 'PATCH', json: { dueDate: e.target.value || null } });
                    setEditingTask({ ...editingTask, dueDate: e.target.value || null });
                    refresh();
                  }}
                />
              </div>
            </div>

            {/* Subtasks */}
            <div className="card" style={{ padding: 14, marginBottom: 14 }}>
              <strong className="f13">Subtasks</strong>
              <div style={{ margin: '8px 0' }}>
                {editingTask.subtasks.map((st) => (
                  <label key={st.id} className="fl gap8 f13" style={{ padding: '4px 0', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={st.completed}
                      onChange={async (e) => {
                        await apiFetch(`/api/subtasks/${st.id}`, { method: 'PATCH', json: { completed: e.target.checked } });
                        refresh();
                        setEditingTask({
                          ...editingTask,
                          subtasks: editingTask.subtasks.map((x) => (x.id === st.id ? { ...x, completed: e.target.checked } : x)),
                        });
                      }}
                    />
                    <span className={st.completed ? 'strike' : ''}>{st.title}</span>
                  </label>
                ))}
              </div>
              <div className="fl gap8">
                <input
                  className="so-input"
                  placeholder="Add subtask..."
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                />
                <button
                  type="button"
                  className="btn sm"
                  onClick={async () => {
                    if (!newSubtask.trim()) return;
                    const res = await apiFetch<{ subtask: { id: string; title: string; completed: boolean } }>(
                      `/api/tasks/${editingTask.id}/subtasks`,
                      { method: 'POST', json: { title: newSubtask.trim() } }
                    );
                    setEditingTask({ ...editingTask, subtasks: [...editingTask.subtasks, res.subtask] });
                    setNewSubtask('');
                    refresh();
                  }}
                >
                  Add
                </button>
              </div>
            </div>

            {/* Dependencies (with cycle detection) */}
            <div className="card" style={{ padding: 14, marginBottom: 14 }}>
              <strong className="f13 fl gap6"><Link2 size={14} /> Dependencies</strong>
              <div className="fl gap8" style={{ marginTop: 8 }}>
                <select className="so-select" value={depTargetId} onChange={(e) => setDepTargetId(e.target.value)}>
                  <option value="">Select prerequisite task…</option>
                  {tasks
                    .filter((x) => x.id !== editingTask.id)
                    .map((x) => (
                      <option key={x.id} value={x.id}>{x.title}</option>
                    ))}
                </select>
                <button
                  type="button"
                  className="btn sm"
                  onClick={async () => {
                    if (!depTargetId) return;
                    try {
                      await apiFetch(`/api/tasks/${editingTask.id}/dependencies`, { method: 'POST', json: { dependsOnId: depTargetId } });
                      setDepTargetId('');
                      setBannerError('');
                      refresh();
                    } catch (err) {
                      setBannerError((err as Error).message);
                    }
                  }}
                >
                  Link
                </button>
              </div>
            </div>

            {/* Explicit audited time correction */}
            <div className="card" style={{ padding: 14, marginBottom: 14 }}>
              <strong className="f13">Audited manual time correction (logged: {editingTask.actualMinutes}m)</strong>
              <div className="fl gap8" style={{ marginTop: 8 }}>
                <input
                  type="number"
                  className="so-input"
                  style={{ width: 90 }}
                  value={correctionMins}
                  onChange={(e) => setCorrectionMins(Number(e.target.value))}
                />
                <input
                  className="so-input"
                  placeholder="Reason (e.g., offline Ubuntu VM practice)"
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                />
                <button
                  type="button"
                  className="btn sm"
                  onClick={async () => {
                    await apiFetch(`/api/tasks/${editingTask.id}/time-correction`, {
                      method: 'POST',
                      json: { deltaMinutes: correctionMins, reason: correctionReason || 'Manual log' },
                    });
                    setCorrectionReason('');
                    refresh();
                  }}
                >
                  Log
                </button>
              </div>
            </div>

            <div className="between">
              <button type="button" className="btn sm" onClick={() => handleDelete(editingTask.id)}>
                <Trash2 size={14} /> Move to trash
              </button>
              <button type="button" className="btn primary sm" onClick={() => setEditingTask(null)}>Done</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
