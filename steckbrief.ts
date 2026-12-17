/*
 * „Wer ist …?“ – Steckbrief am Handy und Rückblick am Beamer
 * (gebaut für den UB am 18.12.2026 in der FOS 11A, Wahrnehmungsfehler; nutzbar für jede Person)
 *
 * Die Lehrkraft legt unter /steckbrief?lehrer=<TOKEN> einen Raum an und trägt dabei den Namen der Person ein
 * („Frau Knospe“). Der Name steht nur im Raum (Deno KV), nicht in den Seiten. Der Beamer zeigt unter
 * /steckbrief/<code>?lehrer=<TOKEN> den QR-Code und danach den Rückblick: Folie für Folie die häufigsten
 * Vermutungen der Klasse. Am Handy gibt die Lehrkraft unter /steckbrief/<code>?lehrer=<TOKEN>&ansicht=freigabe
 * frei, was am Beamer erscheinen darf, und löscht am Ende alles.
 *
 * Die Klasse öffnet /steckbrief/<code> (QR-Code am Beamer) und vermutet zu vier Fragen. Zum Server gehen nur die
 * Vermutungen. Die Begründungen („Woran sehe ich das?“) bleiben auf dem Handy, dort steht danach der eigene
 * Steckbrief für die Gruppenarbeit. Es werden keine Namen erhoben. Alles läuft nach 12 Stunden ab.
 *
 * Auf Wunsch trägt die Lehrkraft beim Anlegen (oder später in der Freigabe) die echten Antworten der Person ein. Dann
 * endet der Rückblick nach der Glitzerkarte mit der Auflösung: einer Karte mit den Antworten der Person und darunter
 * jeweils der häufigsten Vermutung der Klasse. Die Antworten stehen nur im Raum (Deno KV), nie in den Seiten, gehen
 * nicht an die Handys der Klasse und laufen mit dem Raum nach 12 Stunden ab.
 *
 * Zum Schluss öffnet der Beamer den „Soundtrack der Stunde“: Jedes Handy wählt einen Song aus
 * public/soundtrack/songs.json, der Beamer zeigt live, wie oft jeder gewählt wurde.
 *
 * Feste Seite: Der Code AUGE (/steckbrief/auge) bleibt immer gleich, ebenso der QR-Code. Der Raum dahinter läuft wie
 * jeder andere nach 12 Stunden ab. „Feste Seite starten“ auf der Startseite legt ihn neu an (Vermutungen vom letzten Mal
 * sind dann weg). Öffnet die Lehrkraft /steckbrief/auge?lehrer=<TOKEN> und der Raum ist abgelaufen, legt der Beamer ihn
 * mit Name und Antworten aus der Vorlage des Geräts neu an. Stammt der Raum von einem früheren Tag (etwa ein Probelauf
 * am Vorabend), legt der Beamer ihn mit denselben Angaben leer neu an. Die Handys merken am Zeitpunkt des Anlegens, dass
 * es ein neuer Raum ist, und fangen leer an.
 * Für die feste Seite merkt sich auch der Server Name, Pronomen und Antworten (Deno KV, nie im Code, nur mit Lehrer-Link
 * abrufbar), eine Woche ab der letzten Nutzung. So stehen sie in jedem Browser und auf jedem Gerät der Lehrkraft bereit.
 */
import SONGS from "./public/soundtrack/songs.json" with { type: "json" };

const ABLAUF = 12 * 60 * 60 * 1000;
const RAUM_CACHE_MS = 700;
const MAX_ABGABEN = 60;
const MAX_LAENGE = 60;
const FRAGEN = 4;
/* Feste Seiten: Code bleibt immer gleich, der Raum dahinter nicht (siehe oben) */
export const FEST = new Set(["auge"]);
const FEST_ABLAUF = 7 * 24 * 60 * 60 * 1000;
type FestVorlage = { name: string; pronomen: Pronomen; echt?: string[]; zeit: number };
const festKey = (c: string) => ["steckbrief-fest", c];
async function festMerken(kv: Deno.Kv, code: string, name: string, pronomen: Pronomen, echt?: string[]) {
  const v: FestVorlage = { name, pronomen, zeit: Date.now() };
  if (echt) v.echt = echt;
  await kv.set(festKey(code), v, { expireIn: FEST_ABLAUF });
}
const gleicherName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

type Pronomen = "sie" | "er";
type Raum = {
  code: string;
  name: string;
  pronomen: Pronomen;
  offen: boolean;
  aus: string[][]; // je Frage die ausgeblendeten Gruppen (Schlüssel)
  erstellt: number;
  soundtrack?: boolean; // Songwahl am Ende der Stunde offen
  echt?: string[]; // Antworten der Person zu den vier Fragen (Auflösung am Ende des Rückblicks)
};
type Abgabe = { pid: string; v: string[]; ts: number };
type Stimme = { pid: string; s: number; ts: number };
export type Gruppe = { schluessel: string; text: string; anzahl: number; aus: boolean };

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
  raum: (c: string) => ["steckbrief", c],
  version: (c: string) => ["steckbrief", c, "v"],
  abgabe: (c: string, pid: string) => ["steckbrief", c, "a", pid],
  stimme: (c: string, pid: string) => ["steckbrief", c, "s", pid],
};
const versionHoch = (code: string) => [k.version(code), Date.now(), { expireIn: ABLAUF }] as const;

export function fragen(p: Pronomen): string[] {
  const sie = p === "sie";
  return [
    `Was macht ${p} in ${sie ? "ihrer" : "seiner"} Freizeit am liebsten?`,
    `Welche Musik hört ${p} gern?`,
    `Wo macht ${p} am liebsten Urlaub?`,
    `Hat ${p} ein Haustier? Wenn ja, welches?`,
  ];
}
export const KURZ = ["Freizeit", "Musik", "Urlaub", "Haustier"];

/* ---------- Ähnliche Vermutungen zusammenfassen ----------
   „Lesen“, „liest gern“ und „Bücher lesen“ sollen in einer Gruppe landen, ebenso „Katze“ und „Katzen“.
   Kleine Wörter und Füllwörter fallen weg, Endungen werden grob gekürzt. Eine Gruppe, deren Wörter ganz in einer
   anderen stecken, nimmt diese auf (aus „bücher les“ wird „les“). Was die Lehrkraft ausblendet, merkt sich der
   Raum über den Schlüssel der Gruppe. */
const FUELL = new Set([
  "ein", "eine", "einen", "einem", "einer", "der", "die", "das", "den", "dem", "des", "sie", "er", "es", "ihr", "ihre",
  "ihren", "sein", "seine", "seinen", "gern", "gerne", "am", "liebsten", "vielleicht", "bestimmt", "wahrscheinlich",
  "glaube", "glaub", "ich", "denke", "eher", "so", "mal", "zum", "zur", "in", "im", "nach", "mit", "und", "oder",
  "auch", "viel", "viele", "oft", "halt", "hört", "hoert", "macht", "geht", "hat", "haben", "fährt", "faehrt",
  "musik", "urlaub", "freizeit", "haustier", "ja", "sehr", "gut", "irgendwas", "irgendwie", "etwas", "an", "auf",
  "aus", "bei", "von", "vom", "zu", "ins", "the", "fahren", "fahre", "fahr",
]);
/* Ein paar häufige Formen, die das grobe Kürzen nicht zusammenbringt */
const GLEICH: Record<string, string> = {
  lies: "les", lese: "les", radfahr: "fahrrad", rad: "fahrrad", fahrradfahr: "fahrrad", radl: "fahrrad",
  jogg: "lauf", spaziergang: "spazier", spaziergaeng: "spazier", spaziergäng: "spazier",
};
const KEIN = new Set(["kein", "keine", "keins", "keinen", "nein", "nichts", "keines"]);

function woerter(text: string): string[] {
  return text.normalize("NFC").toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9äöü ]+/g, " ")
    .split(/\s+/).filter(Boolean);
}
function stamm(w: string): string {
  if (KEIN.has(w)) return "kein";
  let s = w.replace(/musik$/, "");
  if (!s) s = w;
  if (s.length >= 5) s = s.replace(/(en|em|er|es|e|n|s|t)$/, "");
  return GLEICH[s] ?? s;
}
function staemme(text: string): string[] {
  const alle = woerter(text);
  const ohne = alle.filter((w) => !FUELL.has(w)).map(stamm).filter(Boolean);
  const liste = ohne.length ? ohne : alle.map(stamm);
  return [...new Set(liste)].sort();
}
function schoen(text: string): string {
  const t = text.trim().replace(/\s+/g, " ").replace(/[\s.,;:!?…]+$/, "");
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

export function gruppieren(texte: string[], aus: string[] = []): Gruppe[] {
  type Roh = { st: string[]; texte: Map<string, number>; anzahl: number };
  const roh = new Map<string, Roh>();
  for (const t of texte) {
    const text = schoen(t).slice(0, MAX_LAENGE);
    if (!text) continue;
    const st = staemme(text);
    if (!st.length) continue;
    const key = st.join(" ");
    const g = roh.get(key) ?? { st, texte: new Map(), anzahl: 0 };
    g.anzahl++;
    g.texte.set(text, (g.texte.get(text) ?? 0) + 1);
    roh.set(key, g);
  }
  /* Teilmengen zusammenlegen: kleinere Schlüssel zuerst, häufigere vorne */
  const liste = [...roh.entries()].sort((a, b) => a[1].st.length - b[1].st.length || b[1].anzahl - a[1].anzahl);
  const ziel = new Map<string, string>();
  for (const [key, g] of liste) {
    for (const [k2, g2] of liste) {
      if (k2 === key || ziel.has(k2) || ziel.has(key)) continue;
      const teil = g.st.length < g2.st.length && g.st.every((s) => g2.st.includes(s));
      const vorne = g.st.length === 1 && g2.st.length === 1 && g.st[0].length >= 4 && g2.st[0].startsWith(g.st[0]) &&
        g2.st[0] !== g.st[0];
      if (teil || vorne) ziel.set(k2, key);
    }
  }
  const fertig = new Map<string, Roh>();
  for (const [key, g] of roh) {
    let z = key;
    while (ziel.has(z)) z = ziel.get(z)!;
    const f = fertig.get(z) ?? { st: roh.get(z)!.st, texte: new Map(), anzahl: 0 };
    f.anzahl += g.anzahl;
    for (const [t, n] of g.texte) f.texte.set(t, (f.texte.get(t) ?? 0) + n);
    fertig.set(z, f);
  }
  const ergebnis: Gruppe[] = [];
  for (const [key, g] of fertig) {
    /* Anzeige: am liebsten ein Text, der genau zur Gruppe passt, dann der häufigste, dann der kürzere */
    const genau = (t: string) => (staemme(t).join(" ") === key ? 1 : 0);
    const [text] = [...g.texte.entries()].sort((a, b) =>
      genau(b[0]) - genau(a[0]) || b[1] - a[1] || (key === "kein" ? b[0].length - a[0].length : a[0].length - b[0].length))[0];
    ergebnis.push({ schluessel: key, text, anzahl: g.anzahl, aus: aus.includes(key) });
  }
  return ergebnis.sort((a, b) => b.anzahl - a.anzahl || a.text.localeCompare(b.text, "de"));
}

/* ---------- Zwischenspeicher dieser Instanz ---------- */
const raumCache = new Map<string, { zeit: number; raum: Raum | null }>();
const abgabenCache = new Map<string, { vs: string | null; liste: Abgabe[]; zeit: number }>();
const stimmenCache = new Map<string, { vs: string | null; liste: Stimme[]; zeit: number }>();
function aufraeumen() {
  const grenze = Date.now() - ABLAUF;
  for (const [c, r] of raumCache) if (r.zeit < grenze) raumCache.delete(c);
  for (const [c, a] of abgabenCache) if (a.zeit < grenze) abgabenCache.delete(c);
  for (const [c, a] of stimmenCache) if (a.zeit < grenze) stimmenCache.delete(c);
}
async function holeRaum(kv: Deno.Kv, code: string): Promise<Raum | null> {
  if (!codeOk(code)) return null;
  const r = (await kv.get<Raum>(k.raum(code))).value;
  raumCache.set(code, { zeit: Date.now(), raum: r });
  return r;
}
async function raumGecacht(kv: Deno.Kv, code: string): Promise<Raum | null> {
  const c = raumCache.get(code);
  if (c && Date.now() - c.zeit < RAUM_CACHE_MS) return c.raum;
  return await holeRaum(kv, code);
}
async function speichereRaum(kv: Deno.Kv, raum: Raum) {
  await kv.set(k.raum(raum.code), raum, { expireIn: ABLAUF });
  raumCache.set(raum.code, { zeit: Date.now(), raum });
}
async function abgaben(kv: Deno.Kv, code: string): Promise<Abgabe[]> {
  const vs = (await kv.get(k.version(code))).versionstamp;
  const c = abgabenCache.get(code);
  if (c && c.vs === vs) return c.liste;
  const liste: Abgabe[] = [];
  for await (const e of kv.list<Abgabe>({ prefix: ["steckbrief", code, "a"] })) liste.push(e.value);
  abgabenCache.set(code, { vs, liste, zeit: Date.now() });
  return liste;
}

async function stimmen(kv: Deno.Kv, code: string): Promise<Stimme[]> {
  const vs = (await kv.get(k.version(code))).versionstamp;
  const c = stimmenCache.get(code);
  if (c && c.vs === vs) return c.liste;
  const liste: Stimme[] = [];
  for await (const e of kv.list<Stimme>({ prefix: ["steckbrief", code, "s"] })) liste.push(e.value);
  stimmenCache.set(code, { vs, liste, zeit: Date.now() });
  return liste;
}

function stand(raum: Raum, liste: Abgabe[], wahl: Stimme[]) {
  const gruppen: Gruppe[][] = [];
  for (let i = 0; i < FRAGEN; i++) gruppen.push(gruppieren(liste.map((a) => a.v[i] ?? ""), raum.aus[i] ?? []));
  /* Nur gewählte Songs: { Index: Stimmen } (die Liste hat über tausend Songs) */
  const songs: Record<number, number> = {};
  for (const st of wahl) if (st.s >= 0 && st.s < SONGS.length) songs[st.s] = (songs[st.s] ?? 0) + 1;
  return {
    raum, fragen: fragen(raum.pronomen), kurz: KURZ, n: liste.length, gruppen,
    soundtrack: raum.soundtrack === true, songs, stimmen: wahl.length,
  };
}

/* Antworten der Person: vier kurze Zeilen; ganz leer heißt keine Auflösung */
function echtLesen(x: unknown): string[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const e = x.slice(0, FRAGEN).map((s) => einzeilig(s, 80));
  while (e.length < FRAGEN) e.push("");
  return e.some(Boolean) ? e : undefined;
}

function einzeilig(x: unknown, max: number): string {
  return typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
}

export async function steckbriefRoute(req: Request, url: URL, pfad: string, lehrer: boolean, kv: Deno.Kv | null, h: Helfer): Promise<Response | null> {
  /* ---------- Seiten ---------- */
  if (req.method === "GET" && /^\/steckbrief(\/[A-Za-z0-9]{4})?\/?$/.test(pfad) && url.searchParams.has("lehrer") && !lehrer) return null;
  if (req.method === "GET" && (pfad === "/steckbrief" || pfad === "/steckbrief/")) {
    return await h.statisch(lehrer ? "steckbrief/beamer.html" : "steckbrief/start.html");
  }
  const seite = pfad.match(/^\/steckbrief\/([A-Za-z0-9]{4})\/?$/);
  if (req.method === "GET" && seite) {
    const code = seite[1].toLowerCase();
    if (code !== seite[1]) return Response.redirect(new URL(`/steckbrief/${code}${url.search}`, url), 302);
    if (!lehrer) return await h.statisch("steckbrief/schueler.html");
    return await h.statisch(url.searchParams.get("ansicht") === "freigabe" ? "steckbrief/freigabe.html" : "steckbrief/beamer.html");
  }

  if (!pfad.startsWith("/api/steckbrief")) return null;
  if (!kv) return h.kvFehlt();
  aufraeumen();

  /* ---------- Neuer Raum (Lehrkraft) ---------- */
  if (pfad === "/api/steckbrief" && req.method === "POST") {
    if (!lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
    const b = await h.leseBody(req);
    let name = einzeilig(b?.name, 40);
    let pronomen: Pronomen = b?.pronomen === "er" ? "er" : "sie";
    let echt = echtLesen(b?.echt);
    let code = "";
    const fest = typeof b?.fest === "string" ? b.fest.toLowerCase() : "";
    if (fest && !FEST.has(fest)) return h.fehler("Diese feste Seite gibt es nicht.");
    if (fest) {
      /* Fehlt etwas, nimmt die feste Seite, was sich der Server gemerkt hat (Antworten nur bei gleichem Namen) */
      const gemerkt = (await kv.get<FestVorlage>(festKey(fest))).value;
      if (gemerkt) {
        if (!name) { name = gemerkt.name; pronomen = gemerkt.pronomen; }
        if (!echt && gemerkt.echt && gleicherName(name, gemerkt.name)) echt = gemerkt.echt;
      }
    }
    if (!name) return h.fehler("Bitte den Namen der Person eintragen.");
    if (fest) {
      code = fest;
      const laeuft = await holeRaum(kv, code);
      /* Läuft der Raum noch, geht es dort weiter. Nur „neu“ fängt leer an. */
      if (laeuft && b?.neu !== true) return h.json({ code, weiter: true });
      if (laeuft) {
        for await (const e of kv.list({ prefix: ["steckbrief", code, "a"] })) await kv.delete(e.key);
        for await (const e of kv.list({ prefix: ["steckbrief", code, "s"] })) await kv.delete(e.key);
      }
    } else {
      do code = zufall(4); while (FEST.has(code) || await holeRaum(kv, code));
    }
    const raum: Raum = { code, name, pronomen, offen: true, aus: [[], [], [], []], erstellt: Date.now() };
    if (echt) raum.echt = echt;
    await speichereRaum(kv, raum);
    await kv.set(...versionHoch(code));
    if (fest) await festMerken(kv, code, name, pronomen, echt);
    return h.json({ code }, 201);
  }

  /* ---------- Feste Seite: was sich der Server gemerkt hat (Lehrkraft, für die Startseite) ---------- */
  const festSeite = pfad.match(/^\/api\/steckbrief-fest\/([a-z0-9]{4})$/);
  if (festSeite && req.method === "GET") {
    if (!lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
    if (!FEST.has(festSeite[1])) return h.fehler("Diese feste Seite gibt es nicht.", 404);
    return h.json((await kv.get<FestVorlage>(festKey(festSeite[1]))).value ?? {});
  }

  const m = pfad.match(/^\/api\/steckbrief\/([a-z0-9]{4})\/([a-z]+)$/);
  if (!m) return h.fehler("Unbekannte Anfrage.", 404);
  const [, code, aktion] = m;
  const istLehrerAktion = aktion === "lehrer" || aktion === "steuer";
  if (istLehrerAktion && !lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
  const raum = istLehrerAktion ? await holeRaum(kv, code) : await raumGecacht(kv, code);
  if (!raum) return h.fehler("Diesen Steckbrief gibt es nicht (mehr). Bitte den Code prüfen.", 404);

  /* ---------- Lehrkraft: Stand mit allen Gruppen ---------- */
  if (aktion === "lehrer" && req.method === "GET") {
    return h.json(stand(raum, await abgaben(kv, code), await stimmen(kv, code)));
  }

  /* ---------- Lehrkraft: Freigabe, Abgabe auf/zu, Soundtrack auf/zu, Löschen ---------- */
  if (aktion === "steuer" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b) return h.fehler("Konnte die Anfrage nicht lesen.");
    const neu: Raum = { ...raum, aus: raum.aus.map((x) => [...x]) };
    if (b.loeschen === true) {
      for await (const e of kv.list({ prefix: ["steckbrief", code, "a"] })) await kv.delete(e.key);
      for await (const e of kv.list({ prefix: ["steckbrief", code, "s"] })) await kv.delete(e.key);
      neu.aus = [[], [], [], []];
      neu.soundtrack = false;
    } else if (typeof b.offen === "boolean") {
      neu.offen = b.offen;
    } else if (typeof b.soundtrack === "boolean") {
      neu.soundtrack = b.soundtrack;
    } else if (Array.isArray(b.echt)) {
      const echt = echtLesen(b.echt);
      if (echt) neu.echt = echt; else delete neu.echt;
    } else if (Number.isInteger(b.frage) && (b.frage as number) >= 0 && (b.frage as number) < FRAGEN &&
      typeof b.schluessel === "string" && typeof b.aus === "boolean") {
      const i = b.frage as number, s = einzeilig(b.schluessel, 200);
      const set = new Set(neu.aus[i]);
      if (b.aus) set.add(s); else set.delete(s);
      neu.aus[i] = [...set].slice(0, 200);
    } else return h.fehler("Unbekannte Steuerung.");
    await speichereRaum(kv, neu);
    await kv.set(...versionHoch(code));
    if (FEST.has(code) && Array.isArray(b.echt)) await festMerken(kv, code, neu.name, neu.pronomen, neu.echt);
    return h.json(stand(neu, await abgaben(kv, code), await stimmen(kv, code)));
  }

  /* ---------- Schüler*innen ---------- */
  if (aktion === "zustand" && req.method === "GET") {
    return h.json({
      name: raum.name, pronomen: raum.pronomen, fragen: fragen(raum.pronomen), kurz: KURZ, offen: raum.offen,
      soundtrack: raum.soundtrack === true, erstellt: raum.erstellt,
    });
  }

  /* Soundtrack der Stunde: ein Song je Handy, Wechsel erlaubt, solange die Wahl offen ist */
  if (aktion === "song" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || !pidOk(b.pid)) return h.fehler("Bitte die Seite neu laden.", 400);
    if (raum.soundtrack !== true) return h.fehler("Die Songwahl ist gerade nicht offen.", 409);
    const s = b.song;
    if (!Number.isInteger(s) || (s as number) < 0 || (s as number) >= SONGS.length) return h.fehler("Diesen Song gibt es nicht.");
    const pid = b.pid as string;
    const schluessel = k.stimme(code, pid);
    const alt = await kv.get<Stimme>(schluessel);
    if (!alt.value && (await stimmen(kv, code)).length >= MAX_ABGABEN) return h.fehler("Es haben schon sehr viele gewählt.", 409);
    const stimme: Stimme = { pid, s: s as number, ts: Date.now() };
    await kv.atomic().set(schluessel, stimme, { expireIn: ABLAUF }).set(...versionHoch(code)).commit();
    return h.json({ ok: true });
  }

  if (aktion === "abgabe" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || !pidOk(b.pid)) return h.fehler("Bitte die Seite neu laden.", 400);
    if (!raum.offen) return h.fehler("Der Steckbrief ist schon geschlossen. Schauen Sie zum Beamer.", 409);
    const v = Array.isArray(b.vermutungen) ? b.vermutungen.slice(0, FRAGEN).map((x) => einzeilig(x, MAX_LAENGE)) : [];
    while (v.length < FRAGEN) v.push("");
    if (!v.some(Boolean)) return h.fehler("Bitte mindestens eine Vermutung eintragen.");
    const pid = b.pid as string;
    const schluessel = k.abgabe(code, pid);
    const alt = await kv.get<Abgabe>(schluessel);
    if (!alt.value && (await abgaben(kv, code)).length >= MAX_ABGABEN) {
      return h.fehler("Es haben schon sehr viele mitgemacht. Der Steckbrief ist voll.", 409);
    }
    const abgabe: Abgabe = { pid, v, ts: Date.now() };
    await kv.atomic().set(schluessel, abgabe, { expireIn: ABLAUF }).set(...versionHoch(code)).commit();
    return h.json({ ok: true });
  }

  return h.fehler("Unbekannte Anfrage.", 404);
}
