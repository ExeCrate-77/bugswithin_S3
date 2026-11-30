'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import CodeInput from '@/components/CodeInput';
import MatGrid from '@/components/MatGrid';

type Mode = 'join' | 'register';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('join');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A team that already logged in on this device goes straight back to its board.
  useEffect(() => {
    let alive = true;
    fetch('/api/state', { cache: 'no-store' })
      .then((res) => {
        if (alive && res.ok) router.replace('/play');
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (code.length !== 4) {
      setError('Enter all four digits of your team code.');
      return;
    }
    if (mode === 'register' && name.trim().length < 2) {
      setError('Give your team a name of at least 2 characters.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ team_code: code, team_name: mode === 'register' ? name : '' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Login failed.');
        return;
      }
      router.push('/play');
    } catch {
      setError('Network error. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen lg:grid lg:grid-cols-[minmax(0,1fr)_30rem]">
      <section className="flex flex-col justify-between gap-10 px-6 py-8 sm:px-12 sm:py-12">
        <div>
          <p className="text-sm text-dim">IEEE PELS and IEEE CS</p>
          <h1 className="mt-3 font-display text-[26vw] font-extrabold leading-[0.8] sm:text-[11rem] lg:text-[14rem]">
            BUGS
            <br />
            Within
          </h1>
        </div>

        <div className="grid items-end gap-10 xl:grid-cols-[auto_minmax(0,28rem)]">
          <div className="corners inline-block w-fit border-2 border-trace bg-plate p-5">
            <MatGrid placed={{}} size="sm" />
            <p className="mt-3 max-w-[18rem] text-sm text-dim">Your empty mat. The app tells you which cell each card belongs in.</p>
          </div>
          <div className="space-y-4">
            <p className="text-lg leading-relaxed">
              Nine cards, one mat, fifteen minutes. Every solved clue reveals a grid cell, and the finished picture hides the code that stops your clock.
            </p>
            <ol className="list-decimal space-y-1 pl-5 text-dim">
              <li>Open the envelope and lay out the mat.</li>
              <li>Solve cards in any order. Skip and come back.</li>
              <li>Place all nine, read the code, enter it.</li>
            </ol>
          </div>
        </div>
      </section>

      <section className="flex flex-col justify-center border-t-2 border-trace bg-plate px-6 py-10 sm:px-12 lg:border-l-2 lg:border-t-0 lg:px-10">
        <h2 className="font-display text-5xl font-bold">Team access</h2>

        <div role="tablist" aria-label="Login mode" className="mt-6 grid grid-cols-2 border-2 border-trace">
          {(['join', 'register'] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className={`py-3 font-display text-xl font-bold transition-colors ${
                mode === m ? 'bg-gold text-deep' : 'text-dim hover:text-silk'
              }`}
            >
              {m === 'join' ? 'Join a team' : 'Register a team'}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-8 space-y-6">
          {mode === 'register' && (
            <div>
              <label htmlFor="team-name" className="mb-2 block text-sm text-dim">
                Team name
              </label>
              <input
                id="team-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={24}
                autoComplete="off"
                placeholder="Short and recognisable"
                className="field"
              />
            </div>
          )}

          <div>
            <p className="mb-2 text-sm text-dim">
              {mode === 'register' ? 'Choose a 4-digit code your whole team will use' : 'Your 4-digit team code'}
            </p>
            <CodeInput value={code} onChange={setCode} />
          </div>

          {error && (
            <p role="alert" className="border-2 border-fault px-4 py-3 text-fault">
              {error}
            </p>
          )}

          <button type="submit" disabled={busy} className="btn w-full">
            {busy ? 'Connecting' : mode === 'register' ? 'Register and enter' : 'Enter the round'}
          </button>
        </form>

        <p className="mt-10 text-sm text-dim">
          Watching from the back of the room?{' '}
          <Link href="/leaderboard" className="text-silk underline underline-offset-4 hover:text-gold">
            Open the scoreboard
          </Link>
        </p>
      </section>
    </main>
  );
}
