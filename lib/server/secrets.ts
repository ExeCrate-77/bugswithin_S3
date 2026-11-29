import 'server-only';
import type { CardId } from '@/lib/types';

/**
 * Everything in this file stays on the server. `server-only` makes the build fail
 * if a client component ever imports it, so answers, hints and grid coordinates
 * cannot end up in the browser bundle.
 */

export const KILL_SWITCH_CODE = 'PELS99';

export interface CardSecret {
  id: CardId;
  domain: string;
  title: string;
  clue: string;
  hints: [string, string];
  answer: string;
  /** Unit suffixes a team may type after the number, e.g. "8V". */
  units: string[];
  /** Strip a leading prefix such as 0x before comparing. */
  prefixes: string[];
  /** Compare as numbers (so "8.0" equals "8"). */
  numeric: boolean;
  row: number;
  col: number;
}

export const CARDS: Record<CardId, CardSecret> = {
  A: {
    id: 'A',
    domain: 'PELS',
    title: 'Voltage divider',
    clue: 'A 12V DC source feeds a series voltage divider with R1 = 2 kΩ and R2 = 4 kΩ. What is the output voltage across R2 in Volts?',
    hints: ['Use Vout = Vin * (R2 / (R1 + R2)).', '12 * (4 / 6) = ?'],
    answer: '8',
    units: ['volts', 'volt', 'v'],
    prefixes: [],
    numeric: true,
    row: 2,
    col: 2,
  },
  B: {
    id: 'B',
    domain: 'CS',
    title: 'Bitwise logic',
    clue: 'What is the integer output of `(13 & 11) ^ 5`?',
    hints: [
      'Convert 13 (1101) and 11 (1011) to 4-bit binary first, then apply bitwise AND (&).',
      '13 & 11 = 9 (1001). Now XOR 9 (1001) with 5 (0101).',
    ],
    answer: '12',
    units: [],
    prefixes: [],
    numeric: true,
    row: 1,
    col: 3,
  },
  C: {
    id: 'C',
    domain: 'PELS',
    title: 'Buck converter duty cycle',
    clue: 'An ideal step-down (Buck) converter steps 24V DC down to 6V DC in continuous conduction mode. What is the duty cycle D in percentage?',
    hints: ['For an ideal buck converter, Vout = D * Vin.', 'D = 6 / 24. Convert the decimal to a percentage.'],
    answer: '25',
    units: ['%', 'percent'],
    prefixes: [],
    numeric: true,
    row: 3,
    col: 1,
  },
  D: {
    id: 'D',
    domain: 'CS',
    title: 'Boolean expression',
    clue: 'Evaluate the Boolean expression `F = (A AND B) OR (NOT A AND C)` when `A = 0, B = 1, C = 1`. Enter 0 or 1.',
    hints: ['Since A = 0, the first term (A AND B) evaluates to 0.', 'NOT A is 1, and C is 1. What is 1 AND 1?'],
    answer: '1',
    units: [],
    prefixes: [],
    numeric: true,
    row: 1,
    col: 1,
  },
  E: {
    id: 'E',
    domain: 'PELS',
    title: 'RC time constant',
    clue: "A 10 kΩ resistor is in series with a 100 µF capacitor. What is the circuit's time constant (τ) in seconds?",
    hints: ['τ = R * C. Convert kΩ to Ω (10^3) and µF to F (10^-6).', '10,000 * 0.0001 = ?'],
    answer: '1',
    units: ['seconds', 'second', 'secs', 'sec', 's'],
    prefixes: [],
    numeric: true,
    row: 3,
    col: 3,
  },
  F: {
    id: 'F',
    domain: 'CS',
    title: 'Loop tracing',
    clue: "How many times does `print('BUG')` execute in: `for i in range(1, 10, 2): print('BUG')`?",
    hints: [
      'range(start, stop, step) starts at 1, stops before 10, and increments by 2.',
      'Count the values: 1, 3, 5, 7, 9.',
    ],
    answer: '5',
    units: ['times', 'time'],
    prefixes: [],
    numeric: true,
    row: 2,
    col: 1,
  },
  G: {
    id: 'G',
    domain: 'PELS',
    title: "Power and Ohm's law",
    clue: 'A 5 Ω power resistor dissipates 20 W of heat. What is the DC current flowing through it in Amperes?',
    hints: ['Use the power formula P = I² * R.', 'I² = 20 / 5 = 4. Take the square root.'],
    answer: '2',
    units: ['amperes', 'ampere', 'amps', 'amp', 'a'],
    prefixes: [],
    numeric: true,
    row: 1,
    col: 2,
  },
  H: {
    id: 'H',
    domain: 'CS',
    title: 'Binary to hexadecimal',
    clue: 'Convert the 8-bit binary number `10101111` into uppercase Hexadecimal.',
    hints: [
      'Split the 8 bits into two 4-bit nibbles: `1010` and `1111`.',
      '1010 in decimal is 10 (A), and 1111 in decimal is 15 (F).',
    ],
    answer: 'AF',
    units: [],
    prefixes: ['0x'],
    numeric: false,
    row: 3,
    col: 2,
  },
  I: {
    id: 'I',
    domain: 'PELS + CS',
    title: 'ADC resolution',
    clue: 'A 10-bit microcontroller ADC reads a 0V to 5V sensor signal. What is the digital integer reading (0–1023) for an exact 2.5V input? (Round down to nearest integer)',
    hints: [
      'A 10-bit ADC has 2^10 = 1024 levels (0 to 1023). 2.5V is half of 5V.',
      '1023 / 2 = 511.5 -> round down.',
    ],
    answer: '511',
    units: [],
    prefixes: [],
    numeric: true,
    row: 2,
    col: 3,
  },
};

export function checkAnswer(card: CardSecret, raw: string): boolean {
  let s = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (!s || s.length > 24) return false;

  for (const p of card.prefixes) {
    if (s.startsWith(p) && s.length > p.length) {
      s = s.slice(p.length);
      break;
    }
  }

  const units = [...card.units].sort((a, b) => b.length - a.length);
  for (const u of units) {
    if (s.endsWith(u) && s.length > u.length) {
      s = s.slice(0, -u.length);
      break;
    }
  }

  if (card.numeric) {
    return /^[+-]?\d+(\.\d+)?$/.test(s) && Number(s) === Number(card.answer);
  }
  return s === card.answer.toLowerCase();
}

export function checkKillSwitch(raw: string): boolean {
  return raw.trim().toUpperCase() === KILL_SWITCH_CODE;
}
