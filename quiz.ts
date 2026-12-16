/*
 * Weihnachtsquiz – Teamquiz mit acht Runden, Beamer und Handys (gebaut für die KFZ-Klassen, Dezember 2026, Anlage A)
 *
 * Die Lehrkraft legt unter /quiz?lehrer=<TOKEN> ein Quiz an (Zahl der Teams, Runden). Der Beamer zeigt unter
 * /quiz/<code>?lehrer=<TOKEN> den QR-Code, dann Runde für Runde die Fragen, die Zeit als Tankanzeige, die Auflösung
 * und den Zwischenstand, zum Schluss die Siegerehrung.
 *
 * Die Klasse öffnet /quiz/<code>, wählt ein Team und spielt alles am Handy: antippen, beim Schätzen eine Zahl eingeben,
 * dazu drei Minispiele aus der Reihe Spritpreise: Argumente-TÜV (Plakette oder Mängel), Zeitstrahl (antippen in der
 * richtigen Reihenfolge) und 2,11 Euro auf drei Töpfe. Es werden keine Namen erhoben. Punkte: Jede Frage bringt einem
 * Team bis zu 10 Punkte, anteilig danach, wie gut seine Mitglieder lagen. Beim Schätzen zählt der Median jedes Teams,
 * das nächste Team bekommt 15 Punkte. Alles läuft nach 12 Stunden ab.
 */

const ABLAUF = 12 * 60 * 60 * 1000;
const SPIEL_CACHE_MS = 600;
const MAX_SPIELER = 80;
const KULANZ_MS = 1500;
const SCHAETZ_PUNKTE = [15, 10, 6, 3, 1, 0];
const FALSCH_ZU_VIEL = 60;        // Töpfe: Wer 60 Cent oder mehr falsch verteilt, bekommt nichts

type Art = "wahr" | "wahl" | "zoom" | "schaetzen" | "plakette" | "reihenfolge" | "toepfe";
const MINI: Art[] = ["plakette", "reihenfolge", "toepfe"];
export type Post = { wer: string; text: string; ok: boolean; warum: string };
export type Schritt = { text: string; datum: string };
export type Topf = { name: string; sub: string; wert: number; farbe: string };
export type Frage = {
  text: string;
  emoji?: string;                 // Emoji-Rätsel, groß am Beamer und am Handy
  bild?: { datei: string; x: number; y: number; zoom: number }; // Zoom-Rätsel: Bild in public/quiz/bilder, Startpunkt in %
  optionen?: string[];
  richtig?: number;
  wert?: number;                  // Schätzfrage: richtige Zahl
  einheit?: string;
  min?: number;
  max?: number;
  posts?: Post[];                 // Argumente-TÜV: Plakette (ok) oder Mängel
  schritte?: Schritt[];           // Zeitstrahl in richtiger Reihenfolge; die Handys bekommen die Karten gemischt
  toepfe?: Topf[];                // 2,11 Euro: Töpfe mit richtigem Wert
  summe?: number;                 // so viele Cent werden verteilt
  info?: string;                  // Erklärung bei der Auflösung
  quelle?: string;
};
export type Runde = {
  id: string;
  titel: string;
  regel: string;
  art: Art;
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
const ALLES_DA = "Behauptung, Begründung und Beleg: alles da.";

/* Inhalte. Fakten geprüft am 16.12.2026, Quellen stehen bei der Frage. Einfache Sprache für Anlage A,
   aber mit Fallen: Die falschen Antworten klingen bewusst plausibel. */
export const RUNDEN: Runde[] = [
  {
    id: "stimmt", titel: "Stimmt das?", zeichen: "👍👎", art: "wahr", dauer: 15,
    regel: "Tippen Sie: Stimmt oder stimmt nicht. Vorsicht, hier stecken Fallen drin.",
    fragen: [
      { text: "Den Adventskranz gibt es schon seit über 500 Jahren.", optionen: STIMMT, richtig: 1,
        info: "Stimmt nicht. Den ersten Adventskranz gab es 1839 bei Hamburg. Er ist also knapp 190 Jahre alt.",
        quelle: "evangelisch.de" },
      { text: "Wer dem Weihnachtsmann einen Brief schreibt, kann eine Antwort bekommen.", optionen: STIMMT, richtig: 0,
        info: "Stimmt. Die Deutsche Post beantwortet Kinderbriefe, zum Beispiel in der Weihnachtspostfiliale Himmelpfort.",
        quelle: "Deutsche Post" },
      { text: "Coca-Cola hat den Weihnachtsmann erfunden.", optionen: STIMMT, richtig: 1,
        info: "Stimmt nicht. Den Weihnachtsmann gab es schon vorher. Coca-Cola wirbt seit 1931 mit ihm.",
        quelle: "Coca-Cola, Fragen und Antworten" },
      { text: "Der 6. Januar (Heilige Drei Könige) ist in NRW ein gesetzlicher Feiertag.", optionen: STIMMT, richtig: 1,
        info: "Stimmt nicht. Feiertag ist er nur in Baden-Württemberg, Bayern und Sachsen-Anhalt.",
        quelle: "Feiertagsgesetz NRW, § 2" },
      { text: "Direkt neben einem Krankenhaus darf man an Silvester nicht böllern.", optionen: STIMMT, richtig: 0,
        info: "Stimmt. Auch direkt neben Kirchen, Kinder- und Altersheimen ist Feuerwerk verboten.",
        quelle: "1. SprengV, § 23 Abs. 1" },
    ],
  },
  {
    id: "emoji", titel: "Emoji-Kino", zeichen: "🎬", art: "wahl", dauer: 20,
    regel: "Welcher Film oder welches Lied ist das? Achten Sie auf jedes einzelne Emoji.",
    fragen: [
      { emoji: "🏠👦😱✈️", text: "Welcher Film ist das?",
        optionen: ["Kevin – Allein in New York", "Kevin – Allein zu Haus", "Schöne Bescherung", "Der Grinch"], richtig: 1,
        info: "Das Haus verrät es: Kevins Familie fliegt in den Urlaub und vergisst ihn zu Hause." },
      { emoji: "🕯️🌙🤫", text: "Welches Lied ist das?",
        optionen: ["Leise rieselt der Schnee", "O du fröhliche", "Stille Nacht", "Kling, Glöckchen, klingelingeling"], richtig: 2,
        info: "Stille Nacht, heilige Nacht. Das Lied wurde 1818 zum ersten Mal gesungen." },
      { emoji: "👸🐴🌰🌰🌰", text: "Welcher Film ist das?",
        optionen: ["Drei Haselnüsse für Aschenbrödel", "Cinderella", "Schneewittchen", "Die Eiskönigin"], richtig: 0,
        info: "Drei Haselnüsse, drei Kleider. Der Märchenfilm läuft jedes Jahr zu Weihnachten im Fernsehen." },
      { emoji: "🚂❄️🎅", text: "Welcher Film ist das?",
        optionen: ["Mord im Orient-Express", "Die Eiskönigin", "Der Grinch", "Der Polarexpress"], richtig: 3,
        info: "Ein Zug bringt Kinder durch Schnee und Eis zum Weihnachtsmann." },
    ],
  },
  {
    id: "tuev", titel: "Argumente-TÜV", zeichen: "📋", art: "plakette", dauer: 50,
    regel: "Prüfen Sie jeden Post am Handy. Die Plakette gibt es nur mit Behauptung, Begründung und Beleg.",
    fragen: [
      { text: "Spritpreisdeckel: Plakette oder Mängel?", posts: [
          { wer: "Mia", text: "Der Deckel ist gut, weil man vorher weiß, was ein Liter höchstens kostet. Laut Bundesregierung gibt es jeden Werktag einen neuen Höchstpreis.",
            ok: true, warum: ALLES_DA },
          { wer: "Kalle", text: "Alles Abzocke!!! Die da oben haben doch keine Ahnung.", ok: false,
            warum: "Nur Wut. Kein Grund, kein Beleg." },
          { wer: "Jonas", text: "Der Deckel ist schlecht, weil dann alle Tankstellen pleitegehen.", ok: false,
            warum: "Ein Grund ist da, aber kein Beleg. Woher weiß Jonas das?" },
          { wer: "Aylin", text: "Wer den Deckel will, hat keine Ahnung von Wirtschaft.", ok: false,
            warum: "Ein Angriff auf Menschen. Das ist kein Argument." },
        ],
        info: "Merke: Behauptung + Begründung + Beleg = Plakette. Ein „weil“ allein reicht nicht.",
        quelle: "Bundesregierung, Spritpreisdeckel beschlossen, 11.12.2026" },
      { text: "Tankrabatt und 12-Uhr-Regel: Plakette oder Mängel?", posts: [
          { wer: "Deniz", text: "Der Tankrabatt bringt nichts.", ok: false, warum: "Nur eine Behauptung. Grund und Beleg fehlen." },
          { wer: "Lea", text: "Der Tankrabatt hilft Pendlern, weil die Steuer auf jeden Liter sinkt. Laut AUTO BILD sind es 16,7 Cent.",
            ok: true, warum: ALLES_DA },
          { wer: "Kalle", text: "Ich finde Diesel einfach besser als Benzin.", ok: false, warum: "Eine Meinung ohne Grund und Beleg." },
          { wer: "Tim", text: "Die 12-Uhr-Regel ist gut, weil man das Tanken besser planen kann. Laut ADAC dürfen die Preise nur einmal am Tag steigen.",
            ok: true, warum: ALLES_DA },
        ],
        info: "Ein Beleg ist eine Zahl, ein Fakt oder eine Quelle, die man prüfen kann.",
        quelle: "AUTO BILD, Energiesteuersenkung seit 1. Oktober 2026; ADAC" },
    ],
  },
  {
    id: "zoom", titel: "Was ist das?", zeichen: "🔍", art: "zoom", dauer: 20,
    regel: "Das Bild zoomt langsam heraus, am Beamer und am Handy. Wer früh tippt, ist mutig.",
    fragen: [
      { text: "Was ist das?", bild: { datei: "rentier.svg", x: 33, y: 13, zoom: 7 },
        optionen: ["Rentier", "Elch", "Ziege", "Kuh"], richtig: 0 },
      { text: "Was ist das?", bild: { datei: "reifen.svg", x: 12, y: 56, zoom: 7 },
        optionen: ["Lenkrad", "Bremsscheibe", "Zahnrad", "Reifen"], richtig: 3 },
      { text: "Was ist das?", bild: { datei: "weihnachtsmann.svg", x: 90, y: 62, zoom: 7 },
        optionen: ["Gartenzwerg", "Weihnachtsmann", "Koch", "Schneemann"], richtig: 1 },
      { text: "Was ist das?", bild: { datei: "batterie.svg", x: 52, y: 44, zoom: 6 },
        optionen: ["Getränkedose", "Thermoskanne", "Batterie", "Zündkerze"], richtig: 2 },
    ],
  },
  {
    id: "zuerst", titel: "Was kommt zuerst?", zeichen: "📅", art: "reihenfolge", dauer: 45,
    regel: "Tippen Sie die Karten am Handy der Reihe nach an: das Früheste zuerst.",
    fragen: [
      { text: "Vom Advent bis Januar: Was kommt zuerst?", schritte: [
          { text: "Erster Advent", datum: "29. November 2026" },
          { text: "Nikolaus", datum: "6. Dezember" },
          { text: "Der kürzeste Tag des Jahres", datum: "21. Dezember" },
          { text: "Heiligabend", datum: "24. Dezember" },
          { text: "Silvester", datum: "31. Dezember" },
          { text: "Heilige Drei Könige", datum: "6. Januar 2027" },
        ],
        info: "Am 21. Dezember beginnt der Winter. Danach werden die Tage wieder länger.",
        quelle: "Wintersonnenwende am 21.12.2026 um 21:50 Uhr: Stuttgarter Zeitung" },
      { text: "Spritpreise: Was ist zuerst passiert?", schritte: [
          { text: "Die 12-Uhr-Regel startet.", datum: "April 2026" },
          { text: "Der Tankrabatt startet.", datum: "1. Oktober 2026" },
          { text: "Der Bundestag beschließt den Spritpreisdeckel.", datum: "11. Dezember 2026" },
          { text: "Der Bundesrat entscheidet über den Deckel.", datum: "18. Dezember 2026 (geplant)" },
          { text: "Der Tankrabatt endet.", datum: "31. Dezember 2026" },
          { text: "Der Deckel kann frühestens starten.", datum: "6. Januar 2027" },
        ],
        info: "Erst beschließt der Bundestag, dann muss der Bundesrat zustimmen. Erst danach kann der Deckel starten.",
        quelle: "ADAC; AUTO BILD; Bundesregierung; autohaus.de, 11.12.2026" },
    ],
  },
  {
    id: "toepfe", titel: "Wohin gehen 2,11 Euro?", zeichen: "⛽", art: "toepfe", dauer: 45,
    regel: "Ein Liter Super E10 kostet 2,11 Euro. Verteilen Sie die 211 Cent am Handy auf drei Töpfe.",
    fragen: [
      { text: "Wohin gehen die 211 Cent?", summe: 211, toepfe: [
          { name: "Staat", sub: "Steuern", wert: 101, farbe: "#4F86F7" },
          { name: "Einkauf", sub: "das Benzin selbst", wert: 80, farbe: "#E2A21B" },
          { name: "Rest", sub: "Transport, Tankstelle, Gewinn", wert: 30, farbe: "#2FA38F" },
        ],
        info: "Fast die Hälfte geht an den Staat: Energiesteuer, CO₂-Preis und Mehrwertsteuer.",
        quelle: "en2x, Realitätscheck Kraftstoffmarkt, Stand 26.10.2026, S. 9" },
    ],
  },
  {
    id: "werkstatt", titel: "Werkstatt im Winter", zeichen: "🔧", art: "wahl", dauer: 20,
    regel: "Jetzt sind Sie die Profis. Aber Vorsicht: Die falschen Antworten klingen richtig.",
    fragen: [
      { text: "Wann müssen in Deutschland Winterreifen drauf?",
        optionen: ["Immer von Oktober bis Ostern", "Bei Glätte, Schnee und Matsch", "Ab dem 1. Dezember", "Erst unter 0 Grad"], richtig: 1,
        info: "Es gibt kein festes Datum, es kommt auf das Wetter an. „Von O bis O“ ist nur eine Faustregel.",
        quelle: "StVO, § 2 Abs. 3a" },
      { text: "Welcher Reifen gilt seit Oktober 2024 als Winterreifen?",
        optionen: ["Jeder Reifen mit M+S", "Jeder Ganzjahresreifen", "Jeder Reifen mit 4 mm Profil", "Ein Reifen mit Berg und Schneeflocke"],
        richtig: 3, info: "Nur mit dem Alpine-Symbol, auch bei Ganzjahresreifen. Reifen nur mit M+S zählen seit Oktober 2024 nicht mehr.",
        quelle: "StVO, § 2 Abs. 3a; ADAC" },
      { text: "Wie viel Profil braucht ein Reifen laut Gesetz mindestens?",
        optionen: ["1,6 mm", "2 mm", "3 mm", "4 mm"], richtig: 0,
        info: "1,6 mm. Der ADAC empfiehlt für Winterreifen aber mindestens 4 mm.", quelle: "StVZO, § 36 Abs. 2; ADAC" },
      { text: "Draußen wird es 10 Grad kälter. Was passiert mit dem Reifendruck?",
        optionen: ["Er steigt um rund 0,1 bar", "Er bleibt gleich", "Er sinkt um rund 0,1 bar", "Er sinkt um rund 1 bar"], richtig: 2,
        info: "Pro 10 Grad weniger sinkt der Druck um rund 0,1 bar. Darum im Winter öfter den Druck prüfen.",
        quelle: "Continental" },
      { text: "Wie viele Pannen lagen 2025 laut ADAC an der Batterie?",
        optionen: ["Etwa 15 Prozent", "Etwa 30 Prozent", "Etwa 45 Prozent", "Etwa 60 Prozent"], richtig: 2,
        info: "45,4 Prozent, also fast jede zweite Panne.", quelle: "ADAC-Pannenstatistik 2026" },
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
type TeamErgebnis = { n: number; richtig: number; punkte: number; anteil?: number; tipp?: number | null; platz?: number };
type Ergebnis = {
  teams: Record<string, TeamErgebnis>;
  verteilung?: number[];          // Auswahl: wie oft jede Antwort
  antworten: number;
  posts?: { richtig: number; plakette: number; maengel: number }[]; // Argumente-TÜV je Post
  perfekt?: number;               // Zeitstrahl: so viele Handys ganz richtig
  schnitt?: number;               // Minispiele: mittlerer Anteil richtig (0 bis 1)
  toepfe?: number[];              // 2,11 Euro: Mittelwert der Klasse je Topf
  bester?: number | null;         // 2,11 Euro: am wenigsten falsch verteilte Cent
};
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
type Antwort = { pid: string; team: string; w: number | number[]; ts: number };
type Wertung = { anteil: number; richtig: number; von: number; falsch?: number };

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

/* Längste Folge, die schon richtig herum steht (Zeitstrahl): 1 2 4 3 5 6 hat fünf in richtiger Reihenfolge */
function laengsteFolge(z: number[]): number {
  const enden: number[] = [];
  for (const x of z) {
    let lo = 0, hi = enden.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (enden[m] < x) lo = m + 1; else hi = m; }
    enden[lo] = x;
  }
  return enden.length;
}
/* Feste Mischung je Quiz und Frage, damit Beamer und alle Handys dieselbe Reihenfolge zeigen.
   Nie schon richtig, nie genau umgekehrt, höchstens die Hälfte steht schon richtig herum. */
function mischung(n: number, saat: string): number[] {
  let h = 2166136261;
  for (const ch of saat) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  for (let versuch = 0; ; versuch++) {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      h = (Math.imul(h, 1103515245) + 12345) >>> 0;
      const j = (h >>> 8) % (i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    const umgekehrt = a.every((x, i) => x === n - 1 - i);
    if (n < 3 || versuch > 60 || (!umgekehrt && laengsteFolge(a) <= Math.ceil(n / 2))) return a;
  }
}
const saat = (s: Spiel) => `${s.code}/${qKey(s)}`;

/* Wie gut liegt eine einzelne Antwort? anteil zwischen 0 und 1 */
function bewerte(s: Spiel, rd: Runde, fr: Frage, w: number | number[]): Wertung {
  const liste = Array.isArray(w) ? w : [];
  if (rd.art === "plakette") {
    const posts = fr.posts ?? [];
    const richtig = posts.filter((p, i) => liste[i] === (p.ok ? 1 : 0)).length;
    return { anteil: posts.length ? richtig / posts.length : 0, richtig, von: posts.length };
  }
  if (rd.art === "reihenfolge") {
    const n = fr.schritte?.length ?? 0, a = mischung(n, saat(s));
    const folge = liste.length ? laengsteFolge(liste.map((j) => a[j])) : 0;
    return { anteil: n > 1 ? Math.max(0, folge - 1) / (n - 1) : 0, richtig: folge, von: n };
  }
  if (rd.art === "toepfe") {
    const falsch = (fr.toepfe ?? []).reduce((sum, t, i) => sum + Math.abs((liste[i] ?? 0) - t.wert), 0) / 2;
    return { anteil: Math.max(0, 1 - falsch / FALSCH_ZU_VIEL), richtig: 0, von: 0, falsch };
  }
  const ok = w === fr.richtig;
  return { anteil: ok ? 1 : 0, richtig: ok ? 1 : 0, von: 1 };
}

/* Auswertung einer Frage: anteilig danach, wie gut die Mitglieder lagen, beim Schätzen nach Nähe des Team-Medians */
function auswerten(s: Spiel, rd: Runde, fr: Frage, antworten: Antwort[], spieler: Spieler[]): Ergebnis {
  const teams: Record<string, TeamErgebnis> = {};
  for (const t of s.teams) teams[t] = { n: 0, richtig: 0, punkte: 0 };
  for (const sp of spieler) if (teams[sp.team]) teams[sp.team].n++;
  if (rd.art === "schaetzen") {
    const tipps: Record<string, number[]> = {};
    for (const a of antworten) if (teams[a.team] && typeof a.w === "number") (tipps[a.team] ??= []).push(a.w);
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
  const e: Ergebnis = { teams, antworten: antworten.length };
  const mini = MINI.includes(rd.art);
  if (!mini) e.verteilung = new Array((fr.optionen ?? []).length).fill(0);
  if (rd.art === "plakette") e.posts = (fr.posts ?? []).map(() => ({ richtig: 0, plakette: 0, maengel: 0 }));
  const topf = (fr.toepfe ?? []).map(() => 0);
  const beantwortet: Record<string, number> = {}, summe: Record<string, number> = {};
  let perfekt = 0, alle = 0, bester: number | null = null;
  for (const a of antworten) {
    const wt = bewerte(s, rd, fr, a.w);
    alle += wt.anteil;
    if (e.verteilung && typeof a.w === "number" && a.w >= 0 && a.w < e.verteilung.length) e.verteilung[a.w]++;
    if (Array.isArray(a.w)) {
      const liste = a.w;
      if (e.posts) (fr.posts ?? []).forEach((p, i) => {
        if (liste[i] === 1) e.posts![i].plakette++; else if (liste[i] === 0) e.posts![i].maengel++;
        if (liste[i] === (p.ok ? 1 : 0)) e.posts![i].richtig++;
      });
      if (rd.art === "reihenfolge" && liste.length === wt.von && wt.richtig === wt.von) perfekt++;
      if (rd.art === "toepfe") {
        liste.forEach((x, i) => { if (i < topf.length) topf[i] += x; });
        bester = bester === null ? wt.falsch! : Math.min(bester, wt.falsch!);
      }
    }
    if (!teams[a.team]) continue;
    beantwortet[a.team] = (beantwortet[a.team] ?? 0) + 1;
    summe[a.team] = (summe[a.team] ?? 0) + wt.anteil;
    if (wt.anteil === 1) teams[a.team].richtig++;
  }
  for (const t of s.teams) {
    const n = Math.max(teams[t].n, beantwortet[t] ?? 0);
    teams[t].n = n;
    teams[t].anteil = n ? (summe[t] ?? 0) / n : 0;
    teams[t].punkte = n ? Math.round((10 * (summe[t] ?? 0)) / n) : 0;
  }
  if (mini) e.schnitt = antworten.length ? alle / antworten.length : 0;
  if (rd.art === "reihenfolge") e.perfekt = perfekt;
  if (rd.art === "toepfe") {
    // Mittelwert je Topf; der letzte Topf ergibt sich, damit die Summe genau stimmt
    const mittel = topf.map((x) => (antworten.length ? Math.round(x / antworten.length) : 0));
    if (mittel.length && antworten.length) mittel[mittel.length - 1] = (fr.summe ?? 0) - mittel.slice(0, -1).reduce((a, b) => a + b, 0);
    e.toepfe = antworten.length ? mittel : [];
    e.bester = bester;
  }
  return e;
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
    zeichen: rd.zeichen, fragen: rd.fragen.length, dauer: rd.dauer, mini: MINI.includes(rd.art) };
}
/* Die Handys bekommen die Lösung erst bei der Auflösung: keine Häkchen an den Posts, keine richtige Reihenfolge,
   keine richtigen Cent. Beim Zeitstrahl kennen sie nur die gemischte Reihenfolge und antworten mit Positionen darin. */
function frageOeffentlich(s: Spiel, mitLoesung: boolean) {
  const fr = frage(s), rd = runde(s);
  if (!fr || !rd) return null;
  const o: Record<string, unknown> = { nr: s.f + 1, von: rd.fragen.length, text: fr.text, emoji: fr.emoji ?? null,
    optionen: fr.optionen ?? null, einheit: fr.einheit ?? null, art: rd.art, gesamt: frageNr(s) };
  if (rd.art === "zoom") o.bild = fr.bild;
  if (rd.art === "plakette") o.posts = (fr.posts ?? []).map((p) => (mitLoesung ? { ...p } : { wer: p.wer, text: p.text }));
  if (rd.art === "reihenfolge") {
    const liste = fr.schritte ?? [], a = mischung(liste.length, saat(s));
    o.schritte = a.map((i) => liste[i].text);
    if (mitLoesung) Object.assign(o, { loesung: liste, rang: a });
  }
  if (rd.art === "toepfe") {
    o.toepfe = (fr.toepfe ?? []).map((t) => ({ name: t.name, sub: t.sub, farbe: t.farbe, ...(mitLoesung ? { wert: t.wert } : {}) }));
    o.summe = fr.summe ?? 0;
  }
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
      fragen: r.fragen.length, dauer: r.dauer, regel: r.regel, mini: MINI.includes(r.art) })) });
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
    if (s.phase === "aufloesung" && ich) {
      out.ergebnis = s.ergebnisse[qKey(s)]?.teams[ich.team] ?? null;
      const rd = runde(s), fr = frage(s);
      if (meine && rd && fr && rd.art !== "schaetzen") out.mein = bewerte(s, rd, fr, meine.w);
    }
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
    let w: number | number[];
    if (MINI.includes(rd.art)) {
      // Minispiele: eine Liste ganzer Zahlen. Wer bei Zeitablauf nicht fertig ist, schickt den Teil, der fertig ist.
      const liste = Array.isArray(b.w) && b.w.length <= 12 && b.w.every((x) => Number.isInteger(x)) ? (b.w as number[]) : null;
      if (!liste) return h.fehler("Diese Antwort gibt es nicht.");
      if (rd.art === "plakette") {
        if (liste.length !== (fr.posts ?? []).length || liste.some((x) => x < -1 || x > 1) || liste.every((x) => x === -1)) {
          return h.fehler("Bitte mindestens einen Post prüfen.");
        }
      } else if (rd.art === "reihenfolge") {
        const n = (fr.schritte ?? []).length;
        if (!liste.length || liste.length > n || liste.some((x) => x < 0 || x >= n) || new Set(liste).size !== liste.length) {
          return h.fehler("Bitte die Karten der Reihe nach antippen.");
        }
      } else {
        const summe = liste.reduce((a, x) => a + x, 0);
        if (liste.length !== (fr.toepfe ?? []).length || liste.some((x) => x < 0) || summe !== (fr.summe ?? 0)) {
          return h.fehler(`Bitte genau ${fr.summe ?? 0} Cent verteilen.`);
        }
      }
      w = liste;
    } else {
      w = Number(b.w);
      if (!Number.isFinite(w)) return h.fehler("Bitte eine Antwort wählen.");
      if (rd.art === "schaetzen") {
        if (w < 0 || w > 1e9) return h.fehler("Bitte eine Zahl ab 0 eingeben.");
      } else if (!Number.isInteger(w) || w < 0 || w >= (fr.optionen ?? []).length) return h.fehler("Diese Antwort gibt es nicht.");
    }
    const schluessel = k.antwort(code, qKey(aktuell), pid);
    const res = await kv.atomic().check({ key: schluessel, versionstamp: null })
      .set(schluessel, { pid, team: ich.team, w, ts: Date.now() }, { expireIn: ABLAUF }).set(...versionHoch(code)).commit();
    if (!res.ok) return h.fehler("Sie haben schon geantwortet.", 409);
    return h.json({ ok: true, w });
  }

  return h.fehler("Unbekannte Anfrage.", 404);
}
