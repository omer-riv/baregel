// Baregel's map: Tel Aviv-Jaffa's streets (src/streets.ts), with its own look, pins and lines.
import { geoMercator, geoPath, type GeoPath, type GeoProjection } from 'd3-geo';
import { select, type Selection } from 'd3-selection';
import 'd3-transition';
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import type { Feature, FeatureCollection, Geometry, MultiLineString } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { DRAW_FROM, LABEL_FROM, STREET_RANKS, TILE_KM, linesPath, placeLabels, roughMeasure, streetWidth, streetsFrom, tileLines, type LabelLine, type Measure, type StreetRank } from '../streets';
import type { Lang } from './words';

const NS = 'http://www.w3.org/2000/svg';
const MAX_ZOOM = 40;
/** Names are placed for one zoom, and hidden once the zoom drifts this far from it. */
const LABEL_DRIFT = 1.35;

type LatLng = [number, number];
type XY = [number, number];

export interface Marker {
  at: LatLng;
  /** guess, answer, and a grade or state for color. */
  cls: string;
  label?: string;
}

export interface Line {
  from: LatLng;
  to: LatLng;
  cls: string;
}

interface Tile {
  box: [number, number, number, number];
  els: SVGPathElement[];
  shown: boolean;
}

interface RankLayer {
  casing: SVGGElement;
  fill: SVGGElement;
  geo: MultiLineString[];
  tiles: Tile[];
}

interface Named {
  names: Record<Lang, string | null>;
  rank: StreetRank;
  geo: MultiLineString;
  xy: XY[][];
  boxes: [number, number, number, number][];
  length: number;
}

/** Room the cards take at the top and bottom of the screen, in pixels, so the map can keep clear of them. */
export interface Insets {
  top: number;
  bottom: number;
}

export class CityMap {
  /** Called with where the player tapped, when taps are on. */
  onTap: ((at: LatLng) => void) | null = null;
  tapsOn = false;
  insets: Insets = { top: 0, bottom: 0 };

  private readonly svg: Selection<SVGSVGElement, unknown, null, undefined>;
  private readonly layer: SVGGElement;
  private readonly out: SVGPathElement;
  private readonly city: SVGPathElement;
  private readonly areas: { el: SVGPathElement; geo: Feature<Geometry> }[];
  private readonly ranks: Map<StreetRank, RankLayer>;
  private readonly names: SVGGElement;
  private readonly named: Named[];
  private readonly overlay: SVGSVGElement;
  private readonly pins: HTMLDivElement;
  private readonly zoomer: ZoomBehavior<SVGSVGElement, unknown>;
  private readonly cityGeo: FeatureCollection;
  private readonly outGeo: FeatureCollection;

  private projection: GeoProjection = geoMercator();
  private path: GeoPath = geoPath(this.projection);
  private width = 0;
  private height = 0;
  private pxPerKm = 1;
  private labelK = 0;
  private lang: Lang;
  private measure: Measure | null = null;

  private markers: { m: Marker; el: HTMLElement }[] = [];
  private lines: { l: Line; el: SVGLineElement; progress: number }[] = [];
  private walker: { el: HTMLElement; from: LatLng; to: LatLng; t: number } | null = null;

  constructor(
    private readonly container: HTMLElement,
    cityTopo: Topology,
    streetTopo: Topology,
    lang: Lang,
  ) {
    this.lang = lang;
    const shapes = (cityTopo.objects.countries as GeometryCollection<{ kind?: string }>).geometries;
    const collect = (keep: (g: (typeof shapes)[number]) => boolean): FeatureCollection => ({
      type: 'FeatureCollection',
      features: shapes.filter(keep).map((g) => feature(cityTopo, g) as Feature<Geometry>),
    });
    this.cityGeo = collect((g) => g.id != null);
    this.outGeo = collect((g) => g.id == null);

    const el = <K extends keyof SVGElementTagNameMap>(tag: K, cls: string) => {
      const node = document.createElementNS(NS, tag);
      node.setAttribute('class', cls);
      return node;
    };
    const svgEl = el('svg', 'bg-map-svg');
    this.layer = el('g', 'bg-map-layer');
    this.out = el('path', 'bg-out');
    this.city = el('path', 'bg-city');

    // Both languages' names are kept, so switching language only renames.
    const he = streetsFrom(streetTopo, 'he');
    const en = streetsFrom(streetTopo, 'en');
    this.areas = he.areas.map((a) => ({ el: el('path', `bg-area ${a.kind}`), geo: a.geo as Feature<Geometry> }));
    this.ranks = new Map(STREET_RANKS.map((r) => [r, { casing: el('g', `bg-casing r${r}`), fill: el('g', `bg-street r${r}`), geo: [], tiles: [] }]));
    for (const s of he.streets) this.ranks.get(s.rank)?.geo.push(s.geo.geometry);
    this.named = he.streets
      .map((s, i) => ({ names: { he: s.name, en: en.streets[i].name }, rank: s.rank, geo: s.geo.geometry, xy: [], boxes: [], length: 0 }) as Named)
      .filter((n) => n.names.he || n.names.en);
    this.names = el('g', 'bg-names');

    // Side streets under main ones: casings first, then fills, each from the smallest rank up.
    const order = [...STREET_RANKS].reverse();
    this.layer.append(this.out, this.city, ...this.areas.map((a) => a.el), ...order.map((r) => this.ranks.get(r)!.casing), ...order.map((r) => this.ranks.get(r)!.fill), this.names);
    svgEl.append(this.layer);
    this.overlay = el('svg', 'bg-map-overlay');
    this.pins = document.createElement('div');
    this.pins.className = 'bg-pins';
    container.append(svgEl, this.overlay, this.pins);

    this.svg = select(svgEl);
    this.zoomer = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, MAX_ZOOM])
      .on('zoom', (event: { transform: ZoomTransform }) => this.zoomed(event.transform))
      .on('end', () => this.placeNames());
    // A second quick tap moves the pin; it shouldn't zoom.
    this.svg.call(this.zoomer).on('dblclick.zoom', null);
    svgEl.addEventListener('click', (event) => {
      if (!this.tapsOn || !this.onTap) return;
      const rect = svgEl.getBoundingClientRect();
      const [x, y] = this.t.invert([event.clientX - rect.left, event.clientY - rect.top]);
      const lonLat = this.projection.invert?.([x, y]);
      if (lonLat) this.onTap([lonLat[1], lonLat[0]]);
    });

    let pending = 0;
    new ResizeObserver(() => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => this.resize());
    }).observe(container);
    this.resize();
  }

  private get t(): ZoomTransform {
    return zoomTransform(this.svg.node()!);
  }

  setLang(lang: Lang): void {
    if (lang === this.lang) return;
    this.lang = lang;
    this.measure = null;
    this.sortNamed();
    this.placeNames();
  }

  /** The look changed: the names' font may have too. */
  restyle(): void {
    this.measure = null;
    this.placeNames();
  }

  // ---- Drawing ------------------------------------------------------------

  private resize(): void {
    const { width, height } = this.container.getBoundingClientRect();
    if (!width || !height || (width === this.width && height === this.height)) return;
    // Keep what's in view where it is, as far as a new size allows.
    const center = this.width ? this.projection.invert?.(this.t.invert([this.width / 2, this.height / 2])) : null;
    const k = this.t.k;
    this.width = width;
    this.height = height;
    this.svg.attr('viewBox', `0 0 ${width} ${height}`);
    this.overlay.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const pad = 12;
    this.projection = geoMercator().fitExtent(
      [
        [pad, pad],
        [width - pad, height - pad],
      ],
      this.cityGeo,
    );
    this.path = geoPath(this.projection);
    const [, y0] = this.projection([34.78, 32.07])!;
    const [, y1] = this.projection([34.78, 32.07 + 1 / 111.2])!;
    this.pxPerKm = Math.abs(y1 - y0);
    this.zoomer.translateExtent([
      [-width * 0.6, -height * 0.6],
      [width * 1.6, height * 1.6],
    ]);
    this.draw();
    if (center) {
      const [x, y] = this.projection(center)!;
      this.svg.call(this.zoomer.transform, zoomIdentity.translate(width / 2 - x * k, height / 2 - y * k).scale(k));
    } else {
      this.zoomed(this.t);
    }
    this.placeNames();
  }

  private projectLines(geo: MultiLineString): XY[][] {
    return geo.coordinates.map((line) => line.map((p) => this.projection(p as XY)!));
  }

  private draw(): void {
    this.out.setAttribute('d', this.path(this.outGeo) ?? '');
    this.city.setAttribute('d', this.path(this.cityGeo) ?? '');
    for (const a of this.areas) a.el.setAttribute('d', this.path(a.geo) ?? '');
    for (const [rank, l] of this.ranks) {
      l.tiles = tileLines(
        l.geo.flatMap((g) => this.projectLines(g)),
        TILE_KM[rank] * this.pxPerKm,
      ).map((tile) => {
        const d = linesPath(tile.lines);
        const els = [0, 1].map(() => {
          const p = document.createElementNS(NS, 'path');
          p.setAttribute('d', d);
          p.style.display = 'none';
          return p;
        });
        return { box: tile.box, els, shown: false };
      });
      l.casing.replaceChildren(...l.tiles.map((t) => t.els[0]));
      l.fill.replaceChildren(...l.tiles.map((t) => t.els[1]));
    }
    for (const n of this.named) {
      n.xy = this.projectLines(n.geo);
      n.boxes = n.xy.map((line) => {
        const xs = line.map((p) => p[0]);
        const ys = line.map((p) => p[1]);
        return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      });
      n.length = n.boxes.reduce((sum, [x0, y0, x1, y1]) => sum + Math.hypot(x1 - x0, y1 - y0), 0);
    }
    this.sortNamed();
    this.labelK = 0;
  }

  /** Main streets are named first, and of those the longest. */
  private sortNamed(): void {
    this.named.sort((a, b) => a.rank - b.rank || b.length - a.length);
  }

  private zoomed(t: ZoomTransform): void {
    this.layer.setAttribute('transform', t.toString());
    const scale = this.pxPerKm * t.k;
    // What's on screen, in zoom-1 coordinates, with a margin so a quick pan doesn't show a gap.
    const pad = 80 / t.k;
    const [vx0, vy0] = t.invert([0, 0]);
    const [vx1, vy1] = t.invert([this.width, this.height]);
    for (const [rank, l] of this.ranks) {
      const shown = scale >= DRAW_FROM[rank];
      const w = streetWidth(rank, scale);
      l.fill.style.display = l.casing.style.display = shown ? '' : 'none';
      l.fill.style.strokeWidth = `${w}px`;
      l.casing.style.strokeWidth = `${w + (rank <= 2 ? 2 : 1.4)}px`;
      if (!shown) continue;
      for (const tile of l.tiles) {
        const [x0, y0, x1, y1] = tile.box;
        const inView = x1 >= vx0 - pad && x0 <= vx1 + pad && y1 >= vy0 - pad && y0 <= vy1 + pad;
        if (inView === tile.shown) continue;
        tile.shown = inView;
        for (const el of tile.els) el.style.display = inView ? '' : 'none';
      }
    }
    const drift = this.labelK ? Math.max(t.k / this.labelK, this.labelK / t.k) : Infinity;
    this.names.style.visibility = drift > LABEL_DRIFT ? 'hidden' : '';
    this.placeOverlay();
  }

  private textMeasure(): Measure {
    if (this.measure) return this.measure;
    const ctx = document.createElement('canvas').getContext?.('2d');
    if (!ctx) return roughMeasure;
    const family = getComputedStyle(this.container).fontFamily || 'sans-serif';
    this.measure = (text, size) => {
      ctx.font = `600 ${size}px ${family}`;
      return ctx.measureText(text).width;
    };
    return this.measure;
  }

  /** Names the streets in view, for the zoom the map has settled at. */
  private placeNames(): void {
    this.names.replaceChildren();
    if (!this.width) return;
    const t = this.t;
    const scale = this.pxPerKm * t.k;
    const pad = 40 / t.k;
    const [vx0, vy0] = t.invert([0, 0]);
    const [vx1, vy1] = t.invert([this.width, this.height]);
    const lines: LabelLine[] = [];
    for (const n of this.named) {
      const name = n.names[this.lang] ?? n.names.he ?? n.names.en;
      if (!name || scale < LABEL_FROM[n.rank]) continue;
      n.xy.forEach((line, i) => {
        const [x0, y0, x1, y1] = n.boxes[i];
        if (x1 < vx0 - pad || x0 > vx1 + pad || y1 < vy0 - pad || y0 > vy1 + pad) return;
        lines.push({ name, rank: n.rank, xy: line.map(([x, y]) => [x * t.k + t.x, y * t.k + t.y]) });
      });
    }
    for (const p of placeLabels(lines, this.width, this.height, this.textMeasure())) {
      // A straight name turned along its stretch, not a textPath: Safari lays
      // out a textPath without bidi, so Hebrew names on one read backwards.
      const [ax, ay] = p.xy[0];
      const [bx, by] = p.xy[p.xy.length - 1];
      const [mx, my] = p.xy[Math.floor(p.xy.length / 2)];
      const x = p.xy.length % 2 ? mx : (mx + p.xy[p.xy.length / 2 - 1][0]) / 2;
      const y = p.xy.length % 2 ? my : (my + p.xy[p.xy.length / 2 - 1][1]) / 2;
      const zx = ((x - t.x) / t.k).toFixed(2);
      const zy = ((y - t.y) / t.k).toFixed(2);
      const text = document.createElementNS(NS, 'text');
      text.setAttribute('class', `bg-name r${p.rank}`);
      text.setAttribute('font-size', String(p.size / t.k));
      text.setAttribute('stroke-width', String(3 / t.k));
      text.setAttribute('x', zx);
      text.setAttribute('y', zy);
      text.setAttribute('dy', '0.35em');
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('transform', `rotate(${((Math.atan2(by - ay, bx - ax) * 180) / Math.PI).toFixed(2)} ${zx} ${zy})`);
      if (/[֐-׿]/.test(p.name)) text.setAttribute('direction', 'rtl');
      text.textContent = p.name;
      this.names.append(text);
    }
    this.labelK = t.k;
    this.names.style.visibility = '';
  }

  // ---- Pins and lines -----------------------------------------------------

  private screen([lat, lon]: LatLng): XY {
    const [x, y] = this.projection([lon, lat])!;
    return this.t.apply([x, y]);
  }

  setMarkers(markers: readonly Marker[]): void {
    this.markers = markers.map((m) => {
      const el = document.createElement('div');
      el.className = `bg-pin ${m.cls}`;
      const dot = document.createElement('span');
      dot.className = 'bg-pin-dot';
      el.append(dot);
      if (m.label) {
        const label = document.createElement('span');
        label.className = 'bg-pin-label';
        label.textContent = m.label;
        el.append(label);
      }
      return { m, el };
    });
    this.pins.replaceChildren(...this.markers.map((x) => x.el), ...(this.walker ? [this.walker.el] : []));
    this.placeOverlay();
  }

  setLines(lines: readonly Line[]): void {
    this.lines = lines.map((l) => {
      const el = document.createElementNS(NS, 'line');
      el.setAttribute('class', `bg-line ${l.cls}`);
      return { l, el, progress: 1 };
    });
    this.overlay.replaceChildren(...this.lines.map((x) => x.el));
    this.placeOverlay();
  }

  /** Draws the last line from its start to its end over `ms`, with a walker at its tip. */
  walk(ms: number, onStep?: (t: number) => void): Promise<void> {
    const line = this.lines[this.lines.length - 1];
    if (!line) return Promise.resolve();
    const el = document.createElement('div');
    el.className = 'bg-walker';
    el.textContent = '🚶';
    this.walker = { el, from: line.l.from, to: line.l.to, t: 0 };
    this.pins.append(el);
    line.progress = 0;
    const start = performance.now();
    return new Promise((resolve) => {
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / ms);
        // Ease out, so the walk slows as it arrives.
        const eased = 1 - (1 - t) ** 2;
        line.progress = eased;
        if (this.walker) this.walker.t = eased;
        this.placeOverlay();
        onStep?.(eased);
        if (t < 1 && this.walker?.el === el) requestAnimationFrame(step);
        else {
          el.remove();
          if (this.walker?.el === el) this.walker = null;
          line.progress = 1;
          this.placeOverlay();
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
  }

  private placeOverlay(): void {
    for (const { m, el } of this.markers) {
      const [x, y] = this.screen(m.at);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    for (const { l, el, progress } of this.lines) {
      const [x1, y1] = this.screen(l.from);
      const [x2, y2] = this.screen(l.to);
      el.setAttribute('x1', x1.toFixed(1));
      el.setAttribute('y1', y1.toFixed(1));
      el.setAttribute('x2', (x1 + (x2 - x1) * progress).toFixed(1));
      el.setAttribute('y2', (y1 + (y2 - y1) * progress).toFixed(1));
    }
    if (this.walker) {
      const [x1, y1] = this.screen(this.walker.from);
      const [x2, y2] = this.screen(this.walker.to);
      const t = this.walker.t;
      this.walker.el.style.transform = `translate(${(x1 + (x2 - x1) * t).toFixed(1)}px, ${(y1 + (y2 - y1) * t).toFixed(1)}px)`;
    }
  }

  // ---- Moving -------------------------------------------------------------

  /** Moves to show all of `points` between the cards; with none, the whole city. */
  fit(points: readonly LatLng[], ms = 700, maxScalePxPerKm = 260): void {
    if (!this.width) return;
    const top = this.insets.top + 28;
    const bottom = this.insets.bottom + 28;
    const side = 36;
    const freeW = Math.max(60, this.width - side * 2);
    const freeH = Math.max(60, this.height - top - bottom);
    let box: [number, number, number, number];
    if (points.length) {
      const xy = points.map(([lat, lon]) => this.projection([lon, lat])!);
      const xs = xy.map((p) => p[0]);
      const ys = xy.map((p) => p[1]);
      box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    } else {
      const [[x0, y0], [x1, y1]] = this.path.bounds(this.cityGeo);
      box = [x0, y0, x1, y1];
    }
    const maxK = points.length ? Math.max(1, maxScalePxPerKm / this.pxPerKm) : MAX_ZOOM;
    const k = Math.max(1, Math.min(maxK, MAX_ZOOM, freeW / Math.max(1, box[2] - box[0]), freeH / Math.max(1, box[3] - box[1])));
    const cx = (box[0] + box[2]) / 2;
    const cy = (box[1] + box[3]) / 2;
    const to = zoomIdentity.translate(this.width / 2 - cx * k, top + freeH / 2 - cy * k).scale(k);
    if (ms > 0) this.svg.transition().duration(ms).call(this.zoomer.transform, to);
    else this.svg.call(this.zoomer.transform, to);
  }

  zoomBy(factor: number): void {
    this.svg.transition().duration(250).call(this.zoomer.scaleBy, factor);
  }
}
