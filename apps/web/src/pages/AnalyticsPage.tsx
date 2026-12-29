import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUpRight,
  Award,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  CircleCheck,
  Clock,
  Download,
  FlaskConical,
  Printer,
  SquareTerminal,
  TrendingUp,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { SubjectIcon } from '../components/Icons';

interface AnalyticsResponse {
  range: { startDate: string; endDate: string; dayCount: number; priorStart: string; priorEnd: string };
  summary: {
    totalMinutes: number;
    deltaMinutes: number;
    activeDays: number;
    deltaActiveDays: number;
    topicsCompleted: number;
    deltaTopicsCompleted: number;
    labsCompleted: number;
    deltaLabsCompleted: number;
    allDayAverageMinutes: number;
    activeDayAverageMinutes: number | null;
    practicalSharePercent: number | null;
    retentionRatePercent: number | null;
    missedSessions: number;
    currentStreak: number;
    longestStreak: number;
  };
  dailySeries: Array<{ dateKey: string; minutes: number }>;
  byActivity: Record<'LAB' | 'LESSON' | 'REVIEW' | 'NOTES', number>;
  bySubject: Array<{
    subjectId: string | null;
    subject: string;
    icon: string;
    minutes: number;
    topicsCompleted: number;
    labsCompleted: number;
    sharePercent: number | null;
    lastStudiedLabel: string;
  }>;
  forecast: {
    estimatedDaysRemaining: number;
    projectedCompletionDate: string;
    paceMinutesPerDay: number;
    remainingMinutes: number;
    assumption: string;
  } | null;
}

interface AchievementsResponse {
  totalXp: number;
  level: number;
  progressPercent: number;
  achievements: Array<{ code: string; title: string; description: string; xpBonus: number; unlocked: boolean; unlockedAt: string | null }>;
  ledger: Array<{ id: string; deltaXp: number; reason: string; createdAt: string }>;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortDate(dk: string): string {
  const [, m, d] = dk.split('-').map(Number);
  return `${d} ${MONTHS_SHORT[(m ?? 1) - 1]}`;
}

function formatRangeLabel(start: string, end: string): string {
  const [sy] = start.split('-');
  const [ey] = end.split('-');
  if (sy === ey) return `${formatShortDate(start)} – ${formatShortDate(end)} ${ey}`;
  return `${formatShortDate(start)} ${sy} – ${formatShortDate(end)} ${ey}`;
}

function formatHMPadded(mins: number): string {
  const abs = Math.abs(Math.round(mins));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function formatHMCompact(mins: number): string {
  const abs = Math.abs(Math.round(mins));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function formatDeltaHM(mins: number): string {
  const sign = mins >= 0 ? '+' : '-';
  return `${sign}${formatHMCompact(mins)}`;
}

const ACTIVITY_META: Record<string, { label: string; color: string }> = {
  LAB: { label: 'Labs', color: 'var(--orange)' },
  LESSON: { label: 'Lessons', color: 'var(--gold)' },
  REVIEW: { label: 'Review', color: 'var(--blue)' },
  NOTES: { label: 'Notes', color: 'var(--g)' },
};

export function AnalyticsPage() {
  const [params, setParams] = useSearchParams();
  const [days, setDays] = useState(28);
  const [rangeMenuOpen, setRangeMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [showAchievements, setShowAchievements] = useState(params.get('tab') === 'achievements');

  const { data, isLoading } = useQuery<AnalyticsResponse>({
    queryKey: ['analytics', days],
    queryFn: () => apiFetch(`/api/analytics?days=${days}`),
  });

  const { data: achData } = useQuery<AchievementsResponse>({
    queryKey: ['achievements'],
    queryFn: () => apiFetch('/api/achievements'),
    enabled: showAchievements,
  });

  if (isLoading || !data) {
    return <div className="muted" style={{ padding: '40px 0' }}>Loading analytics…</div>;
  }

  const maxDayMins = Math.max(120, ...data.dailySeries.map((d) => d.minutes));
  const yScale = Math.ceil(maxDayMins / 60) * 60; // e.g., 120 (2h) for reference
  const barCount = Math.max(1, data.dailySeries.length);
  const slotWidth = 606 / barCount;
  const barWidth = Math.min(18, Math.max(4, barCount === 28 ? 13 : Math.floor(slotWidth * 0.6)));
  const avgY = 185 - (data.summary.allDayAverageMinutes / yScale) * 171;

  // Compute donut offsets from byActivity record
  const activityOrder: Array<'LAB' | 'LESSON' | 'REVIEW' | 'NOTES'> = ['LAB', 'LESSON', 'REVIEW', 'NOTES'];
  const activityTotal = activityOrder.reduce((s, k) => s + (data.byActivity[k] ?? 0), 0);
  const activityEntries = activityOrder.map((kind) => {
    const minutes = data.byActivity[kind] ?? 0;
    const percent = activityTotal > 0 ? (minutes / activityTotal) * 100 : 0;
    return { kind, minutes, percent };
  });
  let cumPct = 0;
  const donutSegments = activityEntries.map((seg) => {
    const startOffset = cumPct;
    cumPct += seg.percent;
    const drawLen = Math.max(0, seg.percent - 0.75);
    return { ...seg, startOffset, drawLen, restLen: 100 - drawLen };
  });

  const sortedSubjects = [...data.bySubject].sort((a, b) =>
    sortDir === 'desc' ? b.minutes - a.minutes : a.minutes - b.minutes
  );

  const labPctRounded = data.summary.practicalSharePercent !== null ? Math.round(data.summary.practicalSharePercent) : 0;

  return (
    <>
      <div className="title between">
        <div>
          <h1>Analytics</h1>
          <div className="under">
            <span className="fl gap6">
              <CalendarDays size={15} strokeWidth={1.75} className="ico" />
              {formatRangeLabel(data.range.startDate, data.range.endDate)}
            </span>
            <span className="dot-sep" />
            Compared with the previous {data.range.dayCount} days
          </div>
        </div>

        <div className="fl gap10" style={{ position: 'relative' }}>
          <button type="button" className="btn" onClick={() => setRangeMenuOpen((v) => !v)}>
            Last {days} days
            <ChevronDown size={15} strokeWidth={1.9} className="ico" />
          </button>

          {rangeMenuOpen && (
            <div className="so-popover" style={{ width: 220, right: 110 }}>
              {[7, 14, 28, 90, 365].map((d) => (
                <button
                  key={d}
                  type="button"
                  className="so-menu-item"
                  onClick={() => { setDays(d); setRangeMenuOpen(false); }}
                >
                  Last {d} days
                </button>
              ))}
              <div style={{ height: 1, background: 'var(--line)', margin: '4px 0' }} />
              <button
                type="button"
                className="so-menu-item"
                onClick={() => { setShowAchievements(true); setRangeMenuOpen(false); }}
              >
                <Award size={14} /> Achievements, XP & Forecast
              </button>
            </div>
          )}

          <button type="button" className="btn solid" onClick={() => setExportMenuOpen((v) => !v)}>
            <Download size={16} strokeWidth={2} className="ico" />
            Export
          </button>

          {exportMenuOpen && (
            <div className="so-popover" style={{ width: 210 }}>
              <a
                href={`/api/analytics/export.csv?startDate=${data.range.startDate}&endDate=${data.range.endDate}`}
                className="so-menu-item"
                onClick={() => setExportMenuOpen(false)}
              >
                <Download size={14} /> Download CSV
              </a>
              <button
                type="button"
                className="so-menu-item"
                onClick={() => { setExportMenuOpen(false); window.print(); }}
              >
                <Printer size={14} /> Print / Save PDF
              </button>
              <button
                type="button"
                className="so-menu-item"
                onClick={() => { setExportMenuOpen(false); setShowAchievements(true); }}
              >
                <Award size={14} /> XP Ledger & Forecast
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="analysisgrid">
        {/* 4 KPI Strip */}
        <div className="keynums card fl">
          <div className="keyitem">
            <div className="fl gap8 muted f13 med">
              <Clock size={16} strokeWidth={1.75} className="ico" />
              Study time
            </div>
            <div className="fl gap14" style={{ marginTop: 11 }}>
              <div className="bigfig">{formatHMPadded(data.summary.totalMinutes)}</div>
              <span className="fl gap4 f13 med" style={{ color: data.summary.deltaMinutes >= 0 ? 'var(--g)' : 'var(--accent)' }}>
                <TrendingUp size={15} strokeWidth={2} className="ico" />
                {formatDeltaHM(data.summary.deltaMinutes)}
              </span>
            </div>
          </div>

          <div className="keyitem">
            <div className="fl gap8 muted f13 med">
              <CalendarCheck size={16} strokeWidth={1.75} className="ico" />
              Active days
            </div>
            <div className="fl gap14" style={{ marginTop: 11 }}>
              <div className="bigfig">{data.summary.activeDays}</div>
              <span className="fl gap4 f13 med" style={{ color: data.summary.deltaActiveDays >= 0 ? 'var(--g)' : 'var(--accent)' }}>
                <TrendingUp size={15} strokeWidth={2} className="ico" />
                {data.summary.deltaActiveDays >= 0 ? `+${data.summary.deltaActiveDays}` : data.summary.deltaActiveDays}
              </span>
            </div>
          </div>

          <div className="keyitem">
            <div className="fl gap8 muted f13 med">
              <CircleCheck size={16} strokeWidth={1.75} className="ico" />
              Topics completed
            </div>
            <div className="fl gap14" style={{ marginTop: 11 }}>
              <div className="bigfig">{data.summary.topicsCompleted}</div>
              <span className="fl gap4 f13 med" style={{ color: data.summary.deltaTopicsCompleted >= 0 ? 'var(--g)' : 'var(--accent)' }}>
                <TrendingUp size={15} strokeWidth={2} className="ico" />
                {data.summary.deltaTopicsCompleted >= 0 ? `+${data.summary.deltaTopicsCompleted}` : data.summary.deltaTopicsCompleted}
              </span>
            </div>
          </div>

          <div className="keyitem">
            <div className="fl gap8 muted f13 med">
              <FlaskConical size={16} strokeWidth={1.75} className="ico" />
              Labs completed
            </div>
            <div className="fl gap14" style={{ marginTop: 11 }}>
              <div className="bigfig">{data.summary.labsCompleted}</div>
              <span className="fl gap4 f13 med" style={{ color: data.summary.deltaLabsCompleted >= 0 ? 'var(--g)' : 'var(--accent)' }}>
                <TrendingUp size={15} strokeWidth={2} className="ico" />
                {data.summary.deltaLabsCompleted >= 0 ? `+${data.summary.deltaLabsCompleted}` : data.summary.deltaLabsCompleted}
              </span>
            </div>
          </div>
        </div>

        {/* Daily Study Time Bar Chart */}
        <div className="card daily">
          <div className="between">
            <h2>Daily study time</h2>
            <div className="fl gap8 f13 muted">
              <div style={{ width: 20, borderTop: '1.5px dashed var(--icon)' }} />
              Daily average <b style={{ color: 'var(--txt)' }}>{formatHMCompact(Math.round(data.summary.allDayAverageMinutes))}</b>
            </div>
          </div>
          <svg viewBox="0 0 664 224" width="664" height="224" className="bargraph" style={{ maxWidth: '100%', height: 'auto' }} role="img" aria-label="Daily study time chart">
            {[
              { y: 14, label: formatHMCompact(yScale) },
              { y: 56.75, label: formatHMCompact(yScale * 0.75) },
              { y: 99.5, label: formatHMCompact(yScale * 0.5) },
              { y: 142.25, label: formatHMCompact(yScale * 0.25) },
              { y: 185, label: '0' },
            ].map((grid) => (
              <g key={grid.y}>
                <path d={`M52 ${grid.y}H660`} stroke="var(--line)" strokeWidth="1" />
                <text x="0" y={grid.y + 4} fill="var(--sub)" fontSize="12">
                  {grid.label}
                </text>
              </g>
            ))}

            {data.dailySeries.map((pt, i) => {
              const barX = 54 + (slotWidth - barWidth) / 2 + i * slotWidth;
              const hasActivity = pt.minutes > 0;
              const barH = hasActivity ? (pt.minutes / yScale) * 171 : 3;
              const barY = hasActivity ? 185 - barH : 182;
              const showLabel = i % Math.max(1, Math.round(barCount / 7)) === 0 || i === barCount - 1;
              const isLast = i === barCount - 1;
              return (
                <g key={pt.dateKey}>
                  <rect
                    x={barX}
                    y={barY}
                    rx="3"
                    height={barH}
                    width={barWidth}
                    fill={hasActivity ? 'var(--orange)' : 'var(--rule)'}
                  >
                    <title>{`${pt.dateKey}: ${formatHMCompact(pt.minutes)}`}</title>
                  </rect>
                  {showLabel && (
                    <text
                      x={isLast ? barX + barWidth + 0.5 : barX + 4.5}
                      y="211"
                      fontSize="12"
                      textAnchor={isLast ? 'end' : 'middle'}
                      fill="var(--sub)"
                    >
                      {formatShortDate(pt.dateKey)}
                    </text>
                  )}
                </g>
              );
            })}

            {data.summary.totalMinutes > 0 && (
              <path d={`M52 ${avgY} h609`} stroke="var(--icon)" strokeDasharray="4 4" strokeWidth="1.4" />
            )}
          </svg>
        </div>

        {/* Time by Activity Donut */}
        <div className="card bytype">
          <h2>Time by activity</h2>
          <div className="between donutrow">
            <div className="ring center">
              <svg viewBox="0 0 158 158" width="158" height="158" role="img" aria-label="Time by activity breakdown">
                {data.summary.totalMinutes === 0 ? (
                  <circle cx="79" cy="79" r="66" fill="none" stroke="var(--lite)" strokeWidth="19" />
                ) : (
                  donutSegments.map((seg) => (
                    <circle
                      key={seg.kind}
                      cx="79"
                      cy="79"
                      r="66"
                      transform="rotate(-90 79 79)"
                      fill="none"
                      stroke={ACTIVITY_META[seg.kind]?.color || 'var(--orange)'}
                      strokeWidth="19"
                      pathLength={100}
                      strokeDasharray={`${seg.drawLen} ${seg.restLen}`}
                      strokeDashoffset={-seg.startOffset}
                    />
                  ))
                )}
              </svg>
              <div className="ringvalue tac">
                <div className="display">{formatHMCompact(data.summary.totalMinutes)}</div>
                <div className="muted f12">Total time</div>
              </div>
            </div>

            <div className="dlabels">
              {activityEntries.map((seg) => {
                const meta = ACTIVITY_META[seg.kind]!;
                return (
                  <div key={seg.kind} className="between gap12">
                    <div className="fl gap8 muted">
                      <span style={{ display: 'inline-block', background: meta.color, borderRadius: '50%', height: 9, width: 9, flex: 'none' }} />
                      {meta.label}
                    </div>
                    <strong className="num">{formatHMCompact(seg.minutes)}</strong>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="insight fl gap8 muted f13">
            <SquareTerminal size={16} strokeWidth={1.8} className="ico" style={{ color: 'var(--accent)' }} />
            {data.summary.totalMinutes > 0 ? (
              <>
                You spent <b style={{ color: 'var(--txt)', margin: '0 -4px' }}>{labPctRounded}%</b> of your study time on labs.
              </>
            ) : (
              'Record a focus session to see your theory vs. lab balance.'
            )}
          </div>
        </div>

        {/* Progress by Subject Table */}
        <div className="card subjectt">
          <div className="between subhead">
            <h2>Progress by subject</h2>
            <Link to="/roadmap" className="endlink">
              Open roadmap
              <ArrowUpRight size={16} strokeWidth={1.75} className="ico" />
            </Link>
          </div>
          <div className="so-table-scroll">
            <div className="trow tablelabels">
              <div>Subject</div>
              <button type="button" className="fl gap6" onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}>
                Study time <ArrowDown size={13} strokeWidth={1.75} className="ico" />
              </button>
              <div>Share of time</div>
              <div>Topics completed</div>
              <div>Labs completed</div>
              <div>Last studied</div>
            </div>

            {sortedSubjects.length === 0 ? (
              <div className="f13 muted" style={{ padding: '22px 24px' }}>
                No subject activity recorded in this date range yet.
              </div>
            ) : (
              sortedSubjects.map((row) => (
                <div key={row.subject} className="trow">
                  <div className="fl gap12 med">
                    <div className="center" style={{ width: 23 }}>
                      <SubjectIcon icon={row.icon} size={row.icon === 'Network' || row.icon === 'Infinity' ? 22 : 23} />
                    </div>
                    {row.subject}
                  </div>
                  <div>{formatHMPadded(row.minutes)}</div>
                  <div className="fl gap12 muted f13">
                    <div style={{ width: 108 }}>
                      <div className="meter" style={{ height: 6 }}>
                        <div style={{ width: `${row.sharePercent ?? 0}%`, background: 'var(--orange)' }} />
                      </div>
                    </div>
                    {row.sharePercent !== null ? `${row.sharePercent.toFixed(1)}%` : '—'}
                  </div>
                  <div>{row.topicsCompleted}</div>
                  <div>{row.labsCompleted}</div>
                  <div className="muted f13">{row.lastStudiedLabel}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Achievements, XP Ledger & Forecast Modal */}
      {showAchievements && (
        <div
          className="so-backdrop"
          onClick={() => {
            setShowAchievements(false);
            setParams({});
          }}
        >
          <div className="so-dialog wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Achievements and extended analytics">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>Achievements, Forecast & Deeper Metrics</h2>
              <button
                type="button"
                className="sbtn"
                onClick={() => {
                  setShowAchievements(false);
                  setParams({});
                }}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 16 }}>
              <div className="card" style={{ padding: 12 }}>
                <div className="f12 muted">Active-day avg</div>
                <div className="f15 strong">{data.summary.activeDayAverageMinutes !== null ? formatHMCompact(Math.round(data.summary.activeDayAverageMinutes)) : '—'}</div>
              </div>
              <div className="card" style={{ padding: 12 }}>
                <div className="f12 muted">All-day avg</div>
                <div className="f15 strong">{formatHMCompact(Math.round(data.summary.allDayAverageMinutes))}</div>
              </div>
              <div className="card" style={{ padding: 12 }}>
                <div className="f12 muted">Retention rate</div>
                <div className="f15 strong">{data.summary.retentionRatePercent !== null ? `${data.summary.retentionRatePercent}%` : '—'}</div>
              </div>
              <div className="card" style={{ padding: 12 }}>
                <div className="f12 muted">Longest streak</div>
                <div className="f15 strong">{data.summary.longestStreak} days</div>
              </div>
            </div>

            <div className="card" style={{ padding: 14, marginBottom: 16, background: 'var(--soft)' }}>
              <strong className="f13">Completion forecast</strong>
              <p className="f13 muted" style={{ marginTop: 4 }}>
                {data.forecast
                  ? `Estimated completion: ${data.forecast.projectedCompletionDate} (~${data.forecast.estimatedDaysRemaining} days). ${data.forecast.assumption}.`
                  : 'Complete a study session and keep open roadmap estimates to compute a pace-based completion forecast.'}
              </p>
            </div>

            {achData && (
              <>
                <div className="between" style={{ marginBottom: 10 }}>
                  <strong>Level {achData.level} · {achData.totalXp} XP</strong>
                  <span className="f12 muted">Per-event deduplicated ledger</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginBottom: 16 }}>
                  {achData.achievements.map((a) => (
                    <div key={a.code} className="card" style={{ padding: 12, opacity: a.unlocked ? 1 : 0.6, background: a.unlocked ? 'var(--peach)' : 'var(--paper)' }}>
                      <div className="between">
                        <strong className="f13">{a.title}</strong>
                        <span className="so-badge">+{a.xpBonus} XP</span>
                      </div>
                      <div className="f12 muted" style={{ marginTop: 4 }}>{a.description}</div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
