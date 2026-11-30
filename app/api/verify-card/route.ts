import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/server/supabaseAdmin';
import { getRound, getTeam, jsonError } from '@/lib/server/game';
import { CARDS, checkAnswer } from '@/lib/server/secrets';
import { isCardId } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const cardId = String(body?.card ?? '').toUpperCase();
  const answer = String(body?.answer ?? '');
  if (!isCardId(cardId)) return jsonError('Unknown card.', 400);

  const db = supabaseAdmin();
  const [team, round] = await Promise.all([getTeam(req, db), getRound(db)]);
  if (!team) return jsonError('Session expired. Log in again.', 401);
  if (round.status !== 'ACTIVE') return jsonError(round.status === 'WAITING' ? 'The round has not started.' : 'The round is over.', 403);
  if (team.finished_at) return jsonError('Your kill-switch is already engaged.', 409);

  const def = CARDS[cardId];
  const coord = { row: def.row, col: def.col };

  if (team.unlocked_cards.includes(cardId)) {
    return NextResponse.json({ correct: true, already: true, coord });
  }

  if (!checkAnswer(def, answer)) {
    return NextResponse.json({ correct: false });
  }

  const { error } = await db.rpc('unlock_card', { p_code: team.team_code, p_card: cardId });
  if (error) return jsonError('Correct, but progress could not be saved. Submit again.', 500);

  return NextResponse.json({ correct: true, coord });
}
