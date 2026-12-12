// What Baregel keeps in the browser: the language, the look, and each day's guesses.
import type { Guess } from './score';
import type { Lang, Look } from './words';

const KEY = 'baregel:v1';

export interface DayRecord {
  guesses: Guess[];
  /** Played on its own day, so it counts toward the streak. */
  live: boolean;
  done: boolean;
}

export interface Saved {
  lang?: Lang;
  look?: Look;
  /** A random id, so a player's result is counted once in the day's standings. */
  player: string;
  days: Record<string, DayRecord>;
}

/** A new player id. */
export const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

export function load(): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    if (saved && typeof saved.player === 'string' && saved.days) return saved;
  } catch {
    // Unreadable or blocked storage: start fresh.
  }
  return { player: randomId(), days: {} };
}

export function save(saved: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Private windows may refuse; the game still plays.
  }
}
