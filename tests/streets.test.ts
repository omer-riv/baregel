import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DRAW_FROM, LABEL_FROM, STREET_RANKS, linesPath, placeLabels, roughMeasure, streetWidth, streetsFrom, tileLines, type LabelLine } from '../src/streets';

const root = path.resolve(__dirname, '..');
const read = (file: string) => JSON.parse(fs.readFileSync(path.join(root, 'src/data', file), 'utf8'));
const food = read('food.json') as Record<string, { id: string; latlng: [number, number] }[]>;

/** Distance in km from a point to the nearest street; flat distances are fine at a city's size. */
function nearestStreet(streets: ReturnType<typeof streetsFrom>['streets']) {
  const kx = 111.32 * Math.cos((32.1 * Math.PI) / 180);
  const ky = 110.57;
  const segments = streets.flatMap((s) => s.geo.geometry.coordinates.flatMap((line) => line.slice(1).map((p, i) => [line[i], p])));
  return ([lat, lon]: [number, number]) =>
    Math.min(
      ...segments.map(([[ax, ay], [bx, by]]) => {
        const [px, py, ux, uy] = [(lon - ax) * kx, (lat - ay) * ky, (bx - ax) * kx, (by - ay) * ky];
        const f = Math.max(0, Math.min(1, (px * ux + py * uy) / (ux * ux + uy * uy || 1)));
        return Math.hypot(px - f * ux, py - f * uy);
      }),
    );
}

const AVENUES = [
  ['Dizengoff', 'דיזנגוף'],
  ['Ben Yehuda', 'בן יהודה'],
  ['Allenby', 'אלנבי'],
  ['Ibn Gabirol', 'אבן גבירול'],
  ['Sderot Rothschild', 'שדרות רוטשילד'],
] as const;

describe('Tel Aviv-Jaffa street data', () => {
  const topo = read('tel-aviv-streets.json');
  const en = streetsFrom(topo, 'en');
  const he = streetsFrom(topo, 'he');

  it('names the best-known avenues in both languages, as main streets', () => {
    for (const [enName, heName] of AVENUES) {
      const i = en.streets.findIndex((s) => s.name === enName);
      expect(i, enName).toBeGreaterThanOrEqual(0);
      expect(he.streets[i].name).toBe(heName);
      expect(en.streets[i].rank).toBe(1);
    }
  });

  it('has parks, beaches and water', () => {
    expect(new Set(en.areas.map((a) => a.kind))).toEqual(new Set(['green', 'beach', 'water']));
  });

  it('has a street near every restaurant and bar, so pins can be placed by street', () => {
    const nearest = nearestStreet(en.streets);
    expect(food['tel-aviv'].filter((v) => nearest(v.latlng) > 0.15).map((v) => v.id)).toEqual([]);
  });
});

describe('street styling by zoom', () => {
  it('draws a street before naming it, and the main streets from the start', () => {
    for (const r of STREET_RANKS) expect(DRAW_FROM[r]).toBeLessThan(LABEL_FROM[r]);
    expect(DRAW_FROM[1]).toBe(0);
  });

  it('thickens streets as the map zooms in, main streets most', () => {
    for (const r of STREET_RANKS) expect(streetWidth(r, 400)).toBeGreaterThan(streetWidth(r, 40));
    expect(streetWidth(1, 300)).toBeGreaterThan(streetWidth(3, 300));
  });
});

describe('street names', () => {
  const straight = (name: string, y: number, x0: number, x1: number, rank: LabelLine['rank'] = 2): LabelLine => ({ name, rank, xy: [[x0, y], [x1, y]] });

  it('puts a name on a street long enough to hold it, and not on a short one', () => {
    const placed = placeLabels([straight('Dizengoff', 100, 20, 300), straight('Dizengoff Square', 200, 20, 60)], 400, 400);
    expect(placed.map((p) => p.name)).toEqual(['Dizengoff']);
  });

  it('keeps names apart, the first one given winning', () => {
    const placed = placeLabels([straight('Allenby', 100, 20, 300), straight('Herzl', 104, 20, 300)], 400, 400);
    expect(placed.map((p) => p.name)).toEqual(['Allenby']);
  });

  it('reads left to right whichever way the street was drawn', () => {
    const [p] = placeLabels([straight('Shenkin', 100, 300, 20)], 400, 400);
    expect(p.xy[0][0]).toBeLessThan(p.xy[p.xy.length - 1][0]);
  });

  it('keeps names on screen, and only on the part of a street in view', () => {
    const placed = placeLabels([straight('Ibn Gabirol', 100, -2000, 150)], 400, 400);
    expect(placed).toHaveLength(1);
    for (const [x] of placed[0].xy) expect(x).toBeGreaterThanOrEqual(0);
  });

  it('skips sharp bends', () => {
    const bent: LabelLine = { name: 'HaYarkon', rank: 2, xy: [[100, 100], [130, 300], [160, 100]] };
    expect(placeLabels([bent], 400, 400)).toEqual([]);
  });

  it('repeats the name along a long street', () => {
    const placed = placeLabels([straight('Begin', 300, 0, 2000)], 2000, 600);
    expect(placed.length).toBeGreaterThan(2);
  });

  it('measures Hebrew a little narrower than English', () => {
    expect(roughMeasure('דיזנגוף', 12)).toBeLessThan(roughMeasure('Dizengof', 12));
  });
});

describe('street tiles', () => {
  it('cuts a line where it crosses into the next tile, keeping the crossing in both pieces', () => {
    const tiles = tileLines([[[1, 1], [5, 1], [12, 1], [15, 1]]], 10);
    expect(tiles).toHaveLength(2);
    expect(tiles[0].lines).toEqual([[[1, 1], [5, 1], [12, 1]]]);
    expect(tiles[1].lines).toEqual([[[12, 1], [15, 1]]]);
    expect(tiles[0].box).toEqual([1, 1, 12, 1]);
    expect(tiles[1].box).toEqual([12, 1, 15, 1]);
  });

  it('keeps every segment of the lines', () => {
    const line: [number, number][] = Array.from({ length: 50 }, (_, i) => [i * 3.7, Math.sin(i) * 20]);
    const segments = (lines: [number, number][][]) => lines.flatMap((l) => l.slice(1).map((p, i) => `${l[i]}>${p}`));
    const tiled = tileLines([line], 8).flatMap((t) => segments(t.lines));
    expect(tiled.sort()).toEqual(segments([line]).sort());
  });

  it('writes path data', () => {
    expect(linesPath([[[0, 0], [1.234, 2]], [[3, 4], [5, 6]]])).toBe('M0,0L1.23,2M3,4L5,6');
  });
});
