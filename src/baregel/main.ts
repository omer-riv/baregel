// Baregel: a daily game about where Tel Aviv eats and drinks. Five places a
// day; drop a pin on each, and the miss is counted in minutes on foot.
import '@fontsource/karantina/400.css';
import '@fontsource/karantina/700.css';
import '@fontsource/heebo/400.css';
import '@fontsource/heebo/500.css';
import '@fontsource/heebo/700.css';
import '@fontsource/secular-one/400.css';
import '@fontsource/assistant/400.css';
import '@fontsource/assistant/600.css';
import '@fontsource/assistant/800.css';
import '@fontsource/frank-ruhl-libre/400.css';
import '@fontsource/frank-ruhl-libre/500.css';
import '@fontsource/frank-ruhl-libre/900.css';
import './style.css';
import type { Topology } from 'topojson-specification';
import { h } from '../dom';
import { dateOfDay, msToNextDay, picksFor, today, PLACES_PER_DAY } from './daily';
import { CityMap, type Line, type Marker } from './map';
import { GRADE_EMOJI, gradeOf, judge, shareText, streaks, titleFor, totalMinutes, type Guess } from './score';
import { load, randomId, save, type DayRecord } from './store';
import { LANGS, LOOKS, WORDS, type Lang, type Look, type Words } from './words';

interface Venue {
  id: string;
  kind: 'restaurant' | 'bar';
  en: string;
  he: string;
  style: Record<Lang, string>;
  latlng: [number, number];
  in: string;
  fact: Record<Lang, string>;
}

type Screen = 'home' | 'play' | 'reveal' | 'result' | 'mapview';

interface Standing {
  players: number;
  /** How many of them walked more than this player. */
  beaten: number;
}

const KIND_EMOJI = { restaurant: '🍽️', bar: '🍸' } as const;
const THEME_COLORS: Record<Look, string> = { layla: '#120b24', shuk: '#ffd23f', tafrit: '#f4ecdc' };

const params = new URLSearchParams(location.search);
const saved = load();
const app = document.getElementById('app')!;

const pick = <T extends string>(value: string | null, from: readonly T[]): T | undefined => from.find((x) => x === value);
let lang: Lang = pick(params.get('lang'), LANGS) ?? saved.lang ?? (navigator.language?.toLowerCase().startsWith('he') ? 'he' : 'en');
let look: Look = pick(params.get('look'), LOOKS) ?? saved.look ?? 'layla';
let w: Words = WORDS[lang];

const liveDay = today();
/** ?day=N replays another day; it doesn't count toward the streak. */
const asked = Number(params.get('day'));
const day = Number.isInteger(asked) && asked >= 1 && asked <= liveDay ? asked : liveDay;
const live = day === liveDay;
/** A friend's total for today, from a shared link. */
const vs = Number(params.get('d')) === day && /^\d{1,3}$/.test(params.get('vs') ?? '') ? Number(params.get('vs')) : null;

let venues: Venue[] = [];
let picks: Venue[] = [];
let placeNames = new Map<string, Record<Lang, string>>();
let map: CityMap | null = null;
let screen: Screen = 'home';
let record: DayRecord = saved.days[day] ?? { guesses: [], live, done: false };
let pending: [number, number] | null = null;
let standing: Standing | null = null;
let busy = false;

const mapEl = h('div', { class: 'bg-map' });
const top = h('header', { class: 'bg-top' });
const panel = h('main', { class: 'bg-panel' });
const toast = h('div', { class: 'bg-toast', role: 'status' });
app.append(mapEl, top, panel, toast);

function applyChrome(): void {
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'he' ? 'rtl' : 'ltr';
  root.dataset.look = look;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[look]);
  document.title = lang === 'he' ? 'ברגל · המשחק היומי של תל אביב' : 'Baregel · Tel Aviv’s daily game';
}

const buzz = (pattern: number | number[]) => {
  if (window.matchMedia?.('(pointer: coarse)').matches) navigator.vibrate?.(pattern);
};

const nameOf = (v: Venue) => (lang === 'he' ? v.he : v.en);
const otherNameOf = (v: Venue) => (lang === 'he' ? v.en : v.he);
const venueOf = (id: string) => venues.find((v) => v.id === id)!;
const current = () => picks[record.guesses.length];

function persist(): void {
  saved.lang = lang;
  saved.look = look;
  saved.days[day] = record;
  save(saved);
}

function finishedDays(): number[] {
  return Object.entries(saved.days)
    .filter(([, r]) => r.done && r.live)
    .map(([d]) => Number(d));
}

// ---- Top bar ----------------------------------------------------------------

function logo(big = false): HTMLElement {
  return h('div', { class: `bg-logo${big ? ' big' : ''}`, 'aria-label': w.name }, h('span', { class: 'bg-logo-word' }, w.name), h('span', { class: 'bg-logo-feet', 'aria-hidden': 'true' }, '👣'));
}

function renderTop(): void {
  const streak = streaks(finishedDays(), liveDay).current;
  top.replaceChildren(
    screen === 'home' ? h('span', null) : logo(),
    h(
      'div',
      { class: 'bg-top-actions' },
      streak > 0 && h('span', { class: 'bg-chip streak', title: w.streakDays(streak) }, `🔥 ${streak}`),
      h(
        'button',
        {
          class: 'bg-chip button',
          type: 'button',
          title: w.lookLabel,
          onclick: () => setLook(LOOKS[(LOOKS.indexOf(look) + 1) % LOOKS.length]),
        },
        `🎨 ${w.looks[look]}`,
      ),
      h('button', { class: 'bg-chip button', type: 'button', onclick: () => setLang(lang === 'he' ? 'en' : 'he') }, w.otherLang),
    ),
  );
}

function setLook(next: Look): void {
  look = next;
  persist();
  applyChrome();
  render();
  // The fonts differ between looks; names are placed once the new one is in.
  void document.fonts?.ready.then(() => map?.restyle());
  map?.restyle();
}

function setLang(next: Lang): void {
  lang = next;
  w = WORDS[lang];
  persist();
  applyChrome();
  map?.setLang(lang);
  render();
  showOnMap(0);
}

// ---- Screens ----------------------------------------------------------------

function render(): void {
  app.dataset.screen = screen;
  renderTop();
  if (screen === 'home') panel.replaceChildren(home());
  else if (screen === 'play') panel.replaceChildren(question(), playBar());
  else if (screen === 'reveal') panel.replaceChildren(question(), revealSheet(false));
  else if (screen === 'result') panel.replaceChildren(result());
  else panel.replaceChildren(h('div', { class: 'bg-bar' }, h('button', { class: 'bg-btn primary', type: 'button', onclick: () => go('result') }, w.backToResult)));
  measureInsets();
}

function go(next: Screen): void {
  screen = next;
  render();
  showOnMap();
}

/** How much of the screen the cards cover, so the map keeps what matters between them. */
function measureInsets(): void {
  if (!map) return;
  // Offsets, not bounding boxes: the cards are measured while they slide in.
  const q = panel.querySelector<HTMLElement>('.bg-q');
  const bottom = panel.querySelector<HTMLElement>('.bg-bar, .bg-reveal');
  map.insets = { top: q ? q.offsetTop + q.offsetHeight : top.offsetHeight, bottom: bottom ? panel.offsetHeight - bottom.offsetTop : 0 };
}

function lookPicker(): HTMLElement {
  return h(
    'div',
    { class: 'bg-looks', role: 'group', 'aria-label': w.lookLabel },
    h('span', { class: 'bg-looks-label' }, w.lookLabel),
    LOOKS.map((l) => h('button', { class: `bg-look${l === look ? ' on' : ''}`, type: 'button', 'aria-pressed': String(l === look), onclick: () => setLook(l) }, w.looks[l])),
  );
}

/**
 * For showing the game to someone: forgets every day played on this device
 * (the streak with them) and goes back to the first screen. The player gets a
 * new id, so the day played next is counted in the standings as a new result.
 */
function resetButton(): HTMLElement {
  return h(
    'button',
    {
      class: 'bg-reset',
      type: 'button',
      onclick: () => {
        saved.days = {};
        saved.player = randomId();
        record = { guesses: [], live, done: false };
        pending = null;
        standing = null;
        persist();
        go('home');
      },
    },
    '↺ ',
    w.reset,
  );
}

function formatDate(): string {
  return new Intl.DateTimeFormat(lang === 'he' ? 'he-IL' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${dateOfDay(day)}T12:00:00Z`));
}

function home(): HTMLElement {
  const started = record.guesses.length > 0;
  const ready = picks.length > 0;
  return h(
    'section',
    { class: 'bg-home' },
    h('div', { class: 'bg-home-day' }, h('span', { class: 'bg-tag' }, w.dayLabel(day)), h('span', null, live ? formatDate() : w.replay(day))),
    logo(true),
    h('p', { class: 'bg-tagline' }, w.tagline),
    h(
      'ol',
      { class: 'bg-how' },
      w.how.map((line, i) => h('li', null, h('span', { class: 'bg-how-n' }, ['📍', '🚶', '⏱️'][i]), h('span', null, line))),
    ),
    vs !== null && !record.done && h('p', { class: 'bg-challenge' }, '🤝 ', w.challenge(vs)),
    h(
      'button',
      { class: 'bg-btn primary big', type: 'button', disabled: !ready, onclick: () => go(record.done ? 'result' : 'play') },
      !ready ? w.loading : record.done ? w.seeResult : started ? w.resume : w.start,
    ),
    h('p', { class: 'bg-small' }, w.fewerIsBetter),
    lookPicker(),
    resetButton(),
  );
}

function pips(): HTMLElement {
  return h(
    'div',
    { class: 'bg-pips', 'aria-label': `${Math.min(record.guesses.length + 1, PLACES_PER_DAY)} / ${PLACES_PER_DAY}` },
    picks.map((_, i) => {
      const g = record.guesses[i];
      const now = i === (screen === 'reveal' ? record.guesses.length - 1 : record.guesses.length);
      return h('span', { class: `bg-pip${g ? ` done ${gradeOf(g.minutes)}` : ''}${now ? ' now' : ''}` });
    }),
  );
}

/** The card at the top: which place is being asked, or was just answered. */
function question(): HTMLElement {
  const v = screen === 'reveal' ? venueOf(record.guesses[record.guesses.length - 1].id) : current();
  const other = otherNameOf(v);
  return h(
    'section',
    { class: 'bg-q' },
    h('div', { class: 'bg-q-row' }, pips(), h('span', { class: 'bg-q-total' }, `${w.minutes(totalMinutes(record.guesses))} ${w.soFar}`)),
    h('div', { class: 'bg-q-kind' }, `${KIND_EMOJI[v.kind]} ${w.kinds[v.kind]} · ${v.style[lang]}`),
    h('h1', { class: 'bg-q-name' }, nameOf(v)),
    other !== nameOf(v) && h('div', { class: 'bg-q-other', dir: 'auto' }, other),
  );
}

function playBar(): HTMLElement {
  return h(
    'section',
    { class: 'bg-bar' },
    h('p', { class: 'bg-hint' }, pending ? w.moveHint : w.tapHint),
    h('button', { class: 'bg-btn primary big', type: 'button', disabled: !pending, onclick: lockIn }, '📍 ', w.lock),
  );
}

function revealSheet(counting: boolean): HTMLElement {
  const g = record.guesses[record.guesses.length - 1];
  const v = venueOf(g.id);
  const grade = gradeOf(g.minutes);
  const last = record.guesses.length >= picks.length;
  const place = placeNames.get(v.in)?.[lang];
  // Which of the grade's lines: it changes from question to question and day to day, and is the same for everyone.
  const verdicts = w.verdicts[grade];
  return h(
    'section',
    { class: `bg-reveal ${grade}${counting ? ' counting' : ''}` },
    h('div', { class: 'bg-reveal-score' }, h('span', { class: 'bg-reveal-emoji' }, GRADE_EMOJI[grade]), h('span', { class: 'bg-reveal-min' }, w.onFoot(counting ? 0 : g.minutes))),
    h('div', { class: 'bg-reveal-body' }, h('p', { class: 'bg-verdict' }, verdicts[(day + record.guesses.length) % verdicts.length], ' ', h('span', { class: 'bg-meters' }, w.meters(g.km * 1000))), h('p', { class: 'bg-fact' }, place && h('strong', null, `${w.inPlace(place)}. `), v.fact[lang])),
    h('button', { class: 'bg-btn primary big', type: 'button', onclick: nextPlace }, last ? w.finish : w.next),
  );
}

function result(): HTMLElement {
  const total = totalMinutes(record.guesses);
  const title = w.titles[titleFor(record.guesses)];
  const days = finishedDays();
  const { current: streak, best } = streaks(days, liveDay);
  const totals = days.map((d) => totalMinutes(saved.days[d].guesses));
  const lines: string[] = [];
  if (vs !== null) lines.push(total < vs ? w.challengeWon(vs - total) : total > vs ? w.challengeLost(total - vs) : w.challengeTie);
  if (standing) {
    const percent = Math.round((standing.beaten / Math.max(1, standing.players - 1)) * 100);
    // Nobody is told they beat 0%: then it only says how many played.
    lines.push(standing.players < 3 ? w.firstToday : percent > 0 ? w.beat(percent, standing.players) : w.finishedToday(standing.players));
  }
  const countdown = h('strong', { class: 'bg-countdown' }, clock());
  return h(
    'section',
    { class: 'bg-result' },
    h('div', { class: 'bg-home-day' }, h('span', { class: 'bg-tag' }, w.dayLabel(day)), h('span', null, live ? formatDate() : w.replay(day))),
    h('div', { class: 'bg-title-card' }, h('h1', { class: 'bg-title' }, title.name), h('p', { class: 'bg-title-line' }, title.line)),
    h('div', { class: 'bg-total' }, h('span', { class: 'bg-total-n' }, String(total)), h('span', { class: 'bg-total-label' }, w.minutes(total).replace(String(total), '').trim(), ' ', w.totalLabel)),
    h(
      'ol',
      { class: 'bg-marks' },
      record.guesses.map((g, i) => {
        const v = venueOf(g.id);
        return h(
          'li',
          { class: `bg-mark ${gradeOf(g.minutes)}`, style: `--i:${i}` },
          h('span', { class: 'bg-mark-emoji' }, GRADE_EMOJI[gradeOf(g.minutes)]),
          h('span', { class: 'bg-mark-name' }, `${KIND_EMOJI[v.kind]} ${nameOf(v)}`),
          h('span', { class: 'bg-mark-min' }, g.minutes >= 60 ? '60+\u200e' : w.minutes(g.minutes)),
        );
      }),
    ),
    lines.map((line) => h('p', { class: 'bg-compare' }, line)),
    h(
      'div',
      { class: 'bg-actions' },
      h('button', { class: 'bg-btn primary big', type: 'button', onclick: share }, '📤 ', w.share),
      h('button', { class: 'bg-btn', type: 'button', onclick: () => go('mapview') }, '🗺️ ', w.seeMap),
    ),
    h(
      'dl',
      { class: 'bg-stats' },
      (
        [
          [w.stats.played, days.length],
          [w.stats.streak, `🔥 ${streak}`],
          [w.stats.best, best],
          [w.stats.record, totals.length ? w.minutes(Math.min(...totals)) : '–'],
        ] as const
      ).map(([label, value]) => h('div', null, h('dd', null, String(value)), h('dt', null, label))),
    ),
    h('p', { class: 'bg-next' }, w.nextIn, ' ', countdown),
    lookPicker(),
    resetButton(),
  );
}

function clock(): string {
  const s = Math.max(0, Math.floor(msToNextDay(new Date()) / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
}

setInterval(() => {
  const el = panel.querySelector('.bg-countdown');
  if (el) el.textContent = clock();
  // A new day has started: fetch its five places.
  if (live && today() !== liveDay && screen !== 'play' && screen !== 'reveal') location.reload();
}, 1000);

// ---- The map ----------------------------------------------------------------

/** Puts the pins and lines for the screen on the map, and moves to them. */
function showOnMap(ms = 700): void {
  if (!map) return;
  const markers: Marker[] = [];
  const lines: Line[] = [];
  const answered = (g: Guess, named: boolean) => {
    const v = venueOf(g.id);
    const grade = gradeOf(g.minutes);
    markers.push({ at: g.at, cls: `guess ${grade}` }, { at: v.latlng, cls: `answer ${grade}`, label: named ? nameOf(v) : undefined });
    lines.push({ from: g.at, to: v.latlng, cls: grade });
  };
  map.tapsOn = screen === 'play';
  if (screen === 'play') {
    if (pending) markers.push({ at: pending, cls: 'guess pending' });
    map.setLines(lines);
    map.setMarkers(markers);
    if (!pending) map.fit([], ms);
  } else if (screen === 'reveal') {
    const g = record.guesses[record.guesses.length - 1];
    answered(g, true);
    map.setLines(lines);
    map.setMarkers(markers);
    map.fit([g.at, venueOf(g.id).latlng], ms);
  } else if (screen === 'mapview' || screen === 'result') {
    record.guesses.forEach((g) => answered(g, screen === 'mapview'));
    map.setLines(lines);
    map.setMarkers(markers);
    map.fit(
      record.guesses.flatMap((g) => [g.at, venueOf(g.id).latlng]),
      ms,
    );
  } else {
    map.setLines([]);
    map.setMarkers([]);
    map.fit([], ms);
  }
}

function dropPin(at: [number, number]): void {
  if (screen !== 'play' || busy) return;
  const first = !pending;
  pending = at;
  buzz(8);
  if (first) render();
  showOnMap();
}

async function lockIn(): Promise<void> {
  if (!pending || busy || !map) return;
  busy = true;
  const v = current();
  const g = judge(v, pending);
  pending = null;
  record.guesses.push(g);
  record.done = record.guesses.length >= picks.length;
  persist();
  screen = 'reveal';
  app.dataset.screen = screen;
  renderTop();
  const sheet = revealSheet(true);
  panel.replaceChildren(question(), sheet);
  measureInsets();
  // First the map moves to show the pin and the place, then the walk between them.
  const grade = gradeOf(g.minutes);
  map.tapsOn = false;
  map.setLines([]);
  map.setMarkers([{ at: g.at, cls: `guess ${grade}` }]);
  map.fit([g.at, v.latlng], 600);
  await wait(650);
  map.setLines([{ from: g.at, to: v.latlng, cls: grade }]);
  const min = sheet.querySelector('.bg-reveal-min')!;
  await map.walk(500 + Math.min(1500, g.minutes * 70), (t) => {
    min.textContent = w.onFoot(Math.round(g.minutes * t));
  });
  map.setMarkers([
    { at: g.at, cls: `guess ${grade}` },
    { at: v.latlng, cls: `answer ${grade} pop`, label: nameOf(v) },
  ]);
  min.textContent = w.onFoot(g.minutes);
  sheet.classList.remove('counting');
  if (grade === 'door') {
    confetti();
    buzz([20, 50, 20, 50, 40]);
  } else buzz(grade === 'taxi' || grade === 'far' ? [30, 60, 30] : 18);
  if (record.done) void report();
  busy = false;
}

function nextPlace(): void {
  if (busy) return;
  go(record.done ? 'result' : 'play');
  if (record.done) buzz([20, 60, 20, 60, 40]);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function confetti(): void {
  const box = h('div', { class: 'bg-confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < 28; i++) {
    const bit = h('i', null);
    const angle = Math.random() * Math.PI * 2;
    const reach = 80 + Math.random() * 160;
    bit.style.setProperty('--x', `${Math.cos(angle) * reach}px`);
    bit.style.setProperty('--y', `${Math.sin(angle) * reach - 60}px`);
    bit.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
    bit.style.setProperty('--c', `var(--confetti-${i % 4})`);
    bit.style.animationDelay = `${Math.random() * 80}ms`;
    box.append(bit);
  }
  app.append(box);
  setTimeout(() => box.remove(), 1600);
}

// ---- Sharing and standings ----------------------------------------------------

async function share(): Promise<void> {
  const total = totalMinutes(record.guesses);
  const url = `${location.origin}${location.pathname}?d=${day}&vs=${total}`;
  const text = shareText(day, record.guesses, { name: w.name, total: w.shareTotal, title: w.titles[titleFor(record.guesses)].name }, url);
  try {
    // Phones get their share sheet; elsewhere the text is copied.
    if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) {
      await navigator.share({ text });
      return;
    }
    await navigator.clipboard.writeText(text);
    flash(w.copied);
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') return;
    // No clipboard either: show the text to copy by hand.
    window.prompt(w.share, text);
  }
}

function flash(message: string): void {
  toast.textContent = message;
  toast.classList.add('on');
  setTimeout(() => toast.classList.remove('on'), 2200);
}

/** Sends a finished live day to the standings (once per player), and reads how it compares. */
async function report(): Promise<void> {
  if (!live || !record.done) return;
  try {
    const res = await fetch('/api/baregel/results', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ day, total: totalMinutes(record.guesses), player: saved.player }),
    });
    if (!res.ok) return;
    standing = (await res.json()) as Standing;
    if (screen === 'result') render();
  } catch {
    // No server (the game run alone): the result just has no standings.
  }
}

// ---- Start --------------------------------------------------------------------

async function start(): Promise<void> {
  applyChrome();
  render();
  const [food, hoods, city, streets] = await Promise.all([import('../data/food.json'), import('../data/tel-aviv-neighborhoods.json'), import('../data/tel-aviv.json'), import('../data/tel-aviv-streets.json')]);
  venues = (food.default as unknown as Record<string, Venue[]>)['tel-aviv'];
  placeNames = new Map((hoods.default as unknown as { neighborhoods: { id: string; en: string; he: string }[] }).neighborhoods.map((n) => [n.id, { en: n.en, he: n.he }]));
  picks = picksFor(day, venues);
  // A stored day whose places no longer match (the list changed) starts over.
  if (record.guesses.some((g, i) => g.id !== picks[i]?.id)) record = { guesses: [], live, done: false };
  await document.fonts?.ready;
  map = new CityMap(mapEl, city.default as unknown as Topology, streets.default as unknown as Topology, lang);
  map.onTap = dropPin;
  if (record.done) {
    screen = 'result';
    void report();
  }
  render();
  showOnMap(0);
}

void start();
