import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, CheckCircle2, Play, Plus, Timer } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface QuestionItem {
  id: string;
  subjectName: string;
  kind: string;
  difficulty: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  isDifficult: boolean;
}

interface ReadinessData {
  disclaimer: string;
  sampleSize: { quizAttempts: number; mockInterviews: number; verifiedLabs: number; cardRatings: number };
  recallRatePercent: number | null;
  bySubject: Array<{
    subject: string;
    quizAccuracyPercent: number | null;
    verifiedLabs: number;
    mockAvg: number | null;
    mockCount: number;
  }>;
}

export function InterviewsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'bank' | 'mock' | 'readiness'>('bank');
  const [difficultOnly, setDifficultOnly] = useState(false);

  // Add question form
  const [qSubject, setQSubject] = useState('Linux');
  const [qKind, setQKind] = useState('SCENARIO');
  const [qPrompt, setQPrompt] = useState('');
  const [qAnswer, setQAnswer] = useState('');
  const [qExpl, setQExpl] = useState('');

  // Active mock interview
  const [activeMock, setActiveMock] = useState<{
    id: string;
    title: string;
    responses: Array<{ questionId: string; prompt: string; rubric: string; answer: string; selfScore: number }>;
  } | null>(null);

  const { data: qData } = useQuery<{ questions: QuestionItem[] }>({
    queryKey: ['questions', difficultOnly],
    queryFn: () => apiFetch(`/api/questions${difficultOnly ? '?difficultOnly=true' : ''}`),
  });

  const { data: ivData } = useQuery<{
    interviews: Array<{ id: string; title: string; subjectName: string; status: string; scorePercent: number | null; startedAt: string }>;
  }>({
    queryKey: ['interviews'],
    queryFn: () => apiFetch('/api/interviews'),
  });

  const { data: readiness } = useQuery<ReadinessData>({
    queryKey: ['readiness'],
    queryFn: () => apiFetch('/api/interviews/readiness'),
  });

  async function handleAddQuestion(e: FormEvent) {
    e.preventDefault();
    if (!qPrompt.trim() || !qAnswer.trim()) return;
    await apiFetch('/api/questions', {
      method: 'POST',
      json: { subjectName: qSubject, kind: qKind, prompt: qPrompt.trim(), correctAnswer: qAnswer.trim(), explanation: qExpl.trim() || qAnswer.trim() },
    });
    setQPrompt('');
    setQAnswer('');
    setQExpl('');
    queryClient.invalidateQueries({ queryKey: ['questions'] });
  }

  async function startMockInterview() {
    const res = await apiFetch<{ interview: { id: string; title: string; questionsJson: string } }>('/api/interviews/start', {
      method: 'POST',
      json: { subjectName: qSubject, durationMinutes: 30 },
    });
    const parsed = JSON.parse(res.interview.questionsJson || '[]') as Array<{ questionId: string; prompt: string; rubric: string }>;
    setActiveMock({
      id: res.interview.id,
      title: res.interview.title,
      responses: parsed.map((p) => ({ ...p, answer: '', selfScore: 4 })),
    });
    setTab('mock');
  }

  async function completeMock() {
    if (!activeMock) return;
    await apiFetch(`/api/interviews/${activeMock.id}/complete`, {
      method: 'POST',
      json: { responses: activeMock.responses },
    });
    setActiveMock(null);
    queryClient.invalidateQueries({ queryKey: ['interviews'] });
    queryClient.invalidateQueries({ queryKey: ['readiness'] });
  }

  return (
    <>
      <div className="title between">
        <div>
          <h1>Interview prep</h1>
          <div className="under">
            Local DevOps question bank, timed mock interviews, rubrics & evidence-backed readiness breakdown
          </div>
        </div>
        <div className="seg">
          <button type="button" className={tab === 'bank' ? 'on' : ''} onClick={() => setTab('bank')}>Question bank</button>
          <button type="button" className={tab === 'mock' ? 'on' : ''} onClick={() => setTab('mock')}>Mock interviews</button>
          <button type="button" className={tab === 'readiness' ? 'on' : ''} onClick={() => setTab('readiness')}>Readiness</button>
        </div>
      </div>

      {tab === 'bank' && (
        <div style={{ display: 'grid', gridTemplateColumns: '340px minmax(0, 1fr)', gap: 20 }}>
          <form onSubmit={handleAddQuestion} className="card" style={{ padding: 20, alignSelf: 'start' }}>
            <h3 style={{ marginBottom: 12 }}>Add practice question</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="so-field-group">
                <label className="so-label">Subject</label>
                <input className="so-input" value={qSubject} onChange={(e) => setQSubject(e.target.value)} />
              </div>
              <div className="so-field-group">
                <label className="so-label">Kind</label>
                <select className="so-select" value={qKind} onChange={(e) => setQKind(e.target.value)}>
                  <option value="SCENARIO">Interview scenario</option>
                  <option value="TROUBLESHOOTING">Troubleshooting</option>
                  <option value="WRITTEN">Written</option>
                  <option value="MCQ">MCQ</option>
                </select>
              </div>
            </div>
            <div className="so-field-group">
              <label className="so-label">Question prompt</label>
              <textarea className="so-textarea" rows={3} required value={qPrompt} onChange={(e) => setQPrompt(e.target.value)} />
            </div>
            <div className="so-field-group">
              <label className="so-label">Expected answer / rubric</label>
              <textarea className="so-textarea" rows={2} required value={qAnswer} onChange={(e) => setQAnswer(e.target.value)} />
            </div>
            <div className="so-field-group">
              <label className="so-label">Explanation</label>
              <input className="so-input" value={qExpl} onChange={(e) => setQExpl(e.target.value)} />
            </div>
            <button type="submit" className="btn primary"><Plus size={14} /> Add to bank</button>
          </form>

          <div className="card" style={{ padding: 20 }}>
            <div className="between" style={{ marginBottom: 14 }}>
              <h3>Saved questions ({(qData?.questions ?? []).length})</h3>
              <label className="fl gap6 f12 muted" style={{ cursor: 'pointer' }}>
                <input type="checkbox" checked={difficultOnly} onChange={(e) => setDifficultOnly(e.target.checked)} />
                Saved difficult only
              </label>
            </div>
            {(qData?.questions ?? []).map((q) => (
              <div key={q.id} className="card" style={{ padding: 14, marginBottom: 10, background: 'var(--soft)' }}>
                <div className="between">
                  <span className="so-badge">{q.subjectName} · {q.kind} · {q.difficulty}</span>
                  <button
                    type="button"
                    aria-label="Toggle difficult"
                    onClick={async () => {
                      await apiFetch(`/api/questions/${q.id}`, { method: 'PATCH', json: { isDifficult: !q.isDifficult } });
                      queryClient.invalidateQueries({ queryKey: ['questions'] });
                    }}
                  >
                    <Bookmark size={15} className={q.isDifficult ? 'ac' : 'muted'} fill={q.isDifficult ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <div className="strong f13" style={{ marginTop: 8 }}>{q.prompt}</div>
                <div className="f12 muted" style={{ marginTop: 6 }}><strong>Answer:</strong> {q.correctAnswer}</div>
                <div className="f12 muted" style={{ marginTop: 4 }}>{q.explanation}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'mock' && (
        <div className="card" style={{ padding: 22 }}>
          <div className="between" style={{ marginBottom: 16 }}>
            <div>
              <h2>Timed mock interviews</h2>
              <p className="f13 muted">Self-graded against transparent technical rubrics.</p>
            </div>
            <button type="button" className="btn primary" onClick={startMockInterview}>
              <Play size={14} /> Start 30-min mock
            </button>
          </div>

          {activeMock && (
            <div className="card" style={{ padding: 18, marginBottom: 20, background: 'var(--peach)' }}>
              <div className="between" style={{ marginBottom: 12 }}>
                <strong><Timer size={15} style={{ display: 'inline' }} /> {activeMock.title}</strong>
                <button type="button" className="btn primary sm" onClick={completeMock}>
                  <CheckCircle2 size={14} /> Finish & score
                </button>
              </div>
              {activeMock.responses.length === 0 ? (
                <p className="f13 muted">Add questions in the Question bank tab first to populate mock prompts.</p>
              ) : (
                activeMock.responses.map((r, idx) => (
                  <div key={r.questionId} className="card" style={{ padding: 14, marginBottom: 10 }}>
                    <div className="strong f13">{idx + 1}. {r.prompt}</div>
                    <textarea
                      className="so-textarea"
                      rows={2}
                      style={{ marginTop: 8 }}
                      placeholder="Write your answer..."
                      value={r.answer}
                      onChange={(e) => {
                        const next = [...activeMock.responses];
                        next[idx] = { ...r, answer: e.target.value };
                        setActiveMock({ ...activeMock, responses: next });
                      }}
                    />
                    <div className="between f12 muted" style={{ marginTop: 8 }}>
                      <span>Rubric: {r.rubric}</span>
                      <label className="fl gap6">
                        Self-score (0–5):
                        <input
                          type="number"
                          min={0}
                          max={5}
                          className="so-input"
                          style={{ width: 58, padding: '3px 6px' }}
                          value={r.selfScore}
                          onChange={(e) => {
                            const next = [...activeMock.responses];
                            next[idx] = { ...r, selfScore: Number(e.target.value) };
                            setActiveMock({ ...activeMock, responses: next });
                          }}
                        />
                      </label>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {(ivData?.interviews ?? []).map((iv) => (
            <div key={iv.id} className="between" style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}>
              <div>
                <div className="strong f13">{iv.title}</div>
                <div className="f12 muted">{iv.subjectName} · {iv.status}</div>
              </div>
              <span className="so-badge">{iv.scorePercent !== null ? `${iv.scorePercent}%` : 'In progress'}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'readiness' && readiness && (
        <div className="card" style={{ padding: 22 }}>
          <div className="so-notice" style={{ marginBottom: 16 }}>{readiness.disclaimer}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 18 }}>
            <div className="card" style={{ padding: 14 }}>
              <div className="f12 muted">Quiz attempts</div>
              <div className="f16 strong">{readiness.sampleSize.quizAttempts}</div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div className="f12 muted">Verified labs</div>
              <div className="f16 strong">{readiness.sampleSize.verifiedLabs}</div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div className="f12 muted">Mock interviews</div>
              <div className="f16 strong">{readiness.sampleSize.mockInterviews}</div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div className="f12 muted">Card recall rate</div>
              <div className="f16 strong">{readiness.recallRatePercent !== null ? `${readiness.recallRatePercent}%` : '—'}</div>
            </div>
          </div>

          {readiness.bySubject.map((s) => (
            <div key={s.subject} className="between" style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}>
              <strong>{s.subject}</strong>
              <div className="fl gap14 f13 muted">
                <span>Quiz: {s.quizAccuracyPercent !== null ? `${s.quizAccuracyPercent}%` : '—'}</span>
                <span>Labs: {s.verifiedLabs}</span>
                <span>Mock avg: {s.mockAvg !== null ? `${s.mockAvg}% (${s.mockCount})` : '—'}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
