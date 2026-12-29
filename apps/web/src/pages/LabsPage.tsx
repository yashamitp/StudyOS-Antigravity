import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Download, FlaskConical, Play, Plus, Search, Wrench, X } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface LabItem {
  id: string;
  title: string;
  templateKind: string | null;
  objective: string;
  environment: string;
  expectedResult: string | null;
  checklist: Array<{ id: string; label: string; done: boolean }>;
  commandsText: string;
  outputsText: string;
  observedErrors: string;
  reasoning: string;
  fixApplied: string;
  verification: string;
  lessonsLearned: string;
  repoUrl: string | null;
  status: string;
  timeSpentMinutes: number;
  attempts: Array<{ id: string; attemptNumber: number; status: string; durationMinutes: number; verification: string; createdAt: string }>;
}

interface LabTemplate {
  kind: string;
  title: string;
  environment: string;
  objective: string;
  checklist: string[];
}

export function LabsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'labs' | 'troubleshooting'>('labs');
  const [selectedLabId, setSelectedLabId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [portfolioPreview, setPortfolioPreview] = useState<string | null>(null);

  // Create lab form
  const [tplKind, setTplKind] = useState('LINUX_PERMISSIONS');
  const [labTitle, setLabTitle] = useState('');
  const [labEnv, setLabEnv] = useState('Ubuntu VM');
  const [labObj, setLabObj] = useState('');

  // Troubleshooting form
  const [tsSearch, setTsSearch] = useState('');
  const [tsTitle, setTsTitle] = useState('');
  const [tsError, setTsError] = useState('');
  const [tsCause, setTsCause] = useState('');
  const [tsFix, setTsFix] = useState('');

  const { data: labsData } = useQuery<{ labs: LabItem[] }>({
    queryKey: ['labs'],
    queryFn: () => apiFetch('/api/labs'),
  });

  const { data: tplData } = useQuery<{ templates: LabTemplate[] }>({
    queryKey: ['lab-templates'],
    queryFn: () => apiFetch('/api/labs/templates'),
  });

  const { data: tsData } = useQuery<{
    entries: Array<{ id: string; title: string; subjectName: string; errorText: string; rootCause: string; fixSteps: string }>;
  }>({
    queryKey: ['troubleshooting', tsSearch],
    queryFn: () => apiFetch(`/api/troubleshooting?search=${encodeURIComponent(tsSearch)}`),
  });

  const labs = labsData?.labs ?? [];
  const activeLab = labs.find((l) => l.id === selectedLabId) ?? labs[0] ?? null;

  async function handleCreateLab(e: FormEvent) {
    e.preventDefault();
    const res = await apiFetch<{ lab: { id: string } }>('/api/labs', {
      method: 'POST',
      json: {
        templateKind: tplKind || undefined,
        title: labTitle.trim() || undefined,
        environment: labEnv.trim() || undefined,
        objective: labObj.trim() || undefined,
      },
    });
    setLabTitle('');
    setLabObj('');
    setCreateOpen(false);
    setSelectedLabId(res.lab.id);
    queryClient.invalidateQueries({ queryKey: ['labs'] });
  }

  async function updateLabField(patch: Record<string, unknown>) {
    if (!activeLab) return;
    await apiFetch(`/api/labs/${activeLab.id}`, { method: 'PATCH', json: patch });
    queryClient.invalidateQueries({ queryKey: ['labs'] });
  }

  async function handleAddTroubleshooting(e: FormEvent) {
    e.preventDefault();
    if (!tsTitle.trim()) return;
    await apiFetch('/api/troubleshooting', {
      method: 'POST',
      json: { title: tsTitle.trim(), errorText: tsError, rootCause: tsCause, fixSteps: tsFix },
    });
    setTsTitle('');
    setTsError('');
    setTsCause('');
    setTsFix('');
    queryClient.invalidateQueries({ queryKey: ['troubleshooting'] });
  }

  return (
    <>
      <div className="title between">
        <div>
          <h1>Labs</h1>
          <div className="under">
            Hands-on lab documentation, templates, multi-attempt history, troubleshooting log & redacted portfolio export
          </div>
        </div>
        <div className="fl gap10">
          <div className="seg">
            <button type="button" className={tab === 'labs' ? 'on' : ''} onClick={() => setTab('labs')}>
              <FlaskConical size={14} /> Practical labs
            </button>
            <button type="button" className={tab === 'troubleshooting' ? 'on' : ''} onClick={() => setTab('troubleshooting')}>
              <Wrench size={14} /> Troubleshooting log
            </button>
          </div>
          <button type="button" className="btn primary" onClick={() => setCreateOpen(true)}>
            <Plus size={16} /> New lab
          </button>
        </div>
      </div>

      {tab === 'labs' ? (
        <div style={{ display: 'grid', gridTemplateColumns: '300px minmax(0, 1fr)', gap: 20 }}>
          <div className="card" style={{ padding: 14, alignSelf: 'start' }}>
            <strong className="f13" style={{ display: 'block', marginBottom: 10 }}>Recorded labs ({labs.length})</strong>
            {labs.length === 0 ? (
              <p className="f13 muted">Create a lab from one of the 7 DevOps templates.</p>
            ) : (
              labs.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setSelectedLabId(l.id)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: 10,
                    borderRadius: 8,
                    marginBottom: 6,
                    background: l.id === activeLab?.id ? 'var(--peach)' : 'transparent',
                    border: l.id === activeLab?.id ? '1px solid var(--peachline)' : '1px solid var(--line)',
                  }}
                >
                  <div className="between">
                    <strong className="f13">{l.title}</strong>
                    <span className="so-badge">{l.status}</span>
                  </div>
                  <div className="f12 muted" style={{ marginTop: 4 }}>{l.environment} · {l.timeSpentMinutes}m</div>
                </button>
              ))
            )}
          </div>

          <div className="card" style={{ padding: 22 }}>
            {activeLab ? (
              <>
                <div className="between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <h2>{activeLab.title}</h2>
                    <div className="f12 muted" style={{ marginTop: 4 }}>
                      Environment: {activeLab.environment} · Status: <strong>{activeLab.status}</strong> · {activeLab.attempts.length} attempt(s)
                    </div>
                  </div>
                  <div className="fl gap8">
                    <button
                      type="button"
                      className="btn sm"
                      onClick={async () => {
                        const res = await apiFetch<{ markdown: string }>(`/api/labs/${activeLab.id}/portfolio-export`, { method: 'POST' });
                        setPortfolioPreview(res.markdown);
                      }}
                    >
                      <Download size={14} /> Portfolio export
                    </button>
                    <button
                      type="button"
                      className="btn primary sm"
                      onClick={async () => {
                        await apiFetch('/api/focus/start', {
                          method: 'POST',
                          json: { labId: activeLab.id, title: activeLab.title, kind: 'LAB', plannedMinutes: 45, environment: activeLab.environment },
                        });
                        navigate('/focus');
                      }}
                    >
                      <Play size={14} /> Launch focus
                    </button>
                  </div>
                </div>

                <p className="f13 muted" style={{ marginBottom: 14 }}>{activeLab.objective}</p>

                {/* Checklist */}
                <div className="card" style={{ padding: 14, marginBottom: 14, background: 'var(--soft)' }}>
                  <strong className="f13">Checklist</strong>
                  <div style={{ marginTop: 8 }}>
                    {activeLab.checklist.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="fl gap10"
                        style={{ width: '100%', padding: '6px 0', textAlign: 'left' }}
                        onClick={() => {
                          const next = activeLab.checklist.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x));
                          void updateLabField({ checklist: next });
                        }}
                      >
                        <span className={`check${c.done ? ' done' : ''}`}>{c.done && <Check size={12} strokeWidth={3} />}</span>
                        <span className={c.done ? 'strike f13' : 'f13'}>{c.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="so-field-group">
                    <label className="so-label">Commands (text only — never auto-executed)</label>
                    <textarea
                      className="so-textarea mono f12"
                      rows={4}
                      defaultValue={activeLab.commandsText}
                      onBlur={(e) => void updateLabField({ commandsText: e.target.value })}
                    />
                  </div>
                  <div className="so-field-group">
                    <label className="so-label">Observed output & verification</label>
                    <textarea
                      className="so-textarea mono f12"
                      rows={4}
                      defaultValue={activeLab.outputsText}
                      onBlur={(e) => void updateLabField({ outputsText: e.target.value })}
                    />
                  </div>
                  <div className="so-field-group">
                    <label className="so-label">Observed errors & root cause</label>
                    <textarea
                      className="so-textarea f13"
                      rows={3}
                      defaultValue={activeLab.observedErrors}
                      onBlur={(e) => void updateLabField({ observedErrors: e.target.value })}
                    />
                  </div>
                  <div className="so-field-group">
                    <label className="so-label">Fix applied & lessons learned</label>
                    <textarea
                      className="so-textarea f13"
                      rows={3}
                      defaultValue={activeLab.lessonsLearned}
                      onBlur={(e) => void updateLabField({ lessonsLearned: e.target.value })}
                    />
                  </div>
                </div>

                <div className="fl gap8" style={{ marginTop: 8 }}>
                  {(['PLANNED', 'RUNNING', 'BLOCKED', 'FAILED', 'VERIFIED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`btn sm${activeLab.status === st ? ' primary' : ''}`}
                      onClick={async () => {
                        await apiFetch(`/api/labs/${activeLab.id}/attempts`, {
                          method: 'POST',
                          json: { status: st, verification: activeLab.outputsText || `Marked ${st}` },
                        });
                        queryClient.invalidateQueries({ queryKey: ['labs'] });
                      }}
                    >
                      Record attempt: {st}
                    </button>
                  ))}
                </div>

                {activeLab.attempts.length > 0 && (
                  <div style={{ marginTop: 18 }}>
                    <strong className="f13">Attempt history</strong>
                    {activeLab.attempts.map((a) => (
                      <div key={a.id} className="between f12 muted" style={{ padding: '7px 0', borderTop: '1px solid var(--line)' }}>
                        <span>Attempt #{a.attemptNumber} · <strong>{a.status}</strong> · {a.durationMinutes}m</span>
                        <span>{new Date(a.createdAt).toLocaleDateString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="muted f13">Select a lab or create one from a template.</p>
            )}
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.3fr)', gap: 20 }}>
          <form onSubmit={handleAddTroubleshooting} className="card" style={{ padding: 20, alignSelf: 'start' }}>
            <h3 style={{ marginBottom: 12 }}>Log resolved error</h3>
            <div className="so-field-group">
              <label className="so-label">Error title</label>
              <input className="so-input" required value={tsTitle} onChange={(e) => setTsTitle(e.target.value)} placeholder="Permission denied accessing /srv/report.txt" />
            </div>
            <div className="so-field-group">
              <label className="so-label">Error output</label>
              <textarea className="so-textarea mono f12" rows={2} required value={tsError} onChange={(e) => setTsError(e.target.value)} />
            </div>
            <div className="so-field-group">
              <label className="so-label">Root cause</label>
              <textarea className="so-textarea" rows={2} required value={tsCause} onChange={(e) => setTsCause(e.target.value)} />
            </div>
            <div className="so-field-group">
              <label className="so-label">Verified fix steps</label>
              <textarea className="so-textarea" rows={2} required value={tsFix} onChange={(e) => setTsFix(e.target.value)} />
            </div>
            <button type="submit" className="btn primary">Save entry</button>
          </form>

          <div className="card" style={{ padding: 20 }}>
            <div className="between" style={{ marginBottom: 12 }}>
              <h3>Searchable troubleshooting log</h3>
              <div className="fl gap6" style={{ border: '1px solid var(--border)', borderRadius: 7, padding: '0 8px', height: 32 }}>
                <Search size={14} className="muted" />
                <input style={{ border: 0, outline: 0, background: 'transparent', fontSize: 13 }} placeholder="Search errors..." value={tsSearch} onChange={(e) => setTsSearch(e.target.value)} />
              </div>
            </div>
            {(tsData?.entries ?? []).length === 0 ? (
              <p className="f13 muted">No troubleshooting entries logged yet.</p>
            ) : (
              (tsData?.entries ?? []).map((e) => (
                <div key={e.id} className="card" style={{ padding: 14, marginBottom: 10, background: 'var(--soft)' }}>
                  <strong className="f13">{e.title}</strong>
                  <pre className="mono f12" style={{ margin: '6px 0', whiteSpace: 'pre-wrap' }}>{e.errorText}</pre>
                  <div className="f12"><strong>Cause:</strong> {e.rootCause}</div>
                  <div className="f12" style={{ marginTop: 4 }}><strong>Fix:</strong> {e.fixSteps}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Create Lab Modal */}
      {createOpen && (
        <div className="so-backdrop" onClick={() => setCreateOpen(false)}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Create lab">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>Create practical lab</h2>
              <button type="button" className="sbtn" onClick={() => setCreateOpen(false)} aria-label="Close"><X size={16} /></button>
            </div>
            <form onSubmit={handleCreateLab}>
              <div className="so-field-group">
                <label className="so-label">Starter template</label>
                <select className="so-select" value={tplKind} onChange={(e) => setTplKind(e.target.value)}>
                  <option value="">Custom blank lab</option>
                  {(tplData?.templates ?? []).map((t) => (
                    <option key={t.kind} value={t.kind}>{t.title} ({t.environment})</option>
                  ))}
                </select>
              </div>
              <div className="so-field-group">
                <label className="so-label">Title (optional — defaults to template)</label>
                <input className="so-input" value={labTitle} onChange={(e) => setLabTitle(e.target.value)} />
              </div>
              <div className="so-field-group">
                <label className="so-label">Environment</label>
                <input className="so-input" value={labEnv} onChange={(e) => setLabEnv(e.target.value)} />
              </div>
              <div className="so-field-group">
                <label className="so-label">Objective</label>
                <textarea className="so-textarea" rows={2} value={labObj} onChange={(e) => setLabObj(e.target.value)} />
              </div>
              <div className="between">
                <button type="button" className="btn" onClick={() => setCreateOpen(false)}>Cancel</button>
                <button type="submit" className="btn primary">Create lab</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Portfolio Redaction Preview Modal */}
      {portfolioPreview && (
        <div className="so-backdrop" onClick={() => setPortfolioPreview(null)}>
          <div className="so-dialog wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Redacted portfolio export preview">
            <div className="between" style={{ marginBottom: 12 }}>
              <h2>Redacted portfolio preview</h2>
              <button type="button" className="sbtn" onClick={() => setPortfolioPreview(null)} aria-label="Close"><X size={16} /></button>
            </div>
            <p className="f12 muted" style={{ marginBottom: 10 }}>
              Private IPs, tokens, and keys are automatically redacted before export. Review before downloading.
            </p>
            <pre className="card mono f12" style={{ padding: 14, whiteSpace: 'pre-wrap', maxHeight: 360, overflowY: 'auto' }}>
              {portfolioPreview}
            </pre>
            <div className="between" style={{ marginTop: 14 }}>
              <button type="button" className="btn" onClick={() => setPortfolioPreview(null)}>Close</button>
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  const blob = new Blob([portfolioPreview], { type: 'text/markdown;charset=utf-8' });
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(blob);
                  a.download = `${activeLab?.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'lab'}-portfolio.md`;
                  a.click();
                }}
              >
                Download Markdown
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
