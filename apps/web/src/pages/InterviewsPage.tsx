import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, CheckCircle2, Play, Plus, RotateCcw, Search, Timer } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface QuestionItem {
  id: string;
  subjectName: string;
  topicId: string | null;
  topicTitle: string | null;
  kind: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD' | string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  isDifficult: boolean;
}

interface TopicFilterOption {
  id: string;
  title: string;
  subjectId: string;
  subjectName: string;
}

interface QuestionsResponse {
  questions: QuestionItem[];
  filters: {
    subjects: string[];
    topics: TopicFilterOption[];
  };
  stats: {
    total: number;
    byDifficulty: {
      EASY: number;
      MEDIUM: number;
      HARD: number;
    };
  };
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

const STRICTNESS_META: Record<string, { label: string; short: string; cls: string; cardCls: string }> = {
  EASY: { label: 'Easy · Foundational', short: 'Foundational', cls: 'easy', cardCls: 'strict-easy' },
  MEDIUM: { label: 'Medium · Standard', short: 'Standard', cls: 'medium', cardCls: 'strict-medium' },
  HARD: { label: 'Hard · Strict', short: 'Strict', cls: 'hard', cardCls: 'strict-hard' },
};

function getStrictness(diff: string) {
  return STRICTNESS_META[diff.toUpperCase()] ?? STRICTNESS_META.MEDIUM!;
}

const KIND_LABELS: Record<string, string> = {
  MCQ: 'MCQ',
  SCENARIO: 'Interview scenario',
  TROUBLESHOOTING: 'Troubleshooting',
  WRITTEN: 'Written',
};

export function InterviewsPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<'bank' | 'mock' | 'readiness'>('bank');

  // Question bank filters (initialized from URL params if navigated from Roadmap)
  const [filterSubject, setFilterSubject] = useState<string>(searchParams.get('subject') || 'ALL');
  const [filterTopicId, setFilterTopicId] = useState<string>(searchParams.get('topicId') || 'ALL');
  const [filterStrictness, setFilterStrictness] = useState<string>(searchParams.get('difficulty')?.toUpperCase() || 'ALL');
  const [filterKind, setFilterKind] = useState<string>(searchParams.get('kind') || 'ALL');
  const [filterSearch, setFilterSearch] = useState('');
  const [difficultOnly, setDifficultOnly] = useState(false);
  const [groupMode, setGroupMode] = useState<'grouped' | 'flat'>('grouped');

  // Add question form
  const [qSubject, setQSubject] = useState('Linux');
  const [qTopicId, setQTopicId] = useState('');
  const [qKind, setQKind] = useState('SCENARIO');
  const [qDifficulty, setQDifficulty] = useState<'EASY' | 'MEDIUM' | 'HARD'>('MEDIUM');
  const [qPrompt, setQPrompt] = useState('');
  const [qAnswer, setQAnswer] = useState('');
  const [qExpl, setQExpl] = useState('');

  // Mock interview launcher filters
  const [mockSubject, setMockSubject] = useState('ALL');
  const [mockTopicId, setMockTopicId] = useState('ALL');
  const [mockStrictness, setMockStrictness] = useState('ALL');
  const [mockDuration, setMockDuration] = useState(30);

  // Active mock interview
  const [activeMock, setActiveMock] = useState<{
    id: string;
    title: string;
    responses: Array<{
      questionId: string;
      prompt: string;
      subjectName?: string;
      topicTitle?: string | null;
      difficulty?: string;
      rubric: string;
      answer: string;
      selfScore: number;
    }>;
  } | null>(null);

  // Keep URL query params in sync with dropdown selections
  useEffect(() => {
    const next = new URLSearchParams();
    if (filterSubject !== 'ALL') next.set('subject', filterSubject);
    if (filterTopicId !== 'ALL') next.set('topicId', filterTopicId);
    if (filterStrictness !== 'ALL') next.set('difficulty', filterStrictness);
    if (filterKind !== 'ALL') next.set('kind', filterKind);
    setSearchParams(next, { replace: true });
  }, [filterSubject, filterTopicId, filterStrictness, filterKind, setSearchParams]);

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    if (filterSubject !== 'ALL') p.set('subjectName', filterSubject);
    if (filterTopicId !== 'ALL') p.set('topicId', filterTopicId);
    if (filterStrictness !== 'ALL') p.set('difficulty', filterStrictness);
    if (filterKind !== 'ALL') p.set('kind', filterKind);
    if (filterSearch.trim()) p.set('search', filterSearch.trim());
    if (difficultOnly) p.set('difficultOnly', 'true');
    const s = p.toString();
    return s ? `?${s}` : '';
  }, [filterSubject, filterTopicId, filterStrictness, filterKind, filterSearch, difficultOnly]);

  const { data: qData, isLoading: qLoading } = useQuery<QuestionsResponse>({
    queryKey: ['questions', queryString],
    queryFn: () => apiFetch(`/api/questions${queryString}`),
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

  const subjectOptions = qData?.filters.subjects ?? [];
  const allTopicOptions = qData?.filters.topics ?? [];

  const filteredTopicsForBank = useMemo(() => {
    if (filterSubject === 'ALL') return allTopicOptions;
    return allTopicOptions.filter((t) => t.subjectName === filterSubject);
  }, [allTopicOptions, filterSubject]);

  const filteredTopicsForAdd = useMemo(() => {
    return allTopicOptions.filter((t) => t.subjectName === qSubject);
  }, [allTopicOptions, qSubject]);

  const filteredTopicsForMock = useMemo(() => {
    if (mockSubject === 'ALL') return allTopicOptions;
    return allTopicOptions.filter((t) => t.subjectName === mockSubject);
  }, [allTopicOptions, mockSubject]);

  // Group questions by Subject -> Topic for clear visual separation
  const groupedQuestions = useMemo(() => {
    const groups = new Map<
      string,
      { key: string; subjectName: string; topicTitle: string; items: QuestionItem[]; easy: number; medium: number; hard: number }
    >();
    for (const q of qData?.questions ?? []) {
      const topicLabel = q.topicTitle || 'General';
      const key = `${q.subjectName}::${topicLabel}`;
      let group = groups.get(key);
      if (!group) {
        group = { key, subjectName: q.subjectName, topicTitle: topicLabel, items: [], easy: 0, medium: 0, hard: 0 };
        groups.set(key, group);
      }
      group.items.push(q);
      const d = q.difficulty.toUpperCase();
      if (d === 'EASY') group.easy += 1;
      else if (d === 'HARD') group.hard += 1;
      else group.medium += 1;
    }
    return Array.from(groups.values());
  }, [qData?.questions]);

  const hasActiveFilters =
    filterSubject !== 'ALL' ||
    filterTopicId !== 'ALL' ||
    filterStrictness !== 'ALL' ||
    filterKind !== 'ALL' ||
    Boolean(filterSearch.trim()) ||
    difficultOnly;

  function resetFilters() {
    setFilterSubject('ALL');
    setFilterTopicId('ALL');
    setFilterStrictness('ALL');
    setFilterKind('ALL');
    setFilterSearch('');
    setDifficultOnly(false);
  }

  async function handleAddQuestion(e: FormEvent) {
    e.preventDefault();
    if (!qPrompt.trim() || !qAnswer.trim()) return;
    await apiFetch('/api/questions', {
      method: 'POST',
      json: {
        subjectName: qSubject,
        topicId: qTopicId || undefined,
        kind: qKind,
        difficulty: qDifficulty,
        prompt: qPrompt.trim(),
        correctAnswer: qAnswer.trim(),
        explanation: qExpl.trim() || qAnswer.trim(),
      },
    });
    setQPrompt('');
    setQAnswer('');
    setQExpl('');
    queryClient.invalidateQueries({ queryKey: ['questions'] });
  }

  async function startMockInterview() {
    const res = await apiFetch<{ interview: { id: string; title: string; questionsJson: string } }>('/api/interviews/start', {
      method: 'POST',
      json: {
        subjectName: mockSubject,
        topicId: mockTopicId !== 'ALL' ? mockTopicId : undefined,
        difficulty: mockStrictness,
        durationMinutes: mockDuration,
      },
    });
    const parsed = JSON.parse(res.interview.questionsJson || '[]') as Array<{
      questionId: string;
      prompt: string;
      subjectName?: string;
      topicTitle?: string | null;
      difficulty?: string;
      rubric: string;
    }>;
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

  const renderQuestionCard = (q: QuestionItem) => {
    const strict = getStrictness(q.difficulty);
    return (
      <div key={q.id} className={`card interview-qcard ${strict.cardCls}`}>
        <div className="between" style={{ gap: 10, alignItems: 'flex-start' }}>
          <div className="fl gap6" style={{ flexWrap: 'wrap' }}>
            <span className="so-badge">{q.subjectName}</span>
            {q.topicTitle && <span className="so-badge topic">{q.topicTitle}</span>}
            <span className="so-badge">{KIND_LABELS[q.kind] ?? q.kind}</span>
            <span className={`so-badge ${strict.cls}`}>{strict.label}</span>
          </div>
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
        <div className="strong f13" style={{ marginTop: 9 }}>{q.prompt}</div>
        <div className="f12 muted" style={{ marginTop: 6 }}><strong>Answer:</strong> {q.correctAnswer}</div>
        <div className="f12 muted" style={{ marginTop: 4 }}>{q.explanation}</div>
      </div>
    );
  };

  const stats = qData?.stats ?? { total: 0, byDifficulty: { EASY: 0, MEDIUM: 0, HARD: 0 } };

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
        <div className="interview-layout">
          <form onSubmit={handleAddQuestion} className="card" style={{ padding: 20, alignSelf: 'start' }}>
            <h3 style={{ marginBottom: 14 }}>Add practice question</h3>

            <div className="so-field-group">
              <label className="so-label" htmlFor="iq-subject">Subject</label>
              {subjectOptions.length > 0 ? (
                <select
                  id="iq-subject"
                  className="so-select"
                  value={qSubject}
                  onChange={(e) => {
                    setQSubject(e.target.value);
                    setQTopicId('');
                  }}
                >
                  {subjectOptions.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              ) : (
                <input id="iq-subject" className="so-input" value={qSubject} onChange={(e) => setQSubject(e.target.value)} />
              )}
            </div>

            <div className="so-field-group">
              <label className="so-label" htmlFor="iq-topic">Topic</label>
              <select id="iq-topic" className="so-select" value={qTopicId} onChange={(e) => setQTopicId(e.target.value)}>
                <option value="">General ({qSubject})</option>
                {filteredTopicsForAdd.map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="so-field-group">
                <label className="so-label" htmlFor="iq-kind">Type</label>
                <select id="iq-kind" className="so-select" value={qKind} onChange={(e) => setQKind(e.target.value)}>
                  <option value="SCENARIO">Scenario</option>
                  <option value="TROUBLESHOOTING">Troubleshooting</option>
                  <option value="WRITTEN">Written</option>
                  <option value="MCQ">MCQ</option>
                </select>
              </div>
              <div className="so-field-group">
                <label className="so-label" htmlFor="iq-strict">Strictness</label>
                <select
                  id="iq-strict"
                  className="so-select"
                  value={qDifficulty}
                  onChange={(e) => setQDifficulty(e.target.value as 'EASY' | 'MEDIUM' | 'HARD')}
                >
                  <option value="EASY">Easy (Foundational)</option>
                  <option value="MEDIUM">Medium (Standard)</option>
                  <option value="HARD">Hard (Strict)</option>
                </select>
              </div>
            </div>

            <div className="so-field-group">
              <label className="so-label" htmlFor="iq-prompt">Question prompt</label>
              <textarea id="iq-prompt" className="so-textarea" rows={3} required value={qPrompt} onChange={(e) => setQPrompt(e.target.value)} />
            </div>
            <div className="so-field-group">
              <label className="so-label" htmlFor="iq-answer">Expected answer / rubric</label>
              <textarea id="iq-answer" className="so-textarea" rows={2} required value={qAnswer} onChange={(e) => setQAnswer(e.target.value)} />
            </div>
            <div className="so-field-group">
              <label className="so-label" htmlFor="iq-expl">Explanation</label>
              <input id="iq-expl" className="so-input" value={qExpl} onChange={(e) => setQExpl(e.target.value)} />
            </div>
            <button type="submit" className="btn primary"><Plus size={14} /> Add to bank</button>
          </form>

          <div className="card" style={{ padding: 20, minWidth: 0 }}>
            <div className="between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <h3>Saved questions ({(qData?.questions ?? []).length})</h3>
              <div className="fl gap10" style={{ flexWrap: 'wrap' }}>
                <div className="seg">
                  <button type="button" className={groupMode === 'grouped' ? 'on' : ''} onClick={() => setGroupMode('grouped')}>By topic</button>
                  <button type="button" className={groupMode === 'flat' ? 'on' : ''} onClick={() => setGroupMode('flat')}>List</button>
                </div>
                <label className="fl gap6 f12 muted" style={{ cursor: 'pointer' }}>
                  <input type="checkbox" checked={difficultOnly} onChange={(e) => setDifficultOnly(e.target.checked)} />
                  Difficult only
                </label>
              </div>
            </div>

            {/* Subject / Topic / Strictness / Type Filter Dropdowns */}
            <div className="interview-filters">
              <div>
                <label className="so-label" htmlFor="flt-subject">Subject</label>
                <select
                  id="flt-subject"
                  className="so-select"
                  value={filterSubject}
                  onChange={(e) => {
                    setFilterSubject(e.target.value);
                    setFilterTopicId('ALL');
                  }}
                >
                  <option value="ALL">All subjects</option>
                  {subjectOptions.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="so-label" htmlFor="flt-topic">Topic</label>
                <select
                  id="flt-topic"
                  className="so-select"
                  value={filterTopicId}
                  onChange={(e) => setFilterTopicId(e.target.value)}
                >
                  <option value="ALL">All topics</option>
                  {filterSubject === 'ALL'
                    ? subjectOptions.map((subName) => {
                        const topicsInSub = allTopicOptions.filter((t) => t.subjectName === subName);
                        if (topicsInSub.length === 0) return null;
                        return (
                          <optgroup key={subName} label={subName}>
                            {topicsInSub.map((t) => (
                              <option key={t.id} value={t.id}>{t.title}</option>
                            ))}
                          </optgroup>
                        );
                      })
                    : filteredTopicsForBank.map((t) => (
                        <option key={t.id} value={t.id}>{t.title}</option>
                      ))}
                </select>
              </div>

              <div>
                <label className="so-label" htmlFor="flt-strict">Strictness</label>
                <select
                  id="flt-strict"
                  className="so-select"
                  value={filterStrictness}
                  onChange={(e) => setFilterStrictness(e.target.value)}
                >
                  <option value="ALL">All strictness</option>
                  <option value="EASY">Easy · Foundational</option>
                  <option value="MEDIUM">Medium · Standard</option>
                  <option value="HARD">Hard · Strict</option>
                </select>
              </div>

              <div>
                <label className="so-label" htmlFor="flt-kind">Question type</label>
                <select
                  id="flt-kind"
                  className="so-select"
                  value={filterKind}
                  onChange={(e) => setFilterKind(e.target.value)}
                >
                  <option value="ALL">All types</option>
                  <option value="SCENARIO">Interview scenario</option>
                  <option value="TROUBLESHOOTING">Troubleshooting</option>
                  <option value="MCQ">MCQ</option>
                  <option value="WRITTEN">Written</option>
                </select>
              </div>
            </div>

            {/* Search + clickable strictness breakdown pills */}
            <div className="between" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
              <div className="fl gap6" style={{ flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`so-badge clickable${filterStrictness === 'ALL' ? ' active' : ''}`}
                  onClick={() => setFilterStrictness('ALL')}
                >
                  All ({stats.total})
                </button>
                <button
                  type="button"
                  className={`so-badge easy clickable${filterStrictness === 'EASY' ? ' active' : ''}`}
                  onClick={() => setFilterStrictness(filterStrictness === 'EASY' ? 'ALL' : 'EASY')}
                >
                  Easy ({stats.byDifficulty.EASY})
                </button>
                <button
                  type="button"
                  className={`so-badge medium clickable${filterStrictness === 'MEDIUM' ? ' active' : ''}`}
                  onClick={() => setFilterStrictness(filterStrictness === 'MEDIUM' ? 'ALL' : 'MEDIUM')}
                >
                  Medium ({stats.byDifficulty.MEDIUM})
                </button>
                <button
                  type="button"
                  className={`so-badge hard clickable${filterStrictness === 'HARD' ? ' active' : ''}`}
                  onClick={() => setFilterStrictness(filterStrictness === 'HARD' ? 'ALL' : 'HARD')}
                >
                  Hard / Strict ({stats.byDifficulty.HARD})
                </button>
              </div>

              <div className="fl gap8" style={{ flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', width: 200 }}>
                  <Search size={14} className="muted" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  <input
                    className="so-input"
                    style={{ paddingLeft: 30, height: 32, fontSize: 12.5 }}
                    placeholder="Search questions…"
                    value={filterSearch}
                    onChange={(e) => setFilterSearch(e.target.value)}
                  />
                </div>
                {hasActiveFilters && (
                  <button type="button" className="btn sm" onClick={resetFilters}>
                    <RotateCcw size={13} /> Clear
                  </button>
                )}
              </div>
            </div>

            {qLoading ? (
              <div className="muted f13" style={{ padding: '20px 0' }}>Loading questions…</div>
            ) : (qData?.questions ?? []).length === 0 ? (
              <div className="card" style={{ padding: 24, textAlign: 'center', background: 'var(--soft)' }}>
                <div className="strong f13">No questions match these filters</div>
                <p className="f12 muted" style={{ marginTop: 4 }}>Try broadening the subject, topic, or strictness dropdown.</p>
                {hasActiveFilters && (
                  <button type="button" className="btn sm" style={{ marginTop: 12 }} onClick={resetFilters}>Reset filters</button>
                )}
              </div>
            ) : groupMode === 'grouped' ? (
              groupedQuestions.map((g) => (
                <div key={g.key}>
                  <div className="interview-group-head">
                    <div className="fl gap8" style={{ flexWrap: 'wrap' }}>
                      <strong className="f13">{g.subjectName}</strong>
                      <span className="muted f12">/</span>
                      <span className="so-badge topic">{g.topicTitle}</span>
                    </div>
                    <div className="fl gap6 f12 muted">
                      {g.easy > 0 && <span className="so-badge easy">{g.easy} Easy</span>}
                      {g.medium > 0 && <span className="so-badge medium">{g.medium} Medium</span>}
                      {g.hard > 0 && <span className="so-badge hard">{g.hard} Hard</span>}
                    </div>
                  </div>
                  {g.items.map(renderQuestionCard)}
                </div>
              ))
            ) : (
              (qData?.questions ?? []).map(renderQuestionCard)
            )}
          </div>
        </div>
      )}

      {tab === 'mock' && (
        <div className="card" style={{ padding: 22 }}>
          <div className="between" style={{ marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2>Timed mock interviews</h2>
              <p className="f13 muted">Filter by subject, topic, and strictness, then self-grade against technical rubrics.</p>
            </div>
            <button type="button" className="btn primary" onClick={startMockInterview}>
              <Play size={14} /> Start {mockDuration}-min mock
            </button>
          </div>

          <div className="interview-filters" style={{ marginBottom: 20 }}>
            <div>
              <label className="so-label" htmlFor="mk-subject">Subject</label>
              <select
                id="mk-subject"
                className="so-select"
                value={mockSubject}
                onChange={(e) => {
                  setMockSubject(e.target.value);
                  setMockTopicId('ALL');
                }}
              >
                <option value="ALL">All DevOps subjects</option>
                {subjectOptions.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="so-label" htmlFor="mk-topic">Topic</label>
              <select id="mk-topic" className="so-select" value={mockTopicId} onChange={(e) => setMockTopicId(e.target.value)}>
                <option value="ALL">All topics</option>
                {filteredTopicsForMock.map((t) => (
                  <option key={t.id} value={t.id}>{mockSubject === 'ALL' ? `${t.subjectName} — ${t.title}` : t.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="so-label" htmlFor="mk-strict">Strictness</label>
              <select id="mk-strict" className="so-select" value={mockStrictness} onChange={(e) => setMockStrictness(e.target.value)}>
                <option value="ALL">Mixed strictness</option>
                <option value="EASY">Easy · Foundational</option>
                <option value="MEDIUM">Medium · Standard</option>
                <option value="HARD">Hard · Strict</option>
              </select>
            </div>
            <div>
              <label className="so-label" htmlFor="mk-dur">Duration</label>
              <select id="mk-dur" className="so-select" value={mockDuration} onChange={(e) => setMockDuration(Number(e.target.value))}>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
              </select>
            </div>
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
                <p className="f13 muted">No matching questions found for this subject/topic/strictness selection.</p>
              ) : (
                activeMock.responses.map((r, idx) => {
                  const strict = getStrictness(r.difficulty || 'MEDIUM');
                  return (
                    <div key={r.questionId} className={`card interview-qcard ${strict.cardCls}`} style={{ background: 'var(--paper)' }}>
                      <div className="fl gap6" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
                        {r.subjectName && <span className="so-badge">{r.subjectName}</span>}
                        {r.topicTitle && <span className="so-badge topic">{r.topicTitle}</span>}
                        <span className={`so-badge ${strict.cls}`}>{strict.label}</span>
                      </div>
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
                      <div className="between f12 muted" style={{ marginTop: 8, flexWrap: 'wrap', gap: 8 }}>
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
                  );
                })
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
