/*
 * Weihnachtsquiz – Teamquiz mit sechs Spielen, Beamer und Handys (gebaut für die KFZ-Klassen, Dezember 2026, Anlage A)
 *
 * Die Lehrkraft legt unter /quiz?lehrer=<TOKEN> ein Quiz an (Zahl der Teams, Runden). Der Beamer zeigt unter
 * /quiz/<code>?lehrer=<TOKEN> den QR-Code, dann Runde für Runde die Fragen, die Zeit als Tankanzeige, die Auflösung
 * und den Zwischenstand, zum Schluss die Siegerehrung.
 *
 * Die Klasse öffnet /quiz/<code>, wählt ein Team und tippt die Antworten an (beim Schätzen eine Zahl). Es werden keine
 * Namen erhoben. Punkte: Bei Auswahlfragen bekommt ein Team bis zu 10 Punkte, anteilig nach richtigen Antworten seiner
 * Mitglieder. Beim Schätzen zählt der Median jedes Teams, das nächste Team bekommt 15 Punkte. Alles läuft nach
 * 12 Stunden ab.
 */

const ABLAUF = 12 * 60 * 60 * 1000;
const SPIEL_CACHE_MS = 600;
const MAX_SPIELER = 80;
const KULANZ_MS = 1500;
const SCHAETZ_PUNKTE = [15, 10, 6, 3, 1, 0];

export type Frage = {
  text: string;
  emoji?: string;                 // Emoji-Rätsel, groß am Beamer
  bild?: { datei: string; x: number; y: number; zoom: number }; // Zoom-Rätsel: Bild in public/quiz/bilder, Startpunkt in %
  optionen?: string[];
  richtig?: number;
  wert?: number;                  // Schätzfrage: richtige Zahl
  einheit?: string;
  min?: number;
  max?: number;
  info?: string;                  // Erklärung bei der Auflösung
  quelle?: string;
};
export type Runde = {
  id: string;
  titel: string;
  regel: string;
  art: "wahr" | "wahl" | "zoom" | "schaetzen";
  zeichen: string;
  dauer: number;                  // Sekunden je Frage
  fragen: Frage[];
};

export const TEAMS = [
  { id: "rentiere", name: "Rentiere", e: "🦌", c: "#C8283A" },
  { id: "schneemaenner", name: "Schneemänner", e: "⛄", c: "#2F6FDB" },
  { id: "lebkuchen", name: "Lebkuchen", e: "🍪", c: "#A8612A" },
  { id: "tannen", name: "Tannen", e: "🎄", c: "#2C8A57" },
  { id: "sterne", name: "Sterne", e: "⭐", c: "#C9920E" },
  { id: "glocken", name: "Glocken", e: "🔔", c: "#7A4FC4" },
];

const STIMMT = ["Stimmt", "Stimmt nicht"];

/* Inhalte. Fakten geprüft am 16.12.2026, Quellen stehen bei der Frage. Einfache Sprache für Anlage A. */
export const RUNDEN: Runde[] = [
  {
    id: "stimmt", titel: "Stimmt das?", zeichen: "👍👎", art: "wahr", dauer: 15,
    regel: "Tippen Sie: Stimmt oder stimmt nicht.",
    fragen: [
      { text: "Der Nikolaustag ist am 6. Dezember.", optionen: STIMMT, richtig: 0,
        info: "Stimmt. Viele Kinder stellen am Abend vorher ihre Stiefel vor die Tür." },
      { text: "Ein Adventskranz hat sieben Kerzen.", optionen: STIMMT, richtig: 1,
        info: "Stimmt nicht. Er hat vier Kerzen, eine für jeden Advents-Sonntag." },
      { text: "In Deutschland gibt es die Geschenke meistens am 24. Dezember.", optionen: STIMMT, richtig: 0,
        info: "Stimmt. Die Bescherung ist meistens an Heiligabend, am Abend." },
      { text: "Heiligabend, der 24. Dezember, ist ein gesetzlicher Feiertag.", optionen: STIMMT, richtig: 1,
        info: "Stimmt nicht. Gesetzliche Feiertage sind der 25. und der 26. Dezember.",
        quelle: "Feiertagsgesetz NRW, § 2" },
      { text: "Silvester ist am 1. Januar.", optionen: STIMMT, richtig: 1,
        info: "Stimmt nicht. Silvester ist am 31. Dezember. Der 1. Januar heißt Neujahr." },
    ],
  },
  {
    id: "emoji", titel: "Emoji-Kino", zeichen: "🎬", art: "wahl", dauer: 20,
    regel: "Welcher Film oder welches Lied ist das?",
    fragen: [
      { emoji: "🏠👦😱✈️", text: "Welcher Film ist das?",
        optionen: ["Der Grinch", "Kevin – Allein zu Haus", "Die Eiskönigin", "Der Polarexpress"], richtig: 1,
        info: "Kevins Familie fliegt in den Urlaub und vergisst ihn zu Hause." },
      { emoji: "💚😠🎄🎁", text: "Welcher Film ist das?",
        optionen: ["Der Grinch", "Shrek", "Kevin – Allein zu Haus", "Der Polarexpress"], richtig: 0,
        info: "Der grüne Grinch hasst Weihnachten und klaut die Geschenke." },
      { emoji: "🔔🔔🛷❄️", text: "Welches Lied ist das?",
        optionen: ["Stille Nacht", "Last Christmas", "Jingle Bells", "O Tannenbaum"], richtig: 2,
        info: "Jingle Bells: Glocken und ein Schlitten im Schnee." },
      { emoji: "🚂❄️🎅", text: "Welcher Film ist das?",
        optionen: ["Die Eiskönigin", "Der Polarexpress", "Der Grinch", "Kevin – Allein zu Haus"], richtig: 1,
        info: "Ein Zug bringt Kinder zum Nordpol, zum Weihnachtsmann." },
      { emoji: "⏮️🎄❤️💔", text: "Welches Lied ist das?",
        optionen: ["Last Christmas", "Jingle Bells", "Stille Nacht", "Feliz Navidad"], richtig: 0,
        info: "Last Christmas von Wham!: ein Lied über ein gebrochenes Herz." },
    ],
  },
  {
    id: "sprit", titel: "Spritpreise im Rückblick", zeichen: "⛽", art: "wahl", dauer: 20,
    regel: "Was wissen Sie noch aus unserer Reihe?",
    fragen: [
      { text: "Seit April 2026 gilt die 12-Uhr-Regel. Wann dürfen Tankstellen die Preise erhöhen?",
        optionen: ["Jede Stunde", "Nur einmal am Tag, um 12 Uhr", "Nur am Wochenende", "Nie"], richtig: 1,
        info: "Erhöhen nur um 12 Uhr, senken jederzeit. Am 1. Januar 2027 fällt die Regel wieder weg.",
        quelle: "ADAC, Stand 10.12.2026; autohaus.de, 11.12.2026" },
      { text: "Der Tankrabatt senkt die Steuer auf Sprit. Wann endet er?",
        optionen: ["An Weihnachten", "An Silvester, am 31. Dezember", "Im März", "Nie"], richtig: 1,
        info: "Seit 1. Oktober zahlt man rund 17 Cent weniger Steuer pro Liter. Am 31. Dezember ist Schluss.",
        quelle: "AUTO BILD; autohaus.de, 11.12.2026" },
      { text: "Was hat der Bundestag am 11. Dezember beschlossen?",
        optionen: ["Ein Tempolimit", "Den Spritpreisdeckel", "Kostenlos tanken an Weihnachten", "Eine Maut für alle Autos"],
        richtig: 1, info: "Der Bundesrat muss noch zustimmen. Er entscheidet am 18. Dezember.",
        quelle: "autohaus.de, 11.12.2026" },
      { text: "Was braucht ein gutes Argument?",
        optionen: ["Viele Likes", "Großbuchstaben und !!!", "Behauptung, Begründung und Beleg", "Eine laute Stimme"],
        richtig: 2, info: "Wie beim Argumente-TÜV: Nur mit Beleg gibt es die Plakette." },
    ],
  },
  {
    id: "zoom", titel: "Was ist das?", zeichen: "🔍", art: "zoom", dauer: 20,
    regel: "Das Bild zoomt langsam heraus. Was ist es? Wer früh tippt, ist mutig.",
    fragen: [
      { text: "Was ist das?", bild: { datei: "rentier.svg", x: 33, y: 13, zoom: 6 },
        optionen: ["Pferd", "Rentier", "Kuh", "Hund"], richtig: 1 },
      { text: "Was ist das?", bild: { datei: "reifen.svg", x: 12, y: 56, zoom: 6 },
        optionen: ["Donut", "Uhr", "Reifen", "Lenkrad"], richtig: 2 },
      { text: "Was ist das?", bild: { datei: "weihnachtsmann.svg", x: 90, y: 62, zoom: 6 },
        optionen: ["Schneemann", "Engel", "Koch", "Weihnachtsmann"], richtig: 3 },
      { text: "Was ist das?", bild: { datei: "batterie.svg", x: 52, y: 44, zoom: 5 },
        optionen: ["Batterie", "Dose", "Geschenk", "Zündkerze"], richtig: 0 },
    ],
  },
  {
    id: "werkstatt", titel: "Werkstatt im Winter", zeichen: "🔧", art: "wahl", dauer: 20,
    regel: "Jetzt sind Sie die Profis.",
    fragen: [
      { text: "Was kommt im Winter ins Wischwasser?",
        optionen: ["Salz", "Frostschutzmittel", "Öl", "Zucker"], richtig: 1,
        info: "Frostschutz. Sonst friert das Wasser in den Leitungen und Düsen ein." },
      { text: "Wann gilt in Deutschland die Winterreifenpflicht?",
        optionen: ["Immer vom 1. November bis 31. März", "Bei Glatteis, Schnee und Matsch", "Nur in den Bergen", "Nur an Weihnachten"],
        richtig: 1, info: "Es gibt kein festes Datum. Es kommt auf das Wetter an.", quelle: "StVO, § 2 Abs. 3a" },
      { text: "Welches Zeichen muss auf einem Winterreifen sein?",
        optionen: ["Ein Tannenbaum", "Nur M+S", "Ein Berg mit Schneeflocke", "Ein Stern"], richtig: 2,
        info: "Das Alpine-Symbol. Reifen nur mit M+S gelten seit Oktober 2024 nicht mehr als Winterreifen.",
        quelle: "StVO, § 2 Abs. 3a; ADAC" },
      { text: "Wie viel Profil braucht ein Reifen laut Gesetz mindestens?",
        optionen: ["0,5 mm", "1,6 mm", "4 mm", "8 mm"], richtig: 1,
        info: "1,6 mm. Für Winterreifen empfiehlt der ADAC mindestens 4 mm.", quelle: "StVZO, § 36 Abs. 2; ADAC" },
      { text: "Was ist laut ADAC der häufigste Grund für eine Panne?",
        optionen: ["Die Batterie", "Der Auspuff", "Das Radio", "Die Scheibenwischer"], richtig: 0,
        info: "Fast jede zweite Panne: 45,4 Prozent im Jahr 2025.", quelle: "ADAC-Pannenstatistik 2026" },
    ],
  },
  {
    id: "schaetzen", titel: "Finale: Schätzen", zeichen: "🎯", art: "schaetzen", dauer: 30,
    regel: "Tippen Sie eine Zahl ein. Das Team, das am nächsten dran ist, bekommt 15 Punkte.",
    fragen: [
      { text: "Wie viele Pkw gibt es in Deutschland? (in Millionen)", wert: 49.5, einheit: "Millionen", min: 0, max: 100,
        info: "49,5 Millionen Pkw am 1. Januar 2026.", quelle: "Kraftfahrt-Bundesamt, Bestand am 1.1.2026" },
      { text: "Wie viele Babys kommen in Deutschland an Heiligabend auf die Welt?", wert: 1470, einheit: "Babys",
        min: 0, max: 5000, info: "Im Schnitt 1.470 Babys an einem 24. Dezember (2015 bis 2024).",
        quelle: "Statistisches Bundesamt" },
      { text: "Wie viel Weihnachtsgeld bekommen Beschäftigte mit Tarifvertrag im Schnitt?", wert: 2987, einheit: "Euro",
        min: 0, max: 6000, info: "2.987 Euro im Jahr 2024. 85,8 Prozent bekamen Weihnachtsgeld.",
        quelle: "Statistisches Bundesamt" },
    ],
  },
];
const RUNDE = new Map(RUNDEN.map((r) => [r.id, r]));

type Phase = "lobby" | "runde" | "frage" | "aufloesung" | "stand" | "ende";
type TeamErgebnis = { n: number; richtig: number; punkte: number; tipp?: number | null; platz?: number };
type Ergebnis = { teams: Record<string, TeamErgebnis>; verteilung?: number[]; antworten: number };
type Spiel = {
  code: string;
  erstellt: number;
  teams: string[];
  runden: string[];
  phase: Phase;
  r: number;
  f: number;
  start: number;
  zusatz: number;
  korrektur: Record<string, number>;
  ergebnisse: Record<string, Ergebnis>;
};
type Spieler = { pid: string; team: string; ts: number };
type Antwort = { pid: string; team: string; w: number; ts: number };

type Helfer = {
  statisch: (rel: string) => Promise<Response>;
  json: (body: unknown, status?: number) => Response;
  fehler: (text: string, status?: number) => Response;
  leseBody: (req: Request) => Promise<Record<string, unknown> | null>;
  kvFehlt: () => Response;
};

const ZEICHEN = "abcdefghjkmnpqrstuvwxyz23456789";
function zufall(n: number): string {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (x) => ZEICHEN[x % ZEICHEN.length]).join("");
}
const codeOk = (c: string) => /^[a-z0-9]{4}$/.test(c);
const pidOk = (p: unknown): p is string => typeof p === "string" && /^[a-z0-9]{12}$/.test(p);
const k = {
  spiel: (c: string) => ["quiz", c],
  version: (c: string) => ["quiz", c, "v"],
  spieler: (c: string, pid: string) => ["quiz", c, "s", pid],
  antwort: (c: string, q: string, pid: string) => ["quiz", c, "a", q, pid],
};
const versionHoch = (code: string) => [k.version(code), Date.now(), { expireIn: ABLAUF }] as const;

/* ---------- Hilfen zum Ablauf ---------- */
const runde = (s: Spiel): Runde | null => RUNDE.get(s.runden[s.r]) ?? null;
const frage = (s: Spiel): Frage | null => runde(s)?.fragen[s.f] ?? null;
const qKey = (s: Spiel) => `${s.runden[s.r]}-${s.f}`;
const dauerMs = (s: Spiel) => ((runde(s)?.dauer ?? 20) + s.zusatz) * 1000;
function frageNr(s: Spiel) {
  let nr = 0, von = 0;
  s.runden.forEach((id, i) => {
    const n = RUNDE.get(id)?.fragen.length ?? 0;
    if (i < s.r) nr += n;
    von += n;
  });
  return { nr: nr + s.f + 1, von };
}
function median(z: number[]): number | null {
  if (!z.length) return null;
  const s = [...z].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function punkteGesamt(s: Spiel): Record<string, number> {
  const p: Record<string, number> = {};
  for (const t of s.teams) p[t] = s.korrektur[t] ?? 0;
  for (const e of Object.values(s.ergebnisse)) for (const [t, x] of Object.entries(e.teams)) if (t in p) p[t] += x.punkte;
  return p;
}
function plaetze(s: Spiel): Record<string, number> {
  const p = punkteGesamt(s);
  const sortiert = [...s.teams].sort((a, b) => p[b] - p[a]);
  const platz: Record<string, number> = {};
  sortiert.forEach((t, i) => (platz[t] = i > 0 && p[t] === p[sortiert[i - 1]] ? platz[sortiert[i - 1]] : i + 1));
  return platz;
}

/* Auswertung einer Frage: anteilig nach richtigen Antworten (Auswahl) oder nach Nähe des Team-Medians (Schätzen) */
function auswerten(s: Spiel, rd: Runde, fr: Frage, antworten: Antwort[], spieler: Spieler[]): Ergebnis {
  const teams: Record<string, TeamErgebnis> = {};
  for (const t of s.teams) teams[t] = { n: 0, richtig: 0, punkte: 0 };
  for (const sp of spieler) if (teams[sp.team]) teams[sp.team].n++;
  if (rd.art === "schaetzen") {
    const tipps: Record<string, number[]> = {};
    for (const a of antworten) if (teams[a.team]) (tipps[a.team] ??= []).push(a.w);
    for (const t of s.teams) teams[t].tipp = median(tipps[t] ?? []);
    const mitTipp = s.teams.filter((t) => teams[t].tipp !== null);
    const abstand = (t: string) => Math.abs((teams[t].tipp as number) - (fr.wert ?? 0));
    mitTipp.sort((a, b) => abstand(a) - abstand(b));
    mitTipp.forEach((t, i) => {
      const platz = i > 0 && abstand(t) === abstand(mitTipp[i - 1]) ? teams[mitTipp[i - 1]].platz! : i + 1;
      teams[t].platz = platz;
      teams[t].punkte = SCHAETZ_PUNKTE[platz - 1] ?? 0;
    });
    for (const t of s.teams) teams[t].richtig = teams[t].platz === 1 ? 1 : 0;
    return { teams, antworten: antworten.length };
  }
  const verteilung = new Array((fr.optionen ?? []).length).fill(0);
  const beantwortet: Record<string, number> = {};
  for (const a of antworten) {
    if (a.w >= 0 && a.w < verteilung.length) verteilung[a.w]++;
    if (!teams[a.team]) continue;
    beantwortet[a.team] = (beantwortet[a.team] ?? 0) + 1;
    if (a.w === fr.richtig) teams[a.team].richtig++;
  }
  for (const t of s.teams) {
    const n = Math.max(teams[t].n, beantwortet[t] ?? 0);
    teams[t].n = n;
    teams[t].punkte = n ? Math.round((10 * teams[t].richtig) / n) : 0;
  }
  return { teams, verteilung, antworten: antworten.length };
}

/* ---------- Zwischenspeicher dieser Instanz ---------- */
const spielCache = new Map<string, { zeit: number; spiel: Spiel | null }>();
const spielerCache = new Map<string, { vs: string | null; liste: Spieler[]; zeit: number }>();
const antwortCache = new Map<string, { vs: string | null; liste: Antwort[]; zeit: number }>();
function aufraeumen() {
  const grenze = Date.now() - ABLAUF;
  for (const [c, x] of spielCache) if (x.zeit < grenze) spielCache.delete(c);
  for (const [c, x] of spielerCache) if (x.zeit < grenze) spielerCache.delete(c);
  for (const [c, x] of antwortCache) if (x.zeit < grenze) antwortCache.delete(c);
}
async function holeSpiel(kv: Deno.Kv, code: string): Promise<Spiel | null> {
  if (!codeOk(code)) return null;
  const s = (await kv.get<Spiel>(k.spiel(code))).value;
  spielCache.set(code, { zeit: Date.now(), spiel: s });
  return s;
}
async function spielGecacht(kv: Deno.Kv, code: string): Promise<Spiel | null> {
  const c = spielCache.get(code);
  if (c && Date.now() - c.zeit < SPIEL_CACHE_MS) return c.spiel;
  return await holeSpiel(kv, code);
}
async function speichereSpiel(kv: Deno.Kv, s: Spiel) {
  await kv.atomic().set(k.spiel(s.code), s, { expireIn: ABLAUF }).set(...versionHoch(s.code)).commit();
  spielCache.set(s.code, { zeit: Date.now(), spiel: s });
}
async function alleSpieler(kv: Deno.Kv, code: string): Promise<Spieler[]> {
  const vs = (await kv.get(k.version(code))).versionstamp;
  const c = spielerCache.get(code);
  if (c && c.vs === vs) return c.liste;
  const liste: Spieler[] = [];
  for await (const e of kv.list<Spieler>({ prefix: ["quiz", code, "s"] })) liste.push(e.value);
  spielerCache.set(code, { vs, liste, zeit: Date.now() });
  return liste;
}
async function alleAntworten(kv: Deno.Kv, code: string, q: string): Promise<Antwort[]> {
  const vs = (await kv.get(k.version(code))).versionstamp;
  const schluessel = `${code}/${q}`;
  const c = antwortCache.get(schluessel);
  if (c && c.vs === vs) return c.liste;
  const liste: Antwort[] = [];
  for await (const e of kv.list<Antwort>({ prefix: ["quiz", code, "a", q] })) liste.push(e.value);
  antwortCache.set(schluessel, { vs, liste, zeit: Date.now() });
  return liste;
}
async function loescheAlles(kv: Deno.Kv, code: string, mitSpielern: boolean) {
  for await (const e of kv.list({ prefix: ["quiz", code, "a"] })) await kv.delete(e.key);
  if (mitSpielern) for await (const e of kv.list({ prefix: ["quiz", code, "s"] })) await kv.delete(e.key);
}

/* ---------- Antworten an Beamer und Handys ---------- */
function teamListe(s: Spiel, mitPunkten: boolean) {
  const p = punkteGesamt(s);
  return s.teams.map((id) => {
    const t = TEAMS.find((x) => x.id === id)!;
    return mitPunkten ? { ...t, punkte: p[id] } : { ...t };
  });
}
function rundeOeffentlich(s: Spiel) {
  const rd = runde(s);
  if (!rd) return null;
  return { nr: s.r + 1, von: s.runden.length, id: rd.id, titel: rd.titel, regel: rd.regel, art: rd.art,
    zeichen: rd.zeichen, fragen: rd.fragen.length, dauer: rd.dauer };
}
function frageOeffentlich(s: Spiel, mitLoesung: boolean) {
  const fr = frage(s), rd = runde(s);
  if (!fr || !rd) return null;
  const o: Record<string, unknown> = { nr: s.f + 1, von: rd.fragen.length, text: fr.text, emoji: fr.emoji ?? null,
    optionen: fr.optionen ?? null, einheit: fr.einheit ?? null, art: rd.art, gesamt: frageNr(s) };
  if (rd.art === "zoom") o.bild = fr.bild;
  if (mitLoesung) Object.assign(o, { richtig: fr.richtig ?? null, wert: fr.wert ?? null, info: fr.info ?? null,
    quelle: fr.quelle ?? null, min: fr.min ?? null, max: fr.max ?? null });
  return o;
}

async function lehrerStand(kv: Deno.Kv, s: Spiel) {
  const spieler = await alleSpieler(kv, s.code);
  const imSpiel = s.phase === "frage" || s.phase === "aufloesung";
  const antworten = imSpiel ? await alleAntworten(kv, s.code, qKey(s)) : [];
  const p = punkteGesamt(s);
  const teams = s.teams.map((id) => ({
    ...TEAMS.find((x) => x.id === id)!,
    mitglieder: spieler.filter((x) => x.team === id).length,
    beantwortet: antworten.filter((a) => a.team === id).length,
    punkte: p[id],
    korrektur: s.korrektur[id] ?? 0,
  }));
  return {
    code: s.code, phase: s.phase, r: s.r, f: s.f, start: s.start, dauer: dauerMs(s), jetzt: Date.now(),
    runden: s.runden.map((id) => ({ id, titel: RUNDE.get(id)!.titel, zeichen: RUNDE.get(id)!.zeichen })),
    runde: rundeOeffentlich(s), frage: frageOeffentlich(s, true), teams, spieler: spieler.length,
    antworten: antworten.length, ergebnis: s.phase === "aufloesung" ? s.ergebnisse[qKey(s)] ?? null : null,
    plaetze: plaetze(s),
  };
}

function einzeilig(x: unknown, max: number): string {
  return typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
}

export async function quizRoute(req: Request, url: URL, pfad: string, lehrer: boolean, kv: Deno.Kv | null, h: Helfer): Promise<Response | null> {
  /* ---------- Seiten ---------- */
  if (req.method === "GET" && /^\/quiz(\/[A-Za-z0-9]{4})?\/?$/.test(pfad) && url.searchParams.has("lehrer") && !lehrer) return null;
  if (req.method === "GET" && (pfad === "/quiz" || pfad === "/quiz/")) {
    return await h.statisch(lehrer ? "quiz/beamer.html" : "quiz/start.html");
  }
  const seite = pfad.match(/^\/quiz\/([A-Za-z0-9]{4})\/?$/);
  if (req.method === "GET" && seite) {
    const code = seite[1].toLowerCase();
    if (code !== seite[1]) return Response.redirect(new URL(`/quiz/${code}${url.search}`, url), 302);
    return await h.statisch(lehrer ? "quiz/beamer.html" : "quiz/handy.html");
  }

  if (!pfad.startsWith("/api/quiz")) return null;
  if (!kv) return h.kvFehlt();
  aufraeumen();

  /* ---------- Neues Quiz (Lehrkraft) ---------- */
  if (pfad === "/api/quiz" && req.method === "GET") {
    if (!lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
    return h.json({ teams: TEAMS, runden: RUNDEN.map((r) => ({ id: r.id, titel: r.titel, zeichen: r.zeichen, art: r.art,
      fragen: r.fragen.length, dauer: r.dauer, regel: r.regel })) });
  }
  if (pfad === "/api/quiz" && req.method === "POST") {
    if (!lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
    const b = await h.leseBody(req);
    const anzahl = Number.isInteger(b?.teams) ? Math.min(6, Math.max(2, b!.teams as number)) : 5;
    const gewaehlt = Array.isArray(b?.runden) ? (b!.runden as unknown[]).filter((x): x is string => typeof x === "string") : [];
    const runden = RUNDEN.map((r) => r.id).filter((id) => !gewaehlt.length || gewaehlt.includes(id));
    if (!runden.length) return h.fehler("Bitte mindestens eine Runde auswählen.");
    let code = "";
    do code = zufall(4); while (await holeSpiel(kv, code));
    const s: Spiel = { code, erstellt: Date.now(), teams: TEAMS.slice(0, anzahl).map((t) => t.id), runden,
      phase: "lobby", r: 0, f: 0, start: 0, zusatz: 0, korrektur: {}, ergebnisse: {} };
    await speichereSpiel(kv, s);
    return h.json({ code }, 201);
  }

  const m = pfad.match(/^\/api\/quiz\/([a-z0-9]{4})\/([a-z]+)$/);
  if (!m) return h.fehler("Unbekannte Anfrage.", 404);
  const [, code, aktion] = m;
  const istLehrerAktion = aktion === "lehrer" || aktion === "steuer";
  if (istLehrerAktion && !lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
  const s = istLehrerAktion ? await holeSpiel(kv, code) : await spielGecacht(kv, code);
  if (!s) return h.fehler("Dieses Quiz gibt es nicht (mehr). Bitte den Code prüfen.", 404);

  /* ---------- Lehrkraft: Stand ---------- */
  if (aktion === "lehrer" && req.method === "GET") return h.json(await lehrerStand(kv, s));

  /* ---------- Lehrkraft: Steuerung. „von“ schützt vor doppeltem Weiterschalten (Klick und Zeitablauf) ---------- */
  if (aktion === "steuer" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || typeof b.aktion !== "string") return h.fehler("Konnte die Anfrage nicht lesen.");
    const von = b.von as Record<string, unknown> | undefined;
    const passt = !von || (von.phase === s.phase && von.r === s.r && von.f === s.f);
    const neu: Spiel = structuredClone(s);
    const jetzt = Date.now();
    const loesen = async () => {
      const rd = runde(neu), fr = frage(neu);
      if (!rd || !fr) return;
      neu.ergebnisse[qKey(neu)] = auswerten(neu, rd, fr, await alleAntworten(kv, code, qKey(neu)), await alleSpieler(kv, code));
      neu.phase = "aufloesung";
    };
    switch (b.aktion) {
      case "weiter":
        if (!passt) return h.json(await lehrerStand(kv, s));
        if (neu.phase === "lobby") { neu.phase = "runde"; neu.r = 0; neu.f = 0; }
        else if (neu.phase === "runde") { neu.phase = "frage"; neu.f = 0; neu.start = jetzt; neu.zusatz = 0; }
        else if (neu.phase === "frage") await loesen();
        else if (neu.phase === "aufloesung") {
          if (neu.f + 1 < (runde(neu)?.fragen.length ?? 0)) { neu.f++; neu.phase = "frage"; neu.start = jetzt; neu.zusatz = 0; }
          else neu.phase = "stand";
        } else if (neu.phase === "stand") {
          if (neu.r + 1 < neu.runden.length) { neu.r++; neu.f = 0; neu.phase = "runde"; }
          else neu.phase = "ende";
        }
        break;
      case "aufloesen":
        if (!passt || neu.phase !== "frage") return h.json(await lehrerStand(kv, s));
        await loesen();
        break;
      case "zeit":
        if (neu.phase !== "frage") return h.fehler("Mehr Zeit gibt es nur während einer Frage.");
        neu.zusatz = Math.min(120, neu.zusatz + 10);
        break;
      case "ueberspringen":
        if (!["runde", "frage", "aufloesung"].includes(neu.phase)) return h.fehler("Gerade läuft keine Runde.");
        neu.phase = "stand";
        break;
      case "zurueck":
        if (neu.phase === "runde" && neu.r > 0) { neu.r--; neu.phase = "stand"; }
        else if (neu.phase === "runde" && neu.r === 0) neu.phase = "lobby";
        else if (neu.phase === "ende") neu.phase = "stand";
        else return h.fehler("Hier geht es nicht zurück.");
        break;
      case "punkte": {
        const t = typeof b.team === "string" ? b.team : "";
        const d = Number.isInteger(b.delta) ? Math.max(-50, Math.min(50, b.delta as number)) : 0;
        if (!neu.teams.includes(t) || !d) return h.fehler("Unbekanntes Team.");
        neu.korrektur[t] = Math.max(-500, Math.min(500, (neu.korrektur[t] ?? 0) + d));
        break;
      }
      case "neu":
        await loescheAlles(kv, code, b.spieler === true);
        Object.assign(neu, { phase: "lobby", r: 0, f: 0, start: 0, zusatz: 0, korrektur: {}, ergebnisse: {} });
        break;
      default:
        return h.fehler("Unbekannte Steuerung.");
    }
    await speichereSpiel(kv, neu);
    return h.json(await lehrerStand(kv, neu));
  }

  /* ---------- Handys ---------- */
  if (aktion === "zustand" && req.method === "GET") {
    const pid = url.searchParams.get("pid") ?? "";
    const ich = pidOk(pid) ? (await kv.get<Spieler>(k.spieler(code, pid))).value : null;
    const imSpiel = s.phase === "frage" || s.phase === "aufloesung";
    const meine = ich && imSpiel ? (await kv.get<Antwort>(k.antwort(code, qKey(s), pid))).value : null;
    const zeigePunkte = s.phase === "stand" || s.phase === "ende" || s.phase === "aufloesung";
    const out: Record<string, unknown> = {
      phase: s.phase, jetzt: Date.now(), start: s.start, dauer: dauerMs(s), team: ich?.team ?? null,
      teams: teamListe(s, zeigePunkte), runde: rundeOeffentlich(s),
      frage: imSpiel ? frageOeffentlich(s, s.phase === "aufloesung") : null, meine: meine ? meine.w : null,
    };
    if (s.phase === "aufloesung" && ich) out.ergebnis = s.ergebnisse[qKey(s)]?.teams[ich.team] ?? null;
    if (zeigePunkte) out.plaetze = plaetze(s);
    return h.json(out);
  }

  if (aktion === "team" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || !pidOk(b.pid)) return h.fehler("Bitte die Seite neu laden.", 400);
    const team = einzeilig(b.team, 30);
    if (!s.teams.includes(team)) return h.fehler("Dieses Team gibt es nicht.");
    const pid = b.pid as string;
    const alt = (await kv.get<Spieler>(k.spieler(code, pid))).value;
    if (alt && alt.team !== team && s.phase !== "lobby") return h.fehler("Das Team lässt sich nur vor dem Start wechseln.", 409);
    if (!alt && (await alleSpieler(kv, code)).length >= MAX_SPIELER) return h.fehler("Das Quiz ist voll.", 409);
    await kv.atomic().set(k.spieler(code, pid), { pid, team, ts: Date.now() }, { expireIn: ABLAUF }).set(...versionHoch(code)).commit();
    return h.json({ ok: true, team });
  }

  if (aktion === "antwort" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || !pidOk(b.pid)) return h.fehler("Bitte die Seite neu laden.", 400);
    const pid = b.pid as string;
    const ich = (await kv.get<Spieler>(k.spieler(code, pid))).value;
    if (!ich) return h.fehler("Bitte zuerst ein Team wählen.", 409);
    const aktuell = await holeSpiel(kv, code);
    if (!aktuell || aktuell.phase !== "frage") return h.fehler("Gerade läuft keine Frage. Schauen Sie zum Beamer.", 409);
    if (Date.now() > aktuell.start + dauerMs(aktuell) + KULANZ_MS) return h.fehler("Die Zeit ist um.", 409);
    const rd = runde(aktuell)!, fr = frage(aktuell)!;
    const w = Number(b.w);
    if (!Number.isFinite(w)) return h.fehler("Bitte eine Antwort wählen.");
    if (rd.art === "schaetzen") {
      if (w < 0 || w > 1e9) return h.fehler("Bitte eine Zahl ab 0 eingeben.");
    } else if (!Number.isInteger(w) || w < 0 || w >= (fr.optionen ?? []).length) return h.fehler("Diese Antwort gibt es nicht.");
    const schluessel = k.antwort(code, qKey(aktuell), pid);
    const res = await kv.atomic().check({ key: schluessel, versionstamp: null })
      .set(schluessel, { pid, team: ich.team, w, ts: Date.now() }, { expireIn: ABLAUF }).set(...versionHoch(code)).commit();
    if (!res.ok) return h.fehler("Sie haben schon geantwortet.", 409);
    return h.json({ ok: true, w });
  }

  return h.fehler("Unbekannte Anfrage.", 404);
}
