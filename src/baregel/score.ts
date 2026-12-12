// Baregel's scoring: a miss is measured in minutes on foot, a run is the sum
// of five misses (fewer is better), and the title at the end is about how the
// run went, not only its total. Kept free of DOM code so it can be tested.
import { distanceKm } from '../pin';

/** Streets aren't straight lines: a walk is about this much longer than the crow flies. */
export const DETOUR = 1.3;
export const WALK_KMH = 4.8;
/** Past this a miss stops growing: nobody walks an hour to dinner, they take a taxi. */
export const TAXI_MINUTES = 60;

/** Minutes on foot for a miss of `km` in a straight line. */
export function walkMinutes(km: number): number {
  return Math.min(TAXI_MINUTES, Math.round(((km * DETOUR) / WALK_KMH) * 60));
}

export type Grade = 'door' | 'corner' | 'short' | 'walk' | 'far' | 'taxi';
export const GRADES: readonly Grade[] = ['door', 'corner', 'short', 'walk', 'far', 'taxi'];

export function gradeOf(minutes: number): Grade {
  if (minutes <= 1) return 'door';
  if (minutes <= 4) return 'corner';
  if (minutes <= 9) return 'short';
  if (minutes <= 19) return 'walk';
  if (minutes < TAXI_MINUTES) return 'far';
  return 'taxi';
}

/** What a shared result shows for each place: how close, not where. */
export const GRADE_EMOJI: Record<Grade, string> = { door: '🎯', corner: '🟢', short: '🟡', walk: '🟠', far: '🔴', taxi: '🚕' };

/** One answered place. */
export interface Guess {
  id: string;
  kind: 'restaurant' | 'bar';
  /** Where the pin went, [lat, lon]. */
  at: [number, number];
  /** Straight-line miss in km. */
  km: number;
  minutes: number;
  /** How far the pin is north (+) and east (+) of the place, in km. */
  north: number;
  east: number;
}

export function judge(venue: { id: string; kind: 'restaurant' | 'bar'; latlng: [number, number] }, at: [number, number]): Guess {
  const km = distanceKm(venue.latlng, at);
  const north = distanceKm(venue.latlng, [at[0], venue.latlng[1]]) * Math.sign(at[0] - venue.latlng[0]);
  const east = distanceKm(venue.latlng, [venue.latlng[0], at[1]]) * Math.sign(at[1] - venue.latlng[1]);
  return { id: venue.id, kind: venue.kind, at, km, minutes: walkMinutes(km), north, east };
}

export const totalMinutes = (guesses: readonly Guess[]): number => guesses.reduce((sum, g) => sum + g.minutes, 0);

export type TitleId =
  | 'gps'
  | 'regular'
  | 'oneTooMany'
  | 'liquidDinner'
  | 'homeByTen'
  | 'north'
  | 'south'
  | 'sea'
  | 'ayalon'
  | 'slowStarter'
  | 'longNight'
  | 'justLanded'
  | 'aroundHere'
  | 'local'
  | 'noWaze'
  | 'needsWaze'
  | 'taxi';

const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/**
 * The title for a finished run. The first rule that fits wins: the rare and
 * telling ones (a perfect run, one disaster, bars but not restaurants, always
 * guessing too far one way) come before the plain ones by total.
 */
export function titleFor(guesses: readonly Guess[]): TitleId {
  const mins = guesses.map((g) => g.minutes);
  const total = totalMinutes(guesses);
  const worst = Math.max(...mins);
  if (worst <= 1) return 'gps';
  if (total <= 10) return 'regular';
  if (mins.every((m) => m >= TAXI_MINUTES)) return 'justLanded';
  if (worst >= 25 && total - worst <= 14) return 'oneTooMany';

  const bars = mean(guesses.filter((g) => g.kind === 'bar').map((g) => g.minutes));
  const food = mean(guesses.filter((g) => g.kind === 'restaurant').map((g) => g.minutes));
  if (bars <= 5 && food >= 15) return 'liquidDinner';
  if (food <= 5 && bars >= 15) return 'homeByTen';

  // Leaning: most real misses point the same way, and by a lot.
  const off = guesses.filter((g) => g.minutes >= 5);
  if (off.length >= 3) {
    const lean = (pick: (g: Guess) => number, sign: 1 | -1) => off.filter((g) => pick(g) * sign > 0.25).length >= Math.max(3, off.length - 1) && mean(off.map(pick)) * sign > 0.5;
    const n = (g: Guess) => g.north;
    const e = (g: Guess) => g.east;
    // The stronger lean of the two axes wins.
    const axis = Math.abs(mean(off.map(n))) >= Math.abs(mean(off.map(e))) ? 'ns' : 'ew';
    if (axis === 'ns' && lean(n, 1)) return 'north';
    if (axis === 'ns' && lean(n, -1)) return 'south';
    if (axis === 'ew' && lean(e, -1)) return 'sea';
    if (axis === 'ew' && lean(e, 1)) return 'ayalon';
  }

  if (mins.length >= 4) {
    const start = mean(mins.slice(0, 2));
    const end = mean(mins.slice(-2));
    if (start >= 15 && end <= 5) return 'slowStarter';
    if (start <= 5 && end >= 15) return 'longNight';
  }
  if (mins.every((m) => m >= 4 && m <= 12)) return 'aroundHere';
  if (total <= 25) return 'local';
  if (total <= 50) return 'noWaze';
  if (total <= 110) return 'needsWaze';
  return 'taxi';
}

/** The result as shared: the day, the total, a mark per place and the title. It gives no place away. */
export function shareText(day: number, guesses: readonly Guess[], words: { name: string; total: (minutes: number) => string; title: string }, url: string): string {
  const marks = guesses.map((g) => GRADE_EMOJI[gradeOf(g.minutes)]).join('');
  return `${words.name} #${day} · ${words.total(totalMinutes(guesses))}\n${marks}\n“${words.title}”\n${url}`;
}

/** Current and best run of days in a row, from the days finished on their own day. `day` is today. */
export function streaks(played: readonly number[], day: number): { current: number; best: number } {
  const set = new Set(played);
  let best = 0;
  let run = 0;
  for (const d of [...set].sort((a, b) => a - b)) {
    run = set.has(d - 1) ? run + 1 : 1;
    best = Math.max(best, run);
  }
  // A streak is still alive today until the day ends without a run.
  let current = 0;
  for (let d = set.has(day) ? day : day - 1; set.has(d); d--) current++;
  return { current, best };
}
