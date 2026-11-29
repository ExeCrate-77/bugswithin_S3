import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CARD_IDS,
  ROUND_SECONDS,
  type CardId,
  type CardView,
  type RoundStatus,
  type TeamView,
} from '@/lib/types';
import { CARDS } from './secrets';

export const COOKIE = 'bw_team';

export interface TeamRow {
  team_code: string;
  team_name: string;
  unlocked_cards: CardId[];
  unlocked_hints: Record<string, number>;
  hints_used: number;
  penalty_seconds: number;
  started_at: string | null;
  finished_at: string | null;
}

export interface RoundInfo {
  status: RoundStatus;
  endsAt: string | null;
}

export function jsonError(message: string, status: number): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

export function setTeamCookie(res: NextResponse, code: string): void {
  res.cookies.set(COOKIE, code, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 8,
  });
}

/** Reads the round from the database. An ACTIVE round past its end time counts as ENDED. */
export async function getRound(db: SupabaseClient): Promise<RoundInfo> {
  const { data } = await db.from('game_config').select('round_status, ends_at').eq('id', 1).maybeSingle();
  if (!data) return { status: 'WAITING', endsAt: null };
  let status = data.round_status as RoundStatus;
  if (status === 'ACTIVE' && data.ends_at && Date.parse(data.ends_at) <= Date.now()) {
    status = 'ENDED';
  }
  return { status, endsAt: (data.ends_at as string | null) ?? null };
}

export async function getTeam(req: NextRequest, db: SupabaseClient): Promise<TeamRow | null> {
  const code = req.cookies.get(COOKIE)?.value ?? '';
  if (!/^\d{4}$/.test(code)) return null;
  const { data } = await db.from('team_progress').select('*').eq('team_code', code).maybeSingle();
  return (data as TeamRow | null) ?? null;
}

export function hintTier(team: TeamRow, card: CardId): number {
  const raw = Number(team.unlocked_hints?.[card] ?? 0);
  return Math.min(2, Math.max(0, Number.isFinite(raw) ? raw : 0));
}

export function teamView(t: TeamRow): TeamView {
  return {
    code: t.team_code,
    name: t.team_name,
    unlockedCards: t.unlocked_cards,
    hintsUsed: t.hints_used,
    penaltySeconds: t.penalty_seconds,
    startedAt: t.started_at,
    finishedAt: t.finished_at,
  };
}

export function cardViews(t: TeamRow): CardView[] {
  return CARD_IDS.map((id) => {
    const def = CARDS[id];
    const solved = t.unlocked_cards.includes(id);
    return {
      id,
      domain: def.domain,
      title: def.title,
      clue: def.clue,
      solved,
      coord: solved ? { row: def.row, col: def.col } : null,
      hints: def.hints.slice(0, hintTier(t, id)),
    };
  });
}

export function roundStartMs(endsAt: string | null): number | null {
  return endsAt ? Date.parse(endsAt) - ROUND_SECONDS * 1000 : null;
}

export function effectiveSeconds(t: TeamRow, endsAt: string | null): number | null {
  if (!t.finished_at) return null;
  const start = t.started_at ? Date.parse(t.started_at) : roundStartMs(endsAt) ?? Date.parse(t.finished_at);
  return Math.max(0, (Date.parse(t.finished_at) - start) / 1000) + t.penalty_seconds;
}
