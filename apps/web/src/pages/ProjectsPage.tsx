import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Check, FolderClosed, GitPullRequest, Plus, X } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface ProjectItem {
  id: string;
  title: string;
  description: string | null;
  repoUrl: string | null;
  deadlineDate: string | null;
  status: string;
  progressPercent: number;
  milestones: Array<{ id: string; title: string; deliverable: string | null; completed: boolean }>;
  issueLinks: Array<{ id: string; kind: string; title: string; url: string | null; state: string }>;
  tasks: Array<{ id: string; title: string; status: string }>;
}

export function ProjectsPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [tplKind, setTplKind] = useState('HOMELAB');
  const [title, setTitle] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [deadline, setDeadline] = useState('');
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [issueTitle, setIssueTitle] = useState('');
  const [issueUrl, setIssueUrl] = useState('');

  const { data } = useQuery<{ projects: ProjectItem[] }>({
    queryKey: ['projects'],
    queryFn: () => apiFetch('/api/projects'),
  });

  const { data: tplData } = useQuery<{ templates: Array<{ kind: string; title: string; description: string }> }>({
    queryKey: ['project-templates'],
    queryFn: () => apiFetch('/api/projects/templates'),
  });

  const projects = data?.projects ?? [];
  const active = projects.find((p) => p.id === selectedId) ?? projects[0] ?? null;

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const res = await apiFetch<{ project: { id: string } }>('/api/projects', {
      method: 'POST',
      json: {
        templateKind: tplKind || undefined,
        title: title.trim() || undefined,
        repoUrl: repoUrl.trim() || undefined,
        deadlineDate: deadline || undefined,
      },
    });
    setTitle('');
    setRepoUrl('');
    setCreateOpen(false);
    setSelectedId(res.project.id);
    queryClient.invalidateQueries({ queryKey: ['projects'] });
  }

  return (
    <>
      <div className="title between">
        <div>
          <h1>Projects</h1>
          <div className="under">
            Milestones, deliverables, linked tasks, repositories & manual issue/PR tracking (no token required)
          </div>
        </div>
        <button type="button" className="btn primary" onClick={() => setCreateOpen(true)}>
          <Plus size={16} /> New project
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '300px minmax(0, 1fr)', gap: 20 }}>
        <div className="card" style={{ padding: 14, alignSelf: 'start' }}>
          <strong className="f13" style={{ display: 'block', marginBottom: 10 }}>Active projects ({projects.length})</strong>
          {projects.length === 0 ? (
            <p className="f13 muted">No projects yet. Start blank or pick a Homelab, App Release, or Open-Source template.</p>
          ) : (
            projects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: 10,
                  borderRadius: 8,
                  marginBottom: 6,
                  background: p.id === active?.id ? 'var(--peach)' : 'transparent',
                  border: p.id === active?.id ? '1px solid var(--peachline)' : '1px solid var(--line)',
                }}
              >
                <div className="between">
                  <strong className="f13">{p.title}</strong>
                  <span className="f12 ac num">{p.progressPercent}%</span>
                </div>
                <div className="f12 muted" style={{ marginTop: 4 }}>{p.milestones.length} milestones</div>
              </button>
            ))
          )}
        </div>

        <div className="card" style={{ padding: 22 }}>
          {active ? (
            <>
              <div className="between" style={{ marginBottom: 14 }}>
                <div>
                  <h2>{active.title}</h2>
                  <div className="f12 muted" style={{ marginTop: 4 }}>
                    {active.deadlineDate ? `Deadline: ${active.deadlineDate} · ` : ''}
                    Progress: {active.progressPercent}%
                  </div>
                </div>
                {active.repoUrl && (
                  <a href={active.repoUrl} target="_blank" rel="noopener noreferrer" className="btn sm">
                    Repository <ArrowUpRight size={14} />
                  </a>
                )}
              </div>
              {active.description && <p className="f13 muted" style={{ marginBottom: 16 }}>{active.description}</p>}

              <div className="card" style={{ padding: 14, marginBottom: 16, background: 'var(--soft)' }}>
                <strong className="f13">Milestones & deliverables</strong>
                <div style={{ margin: '8px 0' }}>
                  {active.milestones.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className="fl gap10"
                      style={{ width: '100%', padding: '7px 0', textAlign: 'left', borderTop: '1px solid var(--line)' }}
                      onClick={async () => {
                        await apiFetch(`/api/milestones/${m.id}`, { method: 'PATCH', json: { completed: !m.completed } });
                        queryClient.invalidateQueries({ queryKey: ['projects'] });
                      }}
                    >
                      <span className={`check${m.completed ? ' done' : ''}`}>{m.completed && <Check size={12} strokeWidth={3} />}</span>
                      <div>
                        <div className={m.completed ? 'strike f13' : 'f13 med'}>{m.title}</div>
                        {m.deliverable && <div className="f12 muted">{m.deliverable}</div>}
                      </div>
                    </button>
                  ))}
                </div>
                <div className="fl gap8">
                  <input className="so-input" placeholder="Add milestone..." value={milestoneTitle} onChange={(e) => setMilestoneTitle(e.target.value)} />
                  <button
                    type="button"
                    className="btn sm"
                    onClick={async () => {
                      if (!milestoneTitle.trim()) return;
                      await apiFetch(`/api/projects/${active.id}/milestones`, { method: 'POST', json: { title: milestoneTitle.trim() } });
                      setMilestoneTitle('');
                      queryClient.invalidateQueries({ queryKey: ['projects'] });
                    }}
                  >
                    Add
                  </button>
                </div>
              </div>

              <div className="card" style={{ padding: 14 }}>
                <strong className="f13 fl gap6"><GitPullRequest size={14} /> Issues, defects & PR links</strong>
                <div style={{ margin: '8px 0' }}>
                  {active.issueLinks.map((iss) => (
                    <div key={iss.id} className="between" style={{ padding: '6px 0', borderTop: '1px solid var(--line)' }}>
                      <span className="f13">{iss.title}</span>
                      <div className="fl gap8">
                        <span className="so-badge">{iss.state}</span>
                        {iss.url && (
                          <a href={iss.url} target="_blank" rel="noopener noreferrer" className="muted"><ArrowUpRight size={14} /></a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="fl gap8" style={{ flexWrap: 'wrap' }}>
                  <input className="so-input grow" placeholder="Issue or PR title" value={issueTitle} onChange={(e) => setIssueTitle(e.target.value)} />
                  <input className="so-input grow" type="url" placeholder="Optional GitHub URL" value={issueUrl} onChange={(e) => setIssueUrl(e.target.value)} />
                  <button
                    type="button"
                    className="btn sm"
                    onClick={async () => {
                      if (!issueTitle.trim()) return;
                      await apiFetch(`/api/projects/${active.id}/issues`, { method: 'POST', json: { title: issueTitle.trim(), url: issueUrl.trim() || undefined } });
                      setIssueTitle('');
                      setIssueUrl('');
                      queryClient.invalidateQueries({ queryKey: ['projects'] });
                    }}
                  >
                    Link
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div style={{ padding: 28, textAlign: 'center' }} className="muted">
              <FolderClosed size={24} style={{ margin: '0 auto 8px' }} />
              Create a project using a template or from scratch.
            </div>
          )}
        </div>
      </div>

      {createOpen && (
        <div className="so-backdrop" onClick={() => setCreateOpen(false)}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Create project">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>New project</h2>
              <button type="button" className="sbtn" onClick={() => setCreateOpen(false)} aria-label="Close"><X size={16} /></button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="so-field-group">
                <label className="so-label">Template</label>
                <select className="so-select" value={tplKind} onChange={(e) => setTplKind(e.target.value)}>
                  <option value="">Blank project</option>
                  {(tplData?.templates ?? []).map((t) => <option key={t.kind} value={t.kind}>{t.title}</option>)}
                </select>
              </div>
              <div className="so-field-group">
                <label className="so-label">Title (optional — uses template default)</label>
                <input className="so-input" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="so-field-group">
                <label className="so-label">Repository URL (optional)</label>
                <input className="so-input" type="url" value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} placeholder="https://github.com/..." />
              </div>
              <div className="so-field-group">
                <label className="so-label">Deadline (optional)</label>
                <input className="so-input" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
              </div>
              <button type="submit" className="btn primary">Create project</button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
