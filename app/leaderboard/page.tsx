'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { mmss } from '@/lib/format';
import { supabaseBrowser } from '@/lib/supabaseBrowser';
import { CARD_IDS, ROUND_SECONDS, type PublicScore, type RoundStatus } from '@/lib/types';
import { useServerClock } from '@/lib/useServerClock';

interface Config {
  round_status: RoundStatus;
  ends_at: string | null;
}

function effectiveSeconds(s: PublicScore, endsAt: string | null): number | null {
  if (!s.finished_at) return null;
  const fallbackStart = endsAt ? Date.parse(endsAt) - ROUND_SECONDS * 1000 : Date.parse(s.finished_at);
  const start = s.started_at ? Date.parse(s.started_at) : fallbackStart;
  return Math.max(0, (Date.parse(s.finished_at) - start) / 1000) + s.penalty_seconds;
}

export default function LeaderboardPage() {
  const now = useServerClock();
  const [config, setConfig] = useState<Config | null>(null);
  const [scores, setScores] = useState<PublicScore[]>([]);
  const [live, setLive] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const sb = supabaseBrowser();
    const [cfg, rows] = await Promise.all([
      sb.from('game_config').select('round_status, ends_at').eq('id', 1).maybeSingle(),
      sb.from('public_scores').select('*'),
    ]);
    if (cfg.data) setConfig(cfg.data as Config);
    if (rows.data) setScores(rows.data as PublicScore[]);
  }, []);

  useEffect(() => {
    const sb = supabaseBrowser();
    load();

    const schedule = () => {
      if (debounce.current) clearTimeout(debounce.current);
      debounce.current = setTimeout(load, 150);
    };

    const channel = sb
      .channel('scoreboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'public_scores' }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_config' }, schedule)
      .subscribe((status) => setLive(status === 'SUBSCRIBED'));

    // Safety net in case the realtime socket drops in a crowded venue.
    const poll = setInterval(load, 5000);

    return () => {
      clearInterval(poll);
      if (debounce.current) clearTimeout(debounce.current);
      sb.removeChannel(channel);
    };
  }, [load]);

  const endsMs = config?.ends_at ? Date.parse(config.ends_at) : null;
  const status: RoundStatus =
    !config
      ? 'WAITING'
      : config.round_status === 'ACTIVE' && endsMs !== null && now !== null && now >= endsMs
        ? 'ENDED'
        : config.round_status;

  const secondsLeft =
    status === 'ACTIVE' && endsMs !== null && now !== null
      ? Math.max(0, Math.ceil((endsMs - now) / 1000))
      : status === 'ENDED'
        ? 0
        : ROUND_SECONDS;

  const ranked = useMemo(() => {
    const rows = scores.map((s) => ({ s, eff: effectiveSeconds(s, config?.ends_at ?? null) }));
    rows.sort((a, b) => {
      if (a.eff !== null && b.eff !== null) return a.eff - b.eff;
      if (a.eff !== null) return -1;
      if (b.eff !== null) return 1;
      if (b.s.solved_cards.length !== a.s.solved_cards.length) return b.s.solved_cards.length - a.s.solved_cards.length;
      if (a.s.penalty_seconds !== b.s.penalty_seconds) return a.s.penalty_seconds - b.s.penalty_seconds;
      return a.s.team_name.localeCompare(b.s.team_name);
    });
    return rows;
  }, [scores, config]);

  const finishedCount = ranked.filter((r) => r.eff !== null).length;
  const hot = status === 'ENDED' || (status === 'ACTIVE' && secondsLeft <= 60);

  return (
    <main className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b-2 border-trace bg-deep px-6 py-3">
        <span className="font-display text-3xl font-extrabold">BUGS Within</span>
        <span className="flex items-center gap-2 text-sm text-dim">
          <span className={`h-2.5 w-2.5 ${live ? 'bg-gold' : 'bg-fault'}`} aria-hidden="true" />
          {live ? 'Live updates' : 'Refreshing every 5 seconds'}
        </span>
      </header>

      <section className="grid items-end gap-4 border-b-2 border-trace bg-plate px-6 py-4 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-12">
        <p
          className={`font-display text-[26vw] font-extrabold leading-[0.85] tabular-nums sm:text-[16rem] lg:text-[length:min(22vh,16rem)] ${
            hot ? 'text-fault' : status === 'WAITING' ? 'text-dim' : 'text-silk'
          }`}
          aria-label={`Time remaining ${mmss(secondsLeft)}`}
        >
          {mmss(secondsLeft)}
        </p>
        <div className="pb-2">
          <p className="font-display text-4xl font-bold">
            {status === 'WAITING' && 'Waiting for the organizer to start'}
            {status === 'ACTIVE' && 'Round in progress'}
            {status === 'ENDED' && 'Round closed'}
          </p>
          <p className="mt-1 text-xl text-dim">
            {finishedCount} of {ranked.length} {ranked.length === 1 ? 'team has' : 'teams have'} stopped the clock.
            Ranked by finish time plus hint penalties.
          </p>
        </div>
      </section>

      <section className="flex-1 px-6 py-4" aria-label="Team ranking">
        {ranked.length === 0 ? (
          <p className="py-16 text-center font-display text-4xl text-dim">No teams registered yet</p>
        ) : (
          <ol className="xl:columns-2 xl:gap-10">
            {ranked.map(({ s, eff }, i) => (
              <li
                key={s.team_id}
                className={`flex break-inside-avoid items-center gap-4 border-b border-trace py-2 pl-3 ${
                  eff !== null ? 'border-l-4 border-l-gold' : 'border-l-4 border-l-transparent'
                }`}
              >
                <span className="w-9 text-right font-display text-3xl font-bold tabular-nums text-dim">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-display text-3xl font-bold">{s.team_name}</span>
                <span className="flex gap-1" aria-label={`${s.solved_cards.length} of 9 cards solved`}>
                  {CARD_IDS.map((id) => {
                    const done = s.solved_cards.includes(id);
                    return (
                      <span
                        key={id}
                        className={`flex h-7 w-7 items-center justify-center border-2 font-display text-base font-bold ${
                          done ? 'border-gold bg-gold text-deep' : 'border-trace text-trace'
                        }`}
                      >
                        {id}
                      </span>
                    );
                  })}
                </span>
                <span
                  className={`w-16 text-right font-display text-2xl font-bold tabular-nums ${
                    s.penalty_seconds > 0 ? 'text-fault' : 'text-trace'
                  }`}
                >
                  {s.penalty_seconds > 0 ? `+${s.penalty_seconds}s` : '0s'}
                </span>
                <span className="w-20 text-right font-display text-3xl font-bold tabular-nums">
                  {eff !== null ? mmss(eff) : <span className="text-trace">running</span>}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
