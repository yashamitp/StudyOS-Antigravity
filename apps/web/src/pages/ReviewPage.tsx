import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, GraduationCap, Layers, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface DeckItem {
  id: string;
  title: string;
  subjectName: string;
  totalCards: number;
  dueCount: number;
  weakCount: number;
}

interface ReviewCardItem {
  id: string;
  deckId: string;
  front: string;
  back: string;
  hint: string | null;
  stepIndex: number;
  dueDate: string;
  lapses: number;
  deck: { id: string; title: string; subjectName: string };
}

const RATINGS = [
  { key: 'FORGOT', label: 'Forgot (1d + retry)', tone: 'var(--accent)' },
  { key: 'DIFFICULT', label: 'Difficult (-1 step)', tone: 'var(--gold)' },
  { key: 'PARTIAL', label: 'Partial (hold)', tone: 'var(--sub)' },
  { key: 'EASY', label: 'Easy (+1 step)', tone: 'var(--blue)' },
  { key: 'MASTERED', label: 'Mastered (+2 steps)', tone: 'var(--g)' },
] as const;

export function ReviewPage() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const deckId = params.get('deck') || '';
  const [weakOnly, setWeakOnly] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [lastRatedCardId, setLastRatedCardId] = useState<string | null>(null);
  const [retryQueue, setRetryQueue] = useState<ReviewCardItem[]>([]);
  const [feedback, setFeedback] = useState('');

  // Create modals
  const [newDeckOpen, setNewDeckOpen] = useState(false);
  const [newCardOpen, setNewCardOpen] = useState(false);
  const [deckTitle, setDeckTitle] = useState('');
  const [deckSubject, setDeckSubject] = useState('Linux');
  const [cardDeckId, setCardDeckId] = useState('');
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');

  const { data: decksData } = useQuery<{ decks: DeckItem[] }>({
    queryKey: ['review-decks'],
    queryFn: () => apiFetch('/api/reviews/decks'),
  });

  const qs = new URLSearchParams();
  if (deckId) qs.set('deckId', deckId);
  if (weakOnly) qs.set('weakOnly', 'true');

  const { data: queueData, refetch: refetchQueue } = useQuery<{
    todayKey: string;
    cards: ReviewCardItem[];
    intervals: number[];
  }>({
    queryKey: ['review-queue', deckId, weakOnly],
    queryFn: () => apiFetch(`/api/reviews/queue?${qs.toString()}`),
  });

  const decks = decksData?.decks ?? [];
  const cards = [...(queueData?.cards ?? []), ...retryQueue];
  const currentCard = cards[0] ?? null;

  async function handleRate(rating: (typeof RATINGS)[number]['key']) {
    if (!currentCard) return;
    const isRetry = retryQueue.some((c) => c.id === currentCard.id && !(queueData?.cards ?? []).some((q) => q.id === currentCard.id));
    if (isRetry) {
      setRetryQueue((prev) => prev.slice(1));
      setRevealed(false);
      setFeedback('In-session retry complete.');
      return;
    }

    const res = await apiFetch<{ intervalDays: number; retryInSession: boolean; card: { dueDate: string } }>(
      `/api/cards/${currentCard.id}/rate`,
      {
        method: 'POST',
        json: { rating, idempotencyKey: `rate-${currentCard.id}-${Date.now()}` },
      }
    );
    setLastRatedCardId(currentCard.id);
    setRevealed(false);
    if (res.retryInSession) {
      setRetryQueue((prev) => [...prev, currentCard]);
      setFeedback('Marked Forgot — reset to 1 day and queued for an in-session retry.');
    } else {
      setFeedback(`Scheduled next review in ${res.intervalDays} day(s) (${res.card.dueDate}).`);
    }
    queryClient.invalidateQueries({ queryKey: ['review-decks'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['me'] });
    void refetchQueue();
  }

  async function handleUndo() {
    if (!lastRatedCardId) return;
    await apiFetch(`/api/cards/${lastRatedCardId}/undo`, { method: 'POST' });
    setLastRatedCardId(null);
    setFeedback('Undid most recent card rating.');
    queryClient.invalidateQueries({ queryKey: ['review-decks'] });
    void refetchQueue();
  }

  async function handleCreateDeck(e: FormEvent) {
    e.preventDefault();
    if (!deckTitle.trim()) return;
    await apiFetch('/api/reviews/decks', { method: 'POST', json: { title: deckTitle.trim(), subjectName: deckSubject } });
    setDeckTitle('');
    setNewDeckOpen(false);
    queryClient.invalidateQueries({ queryKey: ['review-decks'] });
  }

  async function handleCreateCard(e: FormEvent) {
    e.preventDefault();
    const targetDeck = cardDeckId || deckId || decks[0]?.id;
    if (!targetDeck || !cardFront.trim() || !cardBack.trim()) return;
    await apiFetch('/api/reviews/cards', {
      method: 'POST',
      json: { deckId: targetDeck, front: cardFront.trim(), back: cardBack.trim() },
    });
    setCardFront('');
    setCardBack('');
    setNewCardOpen(false);
    queryClient.invalidateQueries({ queryKey: ['review-decks'] });
    void refetchQueue();
  }

  return (
    <>
      <div className="title between">
        <div>
          <h1>Review</h1>
          <div className="under">
            Spaced recall intervals: {(queueData?.intervals ?? [1, 3, 7, 14, 30]).join(' · ')} days
            <span className="dot-sep" />
            {cards.length} card{cards.length === 1 ? '' : 's'} due
          </div>
        </div>
        <div className="fl gap10">
          <Link to="/interviews" className="btn">
            <GraduationCap size={16} /> Interview prep
          </Link>
          <button type="button" className="btn" onClick={() => setNewDeckOpen(true)}>
            <Plus size={15} /> New deck
          </button>
          <button type="button" className="btn primary" onClick={() => setNewCardOpen(true)}>
            <Plus size={15} /> Add card
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '300px minmax(0, 1fr)', gap: 20 }}>
        {/* Left Decks list */}
        <div className="card" style={{ padding: 14, alignSelf: 'start' }}>
          <div className="between" style={{ marginBottom: 10 }}>
            <strong className="f13">Revision decks</strong>
            <label className="fl gap6 f12 muted" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={weakOnly} onChange={(e) => setWeakOnly(e.target.checked)} />
              Weak only
            </label>
          </div>
          <button
            type="button"
            className="so-menu-item"
            style={{ background: !deckId ? 'var(--peach)' : undefined, marginBottom: 6 }}
            onClick={() => setParams({})}
          >
            <Layers size={15} /> All due decks
          </button>
          {decks.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setParams({ deck: d.id })}
              style={{
                width: '100%',
                textAlign: 'left',
                padding: 10,
                borderRadius: 8,
                marginBottom: 4,
                background: deckId === d.id ? 'var(--peach)' : 'transparent',
                border: deckId === d.id ? '1px solid var(--peachline)' : '1px solid var(--line)',
              }}
            >
              <div className="between">
                <strong className="f13">{d.title}</strong>
                <span className="so-badge">{d.dueCount} due</span>
              </div>
              <div className="f12 muted" style={{ marginTop: 2 }}>
                {d.subjectName} · {d.totalCards} total
              </div>
            </button>
          ))}
        </div>

        {/* Right Flashcard Review Stage */}
        <div className="card" style={{ padding: 28 }}>
          {feedback && (
            <div className="so-notice between" role="status" style={{ marginBottom: 16 }}>
              <span>{feedback}</span>
              {lastRatedCardId && (
                <button type="button" className="btn sm" onClick={handleUndo}>
                  <RotateCcw size={13} /> Undo rating
                </button>
              )}
            </div>
          )}

          {currentCard ? (
            <div>
              <div className="between" style={{ marginBottom: 18 }}>
                <span className="so-badge">{currentCard.deck.title} · {currentCard.deck.subjectName}</span>
                <div className="fl gap8">
                  <span className="f12 muted">Step {currentCard.stepIndex + 1} · Due {currentCard.dueDate}</span>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={async () => {
                      await apiFetch(`/api/cards/${currentCard.id}/snooze`, { method: 'POST', json: { days: 1 } });
                      setRevealed(false);
                      void refetchQueue();
                    }}
                  >
                    <Clock size={13} /> Snooze 1d
                  </button>
                </div>
              </div>

              <div className="card" style={{ padding: 28, background: 'var(--soft)', marginBottom: 18, minHeight: 160 }}>
                <div className="eyebrow muted" style={{ marginBottom: 10 }}>Prompt</div>
                <div style={{ fontSize: 18, fontWeight: 560, lineHeight: 1.5 }}>{currentCard.front}</div>
              </div>

              {!revealed ? (
                <button type="button" className="btn primary lg" onClick={() => setRevealed(true)}>
                  Show answer
                </button>
              ) : (
                <div>
                  <div className="card" style={{ padding: 24, marginBottom: 18, borderColor: 'var(--peachline)', background: 'var(--peach)' }}>
                    <div className="eyebrow ac" style={{ marginBottom: 8 }}>Answer</div>
                    <div style={{ fontSize: 15, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{currentCard.back}</div>
                  </div>
                  <div className="fl gap8" style={{ flexWrap: 'wrap' }}>
                    {RATINGS.map((r) => (
                      <button
                        key={r.key}
                        type="button"
                        className="btn"
                        style={{ borderColor: r.tone }}
                        onClick={() => void handleRate(r.key)}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: '44px 16px', textAlign: 'center' }}>
              <Sparkles size={26} className="ac" style={{ margin: '0 auto 10px' }} />
              <h2>All caught up!</h2>
              <p className="muted f13" style={{ marginTop: 6 }}>
                No revision cards are due right now. Add new flashcards or practice in Interview prep.
              </p>
            </div>
          )}
        </div>
      </div>

      {newDeckOpen && (
        <div className="so-backdrop" onClick={() => setNewDeckOpen(false)}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Create deck">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>New review deck</h2>
              <button type="button" className="sbtn" onClick={() => setNewDeckOpen(false)} aria-label="Close"><X size={16} /></button>
            </div>
            <form onSubmit={handleCreateDeck}>
              <div className="so-field-group">
                <label className="so-label">Deck title</label>
                <input className="so-input" required value={deckTitle} onChange={(e) => setDeckTitle(e.target.value)} placeholder="Kubernetes pods & probes" />
              </div>
              <div className="so-field-group">
                <label className="so-label">Subject</label>
                <input className="so-input" value={deckSubject} onChange={(e) => setDeckSubject(e.target.value)} />
              </div>
              <button type="submit" className="btn primary">Create deck</button>
            </form>
          </div>
        </div>
      )}

      {newCardOpen && (
        <div className="so-backdrop" onClick={() => setNewCardOpen(false)}>
          <div className="so-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Add card">
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>Add flashcard</h2>
              <button type="button" className="sbtn" onClick={() => setNewCardOpen(false)} aria-label="Close"><X size={16} /></button>
            </div>
            <form onSubmit={handleCreateCard}>
              <div className="so-field-group">
                <label className="so-label">Deck</label>
                <select className="so-select" value={cardDeckId || deckId || decks[0]?.id || ''} onChange={(e) => setCardDeckId(e.target.value)}>
                  {decks.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
              </div>
              <div className="so-field-group">
                <label className="so-label">Front (question)</label>
                <textarea className="so-textarea" rows={2} required value={cardFront} onChange={(e) => setCardFront(e.target.value)} />
              </div>
              <div className="so-field-group">
                <label className="so-label">Back (answer)</label>
                <textarea className="so-textarea" rows={3} required value={cardBack} onChange={(e) => setCardBack(e.target.value)} />
              </div>
              <button type="submit" className="btn primary">Save card</button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
