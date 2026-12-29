import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Copy,
  Layers,
  ListFilter,
  Moon,
  Play,
  Plus,
  SquareTerminal,
  Sun,
  Sunrise,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { addDaysToDateKey, getMondayDateKey } from '@studyos/shared';
import { apiFetch } from '../lib/api';

interface Occurrence {
  id: string;
  taskId: string | null;
  subjectId: string | null;
  topicId: string | null;
  title: string;
  shortLabel: string | null;
  kind: string;
  dateKey: string;
  startMinute: number;
  durationMinutes: number;
  actualMinutes: number;
  pinned: boolean;
  isFixedCommitment: boolean;
  status: string;
}

interface DatedShift {
  id: string;
  dateKey: string;
  kind: 'MORNING' | 'EVENING' | 'NIGHT' | 'DAY_OFF';
  label: string | null;
  studyStartMin: number | null;
  studyEndMin: number | null;
}

interface CalendarResponse {
  startDate: string;
  endDate: string;
  todayKey: string;
  currentMinuteOfDay: number;
  timeZone: string;
  timeZoneAbbrev: string;
  isoWeek: number;
  totalPlannedMinutes: number;
  planVersion: number;
  occurrences: Occurrence[];
  datedShifts: DatedShift[];
  exceptions: Array<{ id: string; dateKey: string; kind: string; title: string; startMinute: number | null; endMinute: number | null }>;
}

const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function formatDateRangeHeader(startKey: string, endKey: string): string {
  const [sy, sm, sd] = startKey.split('-').map(Number);
  const [ey, em, ed] = endKey.split('-').map(Number);
  if (sy === ey && sm === em) {
    return `${sd} – ${ed} ${MONTHS_LONG[(em ?? 1) - 1]} ${ey}`;
  }
  return `${sd} ${MONTHS_LONG[(sm ?? 1) - 1]?.slice(0, 3)} – ${ed} ${MONTHS_LONG[(em ?? 1) - 1]?.slice(0, 3)} ${ey}`;
}

function formatTotalHours(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (m === 0) return `${h}h`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function formatDaySum(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function formatEventTimeRange(startMin: number, durMin: number): string {
  const fmt = (m: number) => {
    const h = Math.floor(m / 60) % 24;
    const mm = m % 60;
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(mm).padStart(2, '0')}`;
  };
  return `${fmt(startMin)} – ${fmt(startMin + durMin)}`;
}

function formatNowLabel(minuteOfDay: number): string {
  const h = Math.floor(minuteOfDay / 60) % 24;
  const m = minuteOfDay % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')}`;
}

function formatHourLabel(hour24: number): string {
  const h = hour24 % 24;
  const ap = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${ap}`;
}

function eventToneClass(kind: string): string {
  const k = kind.toUpperCase();
  if (k === 'REVIEW') return 'tblue';
  if (k === 'LESSON') return 'tgold';
  if (k === 'NOTES') return 'tg';
  return 'taccent';
}

export function CalendarPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month' | 'agenda'>('week');
  const [anchorDate, setAnchorDate] = useState<string | null>(null);
  const [startHour, setStartHour] = useState(17); // Reference view starts at 5 PM (17:00..22:00)
  const [kindFilter, setKindFilter] = useState<string>('');
  const [filterOpen, setFilterOpen] = useState(false);

  // Event modal state
  const [editingOcc, setEditingOcc] = useState<Occurrence | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formKind, setFormKind] = useState<'LAB' | 'LESSON' | 'REVIEW' | 'NOTES'>('LAB');
  const [formDate, setFormDate] = useState('');
  const [formStart, setFormStart] = useState('20:00');
  const [formDur, setFormDur] = useState(45);
  const [formPinned, setFormPinned] = useState(false);
  const [missedProposal, setMissedProposal] = useState<{ dateKey: string; startMinute: number; durationMinutes: number; title: string; kind: string } | null>(null);

  // Shift change modal state
  const [shiftModalDate, setShiftModalDate] = useState<string | null>(null);
  const [newShiftKind, setNewShiftKind] = useState<'MORNING' | 'EVENING' | 'NIGHT' | 'DAY_OFF'>('NIGHT');
  const [shiftPreview, setShiftPreview] = useState<{
    impact: {
      moved: Array<{ occurrenceId: string; title: string; oldStartMinute: number; newStartMinute: number | null; reason: string }>;
      kept: Array<{ occurrenceId: string; title: string; reason: string }>;
      conflicts: Array<{ occurrenceId: string; title: string; reason: string }>;
    };
  } | null>(null);

  const queryParams = new URLSearchParams();
  if (anchorDate) {
    const mon = getMondayDateKey(anchorDate);
    queryParams.set('startDate', viewMode === 'month' ? `${anchorDate.slice(0, 7)}-01` : mon);
    queryParams.set('endDate', viewMode === 'month' ? addDaysToDateKey(`${anchorDate.slice(0, 7)}-01`, 34) : addDaysToDateKey(mon, 6));
  }
  if (kindFilter) queryParams.set('kind', kindFilter);

  const { data, isLoading } = useQuery<CalendarResponse>({
    queryKey: ['calendar', anchorDate, viewMode, kindFilter],
    queryFn: () => apiFetch<CalendarResponse>(`/api/calendar?${queryParams.toString()}`),
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['calendar'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const deleteOccMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/occurrences/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setEditingOcc(null);
      refreshAll();
    },
  });

  const moveOccMutation = useMutation({
    mutationFn: ({ id, startMinute, date, durationMinutes }: { id: string; startMinute?: number; date?: string; durationMinutes?: number }) =>
      apiFetch(`/api/occurrences/${id}`, { method: 'PATCH', json: { startMinute, date, durationMinutes } }),
    onSuccess: refreshAll,
  });

  async function handleSaveOccurrence(e: FormEvent) {
    e.preventDefault();
    const [hh, mm] = formStart.split(':').map(Number);
    const startMinute = (hh ?? 20) * 60 + (mm ?? 0);
    if (editingOcc) {
      await apiFetch(`/api/occurrences/${editingOcc.id}`, {
        method: 'PATCH',
        json: {
          title: formTitle.trim(),
          shortLabel: formTitle.trim(),
          kind: formKind,
          date: formDate,
          startMinute,
          durationMinutes: formDur,
          pinned: formPinned,
        },
      });
      setEditingOcc(null);
    } else {
      await apiFetch('/api/occurrences', {
        method: 'POST',
        json: {
          title: formTitle.trim(),
          shortLabel: formTitle.trim(),
          kind: formKind,
          date: formDate || data?.todayKey,
          startMinute,
          durationMinutes: formDur,
          pinned: formPinned,
        },
      });
      setCreateOpen(false);
    }
    refreshAll();
  }

  function openNewAt(dateKey: string, startMin: number) {
    setEditingOcc(null);
    setMissedProposal(null);
    setFormTitle('');
    setFormKind('LAB');
    setFormDate(dateKey);
    const h = Math.floor(startMin / 60);
    const m = startMin % 60;
    setFormStart(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    setFormDur(45);
    setFormPinned(false);
    setCreateOpen(true);
  }

  function openEdit(occ: Occurrence) {
    setCreateOpen(false);
    setMissedProposal(null);
    setEditingOcc(occ);
    setFormTitle(occ.title);
    setFormKind((occ.kind as typeof formKind) || 'LAB');
    setFormDate(occ.dateKey);
    const h = Math.floor(occ.startMinute / 60);
    const m = occ.startMinute % 60;
    setFormStart(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    setFormDur(occ.durationMinutes);
    setFormPinned(occ.pinned);
  }

  async function previewShiftChange(dateKey: string, kind: 'MORNING' | 'EVENING' | 'NIGHT' | 'DAY_OFF') {
    setNewShiftKind(kind);
    const res = await apiFetch<typeof shiftPreview>(`/api/shifts/dated/${dateKey}/preview-impact`, {
      method: 'POST',
      json: { newShift: kind },
    });
    setShiftPreview(res);
  }

  async function applyShiftChange() {
    if (!shiftModalDate) return;
    await apiFetch(`/api/shifts/dated/${shiftModalDate}`, {
      method: 'PUT',
      json: { kind: newShiftKind, applyReschedule: true },
    });
    setShiftModalDate(null);
    setShiftPreview(null);
    refreshAll();
  }

  if (isLoading || !data) {
    return <div className="muted" style={{ padding: '40px 0' }}>Loading calendar…</div>;
  }

  const weekStart = getMondayDateKey(data.startDate);
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const dateKey = addDaysToDateKey(weekStart, i);
    const dayNum = Number(dateKey.slice(8, 10));
    const shift = data.datedShifts.find((s) => s.dateKey === dateKey);
    const dayOccs = data.occurrences.filter((o) => o.dateKey === dateKey);
    const totalMinutes = dayOccs.reduce((s, o) => s + o.durationMinutes, 0);
    return {
      idx: i,
      label: DOW_SHORT[i]!,
      dayNum,
      dateKey,
      isToday: dateKey === data.todayKey,
      shiftKind: shift?.kind ?? (i < 5 ? 'MORNING' : 'DAY_OFF'),
      shiftLabel: shift?.label ?? (i < 5 ? 'Morning' : 'Day off'),
      occurrences: dayOccs,
      totalMinutes,
    };
  });

  // Identify the "chosen" highlighted next session on today (matches Screen 02 Linux file permissions)
  const todayFirstPending = data.occurrences.find((o) => o.dateKey === data.todayKey && o.status !== 'COMPLETED');
  const startHourMin = startHour * 60;
  const endHourMin = (startHour + 5) * 60;

  return (
    <>
      <div className="title between">
        <div>
          <h1>Calendar</h1>
          <div className="under">
            <span className="fl gap6">
              <CalendarDays size={15} strokeWidth={1.75} className="ico" />
              {formatDateRangeHeader(weekStart, addDaysToDateKey(weekStart, 6))}
            </span>
            <span className="dot-sep" />
            {formatTotalHours(data.totalPlannedMinutes)} planned
          </div>
        </div>
        <div className="fl gap10">
          <div className="seg" role="tablist" aria-label="Calendar view">
            <button type="button" role="tab" aria-selected={viewMode === 'day'} className={viewMode === 'day' ? 'on' : ''} onClick={() => setViewMode('day')}>
              Day
            </button>
            <button type="button" role="tab" aria-selected={viewMode === 'week'} className={viewMode === 'week' ? 'on' : ''} onClick={() => setViewMode('week')}>
              Week
            </button>
            <button type="button" role="tab" aria-selected={viewMode === 'month'} className={viewMode === 'month' ? 'on' : ''} onClick={() => setViewMode('month')}>
              Month
            </button>
          </div>
          <button type="button" className="btn primary" onClick={() => openNewAt(data.todayKey, 20 * 60)}>
            <Plus size={16} strokeWidth={2} className="ico" />
            Schedule
          </button>
        </div>
      </div>

      <div className="between caltools">
        <div className="fl gap8">
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setAnchorDate(null);
              setStartHour(17);
            }}
          >
            Today
          </button>
          <div className="fl gap12" style={{ marginLeft: 8 }}>
            <button
              type="button"
              aria-label="Previous week"
              onClick={() => setAnchorDate(addDaysToDateKey(weekStart, -7))}
            >
              <ChevronLeft size={17} strokeWidth={1.75} className="ico" />
            </button>
            <button
              type="button"
              aria-label="Next week"
              onClick={() => setAnchorDate(addDaysToDateKey(weekStart, 7))}
            >
              <ChevronRight size={17} strokeWidth={1.75} className="ico" />
            </button>
          </div>
          <div className="sep" />
          <span className="f13 med muted">Week {data.isoWeek}</span>
        </div>

        <div className="fl gap20" style={{ position: 'relative' }}>
          {[
            { kind: 'LESSON', label: 'Lesson', color: 'var(--gold)' },
            { kind: 'LAB', label: 'Lab', color: 'var(--orange)' },
            { kind: 'REVIEW', label: 'Review', color: 'var(--blue)' },
            { kind: 'NOTES', label: 'Notes', color: 'var(--g)' },
          ].map((item) => (
            <button
              key={item.kind}
              type="button"
              className="fl gap8 f13 med muted"
              style={{ opacity: !kindFilter || kindFilter === item.kind ? 1 : 0.45 }}
              onClick={() => setKindFilter((cur) => (cur === item.kind ? '' : item.kind))}
            >
              <span style={{ display: 'inline-block', background: item.color, borderRadius: '50%', height: 8, width: 8, flex: 'none' }} />
              {item.label}
            </button>
          ))}
          <div className="sep" style={{ margin: 0 }} />
          <button type="button" className="btn sm" onClick={() => setFilterOpen((v) => !v)}>
            <ListFilter size={16} strokeWidth={2} className="ico" />
            Filter
          </button>

          {filterOpen && (
            <div className="so-popover" style={{ width: 280 }}>
              <div className="so-field-group">
                <label className="so-label">Jump to date</label>
                <input
                  type="date"
                  className="so-input"
                  value={anchorDate || data.todayKey}
                  onChange={(e) => {
                    setAnchorDate(e.target.value);
                    setFilterOpen(false);
                  }}
                />
              </div>
              <div className="so-field-group">
                <label className="so-label">Visible hours window</label>
                <div className="fl gap6">
                  <button type="button" className="btn sm" onClick={() => setStartHour(7)}>Morning (7–12)</button>
                  <button type="button" className="btn sm" onClick={() => setStartHour(12)}>Day (12–5)</button>
                  <button type="button" className="btn sm" onClick={() => setStartHour(17)}>Evening (5–10)</button>
                </div>
              </div>
              <div className="fl gap8" style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className={`btn sm${viewMode === 'agenda' ? ' primary' : ''}`}
                  onClick={() => { setViewMode(viewMode === 'agenda' ? 'week' : 'agenda'); setFilterOpen(false); }}
                >
                  {viewMode === 'agenda' ? 'Back to Week' : 'Agenda view'}
                </button>
                <button
                  type="button"
                  className="btn sm"
                  onClick={async () => {
                    await apiFetch('/api/plans/undo', { method: 'POST', json: { dateKey: data.todayKey } }).catch(() => undefined);
                    refreshAll();
                    setFilterOpen(false);
                  }}
                >
                  <Undo2 size={14} /> Undo
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* WEEK VIEW (Exact match with Screen 02) */}
      {viewMode === 'week' && (
        <div className="card cal so-table-scroll">
          <div style={{ minWidth: 820 }}>
            <div className="calhead calrow">
              <div className="center f12 muted">{data.timeZoneAbbrev}</div>
              {weekDays.map((d) => (
                <div key={d.dateKey} className={`center gap8${d.isToday ? ' ac nowd' : ''}`}>
                  <span className="daylabel">{d.label}</span>
                  <div className="daynum center">{d.dayNum}</div>
                </div>
              ))}
            </div>

            <div className="shiftrow calrow">
              <div className="center muted f12">Shift</div>
              {weekDays.map((d) => (
                <button
                  key={d.dateKey}
                  type="button"
                  className={`center gap6${d.shiftKind === 'DAY_OFF' ? ' off' : ''}`}
                  title={`Click to change shift for ${d.dateKey} and preview schedule impact`}
                  onClick={() => {
                    setShiftModalDate(d.dateKey);
                    const nextKind = d.shiftKind === 'MORNING' ? 'NIGHT' : 'MORNING';
                    void previewShiftChange(d.dateKey, nextKind);
                  }}
                >
                  {d.shiftKind === 'DAY_OFF' ? (
                    <Coffee size={15} strokeWidth={1.75} className="ico" />
                  ) : d.shiftKind === 'NIGHT' ? (
                    <Moon size={15} strokeWidth={1.75} className="ico" />
                  ) : d.shiftKind === 'EVENING' ? (
                    <Sun size={15} strokeWidth={1.75} className="ico" />
                  ) : (
                    <Sunrise size={15} strokeWidth={1.75} className="ico" />
                  )}
                  {d.shiftLabel}
                </button>
              ))}
            </div>

            <div
              className="calgrid calrow"
              onWheel={(e) => {
                if (e.shiftKey) {
                  setStartHour((h) => Math.max(0, Math.min(19, h + (e.deltaY > 0 ? 1 : -1))));
                }
              }}
            >
              <div className="axis">
                {[0, 1, 2, 3, 4].map((offset) => (
                  <div key={offset} style={{ top: `${offset * 108}px` }} className="num">
                    {formatHourLabel(startHour + offset)}
                  </div>
                ))}
              </div>

              {weekDays.map((d) => (
                <div
                  key={d.dateKey}
                  className={`daycol${d.isToday ? ' current' : ''}`}
                  onDoubleClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const y = e.clientY - rect.top;
                    const clickedMin = startHourMin + Math.round((y / 108) * 60 / 15) * 15;
                    openNewAt(d.dateKey, clickedMin);
                  }}
                >
                  {d.occurrences
                    .filter((o) => o.startMinute + o.durationMinutes > startHourMin && o.startMinute < endHourMin)
                    .map((occ) => {
                      const topPx = Math.round(((occ.startMinute - startHourMin) / 60) * 108) + 2;
                      const heightPx = Math.max(20, Math.round((occ.durationMinutes / 60) * 108) - 4);
                      const isCompact = occ.durationMinutes <= 20;
                      const isChosen = todayFirstPending?.id === occ.id;
                      const showFooter = occ.durationMinutes >= 55 && !isChosen;

                      return (
                        <button
                          key={occ.id}
                          type="button"
                          className={`event ${eventToneClass(occ.kind)}${isCompact ? ' compact' : ''}${isChosen ? ' chosen' : ''}`}
                          style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                          onClick={() => openEdit(occ)}
                        >
                          <div className="evtname">{occ.shortLabel || occ.title}</div>
                          {!isCompact && (
                            <div className="evtdate">{formatEventTimeRange(occ.startMinute, occ.durationMinutes)}</div>
                          )}
                          {showFooter && (
                            <div className="fl gap6 evtlast">
                              {occ.kind === 'REVIEW' ? (
                                <>
                                  <Layers size={14} strokeWidth={1.75} className="ico" /> Review
                                </>
                              ) : (
                                <>
                                  <SquareTerminal size={14} strokeWidth={1.75} className="ico" /> Lab
                                </>
                              )}
                              {occ.status === 'COMPLETED' && (
                                <Check size={14} strokeWidth={2.4} className="ico" style={{ marginLeft: 'auto' }} />
                              )}
                            </div>
                          )}
                        </button>
                      );
                    })}

                  {d.isToday && data.currentMinuteOfDay >= startHourMin && data.currentMinuteOfDay <= endHourMin && (
                    <div
                      className="nowline"
                      style={{ top: `${Math.round(((data.currentMinuteOfDay - startHourMin) / 60) * 108) - 1}px` }}
                    >
                      <span className="nowline-badge">{formatNowLabel(data.currentMinuteOfDay)}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="calrow sums">
              <div className="center">Total</div>
              {weekDays.map((d) => (
                <div key={d.dateKey} className={`center${d.isToday ? ' ac' : ''}`}>
                  {formatDaySum(d.totalMinutes)}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* DAY VIEW */}
      {viewMode === 'day' && (
        <div className="card" style={{ padding: 20 }}>
          <div className="between" style={{ marginBottom: 14 }}>
            <h2>{data.todayKey} schedule</h2>
            <button type="button" className="btn sm primary" onClick={() => openNewAt(data.todayKey, 20 * 60)}>
              <Plus size={14} /> Add block
            </button>
          </div>
          {data.occurrences.filter((o) => o.dateKey === data.todayKey).length === 0 ? (
            <p className="muted f13">No blocks scheduled for this day.</p>
          ) : (
            data.occurrences
              .filter((o) => o.dateKey === data.todayKey)
              .map((occ) => (
                <div key={occ.id} className="between" style={{ padding: '12px 0', borderTop: '1px solid var(--line)' }}>
                  <div>
                    <div className="strong">{occ.title}</div>
                    <div className="f12 muted">{formatEventTimeRange(occ.startMinute, occ.durationMinutes)} · {occ.kind} · {occ.status}</div>
                  </div>
                  <div className="fl gap8">
                    <button type="button" className="btn sm" onClick={() => openEdit(occ)}>Edit</button>
                    <button
                      type="button"
                      className="btn sm solid"
                      onClick={async () => {
                        await apiFetch('/api/focus/start', { method: 'POST', json: { occurrenceId: occ.id, taskId: occ.taskId ?? undefined, title: occ.title, kind: occ.kind, plannedMinutes: occ.durationMinutes } });
                        navigate('/focus');
                      }}
                    >
                      <Play size={13} /> Focus
                    </button>
                  </div>
                </div>
              ))
          )}
        </div>
      )}

      {/* MONTH VIEW */}
      {viewMode === 'month' && (
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8 }}>
            {DOW_SHORT.map((d) => (
              <div key={d} className="f12 muted med tac" style={{ paddingBottom: 6 }}>{d}</div>
            ))}
            {Array.from({ length: 35 }, (_, idx) => {
              const dk = addDaysToDateKey(weekStart, idx);
              const items = data.occurrences.filter((o) => o.dateKey === dk);
              return (
                <div
                  key={dk}
                  className="card"
                  style={{ padding: 8, minHeight: 82, background: dk === data.todayKey ? 'var(--peach)' : 'var(--paper)' }}
                >
                  <div className="between f12">
                    <span className={dk === data.todayKey ? 'ac strong' : 'muted'}>{dk.slice(8)}</span>
                    <button type="button" className="f12 muted" onClick={() => openNewAt(dk, 20 * 60)}>+</button>
                  </div>
                  {items.slice(0, 3).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => openEdit(o)}
                      className={`f12 ${eventToneClass(o.kind)}`}
                      style={{ display: 'block', width: '100%', textAlign: 'left', padding: '2px 5px', borderRadius: 4, marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    >
                      {o.shortLabel || o.title}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* AGENDA VIEW */}
      {viewMode === 'agenda' && (
        <div className="card" style={{ padding: 20 }}>
          <h2 style={{ marginBottom: 12 }}>Agenda</h2>
          {weekDays.map((d) => (
            <div key={d.dateKey} style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}>
              <div className="between" style={{ marginBottom: 6 }}>
                <strong>{d.label} {d.dayNum} ({d.shiftLabel})</strong>
                <span className="f12 muted">{formatDaySum(d.totalMinutes)}</span>
              </div>
              {d.occurrences.length === 0 ? (
                <div className="f12 muted">No sessions planned.</div>
              ) : (
                d.occurrences.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => openEdit(o)}
                    className="between"
                    style={{ width: '100%', padding: '6px 8px', borderRadius: 6, marginTop: 4, background: 'var(--soft)' }}
                  >
                    <span className="f13 med">{o.title}</span>
                    <span className="f12 muted num">{formatEventTimeRange(o.startMinute, o.durationMinutes)} · {o.kind}</span>
                  </button>
                ))
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Occurrence Modal */}
      {(createOpen || editingOcc) && (
        <div className="so-backdrop" onClick={() => { setCreateOpen(false); setEditingOcc(null); }}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={editingOcc ? 'Edit scheduled session' : 'Schedule session'}>
            <div className="between" style={{ marginBottom: 16 }}>
              <h2>{editingOcc ? 'Edit session' : 'Schedule study session'}</h2>
              <button type="button" className="sbtn" onClick={() => { setCreateOpen(false); setEditingOcc(null); }} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveOccurrence}>
              <div className="so-field-group">
                <label className="so-label" htmlFor="occ-title">Title</label>
                <input id="occ-title" className="so-input" required value={formTitle} onChange={(e) => setFormTitle(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="so-field-group">
                  <label className="so-label" htmlFor="occ-date">Date</label>
                  <input id="occ-date" type="date" className="so-input" required value={formDate} onChange={(e) => setFormDate(e.target.value)} />
                </div>
                <div className="so-field-group">
                  <label className="so-label" htmlFor="occ-kind">Activity</label>
                  <select id="occ-kind" className="so-select" value={formKind} onChange={(e) => setFormKind(e.target.value as typeof formKind)}>
                    <option value="LAB">Lab</option>
                    <option value="LESSON">Lesson</option>
                    <option value="REVIEW">Review</option>
                    <option value="NOTES">Notes</option>
                  </select>
                </div>
                <div className="so-field-group">
                  <label className="so-label" htmlFor="occ-start">Start time</label>
                  <input id="occ-start" type="time" className="so-input" required value={formStart} onChange={(e) => setFormStart(e.target.value)} />
                </div>
                <div className="so-field-group">
                  <label className="so-label" htmlFor="occ-dur">Duration (min)</label>
                  <input id="occ-dur" type="number" min={10} max={360} step={5} className="so-input" value={formDur} onChange={(e) => setFormDur(Number(e.target.value))} />
                </div>
              </div>
              <label className="fl gap8 f13" style={{ marginBottom: 14, cursor: 'pointer' }}>
                <input type="checkbox" checked={formPinned} onChange={(e) => setFormPinned(e.target.checked)} />
                Pin this session (shift replanning will not move it)
              </label>

              {missedProposal && (
                <div className="so-notice">
                  Marked missed (actual time preserved). Proposed slot for remaining {missedProposal.durationMinutes}m: <strong>{missedProposal.dateKey}</strong>.
                  <button
                    type="button"
                    className="btn sm primary"
                    style={{ marginTop: 8 }}
                    onClick={async () => {
                      await apiFetch('/api/occurrences', {
                        method: 'POST',
                        json: {
                          title: missedProposal.title,
                          kind: missedProposal.kind,
                          date: missedProposal.dateKey,
                          startMinute: missedProposal.startMinute,
                          durationMinutes: missedProposal.durationMinutes,
                        },
                      });
                      setEditingOcc(null);
                      refreshAll();
                    }}
                  >
                    Accept proposed slot
                  </button>
                </div>
              )}

              <div className="between" style={{ flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
                {editingOcc ? (
                  <div className="fl gap6">
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => moveOccMutation.mutate({ id: editingOcc.id, startMinute: editingOcc.startMinute + 30 })}
                    >
                      +30m
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={async () => {
                        await apiFetch(`/api/occurrences/${editingOcc.id}/duplicate`, { method: 'POST', json: {} });
                        setEditingOcc(null);
                        refreshAll();
                      }}
                    >
                      <Copy size={13} /> Duplicate
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={async () => {
                        const res = await apiFetch<{ proposal: typeof missedProposal }>(`/api/occurrences/${editingOcc.id}/missed`, { method: 'POST' });
                        setMissedProposal(res.proposal);
                        refreshAll();
                      }}
                    >
                      Mark missed
                    </button>
                    <button type="button" className="btn sm" onClick={() => deleteOccMutation.mutate(editingOcc.id)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                ) : (
                  <div />
                )}
                <div className="fl gap8">
                  {editingOcc && (
                    <button
                      type="button"
                      className="btn solid sm"
                      onClick={async () => {
                        await apiFetch('/api/focus/start', {
                          method: 'POST',
                          json: {
                            occurrenceId: editingOcc.id,
                            taskId: editingOcc.taskId ?? undefined,
                            title: editingOcc.title,
                            kind: editingOcc.kind,
                            plannedMinutes: editingOcc.durationMinutes,
                          },
                        });
                        navigate('/focus');
                      }}
                    >
                      <Play size={13} /> Start focus
                    </button>
                  )}
                  <button type="submit" className="btn primary">Save</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rotating Shift Change + Impact Preview Modal */}
      {shiftModalDate && (
        <div className="so-backdrop" onClick={() => { setShiftModalDate(null); setShiftPreview(null); }}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Change shift">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>Shift for {shiftModalDate}</h2>
              <button type="button" className="sbtn" onClick={() => { setShiftModalDate(null); setShiftPreview(null); }} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="fl gap8" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
              {(['MORNING', 'EVENING', 'NIGHT', 'DAY_OFF'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`btn sm${newShiftKind === k ? ' primary' : ''}`}
                  onClick={() => void previewShiftChange(shiftModalDate, k)}
                >
                  {k === 'DAY_OFF' ? 'Day off' : k.charAt(0) + k.slice(1).toLowerCase()}
                </button>
              ))}
            </div>

            {shiftPreview && (
              <div style={{ marginBottom: 16 }}>
                <div className="f13 strong" style={{ marginBottom: 8 }}>Impact preview (pinned & completed items stay fixed):</div>
                {shiftPreview.impact.moved.map((m) => (
                  <div key={m.occurrenceId} className="f12" style={{ padding: '4px 0' }}>
                    → Move <strong>{m.title}</strong> to {m.newStartMinute !== null ? formatEventTimeRange(m.newStartMinute, 45) : 'unscheduled'} ({m.reason})
                  </div>
                ))}
                {(shiftPreview.impact.kept ?? []).map((k) => (
                  <div key={k.occurrenceId} className="f12 muted" style={{ padding: '4px 0' }}>
                    • Kept fixed: <strong>{k.title}</strong> ({k.reason})
                  </div>
                ))}
                {shiftPreview.impact.conflicts.map((c) => (
                  <div key={c.occurrenceId} className="f12 ac" style={{ padding: '4px 0' }}>
                    ! Conflict: <strong>{c.title}</strong> — {c.reason}
                  </div>
                ))}
                {shiftPreview.impact.moved.length === 0 && shiftPreview.impact.conflicts.length === 0 && (
                  <div className="f12 muted">No conflicts or flexible moves required.</div>
                )}
              </div>
            )}

            <div className="between">
              <button
                type="button"
                className="btn sm"
                onClick={async () => {
                  await apiFetch('/api/plans/undo', { method: 'POST', json: { dateKey: shiftModalDate } }).catch(() => undefined);
                  setShiftModalDate(null);
                  refreshAll();
                }}
              >
                <Undo2 size={14} /> Undo last change
              </button>
              <button type="button" className="btn primary" onClick={applyShiftChange}>
                Apply shift & reschedule
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
