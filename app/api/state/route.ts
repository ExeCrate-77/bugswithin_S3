import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/server/supabaseAdmin';
import { cardViews, getRound, getTeam, jsonError, teamView } from '@/lib/server/game';
import type { GameState } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const db = supabaseAdmin();
  const [team, round] = await Promise.all([getTeam(req, db), getRound(db)]);
  if (!team) return jsonError('Not logged in.', 401);

  const state: GameState = {
    serverNow: Date.now(),
    round: { status: round.status, endsAt: round.endsAt },
    team: teamView(team),
    // Clues stay on the server until the organizer starts the clock.
    cards: round.status === 'WAITING' ? [] : cardViews(team),
  };
  return NextResponse.json(state, { headers: { 'Cache-Control': 'no-store' } });
}
