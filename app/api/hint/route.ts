import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/server/supabaseAdmin';
import { getRound, getTeam, hintTier, jsonError } from '@/lib/server/game';
import { CARDS } from '@/lib/server/secrets';
import { HINT_PENALTY_SECONDS, isCardId } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const cardId = String(body?.card ?? '').toUpperCase();
  if (!isCardId(cardId)) return jsonError('Unknown card.', 400);

  const db = supabaseAdmin();
  const [team, round] = await Promise.all([getTeam(req, db), getRound(db)]);
  if (!team) return jsonError('Session expired. Log in again.', 401);
  if (round.status !== 'ACTIVE') return jsonError(round.status === 'WAITING' ? 'The round has not started.' : 'The round is over.', 403);
  if (team.finished_at) return jsonError('Your kill-switch is already engaged.', 409);
  if (team.unlocked_cards.includes(cardId)) return jsonError('This card is already solved.', 409);

  const def = CARDS[cardId];
  const current = hintTier(team, cardId);
  if (current >= 2) return jsonError('No hints left for this card.', 409);
  const next = current + 1;

  // The database function only applies the penalty if the tier is still current,
  // so a double click cannot charge twice.
  const { data, error } = await db.rpc('unlock_hint', { p_code: team.team_code, p_card: cardId, p_tier: next });
  if (error) return jsonError('Could not unlock the hint. Try again.', 500);

  let tier = next;
  let penalty = HINT_PENALTY_SECONDS;
  if (!Array.isArray(data) || data.length === 0) {
    const fresh = await getTeam(req, db);
    if (!fresh || hintTier(fresh, cardId) < next) return jsonError('Hint could not be applied. Try again.', 409);
    tier = hintTier(fresh, cardId);
    penalty = 0;
  }

  return NextResponse.json({ ok: true, tier, text: def.hints[tier - 1], penaltyAdded: penalty });
}
