// The Cloudflare Worker in front of the game: /api/baregel/results keeps the
// daily standings in D1, and everything else is the built page in dist/.
import { PLACES_PER_DAY, today } from '../src/baregel/daily';
import { TAXI_MINUTES } from '../src/baregel/score';

// Just the parts of the Workers runtime types used here.
interface D1Result<T> {
  results: T[];
}
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T>(): Promise<D1Result<T>>;
  first<T>(): Promise<T | null>;
}
interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch<T>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}
export interface Env {
  DB: D1Database;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

const error = (status: number, message: string) => json({ error: message }, status);

// One total a day per player, to tell each player how their day compares.
// `player` is a random id from the player's browser. The table is created on
// first use, so a fresh database needs no setup step.
const SCHEMA = `CREATE TABLE IF NOT EXISTS baregel_results (
  day INTEGER NOT NULL,
  player TEXT NOT NULL,
  total INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (day, player)
)`;
let ready: Promise<unknown> | null = null;

/** POST /api/baregel/results records a finished day (a player's first total stands) and answers with the day's standings. */
async function handleResults(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return error(405, 'Method not allowed');
  let body: { day?: unknown; total?: unknown; player?: unknown };
  try {
    body = await request.json();
  } catch {
    return error(400, 'Expected JSON');
  }
  const { day, total, player } = body;
  // Only today's puzzle, give or take a day for a round that ran past midnight.
  const now = today();
  if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || Math.abs(day - now) > 1) return error(400, 'Invalid day');
  if (typeof total !== 'number' || !Number.isInteger(total) || total < 0 || total > TAXI_MINUTES * PLACES_PER_DAY) return error(400, 'Invalid total');
  if (typeof player !== 'string' || !/^[0-9a-f]{16,40}$/.test(player)) return error(400, 'Invalid player');
  ready ??= env.DB.batch([env.DB.prepare(SCHEMA)]).catch((err: unknown) => {
    ready = null;
    throw err;
  });
  await ready;
  await env.DB.prepare('INSERT OR IGNORE INTO baregel_results (day, player, total, created_at) VALUES (?1, ?2, ?3, ?4)').bind(day, player, total, Date.now()).all();
  // Compared by the total that was stored, so sending another total changes nothing.
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS players, COALESCE(SUM(total > (SELECT total FROM baregel_results WHERE day = ?1 AND player = ?2)), 0) AS beaten
     FROM baregel_results WHERE day = ?1`,
  )
    .bind(day, player)
    .first<{ players: number; beaten: number }>();
  return json({ players: row?.players ?? 1, beaten: row?.beaten ?? 0 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/baregel/results') {
      try {
        return await handleResults(request, env);
      } catch (err) {
        console.error(err);
        return error(500, 'Standings are unavailable');
      }
    }
    if (pathname.startsWith('/api/')) return error(404, 'Not found');
    return env.ASSETS.fetch(request);
  },
};
