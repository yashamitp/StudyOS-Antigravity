import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CirclePlay,
  Clock,
  Ellipsis,
  Flame,
  GitBranch,
  Layers,
  Network,
  NotebookPen,
  Play,
  Plus,
  SquareTerminal,
  Sunrise,
  Terminal,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

interface DashboardData {
  greeting: string;
  localDateKey: string;
  formattedDate: string;
  shift: { kind: string; label: string };
  todayPlannedMinutes: number;
  upNext: {
    eyebrow: string;
    title: string;
    subtitle: string;
    minutes: number;
    kind: string;
    taskId: string | null;
    occurrenceId: string | null;
    topicId: string | null;
    labId: string | null;
    environment: string | null;
    isRunning: boolean;
    activeSessionId: string | null;
  } | null;
  weeklyGoal: {
    loggedMinutes: number;
    goalMinutes: number;
    days: Array<{ label: string; dateKey: string; loggedMinutes: number; plannedMinutes: number; isToday: boolean }>;
  };
  todayPlan: {
    doneCount: number;
    totalCount: number;
    items: Array<{
      id: string;
      taskId: string | null;
      timeLabel: string;
      startMinute: number;
      title: string;
      kind: string;
      minutes: number;
      completed: boolean;
      isNext: boolean;
    }>;
  };
  dueDecks: Array<{
    id: string;
    title: string;
    subjectName: string;
    icon: string;
    colorTone: string;
    dueCount: number;
  }>;
  heatmap: {
    streakDays: number;
    longestStreak: number;
    startDate: string;
    endDate: string;
    cells: Array<{ dateKey: string; minutes: number; level: 0 | 1 | 2 | 3 | 4 }>;
  };
  quickSummary: {
    overdueTasksCount: number;
    unfinishedLabsCount: number;
    upcomingExams: Array<{ id: string; dateKey: string; title: string }>;
    weeklyReport: {
      weekStart: string;
      weekEnd: string;
      targetMinutes: number;
      achievedMinutes: number;
      remainingMinutes: number;
      carryoverTasks: number;
      overdueReviews: number;
      labsCompleted: number;
      recommendation: string;
    };
  };
}

interface PlanPreviewResponse {
  planVersion: number;
  shiftKind: string;
  preview: {
    date: string;
    budgetMinutes: number;
    plannedMinutes: number;
    proposed: Array<{
      taskId: string;
      title: string;
      kind: string;
      startMinute: number;
      durationMinutes: number;
      reason: string;
    }>;
    breaks: Array<{ startMinute: number; durationMinutes: number; label: string }>;
    unscheduled: Array<{ taskId: string; title: string; remainingMinutes: number; reason: string }>;
  };
}

function formatHM(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function formatMinuteOfDay(min: number): string {
  const h24 = Math.floor(min / 60) % 24;
  const m = min % 60;
  const ap = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ap}`;
}

function KindTag({ kind }: { kind: string }) {
  const k = kind.toUpperCase();
  if (k === 'REVIEW') {
    return (
      <span className="tag fl gap6" style={{ color: 'var(--blue)' }}>
        <Layers size={15} strokeWidth={1.75} className="ico" />
        Review
      </span>
    );
  }
  if (k === 'LESSON') {
    return (
      <span className="tag fl gap6" style={{ color: 'var(--gold)' }}>
        <CirclePlay size={15} strokeWidth={1.75} className="ico" />
        Lesson
      </span>
    );
  }
  if (k === 'NOTES') {
    return (
      <span className="tag fl gap6" style={{ color: 'var(--g)' }}>
        <NotebookPen size={15} strokeWidth={1.75} className="ico" />
        Notes
      </span>
    );
  }
  return (
    <span className="tag fl gap6" style={{ color: 'var(--accent)' }}>
      <SquareTerminal size={15} strokeWidth={1.75} className="ico" />
      Lab
    </span>
  );
}

function DeckIcon({ icon }: { icon: string }) {
  if (icon === 'network') return <Network size={19} strokeWidth={1.75} className="ico" />;
  if (icon === 'git-branch') return <GitBranch size={19} strokeWidth={1.75} className="ico" />;
  return <Terminal size={19} strokeWidth={1.75} className="ico" />;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function computeMonthLabels(cells: Array<{ dateKey: string }>) {
  // 53 columns, column stride 19.64px across the 1018px cells container; label at first column whose Thursday (ISO week) falls in that month
  const labels: Array<{ label: string; leftPx: number }> = [];
  const seen = new Set<string>();
  const lastYear = cells.length > 0 ? cells[cells.length - 1]!.dateKey.slice(0, 4) : '2026';

  for (let i = 0; i < cells.length; i += 7) {
    const col = Math.floor(i / 7);
    const thu = cells[Math.min(i + 3, cells.length - 1)]!;
    const y = thu.dateKey.slice(0, 4);
    const mIdx = Number(thu.dateKey.slice(5, 7)) - 1;
    const key = `${y}-${mIdx}`;
    if (y === lastYear && !seen.has(key)) {
      seen.add(key);
      labels.push({ label: MONTH_NAMES[mIdx] || '', leftPx: col * 19.64 });
    }
  }
  return labels;
}

export function DashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [plannerOpen, setPlannerOpen] = useState(false);
  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [inspectDate, setInspectDate] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Planner form state
  const [budgetMinutes, setBudgetMinutes] = useState(90);
  const [lowEnergy, setLowEnergy] = useState(false);
  const [previewData, setPreviewData] = useState<PlanPreviewResponse | null>(null);
  const [plannerMsg, setPlannerMsg] = useState('');

  // Add task form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskKind, setTaskKind] = useState<'LAB' | 'LESSON' | 'REVIEW' | 'NOTES'>('LAB');
  const [taskMins, setTaskMins] = useState(45);
  const [taskStartTime, setTaskStartTime] = useState('20:00');
  const [taskEnv, setTaskEnv] = useState('Ubuntu VM');

  const { data, isLoading, error, refetch } = useQuery<DashboardData>({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<DashboardData>('/api/dashboard'),
  });

  const { data: dayDetail } = useQuery<{
    dateKey: string;
    totalMinutes: number;
    subjects: string[];
    labsCount: number;
    events: Array<{ id: string; kind: string; minutes: number; subjectName: string | null; summary: string | null }>;
  }>({
    queryKey: ['dashboard-day', inspectDate],
    queryFn: () => apiFetch(`/api/dashboard/day/${inspectDate}`),
    enabled: Boolean(inspectDate),
  });

  const toggleOccMutation = useMutation({
    mutationFn: async (item: { id: string; taskId: string | null; completed: boolean }) => {
      await apiFetch(`/api/occurrences/${item.id}`, {
        method: 'PATCH',
        json: { completed: !item.completed },
      });
      if (item.taskId) {
        await apiFetch(`/api/tasks/${item.taskId}`, {
          method: 'PATCH',
          json: { status: !item.completed ? 'DONE' : 'TODO' },
        }).catch(() => undefined);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['me'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
    },
  });

  const startFocusMutation = useMutation({
    mutationFn: async (payload: {
      title?: string;
      kind?: string;
      plannedMinutes?: number;
      taskId?: string | null;
      occurrenceId?: string | null;
      topicId?: string | null;
      labId?: string | null;
      environment?: string | null;
    }) => {
      return apiFetch('/api/focus/start', {
        method: 'POST',
        json: {
          title: payload.title,
          kind: payload.kind || 'LAB',
          plannedMinutes: payload.plannedMinutes || 45,
          taskId: payload.taskId || undefined,
          occurrenceId: payload.occurrenceId || undefined,
          topicId: payload.topicId || undefined,
          labId: payload.labId || undefined,
          environment: payload.environment || undefined,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['focus-active'] });
      navigate('/focus');
    },
  });

  async function handlePreviewPlan(mins = budgetMinutes, lowE = lowEnergy) {
    if (!data) return;
    setPlannerMsg('');
    try {
      const res = await apiFetch<PlanPreviewResponse>('/api/plans/preview', {
        method: 'POST',
        json: {
          date: data.localDateKey,
          budgetMinutes: mins,
          lowEnergy: lowE,
          respectExisting: true,
        },
      });
      setPreviewData(res);
    } catch (err) {
      setPlannerMsg((err as Error).message);
    }
  }

  async function handleApplyPlan() {
    if (!previewData || !data) return;
    setPlannerMsg('');
    try {
      await apiFetch('/api/plans/apply', {
        method: 'POST',
        json: {
          date: data.localDateKey,
          planVersion: previewData.planVersion,
          idempotencyKey: `dash-plan-${data.localDateKey}-${previewData.planVersion}-${previewData.preview.plannedMinutes}`,
          items: previewData.preview.proposed.map((s) => ({
            taskId: s.taskId,
            title: s.title,
            kind: s.kind,
            startMinute: s.startMinute,
            durationMinutes: s.durationMinutes,
            pinned: false,
          })),
        },
      });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      setPlannerOpen(false);
    } catch (err) {
      setPlannerMsg((err as Error).message);
    }
  }

  async function handleCreateTask(e: FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim() || !data) return;
    const [hh, mm] = taskStartTime.split(':').map(Number);
    const startMin = (hh ?? 20) * 60 + (mm ?? 0);
    await apiFetch('/api/tasks', {
      method: 'POST',
      json: {
        title: taskTitle.trim(),
        kind: taskKind,
        estimatedMinutes: taskMins,
        dueDate: data.localDateKey,
        scheduledDate: data.localDateKey,
        scheduledStartMin: startMin,
        environment: taskKind === 'LAB' ? taskEnv : undefined,
      },
    });
    setTaskTitle('');
    setAddTaskOpen(false);
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['me'] });
    queryClient.invalidateQueries({ queryKey: ['calendar'] });
  }

  if (isLoading) {
    return (
      <div style={{ padding: '40px 0' }} className="muted">
        Loading workspace dashboard…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card" style={{ padding: 28 }}>
        <h2>Could not load dashboard</h2>
        <p className="muted" style={{ margin: '8px 0 16px' }}>
          {(error as Error)?.message || 'The server returned an unexpected error.'}
        </p>
        <button type="button" className="btn primary" onClick={() => refetch()}>
          Retry
        </button>
      </div>
    );
  }

  const maxWeekBar = Math.max(120, ...data.weeklyGoal.days.map((d) => d.loggedMinutes));
  const goalHoursLabel = `${Math.round(data.weeklyGoal.goalMinutes / 60)}h`;
  const monthLabels = computeMonthLabels(data.heatmap.cells);

  const eyebrowParts = (data.upNext?.eyebrow || 'UP NEXT / STUDY').split('/').map((s) => s.trim());

  return (
    <>
      <div className="title between">
        <div>
          <h1>{data.greeting}</h1>
          <div className="under">
            <span className="fl gap6">
              <CalendarDays size={15} strokeWidth={1.75} className="ico" />
              {data.formattedDate}
            </span>
            <span className="dot-sep" />
            <span className="fl gap6">
              <Sunrise size={16} strokeWidth={1.75} className="ico" />
              {data.shift.label}
            </span>
          </div>
        </div>
        <div className="fl gap10">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setBudgetMinutes(data.todayPlannedMinutes || 90);
              setPlannerOpen(true);
              void handlePreviewPlan(data.todayPlannedMinutes || 90, false);
            }}
          >
            <Clock size={16} strokeWidth={2} className="ico" />
            {data.todayPlannedMinutes} min planned
            <ChevronDown size={15} strokeWidth={1.9} className="ico" />
          </button>
          <button type="button" className="btn primary" onClick={() => setAddTaskOpen(true)}>
            <Plus size={16} strokeWidth={2} className="ico" />
            Add task
          </button>
        </div>
      </div>

      <div className="dashgrid">
        {/* Hero / Up Next */}
        <div className="hero">
          {data.upNext ? (
            <>
              <div className="eyebrow fl gap8">
                <SquareTerminal size={17} strokeWidth={1.9} className="ico" />
                {' '}{eyebrowParts[0] || 'Up next'} &nbsp;/&nbsp; {eyebrowParts[1] || 'Study'}
              </div>
              <div className="display">{data.upNext.title}</div>
              <div className="f15 herosub">{data.upNext.subtitle}</div>
              <div className="fl gap16">
                <button
                  type="button"
                  className="btn solid lg"
                  disabled={startFocusMutation.isPending}
                  onClick={() =>
                    data.upNext?.isRunning
                      ? navigate('/focus')
                      : startFocusMutation.mutate(data.upNext!)
                  }
                >
                  <Play size={16} strokeWidth={2} className="ico" />
                  {data.upNext.isRunning ? 'Resume focus' : 'Start focus'}
                </button>
                <span className="fl gap6 f13 med">
                  <Clock size={15} strokeWidth={1.75} className="ico" /> {data.upNext.minutes} min
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="eyebrow fl gap8">
                <SquareTerminal size={17} strokeWidth={1.9} className="ico" /> Ready to study
              </div>
              <div className="display">Plan your next session</div>
              <div className="f15 herosub">
                {data.todayPlan.totalCount > 0 && data.todayPlan.doneCount === data.todayPlan.totalCount
                  ? 'All planned tasks for today are complete. Add a bonus lab or review cards.'
                  : 'Schedule a realistic block around your shift or pick a topic from your roadmap.'}
              </div>
              <div className="fl gap16">
                <button type="button" className="btn solid lg" onClick={() => setAddTaskOpen(true)}>
                  <Plus size={16} strokeWidth={2} className="ico" />
                  Add study session
                </button>
                <Link to="/roadmap" className="fl gap6 f13 med">
                  Open roadmap <ArrowUpRight size={15} />
                </Link>
              </div>
            </>
          )}
        </div>

        {/* Weekly Goal */}
        <div className="card weekly">
          <div className="between">
            <h2>Weekly goal</h2>
            <button type="button" className="endlink" onClick={() => setReportOpen(true)}>
              This week <ChevronDown size={14} strokeWidth={1.75} className="ico" />
            </button>
          </div>
          <div className="fl gap8 tot">
            <div className="bigfig">{formatHM(data.weeklyGoal.loggedMinutes)}</div>
            <span className="muted">/ {goalHoursLabel}</span>
          </div>
          <div className="fl weekchart">
            {data.weeklyGoal.days.map((d) => {
              const pct = maxWeekBar > 0 ? Math.min(100, (d.loggedMinutes / maxWeekBar) * 100) : 0;
              return (
                <button
                  key={d.dateKey}
                  type="button"
                  className={`wbar${d.isToday ? ' now' : ''}`}
                  title={`${d.label} (${d.dateKey}): ${d.loggedMinutes} min logged`}
                  onClick={() => setInspectDate(d.dateKey)}
                >
                  <div className="colweek">
                    <div style={{ height: `${pct}%` }} />
                  </div>
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Today's Plan */}
        <div className="card todo">
          <div className="between planhead">
            <div className="fl gap12">
              <h2>Today’s plan</h2>
              <span className="f13 muted">
                {data.todayPlan.doneCount} of {data.todayPlan.totalCount} done
              </span>
            </div>
            <Link to="/calendar" className="endlink">
              Open calendar <ArrowUpRight size={15} strokeWidth={1.75} className="ico" />
            </Link>
          </div>

          {data.todayPlan.items.length === 0 ? (
            <div style={{ padding: '28px 0', textAlign: 'center' }} className="muted f13">
              Nothing scheduled for today yet.{' '}
              <button
                type="button"
                className="ac med"
                onClick={() => {
                  setPlannerOpen(true);
                  void handlePreviewPlan(90, false);
                }}
              >
                Build a daily plan
              </button>
            </div>
          ) : (
            data.todayPlan.items.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className={`todoitem fl gap14${item.isNext ? ' sel' : ''}`}
                style={{ position: 'relative' }}
              >
                <button
                  type="button"
                  className={`check${item.completed ? ' done' : ''}`}
                  aria-label={`Mark ${item.title} as ${item.completed ? 'incomplete' : 'complete'}`}
                  onClick={() => toggleOccMutation.mutate(item)}
                >
                  {item.completed && <Check size={13} strokeWidth={3} className="ico" />}
                </button>
                <span className="time num">{item.timeLabel}</span>
                <span className={`grow${item.completed ? ' strike' : ''}`}>{item.title}</span>
                <KindTag kind={item.kind} />
                <span className="f13 muted tr num" style={{ width: 52 }}>
                  {item.minutes} min
                </span>
                <button
                  type="button"
                  aria-label={`Actions for ${item.title}`}
                  onClick={() => setOpenMenuId((cur) => (cur === item.id ? null : item.id))}
                  style={{ marginLeft: 8, color: 'var(--sub)' }}
                >
                  <Ellipsis size={17} strokeWidth={2} className="ico" />
                </button>

                {openMenuId === item.id && (
                  <div className="so-popover" style={{ width: 190, top: 44 }}>
                    <button
                      type="button"
                      className="so-menu-item"
                      onClick={() => {
                        setOpenMenuId(null);
                        startFocusMutation.mutate({
                          title: item.title,
                          kind: item.kind,
                          plannedMinutes: item.minutes,
                          taskId: item.taskId,
                          occurrenceId: item.id,
                        });
                      }}
                    >
                      <Play size={14} /> Start focus
                    </button>
                    <button
                      type="button"
                      className="so-menu-item"
                      onClick={() => {
                        setOpenMenuId(null);
                        toggleOccMutation.mutate(item);
                      }}
                    >
                      <Check size={14} /> {item.completed ? 'Mark incomplete' : 'Mark done'}
                    </button>
                    <button
                      type="button"
                      className="so-menu-item"
                      onClick={() => {
                        setOpenMenuId(null);
                        navigate('/calendar');
                      }}
                    >
                      <CalendarDays size={14} /> Reschedule
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Due for Review */}
        <div className="card review">
          <div className="between">
            <h2>Due for review</h2>
            <Link to="/review" className="endlink">
              Review all <ArrowUpRight size={15} strokeWidth={1.75} className="ico" />
            </Link>
          </div>
          {data.dueDecks.length === 0 ? (
            <div style={{ padding: '28px 0', textAlign: 'center' }} className="muted f13">
              No cards due right now.{' '}
              <Link to="/review" className="ac med">
                Create a deck
              </Link>
            </div>
          ) : (
            data.dueDecks.slice(0, 3).map((deck) => (
              <Link key={deck.id} to={`/review?deck=${deck.id}`} className="fl reviewitem gap12">
                <div className={`revic center ${deck.colorTone || 'blue'}`}>
                  <DeckIcon icon={deck.icon} />
                </div>
                <div className="grow">
                  <strong>{deck.title}</strong>
                  <div className="f12 muted" style={{ marginTop: 3 }}>
                    {deck.subjectName}
                  </div>
                </div>
                <div className="f13 muted">{deck.dueCount} cards</div>
                <ChevronRight size={15} strokeWidth={1.8} className="ico" style={{ color: 'var(--dim)' }} />
              </Link>
            ))
          )}
        </div>

        {/* Study Activity Heatmap */}
        <div className="card activity">
          <div className="between">
            <div className="fl gap14">
              <h2>Study activity</h2>
              <span className="endlink" style={{ color: 'var(--accent)' }}>
                <Flame size={16} strokeWidth={2} className="ico" />
                {data.heatmap.streakDays}-day streak
              </span>
            </div>
            <div className="fl gap6 f12 muted">
              Less <div className="box c0" />
              <div className="box c1" />
              <div className="box c2" />
              <div className="box c3" />
              <div className="box c4" /> More
            </div>
          </div>

          <div className="heatmap-scroll">
            <div className="monthlabels">
              {monthLabels.map((m) => (
                <div key={m.label} style={{ left: `${m.leftPx}px` }}>
                  {m.label}
                </div>
              ))}
            </div>
            <div className="fl">
              <div className="dow">
                <span>Mon</span>
                <span>Wed</span>
                <span>Fri</span>
                <span>Sun</span>
              </div>
              <div className="cells">
                {data.heatmap.cells.map((cell) => (
                  <button
                    key={cell.dateKey}
                    type="button"
                    className={`box c${cell.level}`}
                    title={`${cell.dateKey}: ${cell.minutes} min`}
                    aria-label={`${cell.dateKey}: ${cell.minutes} minutes studied`}
                    onClick={() => setInspectDate(cell.dateKey)}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Time Budget & Daily Planner Dialog */}
      {plannerOpen && (
        <div className="so-backdrop" onClick={() => setPlannerOpen(false)}>
          <div className="so-dialog wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Daily time-budget planner">
            <div className="between" style={{ marginBottom: 16 }}>
              <div>
                <h2>Plan today’s session</h2>
                <div className="f12 muted" style={{ marginTop: 4 }}>
                  Deterministic shift-aware planner — no AI required. Preview before applying.
                </div>
              </div>
              <button type="button" className="sbtn" onClick={() => setPlannerOpen(false)} aria-label="Close planner">
                <X size={16} />
              </button>
            </div>

            {/* Quick status strip inside planner */}
            <div className="fl gap10" style={{ flexWrap: 'wrap', marginBottom: 16 }}>
              <Link to="/tasks?view=overdue" className="so-badge" onClick={() => setPlannerOpen(false)}>
                Overdue tasks: {data.quickSummary.overdueTasksCount}
              </Link>
              <Link to="/labs" className="so-badge" onClick={() => setPlannerOpen(false)}>
                Unfinished labs: {data.quickSummary.unfinishedLabsCount}
              </Link>
              <button type="button" className="so-badge" onClick={() => { setPlannerOpen(false); setReportOpen(true); }}>
                Weekly report ({formatHM(data.weeklyGoal.loggedMinutes)} / {goalHoursLabel})
              </button>
            </div>

            <div className="fl gap8" style={{ flexWrap: 'wrap', marginBottom: 14 }}>
              {[15, 30, 60, 90].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`btn sm${budgetMinutes === m && !lowEnergy ? ' primary' : ''}`}
                  onClick={() => {
                    setBudgetMinutes(m);
                    setLowEnergy(false);
                    void handlePreviewPlan(m, false);
                  }}
                >
                  {m} min
                </button>
              ))}
              <button
                type="button"
                className={`btn sm${lowEnergy ? ' primary' : ''}`}
                onClick={() => {
                  setBudgetMinutes(45);
                  setLowEnergy(true);
                  void handlePreviewPlan(45, true);
                }}
              >
                45 min low-energy
              </button>
              <div className="fl gap6" style={{ marginLeft: 'auto' }}>
                <input
                  type="number"
                  min={15}
                  max={480}
                  step={15}
                  className="so-input"
                  style={{ width: 84, padding: '5px 8px' }}
                  value={budgetMinutes}
                  onChange={(e) => setBudgetMinutes(Number(e.target.value))}
                  aria-label="Custom minutes"
                />
                <button type="button" className="btn sm" onClick={() => void handlePreviewPlan(budgetMinutes, lowEnergy)}>
                  Preview
                </button>
              </div>
            </div>

            {plannerMsg && <div className="so-notice">{plannerMsg}</div>}

            {previewData && (
              <div style={{ marginTop: 12 }}>
                <div className="f13 med" style={{ marginBottom: 8 }}>
                  Proposed schedule ({previewData.preview.plannedMinutes} min across {previewData.preview.proposed.length} blocks):
                </div>
                {previewData.preview.proposed.length === 0 ? (
                  <p className="f13 muted">No flexible open tasks fit in this window. Add tasks or expand your time window.</p>
                ) : (
                  <div className="card" style={{ padding: 12, marginBottom: 12 }}>
                    {previewData.preview.proposed.map((s) => (
                      <div key={`${s.taskId}-${s.startMinute}`} className="between" style={{ padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
                        <div>
                          <div className="f13 strong">{s.title}</div>
                          <div className="f12 muted">{s.reason}</div>
                        </div>
                        <div className="tr">
                          <div className="f12 num">{formatMinuteOfDay(s.startMinute)}</div>
                          <div className="f12 muted num">{s.durationMinutes} min · {s.kind}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {previewData.preview.unscheduled.length > 0 && (
                  <div style={{ marginBottom: 14 }}>
                    <div className="f12 muted med" style={{ marginBottom: 6 }}>Left pending (with reason):</div>
                    {previewData.preview.unscheduled.map((u) => (
                      <div key={u.taskId} className="f12 muted" style={{ padding: '3px 0' }}>
                        • <strong>{u.title}</strong> ({u.remainingMinutes}m): {u.reason}
                      </div>
                    ))}
                  </div>
                )}

                <div className="between">
                  <button
                    type="button"
                    className="btn sm"
                    onClick={async () => {
                      await apiFetch('/api/plans/undo', { method: 'POST', json: { dateKey: data.localDateKey } }).catch(() => undefined);
                      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
                      queryClient.invalidateQueries({ queryKey: ['calendar'] });
                      setPlannerOpen(false);
                    }}
                  >
                    Undo last plan
                  </button>
                  <button
                    type="button"
                    className="btn primary"
                    disabled={previewData.preview.proposed.length === 0}
                    onClick={handleApplyPlan}
                  >
                    Apply plan to today
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Task Dialog */}
      {addTaskOpen && (
        <div className="so-backdrop" onClick={() => setAddTaskOpen(false)}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Add task">
            <div className="between" style={{ marginBottom: 16 }}>
              <h2>Add study task</h2>
              <button type="button" className="sbtn" onClick={() => setAddTaskOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateTask}>
              <div className="so-field-group">
                <label className="so-label" htmlFor="dt-title">Task title</label>
                <input
                  id="dt-title"
                  className="so-input"
                  required
                  autoFocus
                  placeholder="e.g., Linux file permissions lab"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <div className="so-field-group">
                  <label className="so-label" htmlFor="dt-kind">Activity</label>
                  <select id="dt-kind" className="so-select" value={taskKind} onChange={(e) => setTaskKind(e.target.value as typeof taskKind)}>
                    <option value="LAB">Lab</option>
                    <option value="LESSON">Lesson</option>
                    <option value="REVIEW">Review</option>
                    <option value="NOTES">Notes</option>
                  </select>
                </div>
                <div className="so-field-group">
                  <label className="so-label" htmlFor="dt-min">Minutes</label>
                  <input
                    id="dt-min"
                    type="number"
                    min={5}
                    max={240}
                    step={5}
                    className="so-input"
                    value={taskMins}
                    onChange={(e) => setTaskMins(Number(e.target.value))}
                  />
                </div>
                <div className="so-field-group">
                  <label className="so-label" htmlFor="dt-start">Start time</label>
                  <input
                    id="dt-start"
                    type="time"
                    className="so-input"
                    value={taskStartTime}
                    onChange={(e) => setTaskStartTime(e.target.value)}
                  />
                </div>
              </div>
              {taskKind === 'LAB' && (
                <div className="so-field-group">
                  <label className="so-label" htmlFor="dt-env">Environment</label>
                  <input
                    id="dt-env"
                    className="so-input"
                    value={taskEnv}
                    onChange={(e) => setTaskEnv(e.target.value)}
                    placeholder="Ubuntu VM"
                  />
                </div>
              )}
              <div className="between" style={{ marginTop: 18 }}>
                <button type="button" className="btn" onClick={() => setAddTaskOpen(false)}>Cancel</button>
                <button type="submit" className="btn primary">Create & schedule today</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Day Activity Inspector */}
      {inspectDate && (
        <div className="so-backdrop" onClick={() => setInspectDate(null)}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Activity for ${inspectDate}`}>
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>Activity on {inspectDate}</h2>
              <button type="button" className="sbtn" onClick={() => setInspectDate(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            {dayDetail ? (
              <div>
                <div className="fl gap12" style={{ marginBottom: 14 }}>
                  <span className="so-badge">Total: {formatHM(dayDetail.totalMinutes)}</span>
                  <span className="so-badge">Labs: {dayDetail.labsCount}</span>
                  {dayDetail.subjects.length > 0 && <span className="so-badge">{dayDetail.subjects.join(', ')}</span>}
                </div>
                {dayDetail.events.length === 0 ? (
                  <p className="f13 muted">No recorded study activity on this day.</p>
                ) : (
                  dayDetail.events.map((ev) => (
                    <div key={ev.id} className="between" style={{ padding: '8px 0', borderTop: '1px solid var(--line)' }}>
                      <div>
                        <div className="f13 med">{ev.summary || ev.kind}</div>
                        <div className="f12 muted">{ev.subjectName || 'General'} · {ev.kind}</div>
                      </div>
                      <span className="f13 num">{ev.minutes} min</span>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <p className="f13 muted">Loading day records…</p>
            )}
          </div>
        </div>
      )}

      {/* Weekly Report Summary Modal */}
      {reportOpen && (
        <div className="so-backdrop" onClick={() => setReportOpen(false)}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Weekly study report">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>Weekly report</h2>
              <button type="button" className="sbtn" onClick={() => setReportOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="f13 muted" style={{ marginBottom: 12 }}>
              {data.quickSummary.weeklyReport.weekStart} to {data.quickSummary.weeklyReport.weekEnd}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
              <div className="card" style={{ padding: 12 }}>
                <div className="f12 muted">Achieved</div>
                <div className="f16 strong">{formatHM(data.quickSummary.weeklyReport.achievedMinutes)}</div>
              </div>
              <div className="card" style={{ padding: 12 }}>
                <div className="f12 muted">Remaining</div>
                <div className="f16 strong">{formatHM(data.quickSummary.weeklyReport.remainingMinutes)}</div>
              </div>
              <div className="card" style={{ padding: 12 }}>
                <div className="f12 muted">Carryover tasks</div>
                <div className="f16 strong">{data.quickSummary.weeklyReport.carryoverTasks}</div>
              </div>
              <div className="card" style={{ padding: 12 }}>
                <div className="f12 muted">Labs completed</div>
                <div className="f16 strong">{data.quickSummary.weeklyReport.labsCompleted}</div>
              </div>
            </div>
            <div className="so-notice">{data.quickSummary.weeklyReport.recommendation}</div>
            <div className="between">
              <a href="/api/analytics/export.csv" className="btn sm">Export CSV</a>
              <Link to="/analytics" className="btn primary sm" onClick={() => setReportOpen(false)}>
                Open full analytics
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
