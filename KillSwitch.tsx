'use client';

import { FormEvent, useState } from 'react';
import { mmss } from '@/lib/format';

interface Props {
  solved: number;
  finished: boolean;
  effectiveSeconds: number;
  roundOpen: boolean;
  onChanged: () => Promise<void>;
}

export default function KillSwitch({ solved, finished, effectiveSeconds, roundOpen, onChanged }: Props) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || code.length !== 6) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/verify-killswitch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setNotice(data.error ?? 'Could not check the code.');
      else if (!data.correct) setNotice('Code rejected. Re-read the assembled picture and check every card is in place.');
      await onChanged();
    } catch {
      setNotice('Network error. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  if (finished) {
    return (
      <section className="border-2 border-gold bg-gold p-5 text-deep">
        <h2 className="font-display text-3xl font-extrabold">Kill-switch engaged</h2>
        <p className="mt-1">Your clock has stopped. Hand your envelope to an organizer.</p>
        <p className="mt-4 text-sm font-bold">Final time with penalties</p>
        <p className="font-display text-6xl font-extrabold tabular-nums leading-none">{mmss(effectiveSeconds)}</p>
      </section>
    );
  }

  const unlocked = solved === 9 && roundOpen;

  return (
    <section className="border-2 border-trace bg-plate">
      <div className={`h-3 ${unlocked ? 'bg-gold' : 'hatch'}`} aria-hidden="true" />
      <div className="p-5">
        <h2 className="font-display text-3xl font-bold">Kill-switch</h2>
        {unlocked ? (
          <form onSubmit={submit} className="mt-3 space-y-3">
            <label htmlFor="killcode" className="block text-sm text-dim">
              Enter the 6-character code from the finished picture
            </label>
            <input
              id="killcode"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              maxLength={6}
              autoComplete="off"
              spellCheck={false}
              className="field text-center font-display text-5xl font-bold tracking-[0.25em]"
            />
            {notice && (
              <p role="alert" className="border-2 border-fault px-3 py-2 text-fault">
                {notice}
              </p>
            )}
            <button type="submit" disabled={busy || code.length !== 6} className="btn w-full">
              Stop my clock
            </button>
          </form>
        ) : (
          <div className="mt-2 space-y-3">
            <p className="text-dim">
              {!roundOpen
                ? 'The round is not accepting answers.'
                : `Solve all nine cards and lay them on the mat to reveal the code. ${solved} of 9 solved.`}
            </p>
            <div className="flex gap-1.5" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-12 flex-1 border-2 border-dashed border-trace" />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
