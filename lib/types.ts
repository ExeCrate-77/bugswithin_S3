export type CardId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I';

export const CARD_IDS: CardId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];

export type RoundStatus = 'WAITING' | 'ACTIVE' | 'ENDED';

export const ROUND_SECONDS = 15 * 60;
export const HINT_PENALTY_SECONDS = 60;

export function isCardId(value: string): value is CardId {
  return (CARD_IDS as string[]).includes(value);
}

export interface Coord {
  row: number;
  col: number;
}

/** What the browser is allowed to know about a card. No answers, no unsolved coordinates. */
export interface CardView {
  id: CardId;
  domain: string;
  title: string;
  clue: string;
  solved: boolean;
  coord: Coord | null;
  hints: string[];
}

export interface TeamView {
  code: string;
  name: string;
  unlockedCards: CardId[];
  hintsUsed: number;
  penaltySeconds: number;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface GameState {
  serverNow: number;
  round: { status: RoundStatus; endsAt: string | null };
  team: TeamView;
  cards: CardView[];
}

export interface PublicScore {
  team_id: string;
  team_name: string;
  solved_cards: string[];
  hints_used: number;
  penalty_seconds: number;
  started_at: string | null;
  finished_at: string | null;
}
