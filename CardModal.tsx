'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import type { CardView } from '@/lib/types';
import MatGrid from './MatGrid';
import RichText from './RichText';

interface Props {
  card: CardView;
  placed: Record<string, string>;
  locked: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

async function post(url: string, payload: unknown) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

export default function CardModal({ card, placed, locked, onClose, onChanged }: Props) {
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
      if (armTimer.current) clearTimeout(armTimer.current);
    };
  }, [onClose]);

  const hintsTaken = card.hints.length;
  const canHint = !locked && !card.solved && hintsTaken < 2;

  async function takeHint() {
    if (!canHint || busy) return;
    // Two taps on purpose: the first arms the button, the second pays the penalty.
    if (!armed) {
      setArmed(true);
      armTimer.current = setTimeout(() => setArmed(false), 4000);
      return;
    }
    if (armTimer.current) clearTimeout(armTimer.current);
    setArmed(false);
    setBusy(true);
    setNotice(null);
    try {
      const { ok, data } = await post('/api/hint', { card: card.id });
      if (!ok) setNotice(data.error ?? 'Could not unlock the hint.');
      await onChanged();
    } catch {
      setNotice('Network error. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || locked || card.solved || !answer.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const { ok, data } = await post('/api/verify-card', { card: card.id, answer });
      if (!ok) {
        setNotice(data.error ?? 'Could not check the answer.');
      } else if (data.correct) {
        setAnswer('');
        await onChanged();
      } else {
        setNotice('That is not the answer. Check your working and try again.');
      }
    } catch {
      setNotice('Network error. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  const hintLabel = card.solved
    ? 'Card solved'
    : hintsTaken >= 2
      ? 'No hints left'
      : armed
        ? 'Press again to confirm +60s'
        : hintsTaken === 0
          ? 'Need a Hint? (+60s Penalty)'
          : 'Need another hint? (+60s Penalty)';

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-deep/90 sm:items-center sm:p-6" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="card-title"
        onMouseDown={(e) => e.stopPropagation()}
        className="corners max-h-[100dvh] w-full max-w-2xl overflow-y-auto border-2 border-trace bg-mask"
      >
        <header className="flex items-stretch justify-between border-b-2 border-trace bg-plate">
          <div className="flex items-center gap-4 px-5 py-3">
            <span className="font-display text-6xl font-extrabold leading-none text-gold">{card.id}</span>
            <div>
              <h2 id="card-title" className="font-display text-2xl font-bold leading-tight">
                {card.title}
              </h2>
              <p className="text-sm text-dim">{card.domain}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border-l-2 border-trace px-6 font-display text-xl font-bold text-dim hover:bg-silk hover:text-deep"
          >
            Close
          </button>
        </header>

        <div className="space-y-6 p-5 sm:p-7">
          <p className="text-xl leading-relaxed sm:text-2xl">
            <RichText text={card.clue} />
          </p>

          {hintsTaken > 0 && (
            <ol className="space-y-2">
              {card.hints.map((h, i) => (
                <li key={i} className="border-l-4 border-fault bg-deep px-4 py-3">
                  <p className="text-sm text-fault">Hint {i + 1}</p>
                  <p className="text-lg">
                    <RichText text={h} />
                  </p>
                </li>
              ))}
            </ol>
          )}

          {card.solved && card.coord ? (
            <div className="flex flex-wrap items-center gap-6 border-2 border-gold bg-plate p-5">
              <MatGrid placed={placed} highlight={card.coord} />
              <div>
                <p className="text-sm text-dim">Solved. Put card {card.id} here on your mat.</p>
                <p className="font-display text-5xl font-extrabold text-gold">
                  Row {card.coord.row}, Col {card.coord.col}
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              <label htmlFor="answer" className="block text-sm text-dim">
                Your answer
              </label>
              <div className="flex gap-3">
                <input
                  id="answer"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  disabled={locked || busy}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder={locked ? 'Round is not accepting answers' : 'Type it here'}
                  className="field flex-1 font-mono"
                />
                <button type="submit" disabled={locked || busy || !answer.trim()} className="btn">
                  Check
                </button>
              </div>
            </form>
          )}

          {notice && (
            <p role="alert" className="border-2 border-fault px-4 py-3 text-fault">
              {notice}
            </p>
          )}

          {!card.solved && (
            <button
              type="button"
              onClick={takeHint}
              disabled={!canHint || busy}
              aria-live="polite"
              className={`btn w-full ${armed ? 'btn-danger' : 'btn-ghost'}`}
            >
              {hintLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
