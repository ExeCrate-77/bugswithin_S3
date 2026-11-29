# BUGS Within

15-minute hybrid speed round for IEEE PELS and IEEE CS. Next.js 14 (App Router, TypeScript, Tailwind) with Supabase.

## Setup

1. Create a Supabase project. In the SQL editor, run `supabase/schema.sql` once.
2. `cp .env.local.example .env.local` and fill in the project URL, anon key, service role key and an `ADMIN_PIN`.
3. `npm install` then `npm run dev` (or `npm run build && npm start` for the event).

## Pages

| Route | Who | What |
| --- | --- | --- |
| `/` | teams | Join with a 4-digit code, or register a team name and code |
| `/play` | teams | The nine cards, hints, grid mat, kill-switch |
| `/leaderboard` | projector | Master 15:00 countdown, live ranking, 9-box progress per team |
| `/admin` | organizers | Start round, end round, reset game, team list |

## Event-day notes

- Open `/leaderboard` on the projector and `/admin` on the organizer laptop before teams arrive. Teams can register while the round is on standby; cards stay hidden until you press **Start 15-Min Round**.
- Pressing Start again while a round runs restarts the clock for everyone (it asks first).
- Ranking uses `finished_at - started_at + penalty_seconds`. `started_at` is the round start, so late registrants are not favoured or penalised.
- Run **Reset Game** before the real round to wipe any test teams.

## Security model

- Answers, hints, grid coordinates and the kill-switch code live only in `lib/server/secrets.ts`, which imports `server-only`. The build fails if a client file imports it.
- Clues are sent to a team only after the round starts. Hints are sent only after that team requests them. A coordinate is sent only for a card that team solved.
- `team_progress` has Row Level Security on and no policies, so the browser cannot read it. The scoreboard reads `public_scores`, a trigger-maintained mirror without team codes, so nobody can take over another team's login by watching the scoreboard.
- Hint penalties, card unlocks and the finish time are applied by database functions callable only with the service-role key, so double clicks cannot double-charge.
- All timers use server time (`/api/time`), so every screen agrees even if a laptop clock is wrong.
- Login uses an httpOnly cookie holding the team code. This matches a 4-digit-code game, but it is not strong authentication, so keep codes private during the event.

## Hardware: Reactor Room

`hardware/reactor-room/reactor-room.ino` is the Arduino Uno sketch for the Reactor Room: Hold the Core challenge (potentiometer pressure, three fault LEDs, VENT / COOLANT / RESET buttons). Wiring is in the header comment. Set `FAULT_TO_ACTION` to match the printed legend card.
