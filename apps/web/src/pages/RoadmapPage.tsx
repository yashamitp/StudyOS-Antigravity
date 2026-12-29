import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  Download,
  FileText,
  Layers,
  ListChecks,
  NotebookPen,
  PencilLine,
  Play,
  Plus,
  SquareTerminal,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { SubjectIcon } from '../components/Icons';

interface TopicStep {
  id: string;
  title: string;
  kind: string;
  estimatedMinutes: number;
  questionCount: number | null;
  required: boolean;
  completed: boolean;
}

interface ResourceItem {
  id: string;
  title: string;
  subtitle: string | null;
  url: string | null;
  kind: string;
  iconColor: string;
  documentId: string | null;
}

interface TopicItem {
  id: string;
  title: string;
  summary: string | null;
  introMarkdown: string | null;
  measurableOutcome: string | null;
  workedExample: string | null;
  practiceExercise: string | null;
  expectedResult: string | null;
  troubleshootingHint: string | null;
  reviewPrompt: string | null;
  difficulty: string;
  estimatedMinutes: number;
  isOptional: boolean;
  bookmarked: boolean;
  watchedCompleted: boolean;
  practicalVerified: boolean;
  assessmentPassed: boolean;
  completedAt: string | null;
  steps: TopicStep[];
  resources: ResourceItem[];
  evidence: Array<{ id: string; kind: string; summary: string; outputText: string | null; verified: boolean }>;
}

interface SubjectItem {
  id: string;
  title: string;
  icon: string;
  section: string;
  isOptional: boolean;
  completedCount: number;
  totalCount: number;
  progressPercent: number;
  rawPercent: number;
  topics: TopicItem[];
}

interface RoadmapItem {
  id: string;
  title: string;
  description: string | null;
  subjectCount: number;
  totalTopics: number;
  completedTopics: number;
  progressPercent: number;
  rawPercent: number;
  subjects: SubjectItem[];
}

function StepKindIcon({ kind }: { kind: string }) {
  const k = kind.toUpperCase();
  if (k === 'REVIEW') return <Layers size={17} strokeWidth={1.75} className="ico" />;
  if (k === 'LESSON') return <CirclePlay size={17} strokeWidth={1.75} className="ico" />;
  if (k === 'LAB') return <SquareTerminal size={17} strokeWidth={1.75} className="ico" />;
  if (k === 'NOTES') return <NotebookPen size={17} strokeWidth={1.75} className="ico" />;
  return <ListChecks size={17} strokeWidth={1.75} className="ico" />;
}

export function RoadmapPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [subjectFilter, setSubjectFilter] = useState<'all' | 'required' | 'optional'>('all');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [topicMenuOpen, setTopicMenuOpen] = useState(false);

  // Modals
  const [editPathOpen, setEditPathOpen] = useState(false);
  const [addTopicOpen, setAddTopicOpen] = useState(false);
  const [addResourceOpen, setAddResourceOpen] = useState(false);
  const [studyGuideOpen, setStudyGuideOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);

  // Form states
  const [newSubTitle, setNewSubTitle] = useState('');
  const [newSubIcon, setNewSubIcon] = useState('linux');
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicSummary, setNewTopicSummary] = useState('');
  const [newTopicMins, setNewTopicMins] = useState(60);
  const [newTopicDifficulty, setNewTopicDifficulty] = useState<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'>('BEGINNER');
  const [newTopicDocUrl, setNewTopicDocUrl] = useState('');
  const [newTopicGfgUrl, setNewTopicGfgUrl] = useState('');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [resTitle, setResTitle] = useState('');
  const [resSub, setResSub] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resKind, setResKind] = useState('DOC');
  const [evidenceKind, setEvidenceKind] = useState<'WATCHED' | 'PRACTICAL' | 'ASSESSMENT'>('PRACTICAL');
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [importJsonText, setImportJsonText] = useState('');

  // Self-check quiz state
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizResult, setQuizResult] = useState<{ passed: boolean; graded: Array<{ questionId: string; correct: boolean; explanation: string }> } | null>(null);

  const { data, isLoading } = useQuery<{ roadmaps: RoadmapItem[] }>({
    queryKey: ['roadmaps'],
    queryFn: () => apiFetch('/api/roadmaps'),
  });

  const roadmap = data?.roadmaps?.[0] ?? null;

  // Smart default selection: first in-progress subject (or first subject) and its first incomplete topic
  useEffect(() => {
    if (!roadmap || roadmap.subjects.length === 0) return;
    const validSub = roadmap.subjects.find((s) => s.id === selectedSubjectId);
    if (!validSub) {
      const inProgressSub =
        roadmap.subjects.find((s) => s.completedCount > 0 && s.completedCount < s.totalCount) ||
        roadmap.subjects[0]!;
      setSelectedSubjectId(inProgressSub.id);
      const firstOpenTopic = inProgressSub.topics.find((t) => !t.completedAt) || inProgressSub.topics[0];
      setSelectedTopicId(firstOpenTopic?.id ?? null);
    }
  }, [roadmap, selectedSubjectId]);

  const selectedSubject =
    roadmap?.subjects.find((s) => s.id === selectedSubjectId) ?? roadmap?.subjects[0] ?? null;
  const selectedTopic =
    selectedSubject?.topics.find((t) => t.id === selectedTopicId) ??
    selectedSubject?.topics.find((t) => !t.completedAt) ??
    selectedSubject?.topics[0] ??
    null;

  const { data: topicQuestions } = useQuery<{
    questions: Array<{ id: string; prompt: string; options: string[]; explanation: string }>;
  }>({
    queryKey: ['topic-questions', selectedTopic?.id],
    queryFn: () => apiFetch(`/api/questions?topicId=${selectedTopic?.id}`),
    enabled: Boolean(selectedTopic?.id && quizOpen),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const toggleStepMutation = useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      apiFetch(`/api/topic-steps/${id}`, { method: 'PATCH', json: { completed } }),
    onSuccess: refresh,
  });

  const bookmarkMutation = useMutation({
    mutationFn: ({ id, bookmarked }: { id: string; bookmarked: boolean }) =>
      apiFetch(`/api/topics/${id}`, { method: 'PATCH', json: { bookmarked } }),
    onSuccess: refresh,
  });

  async function handleStartLab(step: TopicStep) {
    await apiFetch('/api/focus/start', {
      method: 'POST',
      json: {
        title: step.title,
        kind: 'LAB',
        plannedMinutes: step.estimatedMinutes || 45,
        topicId: selectedTopic?.id,
        environment: 'Ubuntu VM',
      },
    });
    queryClient.invalidateQueries({ queryKey: ['focus-active'] });
    navigate('/focus');
  }

  async function handleAddTopic(e: FormEvent) {
    e.preventDefault();
    if (!selectedSubject || !newTopicTitle.trim()) return;
    const res = await apiFetch<{ topic: TopicItem }>(`/api/subjects/${selectedSubject.id}/topics`, {
      method: 'POST',
      json: {
        title: newTopicTitle.trim(),
        summary: newTopicSummary.trim() || undefined,
        difficulty: newTopicDifficulty,
        estimatedMinutes: newTopicMins,
        docUrl: newTopicDocUrl.trim() || undefined,
        gfgUrl: newTopicGfgUrl.trim() || undefined,
      },
    });
    setNewTopicTitle('');
    setNewTopicSummary('');
    setNewTopicDocUrl('');
    setNewTopicGfgUrl('');
    setNewTopicDifficulty('BEGINNER');
    setAddTopicOpen(false);
    setSelectedTopicId(res.topic.id);
    refresh();
  }

  async function handleAddResource(e: FormEvent) {
    e.preventDefault();
    if (!selectedTopic || !resTitle.trim()) return;
    await apiFetch('/api/resources', {
      method: 'POST',
      json: {
        topicId: selectedTopic.id,
        title: resTitle.trim(),
        subtitle: resSub.trim() || 'Resource',
        url: resUrl.trim() || undefined,
        kind: resKind,
        iconColor: resKind === 'NOTE' ? 'blue' : 'accent',
      },
    });
    setResTitle('');
    setResSub('');
    setResUrl('');
    setAddResourceOpen(false);
    refresh();
  }

  async function handleSubmitEvidence(e: FormEvent) {
    e.preventDefault();
    if (!selectedTopic || !evidenceSummary.trim()) return;
    await apiFetch(`/api/topics/${selectedTopic.id}/evidence`, {
      method: 'POST',
      json: { kind: evidenceKind, summary: evidenceSummary.trim() },
    });
    setEvidenceSummary('');
    refresh();
  }

  async function handleSubmitQuiz(e: FormEvent) {
    e.preventDefault();
    if (!selectedTopic || !topicQuestions) return;
    const answers = topicQuestions.questions.map((q) => ({
      questionId: q.id,
      answer: quizAnswers[q.id] || '',
    }));
    const res = await apiFetch<typeof quizResult>('/api/quizzes/submit', {
      method: 'POST',
      json: { topicId: selectedTopic.id, subjectName: selectedSubject?.title, answers },
    });
    setQuizResult(res);
    refresh();
  }

  if (isLoading) {
    return <div className="muted" style={{ padding: '40px 0' }}>Loading roadmap…</div>;
  }

  if (!roadmap) {
    return (
      <div className="card" style={{ padding: 32, maxWidth: 640 }}>
        <h2>No learning path yet</h2>
        <p className="muted" style={{ margin: '10px 0 20px' }}>
          Import the original self-hosted DevOps curriculum (from Linux foundations through Docker, Kubernetes, Terraform, CI/CD, and AWS) or create your own custom path.
        </p>
        <div className="fl gap10">
          <button
            type="button"
            className="btn primary"
            onClick={async () => {
              await apiFetch('/api/roadmaps/import-starter', { method: 'POST' });
              refresh();
            }}
          >
            Import DevOps starter path
          </button>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              await apiFetch('/api/roadmaps', { method: 'POST', json: { title: 'My learning path' } });
              refresh();
            }}
          >
            Create blank path
          </button>
        </div>
      </div>
    );
  }

  const visibleSubjects = roadmap.subjects.filter((s) =>
    subjectFilter === 'all' ? true : subjectFilter === 'optional' ? s.isOptional : !s.isOptional
  );

  const selectedSubIdx = visibleSubjects.findIndex((s) => s.id === selectedSubject?.id);
  const topicIdx = selectedSubject?.topics.findIndex((t) => t.id === selectedTopic?.id) ?? 0;
  const nextTopicInSubject =
    selectedSubject && topicIdx >= 0 && topicIdx + 1 < selectedSubject.topics.length
      ? selectedSubject.topics[topicIdx + 1]
      : null;
  const nextSubject =
    selectedSubIdx >= 0 && selectedSubIdx + 1 < visibleSubjects.length
      ? visibleSubjects[selectedSubIdx + 1]
      : null;
  const nextTopic = nextTopicInSubject ?? (nextSubject?.topics[0] ?? null);
  const nextTopicCrossesSubject = !nextTopicInSubject && Boolean(nextSubject?.topics[0]);

  const steps = selectedTopic?.steps ?? [];
  const doneSteps = steps.filter((s) => s.completed).length;
  const stepPct = steps.length > 0 ? (doneSteps / steps.length) * 100 : 0;
  const highlightedStepIdx = steps.findIndex((s) => !s.completed && s.kind === 'LAB') !== -1
    ? steps.findIndex((s) => !s.completed && s.kind === 'LAB')
    : steps.findIndex((s) => !s.completed);

  return (
    <>
      <div className="title between">
        <div>
          <h1>{roadmap.title}</h1>
          <div className="under">
            {roadmap.subjectCount} subjects <span className="dot-sep" /> {roadmap.completedTopics} of {roadmap.totalTopics} topics complete{' '}
            <span style={{ width: 108, marginLeft: 5 }}>
              <div className="meter" style={{ height: 6 }}>
                <div style={{ width: `${roadmap.rawPercent}%`, background: 'var(--orange)' }} />
              </div>
            </span>
            <span className="ac f13 med">{roadmap.progressPercent}%</span>
          </div>
        </div>
        <div className="fl gap10">
          <button type="button" className="btn" onClick={() => setEditPathOpen(true)}>
            <PencilLine size={16} strokeWidth={2} className="ico" />
            Edit path
          </button>
          <button type="button" className="btn primary" onClick={() => setAddTopicOpen(true)}>
            <Plus size={16} strokeWidth={2} className="ico" />
            Add topic
          </button>
        </div>
      </div>

      <div className="roadwork">
        {/* Left learning path column */}
        <div className="pathlist">
          <div className="between" style={{ position: 'relative' }}>
            <h2>Learning path</h2>
            <button type="button" className="endlink" onClick={() => setFilterMenuOpen((v) => !v)}>
              {subjectFilter === 'all' ? 'All subjects' : subjectFilter === 'required' ? 'Required only' : 'Optional'}
              <ChevronDown size={15} strokeWidth={1.75} className="ico" />
            </button>
            {filterMenuOpen && (
              <div className="so-popover" style={{ width: 210, top: 40 }}>
                <button type="button" className="so-menu-item" onClick={() => { setSubjectFilter('all'); setFilterMenuOpen(false); }}>All subjects</button>
                <button type="button" className="so-menu-item" onClick={() => { setSubjectFilter('required'); setFilterMenuOpen(false); }}>Required only</button>
                <button type="button" className="so-menu-item" onClick={() => { setSubjectFilter('optional'); setFilterMenuOpen(false); }}>Optional / Career</button>
                <div style={{ height: 1, background: 'var(--line)', margin: '4px 0' }} />
                <Link to="/courses" className="so-menu-item" onClick={() => setFilterMenuOpen(false)}>
                  <BookOpen size={14} /> Courses & Resources
                </Link>
              </div>
            )}
          </div>

          {visibleSubjects.map((sub, idx) => {
            const isSel = sub.id === selectedSubject?.id;
            const isDone = sub.totalCount > 0 && sub.completedCount === sub.totalCount;
            const isBeforeSel = idx === selectedSubIdx - 1;
            return (
              <button
                key={sub.id}
                type="button"
                className={`pathrow fl${isSel ? ' sel' : ''}${isDone ? ' done-line' : ''}${isBeforeSel ? ' no-border' : ''}`}
                onClick={() => {
                  setSelectedSubjectId(sub.id);
                  const nextT = sub.topics.find((t) => !t.completedAt) || sub.topics[0];
                  setSelectedTopicId(nextT?.id ?? null);
                }}
              >
                <div className={`node center${isDone ? ' done' : ''}`}>
                  {isDone ? (
                    <Check size={12} strokeWidth={3} className="ico" />
                  ) : isSel ? (
                    <span style={{ display: 'inline-block', background: 'var(--orange)', borderRadius: '50%', height: 8, width: 8, flex: 'none' }} />
                  ) : null}
                </div>
                <div className="module fl gap14 grow">
                  <div className="subico center">
                    <SubjectIcon icon={sub.icon} size={27} />
                  </div>
                  <div className="grow">
                    <div className="fl gap10">
                      <span className="modtitle">{sub.title}</span>
                      {sub.isOptional && <span className="so-badge">Optional</span>}
                    </div>
                    <div className="f12 muted" style={{ marginTop: 3 }}>
                      {sub.completedCount} / {sub.totalCount} topics
                    </div>
                  </div>
                  <div className="fl gap12">
                    <div style={{ width: 79 }}>
                      <div className="meter" style={{ height: 5 }}>
                        <div
                          style={{
                            width: `${sub.rawPercent}%`,
                            background: isDone ? 'var(--g)' : isSel ? 'var(--orange)' : 'var(--icon)',
                          }}
                        />
                      </div>
                    </div>
                    <div className={`tr f12 num med ${isSel ? 'ac' : 'muted'}`} style={{ width: 34 }}>
                      {sub.progressPercent}%
                    </div>
                  </div>
                  <ChevronRight size={16} strokeWidth={2} className="ico" style={{ color: 'var(--dim)', marginLeft: 1 }} />
                </div>
              </button>
            );
          })}
        </div>

        {/* Right topic detail card */}
        {selectedSubject && selectedTopic && (
          <div className="topic card">
            <div className="between topictop" style={{ position: 'relative' }}>
              <button type="button" className="fl gap10" onClick={() => setTopicMenuOpen((v) => !v)}>
                <SubjectIcon icon={selectedSubject.icon} size={29} />
                <h3>{selectedSubject.title}</h3>
                <ChevronDown size={15} strokeWidth={1.75} className="ico" />
              </button>

              {topicMenuOpen && (
                <div className="so-popover" style={{ left: 24, right: 'auto', top: 60, width: 340, maxHeight: 400, overflowY: 'auto' }}>
                  <div className="cat" style={{ margin: '4px 8px 8px' }}>
                    Topics in {selectedSubject.title} ({selectedSubject.topics.length})
                  </div>
                  {selectedSubject.topics.map((t, i) => (
                    <button
                      key={t.id}
                      type="button"
                      className="so-menu-item"
                      style={{ background: t.id === selectedTopic.id ? 'var(--peach)' : undefined }}
                      onClick={() => {
                        setSelectedTopicId(t.id);
                        setTopicMenuOpen(false);
                      }}
                    >
                      <span className="f12 muted num" style={{ width: 20, flexShrink: 0 }}>{i + 1}.</span>
                      <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                      {t.completedAt && <Check size={14} style={{ color: 'var(--g)', flexShrink: 0 }} />}
                    </button>
                  ))}
                  <div style={{ height: 1, background: 'var(--line)', margin: '6px 0' }} />
                  <Link
                    to={`/interviews?subject=${encodeURIComponent(selectedSubject.title)}&topicId=${encodeURIComponent(selectedTopic.id)}`}
                    className="so-menu-item"
                    onClick={() => setTopicMenuOpen(false)}
                  >
                    <ListChecks size={14} /> Practice topic interview questions
                  </Link>
                </div>
              )}

              <div className="fl gap12 muted f13">
                <button
                  type="button"
                  aria-label="Previous topic"
                  disabled={topicIdx <= 0}
                  onClick={() => {
                    if (topicIdx > 0) setSelectedTopicId(selectedSubject.topics[topicIdx - 1]!.id);
                  }}
                >
                  <ChevronLeft size={16} strokeWidth={1.75} className="ico" />
                </button>
                Topic {topicIdx + 1} of {selectedSubject.topics.length}
                <button
                  type="button"
                  aria-label="Next topic"
                  disabled={topicIdx >= selectedSubject.topics.length - 1}
                  onClick={() => {
                    if (topicIdx < selectedSubject.topics.length - 1) setSelectedTopicId(selectedSubject.topics[topicIdx + 1]!.id);
                  }}
                >
                  <ChevronRight size={16} strokeWidth={1.75} className="ico" />
                </button>
              </div>
            </div>

            <div className="toppad">
              <div className="between">
                <h2 className="topicname" style={{ cursor: 'pointer' }} onClick={() => setStudyGuideOpen(true)}>
                  {selectedTopic.title}
                </h2>
                <button
                  type="button"
                  aria-label="Bookmark topic"
                  onClick={() => bookmarkMutation.mutate({ id: selectedTopic.id, bookmarked: !selectedTopic.bookmarked })}
                >
                  <Bookmark
                    size={19}
                    strokeWidth={1.7}
                    className="ico"
                    style={{ color: selectedTopic.bookmarked ? 'var(--accent)' : 'var(--sub)' }}
                    fill={selectedTopic.bookmarked ? 'currentColor' : 'none'}
                  />
                </button>
              </div>

              <p className="muted topicintro">{selectedTopic.summary}</p>

              <div className="between stephead">
                <h3>Topic checklist</h3>
                <span className="muted f13">
                  {doneSteps} of {steps.length} done
                </span>
              </div>

              <div className="meter" style={{ height: 5 }}>
                <div style={{ width: `${stepPct}%`, background: 'var(--orange)' }} />
              </div>

              <div className="steplist">
                {steps.map((step, sIdx) => {
                  const isSel = sIdx === highlightedStepIdx;
                  const isBeforeSel = sIdx === highlightedStepIdx - 1;
                  return (
                    <div
                      key={step.id}
                      className={`steprow fl gap12${isSel ? ' sel' : ''}${isBeforeSel ? ' before-sel' : ''}`}
                    >
                      <button
                        type="button"
                        className={`check${step.completed ? ' done' : ''}`}
                        aria-label={`Toggle ${step.title}`}
                        onClick={() => toggleStepMutation.mutate({ id: step.id, completed: !step.completed })}
                      >
                        {step.completed && <Check size={13} strokeWidth={3} className="ico" />}
                      </button>
                      <StepKindIcon kind={step.kind} />
                      <button
                        type="button"
                        className={`grow${step.completed ? ' prev' : ''}`}
                        style={{ textAlign: 'left' }}
                        onClick={() => {
                          if (step.kind === 'SELF_CHECK') {
                            setQuizResult(null);
                            setQuizOpen(true);
                          } else if (step.kind === 'NOTES') {
                            navigate('/notes');
                          } else {
                            setStudyGuideOpen(true);
                          }
                        }}
                      >
                        {step.title}
                      </button>
                      <span className="f13 muted">
                        {step.questionCount ? `${step.questionCount} questions` : `${step.estimatedMinutes} min`}
                      </span>
                      {isSel && step.kind === 'LAB' ? (
                        <button type="button" className="btn primary sm" onClick={() => handleStartLab(step)}>
                          <Play size={16} strokeWidth={2} className="ico" />
                          Start lab
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Open ${step.title}`}
                          onClick={() => {
                            if (step.kind === 'SELF_CHECK') {
                              setQuizResult(null);
                              setQuizOpen(true);
                            } else if (step.kind === 'NOTES') {
                              navigate('/notes');
                            } else if (step.kind === 'REVIEW') {
                              navigate('/review');
                            } else {
                              setStudyGuideOpen(true);
                            }
                          }}
                        >
                          <ChevronRight size={15} strokeWidth={1.8} className="ico" style={{ color: 'var(--dim)' }} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="between reshead">
                <h3>Resources</h3>
                <button type="button" className="endlink" onClick={() => setAddResourceOpen(true)}>
                  <Plus size={15} strokeWidth={1.75} className="ico" />
                  Add resource
                </button>
              </div>

              {selectedTopic.resources.map((res) => {
                const tone = res.iconColor === 'blue' ? 'tblue' : res.iconColor === 'g' ? 'tg' : 'taccent';
                const content = (
                  <>
                    <div className={`revic center ${tone}`}>
                      {res.kind === 'NOTE' ? (
                        <FileText size={17} strokeWidth={1.75} className="ico" />
                      ) : (
                        <BookOpen size={17} strokeWidth={1.75} className="ico" />
                      )}
                    </div>
                    <div className="grow">
                      <strong>{res.title}</strong>
                      <div className="f12 muted">{res.subtitle || res.kind}</div>
                    </div>
                    <ArrowUpRight size={16} strokeWidth={1.7} className="ico" style={{ color: 'var(--sub)' }} />
                  </>
                );
                if (res.documentId) {
                  return (
                    <Link key={res.id} to={`/notes?doc=${res.documentId}`} className="resrow fl gap12">
                      {content}
                    </Link>
                  );
                }
                if (res.url) {
                  return (
                    <a key={res.id} href={res.url} target="_blank" rel="noopener noreferrer" className="resrow fl gap12">
                      {content}
                    </a>
                  );
                }
                return (
                  <div key={res.id} className="resrow fl gap12">
                    {content}
                  </div>
                );
              })}
            </div>

            {nextTopic && (
              <div className="between nexttopic">
                <span className="f13 muted">{nextTopicCrossesSubject && nextSubject ? `Next subject · ${nextSubject.title}` : 'Next topic'}</span>
                <button
                  type="button"
                  className="fl gap10 med"
                  onClick={() => {
                    if (nextTopicCrossesSubject && nextSubject) {
                      setSelectedSubjectId(nextSubject.id);
                    }
                    setSelectedTopicId(nextTopic.id);
                  }}
                >
                  {nextTopic.title}
                  <ArrowRight size={17} strokeWidth={1.75} className="ico" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Topic Study Guide & Separate Evidence Tracking Modal */}
      {studyGuideOpen && selectedTopic && (
        <div className="so-backdrop" onClick={() => setStudyGuideOpen(false)}>
          <div className="so-dialog wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Topic guide and evidence">
            <div className="between" style={{ marginBottom: 12 }}>
              <h2>{selectedTopic.title}</h2>
              <button type="button" className="sbtn" onClick={() => setStudyGuideOpen(false)} aria-label="Close"><X size={16} /></button>
            </div>
            <div className="fl gap8" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
              <span className="so-badge">Watched: {selectedTopic.watchedCompleted ? 'Yes' : 'Pending'}</span>
              <span className="so-badge">Practical evidence: {selectedTopic.practicalVerified ? 'Verified' : 'Required'}</span>
              <span className="so-badge">Self-check: {selectedTopic.assessmentPassed ? 'Passed' : 'Pending'}</span>
              <span className={`so-badge ${selectedTopic.difficulty === 'BEGINNER' ? 'easy' : selectedTopic.difficulty === 'INTERMEDIATE' ? 'medium' : 'hard'}`}>
                {selectedTopic.difficulty}
              </span>
              {selectedSubject && (
                <Link
                  to={`/interviews?subject=${encodeURIComponent(selectedSubject.title)}&topicId=${encodeURIComponent(selectedTopic.id)}`}
                  className="so-badge topic"
                  style={{ textDecoration: 'none' }}
                >
                  Interview prep →
                </Link>
              )}
            </div>
            {selectedTopic.measurableOutcome && (
              <div className="card" style={{ padding: 14, marginBottom: 12 }}>
                <strong className="f13">Measurable outcome</strong>
                <p className="f13 muted" style={{ marginTop: 4 }}>{selectedTopic.measurableOutcome}</p>
              </div>
            )}
            {selectedTopic.workedExample && (
              <div className="card" style={{ padding: 14, marginBottom: 12 }}>
                <strong className="f13">Worked example</strong>
                <pre className="mono f12" style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{selectedTopic.workedExample}</pre>
              </div>
            )}
            {selectedTopic.practiceExercise && (
              <div className="card" style={{ padding: 14, marginBottom: 12 }}>
                <strong className="f13">Safe practice exercise</strong>
                <p className="f13 muted" style={{ marginTop: 4 }}>{selectedTopic.practiceExercise}</p>
                {selectedTopic.expectedResult && <p className="f12" style={{ marginTop: 6 }}><strong>Expected:</strong> {selectedTopic.expectedResult}</p>}
                {selectedTopic.troubleshootingHint && <p className="f12 muted" style={{ marginTop: 4 }}><strong>Hint:</strong> {selectedTopic.troubleshootingHint}</p>}
              </div>
            )}
            <form onSubmit={handleSubmitEvidence} className="card" style={{ padding: 14 }}>
              <strong className="f13">Record completion evidence</strong>
              <div className="fl gap8" style={{ marginTop: 8 }}>
                <select className="so-select" style={{ width: 150 }} value={evidenceKind} onChange={(e) => setEvidenceKind(e.target.value as typeof evidenceKind)}>
                  <option value="WATCHED">Watched lesson</option>
                  <option value="PRACTICAL">Verified practical</option>
                  <option value="ASSESSMENT">Assessment</option>
                </select>
                <input
                  className="so-input"
                  required
                  placeholder="Describe verification output or summary..."
                  value={evidenceSummary}
                  onChange={(e) => setEvidenceSummary(e.target.value)}
                />
                <button type="submit" className="btn primary sm">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Self-Check Quiz Modal */}
      {quizOpen && selectedTopic && (
        <div className="so-backdrop" onClick={() => setQuizOpen(false)}>
          <div className="so-dialog wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Topic self-check">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>Self-check: {selectedTopic.title}</h2>
              <button type="button" className="sbtn" onClick={() => setQuizOpen(false)} aria-label="Close"><X size={16} /></button>
            </div>
            {(topicQuestions?.questions ?? []).length === 0 ? (
              <p className="muted f13">No questions linked to this topic yet. Add questions in Interview prep.</p>
            ) : (
              <form onSubmit={handleSubmitQuiz}>
                {(topicQuestions?.questions ?? []).map((q, idx) => (
                  <div key={q.id} className="card" style={{ padding: 14, marginBottom: 12 }}>
                    <div className="strong f13" style={{ marginBottom: 8 }}>{idx + 1}. {q.prompt}</div>
                    {q.options.map((opt) => (
                      <label key={opt} className="fl gap8 f13" style={{ padding: '4px 0', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name={q.id}
                          value={opt}
                          checked={quizAnswers[q.id] === opt}
                          onChange={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                        />
                        {opt}
                      </label>
                    ))}
                  </div>
                ))}
                {quizResult && (
                  <div className="so-notice" role="status">
                    {quizResult.passed ? 'Self-check passed! Topic assessment recorded.' : 'Score below 70%. Review explanations and retry.'}
                  </div>
                )}
                <button type="submit" className="btn primary">Submit answers</button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Edit Path / Add Subject / Export / Import Modal */}
      {editPathOpen && (
        <div className="so-backdrop" onClick={() => setEditPathOpen(false)}>
          <div className="so-dialog wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Edit learning path">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>Manage learning path</h2>
              <button type="button" className="sbtn" onClick={() => setEditPathOpen(false)} aria-label="Close"><X size={16} /></button>
            </div>
            <div className="card" style={{ padding: 14, marginBottom: 14 }}>
              <strong className="f13">Add subject to {roadmap.title}</strong>
              <div className="fl gap8" style={{ marginTop: 8 }}>
                <input className="so-input" placeholder="Subject name (e.g., Argo CD)" value={newSubTitle} onChange={(e) => setNewSubTitle(e.target.value)} />
                <select className="so-select" style={{ width: 140 }} value={newSubIcon} onChange={(e) => setNewSubIcon(e.target.value)}>
                  <option value="linux">Linux</option>
                  <option value="Network">Networking</option>
                  <option value="bash">Shell</option>
                  <option value="git">Git</option>
                  <option value="docker">Docker</option>
                  <option value="kubernetes">Kubernetes</option>
                  <option value="terraform">Terraform</option>
                  <option value="jenkins">CI/CD</option>
                  <option value="amazonwebservices">AWS</option>
                </select>
                <button
                  type="button"
                  className="btn primary sm"
                  onClick={async () => {
                    if (!newSubTitle.trim()) return;
                    await apiFetch(`/api/roadmaps/${roadmap.id}/subjects`, { method: 'POST', json: { title: newSubTitle.trim(), icon: newSubIcon } });
                    setNewSubTitle('');
                    refresh();
                  }}
                >
                  Add
                </button>
              </div>
            </div>

            <div className="fl gap10" style={{ marginBottom: 14, flexWrap: 'wrap' }}>
              <a href={`/api/roadmaps/${roadmap.id}/export`} download className="btn sm">
                <Download size={14} /> Export roadmap JSON
              </a>
              <button
                type="button"
                className="btn primary sm"
                disabled={syncBusy}
                onClick={async () => {
                  setSyncBusy(true);
                  setSyncMessage(null);
                  try {
                    const res = await apiFetch<{
                      stats?: { addedSubjects: number; addedTopics: number; addedResources: number; addedQuestions: number };
                    }>('/api/roadmaps/import-starter', { method: 'POST' });
                    if (res.stats) {
                      setSyncMessage(
                        `Synced: +${res.stats.addedSubjects} subjects, +${res.stats.addedTopics} topics, +${res.stats.addedResources} resources (incl. GeeksforGeeks), +${res.stats.addedQuestions} interview questions. Existing progress preserved.`
                      );
                    } else {
                      setSyncMessage('Roadmap synced with full DevOps starter curriculum.');
                    }
                    refresh();
                  } finally {
                    setSyncBusy(false);
                  }
                }}
              >
                {syncBusy ? 'Syncing…' : 'Sync full DevOps roadmap & GeeksforGeeks links'}
              </button>
            </div>
            {syncMessage && (
              <div className="so-notice" role="status" style={{ marginBottom: 14 }}>{syncMessage}</div>
            )}

            <div className="card" style={{ padding: 14 }}>
              <strong className="f13 fl gap6"><Upload size={14} /> Import roadmap JSON</strong>
              <textarea
                className="so-textarea mono f12"
                rows={4}
                style={{ marginTop: 8 }}
                placeholder='{"roadmap":{"title":"Custom Path","subjects":[{"title":"Linux","topics":[{"title":"Systemd"}]}]}}'
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
              />
              <button
                type="button"
                className="btn sm"
                style={{ marginTop: 8 }}
                onClick={async () => {
                  try {
                    const parsed = JSON.parse(importJsonText);
                    await apiFetch('/api/roadmaps/import', { method: 'POST', json: parsed });
                    setImportJsonText('');
                    setEditPathOpen(false);
                    refresh();
                  } catch {
                    // ignore invalid json
                  }
                }}
              >
                Import JSON
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Topic Modal */}
      {addTopicOpen && selectedSubject && (
        <div className="so-backdrop" onClick={() => setAddTopicOpen(false)}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Add topic">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>Add topic to {selectedSubject.title}</h2>
              <button type="button" className="sbtn" onClick={() => setAddTopicOpen(false)} aria-label="Close"><X size={16} /></button>
            </div>
            <form onSubmit={handleAddTopic}>
              <div className="so-field-group">
                <label className="so-label" htmlFor="nt-title">Topic title</label>
                <input id="nt-title" className="so-input" required value={newTopicTitle} onChange={(e) => setNewTopicTitle(e.target.value)} placeholder="e.g., Linux file permissions" />
              </div>
              <div className="so-field-group">
                <label className="so-label" htmlFor="nt-sum">Summary</label>
                <textarea id="nt-sum" className="so-textarea" rows={3} value={newTopicSummary} onChange={(e) => setNewTopicSummary(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="so-field-group">
                  <label className="so-label" htmlFor="nt-mins">Estimated minutes</label>
                  <input id="nt-mins" type="number" min={15} max={480} step={15} className="so-input" value={newTopicMins} onChange={(e) => setNewTopicMins(Number(e.target.value))} />
                </div>
                <div className="so-field-group">
                  <label className="so-label" htmlFor="nt-diff">Difficulty</label>
                  <select id="nt-diff" className="so-select" value={newTopicDifficulty} onChange={(e) => setNewTopicDifficulty(e.target.value as typeof newTopicDifficulty)}>
                    <option value="BEGINNER">Beginner</option>
                    <option value="INTERMEDIATE">Intermediate</option>
                    <option value="ADVANCED">Advanced</option>
                  </select>
                </div>
              </div>
              <div className="so-field-group">
                <label className="so-label" htmlFor="nt-doc">Official docs URL (optional)</label>
                <input id="nt-doc" type="url" className="so-input" value={newTopicDocUrl} onChange={(e) => setNewTopicDocUrl(e.target.value)} placeholder="https://..." />
              </div>
              <div className="so-field-group">
                <label className="so-label" htmlFor="nt-gfg">GeeksforGeeks link (optional)</label>
                <input id="nt-gfg" type="url" className="so-input" value={newTopicGfgUrl} onChange={(e) => setNewTopicGfgUrl(e.target.value)} placeholder="https://www.geeksforgeeks.org/..." />
              </div>
              <div className="between">
                <button type="button" className="btn" onClick={() => setAddTopicOpen(false)}>Cancel</button>
                <button type="submit" className="btn primary">Create topic</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Resource Modal */}
      {addResourceOpen && selectedTopic && (
        <div className="so-backdrop" onClick={() => setAddResourceOpen(false)}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Add resource">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>Add resource to {selectedTopic.title}</h2>
              <button type="button" className="sbtn" onClick={() => setAddResourceOpen(false)} aria-label="Close"><X size={16} /></button>
            </div>
            <form onSubmit={handleAddResource}>
              <div className="so-field-group">
                <label className="so-label" htmlFor="ar-title">Title</label>
                <input id="ar-title" className="so-input" required value={resTitle} onChange={(e) => setResTitle(e.target.value)} placeholder="GNU Coreutils manual" />
              </div>
              <div className="so-field-group">
                <label className="so-label" htmlFor="ar-sub">Source / subtitle</label>
                <input id="ar-sub" className="so-input" value={resSub} onChange={(e) => setResSub(e.target.value)} placeholder="Official docs" />
              </div>
              <div className="so-field-group">
                <label className="so-label" htmlFor="ar-url">URL (https://)</label>
                <input id="ar-url" className="so-input" type="url" value={resUrl} onChange={(e) => setResUrl(e.target.value)} placeholder="https://..." />
              </div>
              <div className="so-field-group">
                <label className="so-label" htmlFor="ar-kind">Type</label>
                <select id="ar-kind" className="so-select" value={resKind} onChange={(e) => setResKind(e.target.value)}>
                  <option value="DOC">Documentation</option>
                  <option value="VIDEO">Video</option>
                  <option value="ARTICLE">Article</option>
                  <option value="BOOKMARK">Bookmark</option>
                </select>
              </div>
              <div className="between">
                <button type="button" className="btn" onClick={() => setAddResourceOpen(false)}>Cancel</button>
                <button type="submit" className="btn primary">Save resource</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
