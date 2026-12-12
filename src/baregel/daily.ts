// Baregel's daily puzzle: which day it is in Tel Aviv, and which five places
// that day asks. Everyone gets the same five, picked from the day's number alone.
// Kept free of DOM code so it can be tested and shared with the Worker.
import { seededRng, shuffle } from '../random';

/** A day starts at midnight in Tel Aviv, wherever the player is. */
export const TIME_ZONE = 'Asia/Jerusalem';
/** Day 1. */
export const FIRST_DATE = '2026-12-12';
/** Each day asks 3 restaurants and 2 bars. */
export const RESTAURANTS_PER_DAY = 3;
export const BARS_PER_DAY = 2;
export const PLACES_PER_DAY = RESTAURANTS_PER_DAY + BARS_PER_DAY;

const DAY_MS = 86_400_000;

/** The date in Tel Aviv at `now`, as YYYY-MM-DD. */
export function localDate(now: Date): string {
  // en-CA writes dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const utcMs = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** The puzzle's number on a date: 1 on FIRST_DATE, and one more each day. */
export function dayNumber(date: string): number {
  return Math.round((utcMs(date) - utcMs(FIRST_DATE)) / DAY_MS) + 1;
}

export function dateOfDay(day: number): string {
  return new Date(utcMs(FIRST_DATE) + (day - 1) * DAY_MS).toISOString().slice(0, 10);
}

export const today = (now = new Date()): number => dayNumber(localDate(now));

/** Milliseconds until the next puzzle (an hour off on the two nights the clocks change). */
export function msToNextDay(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const num = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return DAY_MS - (num('hour') * 3600 + num('minute') * 60 + num('second')) * 1000 - now.getMilliseconds();
}

export interface Pickable {
  id: string;
  kind: 'restaurant' | 'bar';
}

/**
 * The day's places, in the order they are asked. The list is dealt out in
 * cycles: every place comes up once before any comes up again (10 days for 30
 * restaurants and 20 bars), and each cycle deals them in a new order.
 */
export function picksFor<T extends Pickable>(day: number, venues: readonly T[]): T[] {
  const sorted = [...venues].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const restaurants = sorted.filter((v) => v.kind === 'restaurant');
  const bars = sorted.filter((v) => v.kind === 'bar');
  const cycleDays = Math.max(1, Math.min(Math.floor(restaurants.length / RESTAURANTS_PER_DAY), Math.floor(bars.length / BARS_PER_DAY)));
  const index = Math.max(0, day - 1);
  const cycle = Math.floor(index / cycleDays);
  const i = index % cycleDays;
  const seed = (n: number) => seededRng(Math.imul(n + 1, 0x9e3779b1) ^ 0xba5e6e1);
  const r = shuffle(restaurants, seed(cycle * 3));
  const b = shuffle(bars, seed(cycle * 3 + 1));
  const picked = [...r.slice(i * RESTAURANTS_PER_DAY, (i + 1) * RESTAURANTS_PER_DAY), ...b.slice(i * BARS_PER_DAY, (i + 1) * BARS_PER_DAY)];
  return shuffle(picked, seed(day * 3 + 2));
}
