// Baregel's text, in English and Hebrew, and its looks.
import type { Grade, TitleId } from './score';

export type Lang = 'en' | 'he';
export const LANGS: readonly Lang[] = ['he', 'en'];

/** The design languages the game can wear; see style.css. */
export type Look = 'layla' | 'shuk' | 'tafrit';
export const LOOKS: readonly Look[] = ['layla', 'shuk', 'tafrit'];

export interface Words {
  name: string;
  /** The other language's name, on the button that switches to it. */
  otherLang: string;
  tagline: string;
  how: [string, string, string];
  dayLabel: (day: number) => string;
  start: string;
  resume: string;
  seeResult: string;
  fewerIsBetter: string;
  kinds: { restaurant: string; bar: string };
  tapHint: string;
  moveHint: string;
  lock: string;
  next: string;
  finish: string;
  minutes: (n: number) => string;
  onFoot: (n: number) => string;
  meters: (m: number) => string;
  soFar: string;
  /** A few lines for each grade, in the voice of a friend who walked to the pin; one is picked per question. */
  verdicts: Record<Grade, readonly string[]>;
  inPlace: (place: string) => string;
  titles: Record<TitleId, { name: string; line: string }>;
  totalLabel: string;
  share: string;
  copied: string;
  shareTotal: (n: number) => string;
  seeMap: string;
  backToResult: string;
  nextIn: string;
  stats: { played: string; streak: string; best: string; record: string };
  streakDays: (n: number) => string;
  beat: (percent: number, players: number) => string;
  firstToday: string;
  finishedToday: (players: number) => string;
  challenge: (n: number) => string;
  challengeWon: (by: number) => string;
  challengeLost: (by: number) => string;
  challengeTie: string;
  looks: Record<Look, string>;
  lookLabel: string;
  replay: (day: number) => string;
  loading: string;
  /** Starts the game over on this device, for showing it to someone. */
  reset: string;
}

const EN: Words = {
  name: 'Baregel',
  otherLang: 'עברית',
  tagline: 'How well do you know where Tel Aviv eats and drinks?',
  how: ['Five places a day, the same for everyone.', 'Drop a pin where you think each one is.', 'Your miss is counted in minutes on foot.'],
  dayLabel: (day) => `Day ${day}`,
  start: 'Start walking',
  resume: 'Keep walking',
  seeResult: 'See today’s result',
  fewerIsBetter: 'Fewer minutes is better.',
  kinds: { restaurant: 'Restaurant', bar: 'Bar' },
  tapHint: 'Tap the map to drop your pin',
  moveHint: 'Tap again to move it',
  lock: 'Lock it in',
  next: 'Next place',
  finish: 'See how you did',
  minutes: (n) => `${n} min`,
  onFoot: (n) => (n >= 60 ? '60+ min on foot' : `${n} min on foot`),
  meters: (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km away` : `${Math.round(m / 10) * 10} m away`),
  soFar: 'so far',
  verdicts: {
    door: ['Right at the door. So how many times have you been here this week?', 'A direct hit. Do you have a life outside of eating out?', 'Spot on. Even a broken clock is right twice a day.'],
    corner: ['Almost. “Almost” is also what they say about whoever lost.', 'Off by a building and a half. I found the door myself, thanks.', 'Two minutes off. Close enough to hurt, too far to brag about.'],
    short: ['“It’s right here.” Sure. Like “I’m on my way” means on your way.', 'Thanks for the walk. I didn’t ask for one.', 'This is what happens when someone says “I know a shortcut”.'],
    walk: ['A quarter of an hour on foot. Is there anyone else here I can ask instead of you?', 'You sent me to a different neighborhood. With total confidence. That’s the impressive part.', 'My mother navigates better, and she holds the map upside down.'],
    far: ['I’m outside a laundromat. Lucky for you we’re still on speaking terms.', 'That’s not a wrong turn, that’s the wrong part of town. Tel Aviv. Heard of it?', 'By the time I get there the kitchen will be closed. We’re ordering pizza, and you’re paying.'],
    taxi: ['Taxi. Now. The bill goes to you, and so does the complaint.', 'Going by your pin, this place is in another city. Are you sure you live here?', 'I asked someone here where it is. They laughed. So did I, at you.'],
  },
  inPlace: (place) => `In ${place}`,
  titles: {
    gps: { name: 'Human GPS', line: 'Five out of five. Impressive, and worrying. When did you last cook at home?' },
    regular: { name: 'Has a regular table', line: 'Nobody gets lost with you. They just go broke on restaurants.' },
    oneTooMany: { name: 'One drink too many', line: 'Four times fine, and once like you were navigating with your eyes shut. We don’t talk about that one.' },
    liquidDinner: { name: 'Liquid dinner', line: 'You found every bar with your eyes closed, and not one restaurant. Your liver would like a word.' },
    homeByTen: { name: 'Home by ten', line: 'Restaurants yes, bars no. When did you last go out, your bar mitzvah?' },
    north: { name: 'Ramat Aviv is calling', line: 'You sent me too far north every time. Your parents in Ramat Aviv say hi.' },
    south: { name: 'Everything’s in Florentin', line: 'You sent me too far south every time. Not everything is in Florentin, even if your tattoo is from there.' },
    sea: { name: 'Always toward the sea', line: 'You sent me to the beach every time. We came to eat, not to play matkot.' },
    ayalon: { name: 'The Ayalon is calling', line: 'Too far east every time. A bit more and I’m in Givatayim. Maybe that’s more your scene.' },
    slowStarter: { name: 'Needed a coffee first', line: 'The first two were embarrassing. Then you woke up. Next time, coffee before you open a map.' },
    longNight: { name: 'The night got long', line: 'You started like a local and finished like a tourist. How much did you drink in between?' },
    justLanded: { name: 'Fresh off the plane', line: 'Five taxis in one evening. The sea is to the west, your passport is in your pocket, welcome.' },
    aroundHere: { name: 'It’s around here somewhere', line: '“Around here somewhere” is not an address, it’s an excuse. Five laps of the block.' },
    local: { name: 'From the neighborhood', line: 'Not bad. You’ve clearly been to all these places. Clearly someone else did the navigating.' },
    noWaze: { name: 'Fine without Waze', line: 'We got everywhere. Eventually. My feet have a message for you, but it isn’t printable.' },
    needsWaze: { name: 'Lost without Waze', line: 'Next time I’m navigating. Preferably holding the pin, too.' },
    taxi: { name: 'Takes a taxi everywhere', line: 'The taxi driver knows me by name. He’s asking if you’re navigating tomorrow too. He’s counting on it.' },
  },
  totalLabel: 'on foot today',
  share: 'Share result',
  copied: 'Copied. Paste it to your friends.',
  shareTotal: (n) => `${n} min on foot`,
  seeMap: 'See it on the map',
  backToResult: 'Back to the result',
  nextIn: 'Next five places in',
  stats: { played: 'Played', streak: 'Streak', best: 'Best streak', record: 'Best day' },
  streakDays: (n) => `${n} day${n === 1 ? '' : 's'} in a row`,
  beat: (percent, players) => `You walked less than ${percent}% of today’s ${players} players.`,
  firstToday: 'You’re among the first to finish today.',
  finishedToday: (players) => `${players} players have finished today.`,
  challenge: (n) => `A friend walked ${n} minutes today. Can you do it in less?`,
  challengeWon: (by) => `You beat your friend by ${by} min.`,
  challengeLost: (by) => `Your friend beat you by ${by} min.`,
  challengeTie: 'You and your friend tied.',
  looks: { layla: 'Night', shuk: 'Market', tafrit: 'Menu' },
  lookLabel: 'Look',
  replay: (day) => `Replaying day ${day}`,
  loading: 'Unfolding the map…',
  reset: 'Reset (demo)',
};

const HE: Words = {
  name: 'ברגל',
  otherLang: 'English',
  tagline: 'כמה טוב אתם מכירים את המקומות שתל אביב אוכלת ושותה בהם?',
  how: ['חמישה מקומות ביום, אותם מקומות לכולם.', 'מניחים סיכה איפה שנראה לכם שכל מקום נמצא.', 'הפספוס נמדד בדקות הליכה.'],
  dayLabel: (day) => `יום ${day}`,
  start: 'יוצאים לדרך',
  resume: 'ממשיכים ללכת',
  seeResult: 'לתוצאה של היום',
  fewerIsBetter: 'כמה שפחות דקות, יותר טוב.',
  kinds: { restaurant: 'מסעדה', bar: 'בר' },
  tapHint: 'הקישו על המפה כדי להניח סיכה',
  moveHint: 'הקישו שוב כדי להזיז אותה',
  lock: 'זה פה',
  next: 'למקום הבא',
  finish: 'איך יצא לי?',
  minutes: (n) => `${n} דק׳`,
  onFoot: (n) => (n >= 60 ? 'יותר משעה ברגל' : n === 1 ? 'דקה ברגל' : `${n} דקות ברגל`),
  meters: (m) => (m >= 1000 ? `במרחק ${(m / 1000).toFixed(1)} ק״מ` : `במרחק ${Math.round(m / 10) * 10} מ׳`),
  soFar: 'עד עכשיו',
  verdicts: {
    door: ['בול בדלת. טוב, כמה פעמים כבר היית פה השבוע?', 'פגיעה מדויקת. יש לך חיים חוץ מלצאת לאכול?', 'בול. גם שעון מקולקל צודק פעמיים ביום.'],
    corner: ['כמעט בול. ״כמעט״ זה גם מה שאומרים על מי שהפסיד.', 'פספסת בבניין וחצי. את הדלת כבר מצאתי לבד, תודה.', 'שתי דקות ליד. קרוב מספיק כדי להתבאס, רחוק מדי כדי להשוויץ.'],
    short: ['״זה ממש פה״. בטח. כמו ש״אני בדרך״ זה בדרך.', 'תודה על הטיול. לא ביקשתי.', 'ככה זה כשמישהו אומר ״יש קיצור דרך״.'],
    walk: ['רבע שעה ברגל. יש פה עוד מישהו שאפשר לשאול במקומך?', 'שלחת אותי לשכונה אחרת. בביטחון מלא. זה החלק המרשים.', 'אמא שלי מנווטת יותר טוב, והיא מחזיקה את המפה הפוך.'],
    far: ['אני מול מכבסה. מזל שלך שאנחנו עדיין מדברים.', 'זו לא טעות בניווט, זו טעות בעיר. תל אביב. שמעת עליה?', 'עד שאגיע המטבח ייסגר. מזמינים פיצה, ועליך.'],
    taxi: ['מונית. עכשיו. את החשבון שולחים אליך, וגם את התלונה.', 'לפי הסיכה שלך המקום הזה בעיר אחרת. בטוח שגרים פה?', 'שאלתי פה מישהו איפה זה. הוא צחק. גם אני, עליך.'],
  },
  inPlace: (place) => `ב${place}`,
  titles: {
    gps: { name: 'ג׳י־פי־אס אנושי', line: 'חמש מתוך חמש. מרשים, ומדאיג. מתי בפעם האחרונה בישלת בבית?' },
    regular: { name: 'יש לי שולחן קבוע', line: 'איתך לא הולכים לאיבוד. רק פושטים רגל על מסעדות.' },
    oneTooMany: { name: 'כוסית אחת יותר מדי', line: 'ארבע פעמים חלק, ופעם אחת כאילו ניווטת בעיניים עצומות. על זה לא מדברים.' },
    liquidDinner: { name: 'ארוחת ערב נוזלית', line: 'כל בר מצאת בעיניים עצומות, ומסעדה אחת לא. הכבד שלך רוצה לדבר איתך.' },
    homeByTen: { name: 'בבית עד עשר', line: 'מסעדות כן, ברים לא. מתי יצאת בפעם האחרונה, בבר מצווה?' },
    north: { name: 'רמת אביב קוראת לך', line: 'כל פעם שלחת אותי צפונה מדי. ההורים ברמת אביב מוסרים ד״ש.' },
    south: { name: 'הכול בפלורנטין', line: 'כל פעם שלחת אותי דרומה מדי. לא הכול בפלורנטין, גם אם הקעקוע שלך משם.' },
    sea: { name: 'תמיד לכיוון הים', line: 'כל פעם שלחת אותי לים. באנו לאכול, לא לשחק מטקות.' },
    ayalon: { name: 'האיילון קורא לך', line: 'כל פעם מזרחה מדי. עוד קצת ואני בגבעתיים. אולי שם זה יותר הסגנון שלך.' },
    slowStarter: { name: 'קודם קפה', line: 'שני הראשונים היו בושה. אחר כך התעוררת. בפעם הבאה קפה לפני שפותחים מפה.' },
    longNight: { name: 'הלילה התארך', line: 'התחלת כמו מקומי וסיימת כמו תייר. כמה שתית באמצע?' },
    justLanded: { name: 'ישר מנתב״ג', line: 'חמש מוניות בערב אחד. הים במערב, הדרכון בכיס, ברוכים הבאים.' },
    aroundHere: { name: 'זה פה באזור', line: '״זה פה באזור״ זו לא כתובת, זה תירוץ. חמש הקפות סביב הבלוק.' },
    local: { name: 'מהשכונה', line: 'לא רע. רואים שהיית בכל המקומות האלה. רואים גם שמישהו אחר ניווט.' },
    noWaze: { name: 'מסתדרים בלי וויז', line: 'הגענו לכל מקום. בסוף. לרגליים שלי יש מה להגיד לך, אבל זה לא לפרסום.' },
    needsWaze: { name: 'אבודים בלי וויז', line: 'בפעם הבאה הניווט עליי. ועדיף שגם הסיכה.' },
    taxi: { name: 'הכול במונית', line: 'נהג המונית כבר מכיר אותי בשם. הוא שואל אם גם מחר הניווט עליך. הוא בונה על זה.' },
  },
  totalLabel: 'ברגל היום',
  share: 'שיתוף התוצאה',
  copied: 'הועתק. הדביקו לחברים.',
  shareTotal: (n) => `${n} דק׳ ברגל`,
  seeMap: 'לראות על המפה',
  backToResult: 'חזרה לתוצאה',
  nextIn: 'חמשת המקומות הבאים בעוד',
  stats: { played: 'משחקים', streak: 'רצף', best: 'רצף שיא', record: 'היום הכי טוב' },
  streakDays: (n) => (n === 1 ? 'יום אחד ברצף' : `${n} ימים ברצף`),
  beat: (percent, players) => `הלכתם פחות מ־${percent}% מ־${players} השחקנים של היום.`,
  firstToday: 'אתם מהראשונים שסיימו היום.',
  finishedToday: (players) => `${players} שחקנים סיימו היום.`,
  challenge: (n) => `חבר הלך היום ${n} דקות. תצליחו בפחות?`,
  challengeWon: (by) => `ניצחתם את החבר ב־${by} דק׳.`,
  challengeLost: (by) => `החבר ניצח אתכם ב־${by} דק׳.`,
  challengeTie: 'תיקו עם החבר.',
  looks: { layla: 'לילה', shuk: 'שוק', tafrit: 'תפריט' },
  lookLabel: 'עיצוב',
  replay: (day) => `משחק חוזר של יום ${day}`,
  loading: 'פורשים את המפה…',
  reset: 'איפוס (להדגמה)',
};

export const WORDS: Record<Lang, Words> = { en: EN, he: HE };
