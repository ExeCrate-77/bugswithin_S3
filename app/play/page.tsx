'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import CardModal from '@/components/CardModal';
import CardTile from '@/components/CardTile';
import KillSwitch from '@/components/KillSwitch';
import MatGrid from '@/components/MatGrid';
import { mmss } from '@/lib/format';
import { ROUND_SECONDS, type CardId, type GameState, type RoundStatus } from '@/lib/types';
import { useServerClock } from '@/lib/useServerClock';

export default function PlayPage() {
  const router = useRouter();
  const now = useServerClock();
  const [state, setState] = useState<GameState | null>(null);
  const [linkLost, setLinkLost] = useState(false);
  const [openId, setOpenId] = useState<CardId | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (res.status === 401) {
        router.replace('/');
        return;
      }
      if (!res.ok) throw new Error('bad status');
      setState((await res.json()) as GameState);
      setLinkLost(false);
    } catch {
      setLinkLost(true);
    }
  }, [router]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 4000);
    return () => clearInterval(id);
  }, [refresh]);

  const closeModal = useCallback(() => setOpenId(null), []);

  const placed = useMemo(() => {
    const map: Record<string, string> = {};
    state?.cards.forEach((c) => {
      if (c.coord) map[`${c.coord.row}-${c.coord.col}`] = c.id;
    });
    return map;
  }, [state]);

  async function logout() {
    await fetch('/api/logout', { method: 'POST' }).catch(() => undefined);
    router.replace('/');
  }

  if (!state) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="font-display text-3xl text-dim">{linkLost ? 'Cannot reach the server. Retrying.' : 'Loading your board'}</p>
      </main>
    );
  }

  const endsMs = state.round.endsAt ? Date.parse(state.round.endsAt) : null;
  const status: RoundStatus =
    state.round.status === 'ACTIVE' && endsMs !== null && now !== null && now >= endsMs ? 'ENDED' : state.round.status;
  const finished = Boolean(state.team.finishedAt);
  const secondsLeft =
    status === 'ACTIVE' && endsMs !== null && now !== null
      ? Math.max(0, Math.ceil((endsMs - now) / 1000))
      : status === 'ENDED'
        ? 0
        : ROUND_SECONDS;

  const startedMs = state.team.startedAt ? Date.parse(state.team.startedAt) : null;
  const finishedMs = state.team.finishedAt ? Date.parse(state.team.finishedAt) : null;
  const clockMs = finishedMs ?? (now !== null ? Math.min(now, endsMs ?? now) : null);
  const elapsed = startedMs !== null && clockMs !== null ? Math.max(0, Math.floor((clockMs - startedMs) / 1000)) : 0;
  const effective = elapsed + state.team.penaltySeconds;
  const solvedCount = state.team.unlockedCards.length;
  const openCard = state.cards.find((c) => c.id === openId) ?? null;

  const header = (
    <header className="flex items-center justify-between border-b-2 border-trace bg-deep px-4 py-3 sm:px-8">
      <div className="flex items-baseline gap-4">
        <span className="font-display text-3xl font-extrabold">BUGS Within</span>
        <span className="hidden text-dim sm:inline">
          {state.team.name}, code {state.team.code}
        </span>
      </div>
      <div className="flex items-center gap-4">
        {linkLost && <span className="text-sm text-fault">Connection lost, retrying</span>}
        <button type="button" onClick={logout} className="text-sm text-dim underline underline-offset-4 hover:text-silk">
          Switch team
        </button>
      </div>
    </header>
  );

  if (status === 'WAITING') {
    return (
      <>
        {header}
        <main className="mx-auto flex min-h-[80vh] max-w-3xl flex-col justify-center px-6 py-12">
          <div className="border-2 border-trace bg-plate">
            <div className="hatch h-4" aria-hidden="true" />
            <div className="space-y-4 p-8">
              <h1 className="font-display text-6xl font-extrabold leading-none">Hold for the start signal</h1>
              <p className="text-xl text-dim">
                You are registered as <span className="text-silk">{state.team.name}</span>. The cards appear on this screen the moment the organizer starts the clock.
              </p>
              <p className="text-dim">Open your envelope now and lay the mat flat. Keep this tab open.</p>
            </div>
          </div>
        </main>
      </>
    );
  }

  const roundOpen = status === 'ACTIVE' && !finished;
  const lowTime = status === 'ACTIVE' && secondsLeft <= 60;

  return (
    <>
      {header}
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-8">
        {status === 'ENDED' && !finished && (
          <p role="status" className="border-2 border-fault px-4 py-3 text-fault">
            The round has ended. Answers are locked. You solved {solvedCount} of 9 cards.
          </p>
        )}

        <section className="grid border-2 border-trace bg-plate md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="border-b-2 border-trace p-5 md:border-b-0 md:border-r-2">
            <p className="text-sm text-dim">Time left in the round</p>
            <p
              className={`font-display text-8xl font-extrabold leading-none tabular-nums sm:text-9xl ${
                lowTime || status === 'ENDED' ? 'text-fault' : 'text-silk'
              }`}
              aria-live="off"
            >
              {mmss(secondsLeft)}
            </p>
          </div>
          <dl className="divide-y-2 divide-trace">
            <div className="flex items-baseline justify-between px-5 py-3">
              <dt className="text-dim">Hint penalty</dt>
              <dd className={`font-display text-3xl font-bold tabular-nums ${state.team.penaltySeconds > 0 ? 'text-fault' : ''}`}>
                +{state.team.penaltySeconds}s
              </dd>
            </div>
            <div className="flex items-baseline justify-between px-5 py-3">
              <dt className="text-dim">Hints used</dt>
              <dd className="font-display text-3xl font-bold tabular-nums">{state.team.hintsUsed}</dd>
            </div>
            <div className="flex items-baseline justify-between px-5 py-3">
              <dt className="text-dim">{finished ? 'Final time' : 'Your clock with penalties'}</dt>
              <dd className="font-display text-3xl font-bold tabular-nums">{mmss(effective)}</dd>
            </div>
            <div className="px-5 py-3">
              <div className="flex items-baseline justify-between">
                <dt className="text-dim">Cards solved</dt>
                <dd className="font-display text-3xl font-bold tabular-nums">{solvedCount} of 9</dd>
              </div>
              <div className="mt-2 flex gap-1" aria-hidden="true">
                {state.cards.map((c) => (
                  <div key={c.id} className={`h-3 flex-1 border ${c.solved ? 'border-gold bg-gold' : 'border-trace'}`} />
                ))}
              </div>
            </div>
          </dl>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <section aria-label="Cards">
            <h2 className="mb-3 font-display text-2xl font-bold">Cards</h2>
            <p className="mb-3 text-dim">Open them in any order. Each solved card shows its cell on the mat.</p>
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
              {state.cards.map((card) => (
                <CardTile key={card.id} card={card} onOpen={() => setOpenId(card.id)} />
              ))}
            </div>
          </section>

          <aside className="space-y-6">
            <section className="border-2 border-trace bg-plate p-5">
              <h2 className="mb-1 font-display text-2xl font-bold">Grid mat</h2>
              <p className="mb-4 text-sm text-dim">Cards you have solved, shown where they go.</p>
              <MatGrid placed={placed} />
            </section>
            <KillSwitch
              solved={solvedCount}
              finished={finished}
              effectiveSeconds={effective}
              roundOpen={roundOpen}
              onChanged={refresh}
            />
          </aside>
        </div>
      </main>

      {openCard && (
        <CardModal
          card={openCard}
          placed={placed}
          locked={!roundOpen}
          onClose={closeModal}
          onChanged={refresh}
        />
      )}
    </>
  );
}
