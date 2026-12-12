// The street map under the pins: which streets show at a zoom, how thick, and
// where their names go. Kept free of DOM code so it can be tested;
// src/baregel/map.ts draws the result.
import type { Feature, MultiLineString, MultiPolygon } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { Lang } from './baregel/words';

/** 0 motorway, 1 main avenue, 2 other through street, 3 side street, 4 pedestrian. */
export type StreetRank = 0 | 1 | 2 | 3 | 4;
export const STREET_RANKS: readonly StreetRank[] = [0, 1, 2, 3, 4];

export interface Street {
  rank: StreetRank;
  /** In the map's language; null for unnamed bits and streets with no name in it. */
  name: string | null;
  geo: Feature<MultiLineString>;
}

export interface StreetArea {
  kind: 'green' | 'beach' | 'water';
  geo: Feature<MultiPolygon>;
}

interface StreetProps {
  r: StreetRank;
  he?: string;
  en?: string;
}

/** The streets and areas from src/data/tel-aviv-streets.json, with names in one language. */
export function streetsFrom(topology: Topology, lang: Lang): { streets: Street[]; areas: StreetArea[] } {
  const streets = (topology.objects.streets as GeometryCollection<StreetProps>).geometries.map((g) => {
    const p = (g.properties ?? { r: 3 }) as StreetProps;
    return { rank: p.r, name: p[lang] ?? null, geo: feature(topology, g) as Feature<MultiLineString> };
  });
  const areas = (topology.objects.areas as GeometryCollection<{ kind: StreetArea['kind'] }>).geometries.map((g) => ({
    kind: (g.properties as { kind?: StreetArea['kind'] } | undefined)?.kind ?? 'green',
    geo: feature(topology, g) as Feature<MultiPolygon>,
  }));
  return { streets, areas };
}

// Scales are in screen pixels per km. Tel Aviv-Jaffa is about 15 km long, so a
// phone showing the whole city is at about 30, and a few blocks fill it at 300.

/** Streets of each rank are drawn from this scale up. */
export const DRAW_FROM: Record<StreetRank, number> = { 0: 0, 1: 0, 2: 45, 3: 110, 4: 160 };
/** And named from this scale up. */
export const LABEL_FROM: Record<StreetRank, number> = { 0: 55, 1: 55, 2: 150, 3: 240, 4: 320 };
/** Line widths in screen pixels at the scale where a street map is easiest to read. */
const WIDTHS: Record<StreetRank, number> = { 0: 7, 1: 7, 2: 5, 3: 2.8, 4: 2.2 };
const FULL_WIDTH_AT = 320;
/** Name sizes in pixels. */
export const LABEL_SIZES: Record<StreetRank, number> = { 0: 12.5, 1: 12.5, 2: 11.5, 3: 10.5, 4: 10 };

/** How thick a street of `rank` is drawn at `pxPerKm`, in screen pixels: thinner zoomed out, a little thicker zoomed right in. */
export function streetWidth(rank: StreetRank, pxPerKm: number): number {
  const f = Math.min(1.6, Math.max(0.2, (pxPerKm / FULL_WIDTH_AT) ** 0.6));
  return Math.max(0.8, Math.round(WIDTHS[rank] * f * 10) / 10);
}

/** A street's line on screen, for naming. */
export interface LabelLine {
  name: string;
  rank: StreetRank;
  /** Screen pixels. */
  xy: [number, number][];
}

/** A placed name: its line, left to right, with the name centered on it. */
export interface PlacedLabel {
  name: string;
  rank: StreetRank;
  size: number;
  xy: [number, number][];
}

/** Pixel width of a name at a size; Hebrew letters run a little narrower. */
export type Measure = (text: string, size: number) => number;
export const roughMeasure: Measure = (text, size) => text.length * size * (/[֐-׿]/.test(text) ? 0.5 : 0.56);

/** Room left around a name, in pixels: at its ends, from the screen edge, and from other names. */
const END_ROOM = 8;
const EDGE = 6;
/** One street's names repeat no closer than this, in pixels. */
const REPEAT_GAP = 260;
/** A name only goes on a stretch this straight: its chord at least this share of its length. */
const STRAIGHT = 0.93;

/**
 * Names for the streets on a `width` × `height` screen, placed greedily in
 * the order given (most important first) wherever they fit: along a fairly
 * straight stretch, inside the screen, clear of names already placed, and
 * reading left to right.
 */
export function placeLabels(lines: readonly LabelLine[], width: number, height: number, measure: Measure = roughMeasure): PlacedLabel[] {
  const placed: PlacedLabel[] = [];
  /** Circles along the names placed so far: x, y, radius. */
  const taken: [number, number, number][] = [];
  const free = (pts: [number, number][], r: number) => pts.every(([x, y]) => taken.every(([tx, ty, tr]) => (x - tx) ** 2 + (y - ty) ** 2 >= (r + tr) ** 2));
  const inside = ([x, y]: [number, number], pad: number) => x >= pad && x <= width - pad && y >= pad && y <= height - pad;

  for (const line of lines) {
    const size = LABEL_SIZES[line.rank];
    const tw = measure(line.name, size);
    for (const run of runsInside(line.xy, width, height)) {
      const cum = lengths(run);
      const total = cum[cum.length - 1];
      if (total < tw + 2 * END_ROOM) continue;
      // One name in the middle of a short stretch; on a long one, one every REPEAT_GAP or so.
      const n = Math.max(1, Math.floor(total / (tw + REPEAT_GAP)));
      for (let i = 0; i < n; i++) {
        const mid = ((i + 0.5) * total) / n;
        const from = mid - tw / 2 - END_ROOM;
        const to = mid + tw / 2 + END_ROOM;
        if (from < 0 || to > total) continue;
        const a = pointAt(run, cum, mid - tw / 2);
        const b = pointAt(run, cum, mid + tw / 2);
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < tw * STRAIGHT) continue;
        const samples: [number, number][] = [];
        for (let d = mid - tw / 2; d <= mid + tw / 2 + 0.01; d += size * 0.6) samples.push(pointAt(run, cum, d));
        const r = size * 0.95;
        if (!samples.every((p) => inside(p, EDGE + size / 2)) || !free(samples, r)) continue;
        for (const [x, y] of samples) taken.push([x, y, r]);
        let xy = slice(run, cum, from, to);
        if (xy[xy.length - 1][0] < xy[0][0]) xy = xy.reverse();
        placed.push({ name: line.name, rank: line.rank, size, xy });
      }
    }
  }
  return placed;
}

/** The stretches of a line inside the screen (with a margin), cut where they cross its edge, so names land where they can be seen. */
function runsInside(xy: readonly [number, number][], width: number, height: number): [number, number][][] {
  const m = 40;
  const box = [-m, -m, width + m, height + m] as const;
  const runs: [number, number][][] = [];
  let run: [number, number][] = [];
  const close = () => {
    if (run.length > 1) runs.push(run);
    run = [];
  };
  for (let i = 1; i < xy.length; i++) {
    const cut = clipSegment(xy[i - 1], xy[i], box);
    if (!cut) {
      close();
      continue;
    }
    const [a, b] = cut;
    const last = run[run.length - 1];
    if (!last || last[0] !== a[0] || last[1] !== a[1]) {
      close();
      run.push(a);
    }
    run.push(b);
    // Leaving the box ends the stretch.
    if (b[0] !== xy[i][0] || b[1] !== xy[i][1]) close();
  }
  close();
  return runs;
}

/** The part of the segment from a to b inside a box [x0, y0, x1, y1] (Liang-Barsky), or null. */
function clipSegment(a: [number, number], b: [number, number], [x0, y0, x1, y1]: readonly [number, number, number, number]): [[number, number], [number, number]] | null {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  let t0 = 0;
  let t1 = 1;
  for (const [p, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  const at = (t: number): [number, number] => (t === 0 ? a : t === 1 ? b : [a[0] + t * dx, a[1] + t * dy]);
  return [at(t0), at(t1)];
}

function lengths(xy: readonly [number, number][]): number[] {
  const cum = [0];
  for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
  return cum;
}

function pointAt(xy: readonly [number, number][], cum: readonly number[], d: number): [number, number] {
  let i = 1;
  while (i < cum.length - 1 && cum[i] < d) i++;
  const span = cum[i] - cum[i - 1] || 1;
  const t = Math.min(1, Math.max(0, (d - cum[i - 1]) / span));
  return [xy[i - 1][0] + t * (xy[i][0] - xy[i - 1][0]), xy[i - 1][1] + t * (xy[i][1] - xy[i - 1][1])];
}

/** The part of a line between two distances along it. */
function slice(xy: readonly [number, number][], cum: readonly number[], from: number, to: number): [number, number][] {
  const out: [number, number][] = [pointAt(xy, cum, from)];
  for (let i = 0; i < xy.length; i++) if (cum[i] > from && cum[i] < to) out.push(xy[i]);
  out.push(pointAt(xy, cum, to));
  return out;
}

// Zoomed in, a few blocks fill the screen, yet a path of the whole city's
// streets is redrawn on every frame of a pan or a pinch. So each rank's
// streets are cut into square tiles, and only the tiles in view are drawn,
// as tiled web maps do. Ranks seen only close up get smaller tiles.

/** Tile sides in km, for each rank. */
export const TILE_KM: Record<StreetRank, number> = { 0: 2, 1: 2, 2: 1, 3: 0.5, 4: 0.5 };

/** Lines in one tile, and the box [x0, y0, x1, y1] they lie in. */
export interface Tile {
  box: [number, number, number, number];
  lines: [number, number][][];
}

/**
 * Cuts lines (in screen pixels at zoom 1) into tiles `size` pixels square: a
 * line is cut where it crosses from one tile to the next, with the segment
 * across the edge in both pieces so they join up.
 */
export function tileLines(lines: readonly (readonly [number, number][])[], size: number): Tile[] {
  const tiles = new Map<string, Tile>();
  const keyOf = ([x, y]: readonly [number, number]) => `${Math.floor(x / size)},${Math.floor(y / size)}`;
  const add = (key: string, piece: [number, number][]) => {
    if (piece.length < 2) return;
    let tile = tiles.get(key);
    if (!tile) tiles.set(key, (tile = { box: [Infinity, Infinity, -Infinity, -Infinity], lines: [] }));
    tile.lines.push(piece);
    for (const [x, y] of piece) {
      tile.box[0] = Math.min(tile.box[0], x);
      tile.box[1] = Math.min(tile.box[1], y);
      tile.box[2] = Math.max(tile.box[2], x);
      tile.box[3] = Math.max(tile.box[3], y);
    }
  };
  for (const line of lines) {
    if (line.length < 2) continue;
    let key = keyOf(line[0]);
    let piece: [number, number][] = [line[0]];
    for (let i = 1; i < line.length; i++) {
      piece.push(line[i]);
      const next = keyOf(line[i]);
      if (next !== key && i < line.length - 1) {
        add(key, piece);
        key = next;
        piece = [line[i]];
      }
    }
    add(key, piece);
  }
  return [...tiles.values()];
}

/** SVG path data for lines, to two decimals. */
export function linesPath(lines: readonly (readonly [number, number][])[]): string {
  let d = '';
  for (const line of lines) {
    line.forEach(([x, y], i) => {
      d += `${i ? 'L' : 'M'}${Math.round(x * 100) / 100},${Math.round(y * 100) / 100}`;
    });
  }
  return d;
}
