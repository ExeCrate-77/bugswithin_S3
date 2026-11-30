import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/server/supabaseAdmin';
import { getRound, jsonError, roundStartMs, setTeamCookie } from '@/lib/server/game';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const code = String(body?.team_code ?? '').trim();
  const name = String(body?.team_name ?? '').trim().replace(/\s+/g, ' ');

  if (!/^\d{4}$/.test(code)) return jsonError('Team code must be exactly 4 digits.', 400);

  const db = supabaseAdmin();
  const { data: existing, error } = await db
    .from('team_progress')
    .select('team_code, team_name')
    .eq('team_code', code)
    .maybeSingle();
  if (error) return jsonError('Database error. Try again.', 500);

  let mode: 'joined' | 'created' = 'joined';
  let teamName: string;

  if (existing) {
    teamName = existing.team_name as string;
    if (name && name.toLowerCase() !== teamName.toLowerCase()) {
      return jsonError('That code belongs to a different team. Pick another 4-digit code.', 409);
    }
  } else {
    if (!name) return jsonError('No team uses that code yet. Switch to Register team and add a name.', 404);
    if (name.length < 2 || name.length > 24) return jsonError('Team name must be 2 to 24 characters.', 400);

    const round = await getRound(db);
    const startMs = round.status === 'ACTIVE' ? roundStartMs(round.endsAt) : null;
    const { error: insertError } = await db.from('team_progress').insert({
      team_code: code,
      team_name: name,
      started_at: startMs ? new Date(startMs).toISOString() : null,
    });
    if (insertError) {
      if (insertError.code === '23505') return jsonError('Someone just took that code. Pick another.', 409);
      return jsonError('Could not register the team. Try again.', 500);
    }
    mode = 'created';
    teamName = name;
  }

  const res = NextResponse.json({ ok: true, mode, team_name: teamName });
  setTeamCookie(res, code);
  return res;
}
