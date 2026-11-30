import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/server/supabaseAdmin';
import { effectiveSeconds, getRound, getTeam, jsonError } from '@/lib/server/game';
import { checkKillSwitch } from '@/lib/server/secrets';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const code = String(body?.code ?? '');

  const db = supabaseAdmin();
  const [team, round] = await Promise.all([getTeam(req, db), getRound(db)]);
  if (!team) return jsonError('Session expired. Log in again.', 401);

  if (team.finished_at) {
    return NextResponse.json({
      correct: true,
      already: true,
      finishedAt: team.finished_at,
      effectiveSeconds: effectiveSeconds(team, round.endsAt),
    });
  }

  if (round.status !== 'ACTIVE') return jsonError(round.status === 'WAITING' ? 'The round has not started.' : 'The round is over.', 403);
  if (team.unlocked_cards.length < 9) return jsonError('Solve all 9 cards first.', 403);

  if (!checkKillSwitch(code)) return NextResponse.json({ correct: false });

  const { data, error } = await db.rpc('finish_team', { p_code: team.team_code });
  if (error) return jsonError('Could not stop the clock. Submit again.', 500);

  const row = Array.isArray(data) && data.length > 0 ? data[0] : await getTeam(req, db);
  if (!row || !row.finished_at) return jsonError('Could not stop the clock. Submit again.', 500);

  return NextResponse.json({
    correct: true,
    finishedAt: row.finished_at,
    effectiveSeconds: effectiveSeconds(row, round.endsAt),
  });
}
