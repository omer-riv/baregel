import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIRST_DATE, PLACES_PER_DAY, dateOfDay, dayNumber, localDate, msToNextDay, picksFor } from '../src/baregel/daily';
import { GRADES, TAXI_MINUTES, gradeOf, judge, shareText, streaks, titleFor, walkMinutes, type Guess } from '../src/baregel/score';
import { WORDS } from '../src/baregel/words';

const venues = (JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/data/food.json'), 'utf8')) as Record<string, { id: string; kind: 'restaurant' | 'bar'; en: string; latlng: [number, number] }[]>)['tel-aviv'];

describe('Baregel days', () => {
  it('counts days from the first date, by the date in Tel Aviv', () => {
    expect(dayNumber(FIRST_DATE)).toBe(1);
    expect(dayNumber('2026-12-13')).toBe(2);
    expect(dayNumber('2027-12-12')).toBe(366);
    expect(dateOfDay(2)).toBe('2026-12-13');
    // 22:30 UTC is already the next day in Tel Aviv.
    expect(localDate(new Date('2026-12-12T22:30:00Z'))).toBe('2026-12-13');
    expect(localDate(new Date('2026-12-12T21:30:00Z'))).toBe('2026-12-12');
    expect(msToNextDay(new Date('2026-12-12T21:30:00Z'))).toBe(30 * 60_000);
  });

  it('asks 3 restaurants and 2 bars a day, the same for everyone', () => {
    for (let day = 1; day <= 40; day++) {
      const picks = picksFor(day, venues);
      expect(picks).toHaveLength(PLACES_PER_DAY);
      expect(picks.filter((v) => v.kind === 'bar')).toHaveLength(2);
      // The same whatever order the list is in.
      expect(picksFor(day, [...venues].reverse()).map((v) => v.id)).toEqual(picks.map((v) => v.id));
    }
  });

  it('asks every place once before any comes up again', () => {
    for (const first of [1, 11, 21]) {
      const ids = Array.from({ length: 10 }, (_, i) => picksFor(first + i, venues)).flatMap((p) => p.map((v) => v.id));
      expect(new Set(ids).size).toBe(50);
    }
    expect(picksFor(1, venues).map((v) => v.id)).not.toEqual(picksFor(11, venues).map((v) => v.id));
  });
});

/** A guess that missed by `minutes`, `bearing` degrees clockwise from north. */
function miss(minutes: number, kind: 'restaurant' | 'bar' = 'restaurant', bearing = 0): Guess {
  const km = (minutes * 4.8) / 60 / 1.3;
  const rad = (bearing * Math.PI) / 180;
  return { id: 'x', kind, at: [0, 0], km, minutes, north: km * Math.cos(rad), east: km * Math.sin(rad) };
}

describe('Baregel scoring', () => {
  it('counts a miss in minutes on foot, up to a taxi ride', () => {
    expect(walkMinutes(0)).toBe(0);
    expect(walkMinutes(0.4)).toBe(7);
    expect(walkMinutes(1)).toBe(16);
    expect(walkMinutes(12)).toBe(TAXI_MINUTES);
    expect([0, 1, 2, 4, 5, 9, 10, 19, 20, 59, 60].map(gradeOf)).toEqual(['door', 'door', 'corner', 'corner', 'short', 'short', 'walk', 'walk', 'far', 'far', 'taxi']);
  });

  it('judges a pin by its distance and direction from the place', () => {
    const hasalon = venues.find((v) => v.id === 'hasalon')!;
    expect(judge(hasalon, hasalon.latlng).minutes).toBe(0);
    const g = judge(hasalon, [hasalon.latlng[0] + 0.009, hasalon.latlng[1] - 0.0106]);
    expect(g.north).toBeCloseTo(1, 1);
    expect(g.east).toBeCloseTo(-1, 1);
    expect(g.km).toBeCloseTo(Math.SQRT2, 1);
    expect(g.minutes).toBe(23);
  });

  it('gives a title for how the run went', () => {
    const r = (m: number, bearing = 0) => miss(m, 'restaurant', bearing);
    const b = (m: number, bearing = 0) => miss(m, 'bar', bearing);
    // Bearings spread around, so nothing leans.
    expect(titleFor([r(0), r(1), b(0), r(1), b(1)])).toBe('gps');
    expect(titleFor([r(2), r(3), b(0), r(1), b(2)])).toBe('regular');
    expect(titleFor([r(2), r(40), b(3), r(1), b(2)])).toBe('oneTooMany');
    expect(titleFor([r(60), r(60), b(60), r(60), b(60)])).toBe('justLanded');
    expect(titleFor([r(18, 0), b(3), r(20, 120), b(4), r(16, 240)])).toBe('liquidDinner');
    expect(titleFor([r(2), b(18, 0), r(3), b(22, 180), r(1)])).toBe('homeByTen');
    expect(titleFor([r(12, 10), r(15, 350), b(9, 20), r(2), b(14, 0)])).toBe('north');
    expect(titleFor([r(12, 170), r(15, 190), b(9, 180), r(2), b(14, 200)])).toBe('south');
    expect(titleFor([r(12, 270), r(15, 260), b(9, 280), r(2), b(14, 270)])).toBe('sea');
    expect(titleFor([r(12, 90), r(15, 80), b(9, 100), r(2), b(14, 90)])).toBe('ayalon');
    expect(titleFor([r(20, 0), b(16, 180), r(8, 90), b(3), r(2)])).toBe('slowStarter');
    expect(titleFor([r(2), b(3), r(8, 90), b(16, 180), r(20, 0)])).toBe('longNight');
    expect(titleFor([r(6, 0), b(8, 90), r(5, 180), b(9, 270), r(7, 45)])).toBe('aroundHere');
    expect(titleFor([r(3), b(8, 90), r(2), b(9, 270), r(1)])).toBe('local');
    expect(titleFor([r(3), b(14, 90), r(12, 180), b(11, 270), r(1)])).toBe('noWaze');
    expect(titleFor([r(22, 0), b(14, 90), r(25, 180), b(21, 270), r(11, 45)])).toBe('needsWaze');
    expect(titleFor([r(45, 0), b(34, 90), r(50, 180), b(31, 270), r(41, 45)])).toBe('taxi');
  });

  it('shares a result that gives no place away', () => {
    const guesses = picksFor(1, venues).map((v, i) => ({ ...miss([0, 3, 7, 12, 60][i], v.kind), id: v.id }));
    const text = shareText(1, guesses, { name: 'Baregel', total: WORDS.en.shareTotal, title: 'Fine without Waze' }, 'https://example.com/baregel/?d=1&vs=82');
    expect(text).toBe('Baregel #1 · 82 min on foot\n🎯🟢🟡🟠🚕\n“Fine without Waze”\nhttps://example.com/baregel/?d=1&vs=82');
    for (const v of picksFor(1, venues)) expect(text).not.toContain(v.en);
  });

  it('counts days in a row', () => {
    expect(streaks([], 5)).toEqual({ current: 0, best: 0 });
    expect(streaks([1, 2, 3, 5], 5)).toEqual({ current: 1, best: 3 });
    // Yesterday's streak is still alive until today ends.
    expect(streaks([3, 4], 5)).toEqual({ current: 2, best: 2 });
    expect(streaks([1, 2], 5)).toEqual({ current: 0, best: 2 });
  });

  it('has every title, verdict and look in both languages', () => {
    expect(Object.keys(WORDS.he.titles).sort()).toEqual(Object.keys(WORDS.en.titles).sort());
    for (const g of GRADES) {
      expect(WORDS.en.verdicts[g]).toHaveLength(3);
      expect(WORDS.he.verdicts[g]).toHaveLength(3);
      for (const line of WORDS.en.verdicts[g]) expect(line).not.toMatch(/\p{Script=Hebrew}/u);
      for (const line of WORDS.he.verdicts[g]) expect(line).toMatch(/\p{Script=Hebrew}/u);
    }
    for (const t of Object.values(WORDS.he.titles)) expect(t.name + t.line).toMatch(/\p{Script=Hebrew}/u);
  });
});
