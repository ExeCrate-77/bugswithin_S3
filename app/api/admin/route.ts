import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { supabaseAdmin } from '@/lib/server/supabaseAdmin';
import { getRound, jsonError } from '@/lib/server/game';
import { ROUND_SECONDS } from '@/lib/types';

export const dynamic = 'force-dynamic';

function pinMatches(input: string, expected: string): boolean {
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  const expected = process.env.ADMIN_PIN ?? '';
  if (!expected) return jsonError('ADMIN_PIN is not set on the server.', 503);

  const body = await req.json().catch(() => null);
  const pin = String(body?.pin ?? '');
  const action = String(body?.action ?? 'status');

  if (!pinMatches(pin, expected)) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    return jsonError('Wrong PIN.', 401);
  }

  const db = supabaseAdmin();

  if (action === 'start') {
    const t0 = Date.now();
    const startedAt = new Date(t0).toISOString();
    const endsAt = new Date(t0 + ROUND_SECONDS * 1000).toISOString();
    const { error: teamError } = await db.from('team_progress').update({ started_at: startedAt }).neq('team_code', '');
    if (teamError) return jsonError('Could not reset team clocks.', 500);
    const { error } = await db.from('game_config').upsert({ id: 1, round_status: 'ACTIVE', ends_at: endsAt });
    if (error) return jsonError('Could not start the round.', 500);
  } else if (action === 'end') {
    const { error } = await db.from('game_config').upsert({ id: 1, round_status: 'ENDED' });
    if (error) return jsonError('Could not end the round.', 500);
  } else if (action === 'reset') {
    const { error: deleteError } = await db.from('team_progress').delete().neq('team_code', '');
    if (deleteError) return jsonError('Could not clear teams.', 500);
    const { error } = await db.from('game_config').upsert({ id: 1, round_status: 'WAITING', ends_at: null });
    if (error) return jsonError('Could not reset the round.', 500);
  } else if (action !== 'status') {
    return jsonError('Unknown action.', 400);
  }

  const [round, teams] = await Promise.all([
    getRound(db),
    db
      .from('team_progress')
      .select('team_code, team_name, unlocked_cards, hints_used, penalty_seconds, finished_at, created_at')
      .order('created_at', { ascending: true }),
  ]);

  return NextResponse.json({
    serverNow: Date.now(),
    round,
    teams: (teams.data ?? []).map((t) => ({
      code: t.team_code as string,
      name: t.team_name as string,
      solved: (t.unlocked_cards as string[]).length,
      hints: t.hints_used as number,
      penalty: t.penalty_seconds as number,
      finishedAt: (t.finished_at as string | null) ?? null,
    })),
  });
}
