'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { mmss } from '@/lib/format';
import { ROUND_SECONDS, type RoundStatus } from '@/lib/types';
import { useServerClock } from '@/lib/useServerClock';

interface AdminTeam {
  code: string;
  name: string;
  solved: number;
  hints: number;
  penalty: number;
  finishedAt: string | null;
}

interface AdminState {
  round: { status: RoundStatus; endsAt: string | null };
  teams: AdminTeam[];
}

type Action = 'status' | 'start' | 'end' | 'reset';

export default function AdminPage() {
  const now = useServerClock();
  const [pin, setPin] = useState('');
  const [authed, setAuthed] = useState(false);
  const [data, setData] = useState<AdminState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const call = useCallback(async (pinValue: string, action: Action): Promise<boolean> => {
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinValue, action }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error ?? 'Request failed.');
        if (res.status === 401) {
          setAuthed(false);
          sessionStorage.removeItem('bw_admin_pin');
        }
        return false;
      }
      setData(body as AdminState);
      setError(null);
      return true;
    } catch {
      setError('Network error.');
      return false;
    }
  }, []);

  // Restore the PIN for this browser tab after a refresh.
  useEffect(() => {
    const saved = sessionStorage.getItem('bw_admin_pin');
    if (saved) {
      setPin(saved);
      call(saved, 'status').then((ok) => setAuthed(ok));
    }
  }, [call]);

  useEffect(() => {
    if (!authed) return;
    const id = setInterval(() => call(pin, 'status'), 3000);
    return () => clearInterval(id);
  }, [authed, pin, call]);

  async function unlock(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await call(pin, 'status');
    if (ok) {
      sessionStorage.setItem('bw_admin_pin', pin);
      setAuthed(true);
    }
    setBusy(false);
  }

  async function run(action: Exclude<Action, 'status'>) {
    if (action === 'start' && data?.round.status === 'ACTIVE' && !window.confirm('A round is already running. Restart the 15:00 clock for every team?')) return;
    if (action === 'end' && !window.confirm('End the round now? Teams can no longer submit answers.')) return;
    if (action === 'reset' && !window.confirm('Reset the game? This deletes every team and all progress.')) return;
    setBusy(true);
    await call(pin, action);
    setBusy(false);
  }

  if (!authed) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6">
        <form onSubmit={unlock} className="corners w-full max-w-md space-y-5 border-2 border-trace bg-plate p-8">
          <h1 className="font-display text-5xl font-bold">Organizer panel</h1>
          <div>
            <label htmlFor="pin" className="mb-2 block text-sm text-dim">
              Organizer PIN
            </label>
            <input
              id="pin"
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              autoComplete="off"
              className="field font-mono"
            />
          </div>
          {error && (
            <p role="alert" className="border-2 border-fault px-4 py-3 text-fault">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy || !pin} className="btn w-full">
            Unlock panel
          </button>
        </form>
      </main>
    );
  }

  const endsMs = data?.round.endsAt ? Date.parse(data.round.endsAt) : null;
  const status: RoundStatus = !data
    ? 'WAITING'
    : data.round.status === 'ACTIVE' && endsMs !== null && now !== null && now >= endsMs
      ? 'ENDED'
      : data.round.status;
  const secondsLeft =
    status === 'ACTIVE' && endsMs !== null && now !== null
      ? Math.max(0, Math.ceil((endsMs - now) / 1000))
      : status === 'ENDED'
        ? 0
        : ROUND_SECONDS;
  const teams = data?.teams ?? [];
  const finished = teams.filter((t) => t.finishedAt).length;

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-trace pb-4">
        <h1 className="font-display text-5xl font-extrabold">Organizer panel</h1>
        <Link href="/leaderboard" target="_blank" className="btn btn-ghost !py-2 !text-lg">
          Open scoreboard in a new tab
        </Link>
      </header>

      <section className="grid gap-px border-2 border-trace bg-trace md:grid-cols-3">
        <div className="bg-plate p-5">
          <p className="text-sm text-dim">Round</p>
          <p className="font-display text-5xl font-bold">
            {status === 'WAITING' ? 'Waiting' : status === 'ACTIVE' ? 'Running' : 'Closed'}
          </p>
        </div>
        <div className="bg-plate p-5">
          <p className="text-sm text-dim">Master clock</p>
          <p className={`font-display text-5xl font-bold tabular-nums ${status === 'ENDED' ? 'text-fault' : ''}`}>
            {mmss(secondsLeft)}
          </p>
        </div>
        <div className="bg-plate p-5">
          <p className="text-sm text-dim">Teams</p>
          <p className="font-display text-5xl font-bold tabular-nums">
            {teams.length} registered, {finished} finished
          </p>
        </div>
      </section>

      {error && (
        <p role="alert" className="border-2 border-fault px-4 py-3 text-fault">
          {error}
        </p>
      )}

      <section className="flex flex-wrap gap-4">
        <button type="button" disabled={busy} onClick={() => run('start')} className="btn">
          Start 15-Min Round
        </button>
        <button type="button" disabled={busy || status !== 'ACTIVE'} onClick={() => run('end')} className="btn btn-ghost">
          End round now
        </button>
        <button type="button" disabled={busy} onClick={() => run('reset')} className="btn btn-danger">
          Reset Game
        </button>
      </section>

      <section>
        <h2 className="mb-3 font-display text-3xl font-bold">Registered teams</h2>
        {teams.length === 0 ? (
          <p className="border-2 border-dashed border-trace p-6 text-dim">No teams yet. They appear here as soon as they register.</p>
        ) : (
          <div className="overflow-x-auto border-2 border-trace">
            <table className="w-full text-left">
              <thead className="bg-plate text-sm text-dim">
                <tr>
                  <th className="px-4 py-2 font-medium">Code</th>
                  <th className="px-4 py-2 font-medium">Team</th>
                  <th className="px-4 py-2 font-medium">Solved</th>
                  <th className="px-4 py-2 font-medium">Hints</th>
                  <th className="px-4 py-2 font-medium">Penalty</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {teams.map((t) => (
                  <tr key={t.code} className="border-t border-trace">
                    <td className="px-4 py-2 font-mono">{t.code}</td>
                    <td className="px-4 py-2 font-bold">{t.name}</td>
                    <td className="px-4 py-2 tabular-nums">{t.solved} of 9</td>
                    <td className="px-4 py-2 tabular-nums">{t.hints}</td>
                    <td className={`px-4 py-2 tabular-nums ${t.penalty > 0 ? 'text-fault' : 'text-dim'}`}>+{t.penalty}s</td>
                    <td className={`px-4 py-2 ${t.finishedAt ? 'text-gold' : 'text-dim'}`}>{t.finishedAt ? 'Finished' : 'Playing'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
