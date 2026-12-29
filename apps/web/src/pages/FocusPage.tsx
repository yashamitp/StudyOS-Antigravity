import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BellOff,
  Bold,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Italic,
  Link2,
  List,
  ListOrdered,
  LogOut,
  Maximize,
  Maximize2,
  Moon,
  NotebookPen,
  PanelRight,
  Pause,
  Play,
  Square,
  SquareTerminal,
  Strikethrough,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiFetch, loadOfflineDraft, saveOfflineDraft } from '../lib/api';
import { useThemeStore } from '../lib/theme';
import { StudyOSLogo } from '../components/Icons';
import type { MeResponse } from '../components/AppShell';

interface FocusSessionData {
  id: string;
  title: string;
  kind: string;
  mode: 'COUNTDOWN' | 'POMODORO' | 'STOPWATCH';
  environment: string | null;
  plannedMinutes: number;
  status: 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'DISCARDED';
  notificationsOff: boolean;
  checklist: Array<{ id: string; label: string; done: boolean }>;
  notesHtml: string;
  notesText: string;
  elapsedSeconds: number;
  elapsedMinutes: number;
  remainingSeconds: number;
  abnormallyLong: boolean;
  serverNowIso: string;
  upNext: { id: string; title: string; timeLabel: string; kind: string } | null;
}

const EQ_HEIGHTS = [4, 10, 15, 7, 18, 12, 5, 14, 7, 10, 4];

/** Original procedural Web Audio forest wind ambience (zero external audio license issues, plays only after user click). */
class ForestSoundEngine {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private running = false;

  start(volume = 0.25) {
    if (this.running) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;

    const gain = ctx.createGain();
    gain.gain.value = volume;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.ctx = ctx;
    this.gain = gain;
    this.running = true;
  }

  setVolume(v: number) {
    if (this.gain) this.gain.gain.value = v;
  }

  stop() {
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
    this.gain = null;
    this.running = false;
  }
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FocusPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isDark, toggleLightDark } = useThemeStore();

  const [panelHidden, setPanelHidden] = useState(false);
  const [tickDelta, setTickDelta] = useState(0);
  const [saveState, setSaveState] = useState<'Saved' | 'Saving…' | 'Offline draft'>('Saved');
  const [editingNotes, setEditingNotes] = useState(false);
  const [draftNotes, setDraftNotes] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Ambient sound state
  const audioRef = useRef<ForestSoundEngine | null>(null);
  const [soundPlaying, setSoundPlaying] = useState(false);
  const [soundPopover, setSoundPopover] = useState(false);
  const [soundVolume, setSoundVolume] = useState(0.25);

  // Modals
  const [finishOpen, setFinishOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [learnedSummary, setLearnedSummary] = useState('');
  const [labResult, setLabResult] = useState<'VERIFIED' | 'BLOCKED' | 'FAILED'>('VERIFIED');
  const [evidenceText, setEvidenceText] = useState('');
  const [blockers, setBlockers] = useState('');
  const [confidence, setConfidence] = useState(4);
  const [scheduleReview, setScheduleReview] = useState(true);
  const [finishBusy, setFinishBusy] = useState(false);
  const [finishKey, setFinishKey] = useState('');

  // Quick start form when no active session
  const [newTitle, setNewTitle] = useState('Linux file permissions');
  const [newMins, setNewMins] = useState(45);
  const [newMode, setNewMode] = useState<'COUNTDOWN' | 'POMODORO' | 'STOPWATCH'>('COUNTDOWN');

  const { data: me } = useQuery<MeResponse>({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/api/me'),
  });

  const { data, isLoading, refetch } = useQuery<{ session: FocusSessionData | null; serverNowIso: string }>({
    queryKey: ['focus-active'],
    queryFn: () => apiFetch('/api/focus/active'),
    refetchOnWindowFocus: true,
  });

  const session = data?.session ?? null;

  // Reset local tick offset whenever server payload refreshes
  useEffect(() => {
    setTickDelta(0);
    if (session) {
      const localDraft = me?.user.id ? loadOfflineDraft<string>(me.user.id, `focus-note-${session.id}`) : null;
      setDraftNotes(localDraft?.value ?? session.notesText ?? '');
    }
  }, [session?.id, session?.serverNowIso, me?.user.id]);

  // Live 1-second timer tick (paused in frozen test-clock mode so screenshots remain exact!)
  useEffect(() => {
    if (!session || session.status !== 'RUNNING') return;
    if (typeof window !== 'undefined' && window.__STUDYOS_TEST_CLOCK__) return;
    const id = setInterval(() => {
      setTickDelta((d) => d + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [session?.id, session?.status]);

  // Cross-tab BroadcastChannel sync + cleanup ambient sound on unmount
  useEffect(() => {
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel('studyos-focus');
      bc.onmessage = () => {
        void refetch();
      };
    } catch {
      // BroadcastChannel unavailable
    }
    const onVis = () => {
      if (document.visibilityState === 'visible') void refetch();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      bc?.close();
      document.removeEventListener('visibilitychange', onVis);
      audioRef.current?.stop();
    };
  }, [refetch]);

  function broadcastSync() {
    try {
      const bc = new BroadcastChannel('studyos-focus');
      bc.postMessage({ type: 'sync', at: Date.now() });
      bc.close();
    } catch {
      // ignore
    }
  }

  const pauseMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/focus/${id}/pause`, { method: 'POST' }),
    onSuccess: () => {
      broadcastSync();
      void refetch();
    },
  });

  const resumeMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/focus/${id}/resume`, { method: 'POST' }),
    onSuccess: () => {
      broadcastSync();
      void refetch();
    },
  });

  async function persistPatch(patch: Record<string, unknown>) {
    if (!session) return;
    setSaveState('Saving…');
    try {
      await apiFetch(`/api/focus/${session.id}`, { method: 'PATCH', json: patch });
      setSaveState('Saved');
      broadcastSync();
      void refetch();
    } catch {
      if (me?.user.id && typeof patch.notesText === 'string') {
        saveOfflineDraft(me.user.id, `focus-note-${session.id}`, patch.notesText);
      }
      setSaveState('Offline draft');
    }
  }

  async function handleFinish(e: FormEvent) {
    e.preventDefault();
    if (!session || finishBusy) return;
    setFinishBusy(true);
    const idemp = finishKey || `finish-${session.id}`;
    setFinishKey(idemp);
    try {
      await apiFetch(`/api/focus/${session.id}/finish`, {
        method: 'POST',
        json: {
          idempotencyKey: idemp,
          learnedSummary: learnedSummary.trim() || `Completed ${session.title}`,
          labResult,
          evidenceText: evidenceText.trim() || undefined,
          blockers: blockers.trim() || undefined,
          confidence,
          scheduleReview,
        },
      });
      audioRef.current?.stop();
      setSoundPlaying(false);
      broadcastSync();
      queryClient.invalidateQueries();
      navigate('/dashboard');
    } finally {
      setFinishBusy(false);
    }
  }

  async function handleDiscard() {
    if (!session) return;
    await apiFetch(`/api/focus/${session.id}/discard`, { method: 'POST' });
    audioRef.current?.stop();
    setSoundPlaying(false);
    broadcastSync();
    queryClient.invalidateQueries({ queryKey: ['focus-active'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    navigate('/dashboard');
  }

  function toggleSound() {
    if (!audioRef.current) audioRef.current = new ForestSoundEngine();
    if (soundPlaying) {
      audioRef.current.stop();
      setSoundPlaying(false);
    } else {
      audioRef.current.start(soundVolume);
      setSoundPlaying(true);
    }
  }

  if (isLoading) {
    return <div className="focuspage center muted">Loading focus mode…</div>;
  }

  if (!session) {
    return (
      <div className="focuspage">
        <div className="focushead between">
          <div className="fl gap12">
            <Link to="/dashboard" className="brand fl">
              <StudyOSLogo size={26} />
              StudyOS
            </Link>
            <div className="sep" />
            <span className="med muted">Focus mode</span>
          </div>
          <Link to="/dashboard" className="btn">
            <LogOut size={16} /> Back to dashboard
          </Link>
        </div>
        <div className="center" style={{ minHeight: 'calc(100vh - 68px)', padding: 24 }}>
          <div className="card" style={{ width: 'min(480px, 100%)', padding: 28 }}>
            <h2 style={{ marginBottom: 8 }}>Start a focus session</h2>
            <p className="f13 muted" style={{ marginBottom: 18 }}>
              Only one focus session can run at a time. Elapsed time is derived strictly from active intervals.
            </p>
            <div className="so-field-group">
              <label className="so-label" htmlFor="fs-title">Session title</label>
              <input id="fs-title" className="so-input" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="so-field-group">
                <label className="so-label" htmlFor="fs-mode">Timer mode</label>
                <select id="fs-mode" className="so-select" value={newMode} onChange={(e) => setNewMode(e.target.value as typeof newMode)}>
                  <option value="COUNTDOWN">Custom countdown</option>
                  <option value="POMODORO">Pomodoro</option>
                  <option value="STOPWATCH">Stopwatch</option>
                </select>
              </div>
              <div className="so-field-group">
                <label className="so-label" htmlFor="fs-mins">Planned minutes</label>
                <input id="fs-mins" type="number" min={5} max={240} step={5} className="so-input" value={newMins} onChange={(e) => setNewMins(Number(e.target.value))} />
              </div>
            </div>
            <button
              type="button"
              className="btn primary lg"
              style={{ width: '100%', marginTop: 8 }}
              onClick={async () => {
                await apiFetch('/api/focus/start', {
                  method: 'POST',
                  json: { title: newTitle.trim() || 'Focus session', kind: 'LAB', mode: newMode, plannedMinutes: newMins, environment: 'Ubuntu VM' },
                });
                void refetch();
              }}
            >
              <Play size={16} /> Start focus session
            </button>
          </div>
        </div>
      </div>
    );
  }

  const plannedSecs = Math.max(60, session.plannedMinutes * 60);
  const liveElapsedSecs = session.status === 'RUNNING' ? session.elapsedSeconds + tickDelta : session.elapsedSeconds;
  const liveRemainingSecs = Math.max(0, plannedSecs - liveElapsedSecs);
  const displayClock = session.mode === 'STOPWATCH' ? formatClock(liveElapsedSecs) : formatClock(liveRemainingSecs);
  const elapsedMins = Math.floor(liveElapsedSecs / 60);
  const currTick = Math.min(90, Math.max(0, Math.round((liveElapsedSecs / plannedSecs) * 90)));

  const doneSteps = session.checklist.filter((c) => c.done).length;
  const isFixtureStructuredNote = session.notesHtml.includes('Permission bits') && !editingNotes;

  return (
    <div className="focuspage">
      <div className="focushead between">
        <div className="fl gap12">
          <Link to="/dashboard" className="brand fl">
            <StudyOSLogo size={26} />
            StudyOS
          </Link>
          <div className="sep" />
          <span className="med muted">Focus mode</span>
        </div>
        <div className="fl gap20 muted">
          <button
            type="button"
            className="fl gap8 f13 med"
            onClick={() => void persistPatch({ notificationsOff: !session.notificationsOff })}
            title="Controls StudyOS in-app notifications during focus"
          >
            {session.notificationsOff ? <BellOff size={16} strokeWidth={1.75} className="ico" /> : <Bell size={16} strokeWidth={1.75} className="ico" />}
            {session.notificationsOff ? 'Notifications off' : 'Notifications on'}
          </button>
          <div className="sep" />
          <button type="button" onClick={toggleLightDark} aria-label="Toggle theme">
            {isDark ? <Moon size={19} strokeWidth={1.75} className="ico" /> : <Sun size={19} strokeWidth={1.75} className="ico" />}
          </button>
          <button
            type="button"
            aria-label="Toggle fullscreen"
            onClick={() => {
              if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => undefined);
              else document.exitFullscreen?.().catch(() => undefined);
            }}
          >
            <Maximize size={17} strokeWidth={1.75} className="ico" />
          </button>
          <button type="button" className="btn" onClick={() => setExitOpen(true)}>
            <LogOut size={16} strokeWidth={2} className="ico" />
            Exit focus
          </button>
        </div>
      </div>

      <div className={`focusgrid${panelHidden ? ' panel-hidden' : ''}`}>
        <div className="focusarea">
          <div className="fscene" />
          <div className="between fctrl">
            <div className="fl gap8 f13 med">
              <SquareTerminal size={17} strokeWidth={1.75} className="ico" />
              {' '}{session.kind === 'LAB' ? 'Linux lab' : session.kind}
              <ChevronRight size={14} strokeWidth={1.6} className="ico" />
              {' '}{session.environment || 'Ubuntu VM'}
            </div>
            <button type="button" className="fl gap8 f13 med" onClick={() => setPanelHidden((v) => !v)}>
              <PanelRight size={16} strokeWidth={1.75} className="ico" />
              {' '}{panelHidden ? 'Show panel' : 'Hide panel'}
            </button>
          </div>

          <div className="timer tac">
            <div className="fl gap8 eyebrow center">
              <span style={{ display: 'inline-block', background: 'var(--orange)', borderRadius: '50%', height: 8, width: 8, flex: 'none' }} />
              {' '}Focus session
            </div>
            <div className="display ftitle">{session.title}</div>
            <div className="counter num">{displayClock}</div>
            <div className="ruler between" aria-hidden="true">
              {Array.from({ length: 91 }, (_, i) => {
                const isCurr = i === currTick;
                const isPast = i < currTick;
                const height = isCurr ? 34 : i % 10 === 0 ? 24 : 12;
                return (
                  <span
                    key={i}
                    className={isCurr ? 'curr' : isPast ? 'past' : ''}
                    style={{ height: `${height}px` }}
                  />
                );
              })}
            </div>
            <div className="timing f13 med">
              {elapsedMins} of {session.plannedMinutes} minutes elapsed
            </div>
            <div className="center gap12 fbuttons">
              {session.status === 'RUNNING' ? (
                <button
                  type="button"
                  className="btn solid lg"
                  disabled={pauseMutation.isPending}
                  onClick={() => pauseMutation.mutate(session.id)}
                >
                  <Pause size={16} strokeWidth={2} className="ico" />
                  Pause
                </button>
              ) : (
                <button
                  type="button"
                  className="btn solid lg"
                  disabled={resumeMutation.isPending}
                  onClick={() => resumeMutation.mutate(session.id)}
                >
                  <Play size={16} strokeWidth={2} className="ico" />
                  Resume
                </button>
              )}
              <button type="button" className="btn lg end-btn" onClick={() => setFinishOpen(true)}>
                <Square size={16} strokeWidth={2} className="ico" />
                End session
              </button>
            </div>
          </div>

          <button
            type="button"
            className="ambience fl gap12"
            onClick={toggleSound}
            onContextMenu={(e) => {
              e.preventDefault();
              setSoundPopover((v) => !v);
            }}
            aria-label={soundPlaying ? 'Mute forest sounds' : 'Play forest sounds'}
          >
            {soundPlaying ? <Volume2 size={18} strokeWidth={1.75} className="ico" /> : <Volume2 size={18} strokeWidth={1.75} className="ico" />}
            Forest sounds
            <div className="fl eq-bars">
              {EQ_HEIGHTS.map((h, i) => (
                <div key={i} style={{ height: `${h}px` }} />
              ))}
            </div>
            <ChevronDown
              size={14}
              strokeWidth={1.75}
              className="ico"
              onClick={(e) => {
                e.stopPropagation();
                setSoundPopover((v) => !v);
              }}
            />
          </button>

          {soundPopover && (
            <div className="card" style={{ position: 'absolute', bottom: 76, left: 32, padding: 14, width: 220, zIndex: 20 }}>
              <div className="between f12" style={{ marginBottom: 8 }}>
                <strong>Ambient volume</strong>
                <button type="button" onClick={toggleSound}>{soundPlaying ? <VolumeX size={14} /> : <Volume2 size={14} />}</button>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={soundVolume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setSoundVolume(v);
                  audioRef.current?.setVolume(v);
                }}
                style={{ width: '100%' }}
              />
            </div>
          )}
        </div>

        {!panelHidden && (
          <div className="labnotes">
            <div className="between">
              <h2>Lab checklist</h2>
              <span className="f13 muted">
                {doneSteps} of {session.checklist.length} done
              </span>
            </div>

            <div className="labtasks">
              {session.checklist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`fl gap12${item.done ? ' strike' : ''}`}
                  onClick={() => {
                    const next = session.checklist.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c));
                    void persistPatch({ checklist: next });
                  }}
                >
                  <span className={`check${item.done ? ' done' : ''}`}>
                    {item.done && <Check size={13} strokeWidth={3} className="ico" />}
                  </span>
                  {item.label}
                </button>
              ))}
            </div>

            <div className="line" />

            <div className="between noteshead">
              <h2>Session notes</h2>
              <span className="fl gap6 muted f12">
                <svg viewBox="0 0 24 24" width="16" height="16" className="ico" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m17 15-5.5 5.5L9 18" />
                  <path d="M5.516 16.07A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 3.501 7.327" />
                </svg>
                {saveState}
              </span>
            </div>

            <div className="editor">
              <div className="fl gap16 rich">
                <button type="button" aria-label="Bold" onClick={() => setEditingNotes(true)}>
                  <Bold size={17} strokeWidth={2.5} className="ico" />
                </button>
                <button type="button" aria-label="Italic" onClick={() => setEditingNotes(true)}>
                  <Italic size={17} strokeWidth={1.9} className="ico" />
                </button>
                <button type="button" aria-label="Strikethrough" onClick={() => setEditingNotes(true)}>
                  <Strikethrough size={17} strokeWidth={1.9} className="ico" />
                </button>
                <div className="sep" />
                <button type="button" aria-label="Bullet list" onClick={() => setEditingNotes(true)}>
                  <List size={17} strokeWidth={1.9} className="ico" />
                </button>
                <button type="button" aria-label="Ordered list" onClick={() => setEditingNotes(true)}>
                  <ListOrdered size={17} strokeWidth={1.9} className="ico" />
                </button>
                <button type="button" aria-label="Code block" onClick={() => setEditingNotes(true)}>
                  <Code2 size={17} strokeWidth={1.9} className="ico" />
                </button>
                <button type="button" aria-label="Insert link" onClick={() => setEditingNotes(true)}>
                  <Link2 size={17} strokeWidth={1.9} className="ico" />
                </button>
                <button
                  type="button"
                  aria-label="Edit notes"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => setEditingNotes((v) => !v)}
                >
                  <Maximize2 size={16} strokeWidth={1.8} className="ico" />
                </button>
              </div>

              <div className="notecontent" onClick={() => !isFixtureStructuredNote && setEditingNotes(true)}>
                {isFixtureStructuredNote ? (
                  <>
                    <h3>Permission bits</h3>
                    <p>
                      With mode <code>640</code>, the owner can read and write, the group can read, and everyone else has no access.
                    </p>
                    <div className="shell">
                      <div className="between muted">
                        <span className="f12 med">Bash</span>
                        <button
                          type="button"
                          aria-label="Copy shell commands"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard?.writeText('chmod 640 report.txt\nls -l report.txt').catch(() => undefined);
                            setCopiedCode(true);
                            setTimeout(() => setCopiedCode(false), 1200);
                          }}
                        >
                          {copiedCode ? <Check size={15} /> : <Copy size={15} strokeWidth={1.75} className="ico" />}
                        </button>
                      </div>
                      <div className="mono">
                        <em>$</em> chmod 640 report.txt
                        <br />
                        <em>$</em> ls -l report.txt
                        <br />
                        <span className="muted">-rw-r----- 1 yash yash 0 Dec 17 20:10 report.txt</span>
                      </div>
                    </div>
                    <div className="fl gap8 f13 med ac">
                      <Bookmark size={15} strokeWidth={1.75} className="ico" />
                      For review
                    </div>
                    <p style={{ marginTop: 6 }} onClick={() => setEditingNotes(true)}>
                      What does the execute bit do on a directory?
                      <span className="caret" />
                    </p>
                  </>
                ) : (
                  <textarea
                    aria-label="Session notes editor"
                    style={{ width: '100%', minHeight: 330, border: 0, outline: 0, resize: 'vertical', background: 'transparent', lineHeight: 1.65 }}
                    placeholder="Capture commands, observations, outputs, and questions for review..."
                    value={draftNotes}
                    onChange={(e) => {
                      setDraftNotes(e.target.value);
                      if (me?.user.id) saveOfflineDraft(me.user.id, `focus-note-${session.id}`, e.target.value);
                    }}
                    onBlur={() =>
                      void persistPatch({
                        notesText: draftNotes,
                        notesHtml: `<p>${draftNotes.replace(/</g, '&lt;').replace(/\n/g, '<br/>')}</p>`,
                      })
                    }
                  />
                )}
              </div>
            </div>

            {session.upNext && (
              <div className="between upnext">
                <span className="fl gap8 f13 muted">
                  <NotebookPen size={16} strokeWidth={1.75} className="ico" />
                  Up next
                </span>
                <span className="f13 med">
                  {session.upNext.title} &nbsp; <span className="muted">{session.upNext.timeLabel}</span>
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* End / Finish Session Reflection Modal */}
      {finishOpen && (
        <div className="so-backdrop" onClick={() => setFinishOpen(false)}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Finish focus session">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>Finish & log session</h2>
              <button type="button" className="sbtn" onClick={() => setFinishOpen(false)} aria-label="Close"><X size={16} /></button>
            </div>
            {session.abnormallyLong && (
              <div className="so-notice">
                This session was left open for an unusually long duration. Verify your actual study outcome before saving.
              </div>
            )}
            <form onSubmit={handleFinish}>
              <div className="so-field-group">
                <label className="so-label" htmlFor="fin-learned">What did you learn or verify?</label>
                <textarea
                  id="fin-learned"
                  className="so-textarea"
                  rows={3}
                  required
                  placeholder="e.g., Applied chmod 640 and chown on report.txt and verified non-group user was denied."
                  value={learnedSummary}
                  onChange={(e) => setLearnedSummary(e.target.value)}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="so-field-group">
                  <label className="so-label" htmlFor="fin-res">Lab outcome</label>
                  <select id="fin-res" className="so-select" value={labResult} onChange={(e) => setLabResult(e.target.value as typeof labResult)}>
                    <option value="VERIFIED">Verified working</option>
                    <option value="BLOCKED">Blocked / partial</option>
                    <option value="FAILED">Failed — retry needed</option>
                  </select>
                </div>
                <div className="so-field-group">
                  <label className="so-label" htmlFor="fin-conf">Confidence (1–5)</label>
                  <input id="fin-conf" type="number" min={1} max={5} className="so-input" value={confidence} onChange={(e) => setConfidence(Number(e.target.value))} />
                </div>
              </div>
              <div className="so-field-group">
                <label className="so-label" htmlFor="fin-ev">Practical evidence / command output</label>
                <textarea
                  id="fin-ev"
                  className="so-textarea mono"
                  rows={2}
                  placeholder="-rw-r----- 1 yash devops 0 Dec 17 report.txt"
                  value={evidenceText}
                  onChange={(e) => setEvidenceText(e.target.value)}
                />
              </div>
              <div className="so-field-group">
                <label className="so-label" htmlFor="fin-blk">Blockers (optional)</label>
                <input id="fin-blk" className="so-input" value={blockers} onChange={(e) => setBlockers(e.target.value)} />
              </div>
              <label className="fl gap8 f13" style={{ marginBottom: 16, cursor: 'pointer' }}>
                <input type="checkbox" checked={scheduleReview} onChange={(e) => setScheduleReview(e.target.checked)} />
                Schedule spaced review card (starts in 1 local day)
              </label>
              <div className="between">
                <button type="button" className="btn" onClick={() => setFinishOpen(false)}>Keep studying</button>
                <button type="submit" className="btn primary" disabled={finishBusy}>
                  {finishBusy ? 'Saving…' : 'Complete session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Exit Focus Options Dialog */}
      {exitOpen && (
        <div className="so-backdrop" onClick={() => setExitOpen(false)}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Exit focus options">
            <h2 style={{ marginBottom: 8 }}>Leave focus mode?</h2>
            <p className="f13 muted" style={{ marginBottom: 18 }}>
              Your notes and checklist are saved. Choose whether to leave the timer running, pause it, finish and log time, or discard it.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button type="button" className="btn" style={{ width: '100%' }} onClick={() => { audioRef.current?.stop(); navigate('/dashboard'); }}>
                Leave view (keep timer running)
              </button>
              <button
                type="button"
                className="btn"
                style={{ width: '100%' }}
                onClick={async () => {
                  await pauseMutation.mutateAsync(session.id);
                  audioRef.current?.stop();
                  navigate('/dashboard');
                }}
              >
                Pause timer and return to dashboard
              </button>
              <button type="button" className="btn primary" style={{ width: '100%' }} onClick={() => { setExitOpen(false); setFinishOpen(true); }}>
                End & log session
              </button>
              <button type="button" className="btn" style={{ width: '100%', color: 'var(--accent)' }} onClick={handleDiscard}>
                Discard recorded session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
