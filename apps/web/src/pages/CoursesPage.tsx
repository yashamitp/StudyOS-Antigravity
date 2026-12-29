import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, BookOpen, Check, Clock, Play, Plus, Video } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface CourseLesson {
  id: string;
  title: string;
  url: string | null;
  videoId: string | null;
  durationSeconds: number;
  lastPositionSec: number;
  completed: boolean;
  unavailable: boolean;
  timestampsJson: string;
}

interface CourseItem {
  id: string;
  title: string;
  provider: string;
  url: string | null;
  totalSeconds: number;
  remainingSeconds: number;
  progressPercent: number;
  lessons: CourseLesson[];
}

export function CoursesPage() {
  const queryClient = useQueryClient();
  const [courseTitle, setCourseTitle] = useState('');
  const [courseUrl, setCourseUrl] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonUrl, setLessonUrl] = useState('');
  const [lessonMinutes, setLessonMinutes] = useState(20);
  const [ytNotice, setYtNotice] = useState('');
  const [activeEmbedId, setActiveEmbedId] = useState<string | null>(null);
  const [tsSec, setTsSec] = useState(120);
  const [tsNote, setTsNote] = useState('');

  const { data } = useQuery<{ courses: CourseItem[] }>({
    queryKey: ['courses'],
    queryFn: () => apiFetch('/api/courses'),
  });

  const { data: resData } = useQuery<{
    resources: Array<{ id: string; title: string; subtitle: string | null; url: string | null; kind: string }>;
  }>({
    queryKey: ['resources'],
    queryFn: () => apiFetch('/api/resources'),
  });

  const courses = data?.courses ?? [];
  const selectedCourse = courses.find((c) => c.id === selectedCourseId) ?? courses[0] ?? null;

  async function handleCreateCourse(e: FormEvent) {
    e.preventDefault();
    if (!courseTitle.trim()) return;
    const res = await apiFetch<{ course: { id: string } }>('/api/courses', {
      method: 'POST',
      json: { title: courseTitle.trim(), url: courseUrl.trim() || undefined },
    });
    setCourseTitle('');
    setCourseUrl('');
    setSelectedCourseId(res.course.id);
    queryClient.invalidateQueries({ queryKey: ['courses'] });
  }

  async function handleLookupYoutube() {
    if (!lessonUrl.trim()) return;
    const res = await apiFetch<{ title?: string; message?: string }>('/api/resources/youtube-metadata', {
      method: 'POST',
      json: { url: lessonUrl.trim() },
    });
    if (res.title) setLessonTitle(res.title);
    if (res.message) setYtNotice(res.message);
  }

  async function handleAddLesson(e: FormEvent) {
    e.preventDefault();
    if (!selectedCourse || !lessonTitle.trim()) return;
    await apiFetch(`/api/courses/${selectedCourse.id}/lessons`, {
      method: 'POST',
      json: {
        title: lessonTitle.trim(),
        url: lessonUrl.trim() || undefined,
        durationSeconds: Math.max(60, lessonMinutes * 60),
      },
    });
    setLessonTitle('');
    setLessonUrl('');
    queryClient.invalidateQueries({ queryKey: ['courses'] });
  }

  return (
    <>
      <div className="title between">
        <div>
          <h1>Courses & Resources</h1>
          <div className="under">
            Manual URL entry, YouTube playlists, per-video timestamp notes & resume tracking without paid APIs
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.5fr)', gap: 20 }}>
        {/* Left: Courses list + create */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={handleCreateCourse} className="card" style={{ padding: 18 }}>
            <h3 style={{ marginBottom: 10 }}>Add course or playlist</h3>
            <div className="so-field-group">
              <input className="so-input" required placeholder="Course / playlist title" value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} />
            </div>
            <div className="so-field-group">
              <input className="so-input" type="url" placeholder="Optional URL (YouTube / docs)" value={courseUrl} onChange={(e) => setCourseUrl(e.target.value)} />
            </div>
            <button type="submit" className="btn primary sm"><Plus size={14} /> Add course</button>
          </form>

          <div className="card" style={{ padding: 18 }}>
            <h3 style={{ marginBottom: 10 }}>Your courses</h3>
            {courses.length === 0 ? (
              <p className="f13 muted">No courses yet. Add one above to track lessons and timestamps.</p>
            ) : (
              courses.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCourseId(c.id)}
                  className="card"
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: 12,
                    marginBottom: 8,
                    background: c.id === selectedCourse?.id ? 'var(--peach)' : 'var(--paper)',
                    borderColor: c.id === selectedCourse?.id ? 'var(--peachline)' : 'var(--border)',
                  }}
                >
                  <div className="between">
                    <strong className="f13">{c.title}</strong>
                    <span className="f12 ac num">{c.progressPercent}%</span>
                  </div>
                  <div className="f12 muted" style={{ marginTop: 4 }}>
                    {c.lessons.length} lessons · {Math.round(c.remainingSeconds / 60)}m remaining
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="card" style={{ padding: 18 }}>
            <h3 style={{ marginBottom: 10 }}>Saved bookmarks & docs</h3>
            {(resData?.resources ?? []).map((r) => (
              <div key={r.id} className="between" style={{ padding: '8px 0', borderTop: '1px solid var(--line)' }}>
                <div className="fl gap8">
                  <BookOpen size={15} className="muted" />
                  <div>
                    <div className="f13 med">{r.title}</div>
                    <div className="f12 muted">{r.subtitle || r.kind}</div>
                  </div>
                </div>
                {r.url && (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="muted">
                    <ArrowUpRight size={15} />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right: Selected course lessons & on-demand player */}
        <div className="card" style={{ padding: 22 }}>
          {selectedCourse ? (
            <>
              <div className="between" style={{ marginBottom: 14 }}>
                <div>
                  <h2>{selectedCourse.title}</h2>
                  <div className="f12 muted" style={{ marginTop: 4 }}>
                    Progress: {selectedCourse.progressPercent}% · Remaining: {Math.round(selectedCourse.remainingSeconds / 60)} min
                  </div>
                </div>
              </div>

              <form onSubmit={handleAddLesson} className="card" style={{ padding: 14, marginBottom: 16, background: 'var(--soft)' }}>
                <div className="fl gap8" style={{ flexWrap: 'wrap', marginBottom: 8 }}>
                  <input className="so-input grow" placeholder="Lesson title" required value={lessonTitle} onChange={(e) => setLessonTitle(e.target.value)} />
                  <input type="number" min={1} max={300} className="so-input" style={{ width: 90 }} value={lessonMinutes} onChange={(e) => setLessonMinutes(Number(e.target.value))} aria-label="Minutes" />
                </div>
                <div className="fl gap8" style={{ flexWrap: 'wrap' }}>
                  <input className="so-input grow" type="url" placeholder="YouTube or lesson URL (optional)" value={lessonUrl} onChange={(e) => setLessonUrl(e.target.value)} />
                  <button type="button" className="btn sm" onClick={handleLookupYoutube}>Fetch metadata</button>
                  <button type="submit" className="btn primary sm">Add lesson</button>
                </div>
                {ytNotice && <div className="f12 muted" style={{ marginTop: 8 }}>{ytNotice}</div>}
              </form>

              {selectedCourse.lessons.map((l) => {
                const timestamps = JSON.parse(l.timestampsJson || '[]') as Array<{ seconds: number; note: string }>;
                return (
                  <div key={l.id} className="card" style={{ padding: 14, marginBottom: 10 }}>
                    <div className="between gap8">
                      <div className="fl gap10">
                        <button
                          type="button"
                          className={`check${l.completed ? ' done' : ''}`}
                          onClick={async () => {
                            await apiFetch(`/api/lessons/${l.id}`, { method: 'PATCH', json: { completed: !l.completed } });
                            queryClient.invalidateQueries({ queryKey: ['courses'] });
                          }}
                        >
                          {l.completed && <Check size={13} strokeWidth={3} />}
                        </button>
                        <div>
                          <div className={l.completed ? 'strike' : 'strong'}>{l.title}</div>
                          <div className="f12 muted fl gap8">
                            <Clock size={12} /> {Math.round(l.durationSeconds / 60)}m · Position {Math.floor(l.lastPositionSec / 60)}:{String(l.lastPositionSec % 60).padStart(2, '0')}
                            {l.unavailable && <span className="ac">· Unavailable</span>}
                          </div>
                        </div>
                      </div>
                      <div className="fl gap6">
                        {l.videoId && (
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => setActiveEmbedId((cur) => (cur === l.id ? null : l.id))}
                          >
                            <Play size={13} /> {activeEmbedId === l.id ? 'Hide player' : 'Embed player'}
                          </button>
                        )}
                        {l.url && (
                          <a href={l.url} target="_blank" rel="noopener noreferrer" className="btn sm">
                            <Video size={13} /> Open
                          </a>
                        )}
                      </div>
                    </div>

                    {activeEmbedId === l.id && l.videoId && (
                      <div style={{ marginTop: 12 }}>
                        <iframe
                          title={l.title}
                          width="100%"
                          height="300"
                          src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(l.videoId)}?start=${l.lastPositionSec}`}
                          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          style={{ border: 0, borderRadius: 8 }}
                        />
                      </div>
                    )}

                    {/* Timestamp notes */}
                    <div style={{ marginTop: 10 }}>
                      {timestamps.map((t, idx) => (
                        <div key={idx} className="f12 muted" style={{ padding: '2px 0' }}>
                          <span className="mono ac">{Math.floor(t.seconds / 60)}:{String(t.seconds % 60).padStart(2, '0')}</span> — {t.note}
                        </div>
                      ))}
                      <div className="fl gap6" style={{ marginTop: 6 }}>
                        <input
                          type="number"
                          min={0}
                          className="so-input"
                          style={{ width: 80, padding: '4px 8px' }}
                          value={tsSec}
                          onChange={(e) => setTsSec(Number(e.target.value))}
                          placeholder="Sec"
                        />
                        <input
                          className="so-input grow"
                          style={{ padding: '4px 8px' }}
                          placeholder="Add timestamp note..."
                          value={tsNote}
                          onChange={(e) => setTsNote(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn sm"
                          onClick={async () => {
                            if (!tsNote.trim()) return;
                            await apiFetch(`/api/lessons/${l.id}`, {
                              method: 'PATCH',
                              json: { lastPositionSec: tsSec, timestamps: [...timestamps, { seconds: tsSec, note: tsNote.trim() }] },
                            });
                            setTsNote('');
                            queryClient.invalidateQueries({ queryKey: ['courses'] });
                          }}
                        >
                          Save note
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </>
          ) : (
            <p className="muted f13">Select or create a course on the left to manage lessons and timestamped notes.</p>
          )}
        </div>
      </div>
    </>
  );
}
