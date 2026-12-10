/*
 * Rückblick auf eine Reihe – vorgegebene Fragen am Handy, Rückblick am Beamer im Look eines Musik-Jahresrückblicks
 * (gebaut für die Politik-Reihe „Spritpreise“ der KFZ-Klassen, Dezember 2026; Aufbau wie der Steckbrief)
 *
 * Die Lehrkraft legt unter /rueckblick?lehrer=<TOKEN> einen Raum an und wählt die Reihe (Vorlage). Der Beamer zeigt
 * unter /rueckblick/<code>?lehrer=<TOKEN> den QR-Code und danach den Rückblick: je Frage die häufigste Antwort der
 * Klasse als Sammelkarte, umgedreht die Top 5, zum Schluss die Glitzerkarte mit allen vier. Am Handy der Lehrkraft
 * (/rueckblick/<code>?lehrer=<TOKEN>&ansicht=freigabe) lässt sich ausblenden und am Ende alles löschen.
 *
 * Die Klasse öffnet /rueckblick/<code> und tippt zu jeder Frage eine der vorgegebenen Antworten an. Es werden keine
 * Namen erhoben, alles läuft nach 12 Stunden ab. Zum Schluss öffnet der Beamer den „Soundtrack der Reihe“ (Songs aus
 * public/soundtrack/songs.json).
 */
import SONGS from "./public/soundtrack/songs.json" with { type: "json" };

const ABLAUF = 12 * 60 * 60 * 1000;
const RAUM_CACHE_MS = 700;
const MAX_ABGABEN = 60;
const FRAGEN = 4;

type Vorlage = { titel: string; kurz: string[]; fragen: string[]; optionen: string[][] };

/* Vorgegebene Fragen je Reihe. Weitere Reihen einfach hier ergänzen (genau vier Fragen, je 2 bis 12 Antworten). */
export const VORLAGEN: Record<string, Vorlage> = {
  spritpreise: {
    titel: "Spritpreise",
    kurz: ["Highlight", "Top-Akteur", "Das kann ich", "Instrument"],
    fragen: [
      "Was war Ihr Highlight in der Reihe?",
      "Wer hatte in der Debatte die stärksten Argumente?",
      "Was können Sie jetzt besser als vor der Reihe?",
      "Welches Instrument hilft Pendlerinnen und Pendlern am ehesten?",
    ],
    optionen: [
      [
        "Drei Preise am Vormittag",
        "Das Lkw-Kartell",
        "Die 12-Uhr-Regel",
        "Der Tankrabatt",
        "Posts im X-Simulator",
        "Live-Spiel Spritmarkt",
        "Ungarn und Luxemburg",
        "Gruppenwahl mit Figuren",
        "Der HU-Tag",
        "Die Debatte",
      ],
      ["SPD", "CDU", "SoVD", "en2x", "Leon", "Petra"],
      [
        "Den Spritpreis erklären",
        "Argumente mit Beleg bauen",
        "Prüfen wie beim TÜV",
        "Argument statt Meinung",
        "In der Debatte kontern",
        "Noch nichts davon",
      ],
      [
        "Die 12-Uhr-Regel",
        "Der Tankrabatt",
        "Der Spritpreisdeckel",
        "Ein Weg der Opposition",
        "Keins davon",
      ],
    ],
  },
};
const STANDARD = "spritpreise";

type Raum = {
  code: string;
  vorlage: string;
  name: string; // Titel der Reihe, steht am Beamer
  offen: boolean;
  aus: string[][]; // je Frage die ausgeblendeten Antworten
  erstellt: number;
  soundtrack?: boolean;
};
type Abgabe = { pid: string; v: string[]; ts: number };
type Stimme = { pid: string; s: number; ts: number };
type Gruppe = { schluessel: string; text: string; anzahl: number; aus: boolean };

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
  raum: (c: string) => ["rueckblick", c],
  version: (c: string) => ["rueckblick", c, "v"],
  abgabe: (c: string, pid: string) => ["rueckblick", c, "a", pid],
  stimme: (c: string, pid: string) => ["rueckblick", c, "s", pid],
};
const versionHoch = (code: string) => [k.version(code), Date.now(), { expireIn: ABLAUF }] as const;
const vorlage = (raum: Raum): Vorlage => VORLAGEN[raum.vorlage] ?? VORLAGEN[STANDARD];

/* Antworten zählen: nur vorgegebene Antworten, häufigste zuerst, bei Gleichstand in der Reihenfolge der Vorlage */
function zaehlen(texte: string[], optionen: string[], aus: string[]): Gruppe[] {
  const anzahl = new Map<string, number>();
  for (const t of texte) if (t && optionen.includes(t)) anzahl.set(t, (anzahl.get(t) ?? 0) + 1);
  return optionen
    .filter((o) => anzahl.has(o))
    .map((o) => ({ schluessel: o, text: o, anzahl: anzahl.get(o)!, aus: aus.includes(o) }))
    .sort((a, b) => b.anzahl - a.anzahl || optionen.indexOf(a.text) - optionen.indexOf(b.text));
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
  for await (const e of kv.list<Abgabe>({ prefix: ["rueckblick", code, "a"] })) liste.push(e.value);
  abgabenCache.set(code, { vs, liste, zeit: Date.now() });
  return liste;
}
async function stimmen(kv: Deno.Kv, code: string): Promise<Stimme[]> {
  const vs = (await kv.get(k.version(code))).versionstamp;
  const c = stimmenCache.get(code);
  if (c && c.vs === vs) return c.liste;
  const liste: Stimme[] = [];
  for await (const e of kv.list<Stimme>({ prefix: ["rueckblick", code, "s"] })) liste.push(e.value);
  stimmenCache.set(code, { vs, liste, zeit: Date.now() });
  return liste;
}

function stand(raum: Raum, liste: Abgabe[], wahl: Stimme[]) {
  const vl = vorlage(raum);
  const gruppen: Gruppe[][] = [];
  for (let i = 0; i < FRAGEN; i++) gruppen.push(zaehlen(liste.map((a) => a.v[i] ?? ""), vl.optionen[i], raum.aus[i] ?? []));
  const songs: Record<number, number> = {};
  for (const st of wahl) if (st.s >= 0 && st.s < SONGS.length) songs[st.s] = (songs[st.s] ?? 0) + 1;
  return {
    raum, fragen: vl.fragen, kurz: vl.kurz, n: liste.length, gruppen,
    soundtrack: raum.soundtrack === true, songs, stimmen: wahl.length,
  };
}

function einzeilig(x: unknown, max: number): string {
  return typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
}

export async function rueckblickRoute(req: Request, url: URL, pfad: string, lehrer: boolean, kv: Deno.Kv | null, h: Helfer): Promise<Response | null> {
  /* ---------- Seiten ---------- */
  if (req.method === "GET" && /^\/rueckblick(\/[A-Za-z0-9]{4})?\/?$/.test(pfad) && url.searchParams.has("lehrer") && !lehrer) return null;
  if (req.method === "GET" && (pfad === "/rueckblick" || pfad === "/rueckblick/")) {
    return await h.statisch(lehrer ? "rueckblick/beamer.html" : "rueckblick/start.html");
  }
  const seite = pfad.match(/^\/rueckblick\/([A-Za-z0-9]{4})\/?$/);
  if (req.method === "GET" && seite) {
    const code = seite[1].toLowerCase();
    if (code !== seite[1]) return Response.redirect(new URL(`/rueckblick/${code}${url.search}`, url), 302);
    if (!lehrer) return await h.statisch("rueckblick/schueler.html");
    return await h.statisch(url.searchParams.get("ansicht") === "freigabe" ? "rueckblick/freigabe.html" : "rueckblick/beamer.html");
  }

  if (!pfad.startsWith("/api/rueckblick")) return null;
  if (!kv) return h.kvFehlt();
  aufraeumen();

  /* ---------- Neuer Raum (Lehrkraft) ---------- */
  if (pfad === "/api/rueckblick" && req.method === "POST") {
    if (!lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
    const b = await h.leseBody(req);
    const v = typeof b?.vorlage === "string" && VORLAGEN[b.vorlage] ? b.vorlage : STANDARD;
    let code = "";
    do code = zufall(4); while (await holeRaum(kv, code));
    const raum: Raum = { code, vorlage: v, name: VORLAGEN[v].titel, offen: true, aus: [[], [], [], []], erstellt: Date.now() };
    await speichereRaum(kv, raum);
    await kv.set(...versionHoch(code));
    return h.json({ code }, 201);
  }

  const m = pfad.match(/^\/api\/rueckblick\/([a-z0-9]{4})\/([a-z]+)$/);
  if (!m) return h.fehler("Unbekannte Anfrage.", 404);
  const [, code, aktion] = m;
  const istLehrerAktion = aktion === "lehrer" || aktion === "steuer";
  if (istLehrerAktion && !lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
  const raum = istLehrerAktion ? await holeRaum(kv, code) : await raumGecacht(kv, code);
  if (!raum) return h.fehler("Diesen Rückblick gibt es nicht (mehr). Bitte den Code prüfen.", 404);

  /* ---------- Lehrkraft: Stand ---------- */
  if (aktion === "lehrer" && req.method === "GET") {
    return h.json(stand(raum, await abgaben(kv, code), await stimmen(kv, code)));
  }

  /* ---------- Lehrkraft: Freigabe, Abgabe auf/zu, Soundtrack auf/zu, Löschen ---------- */
  if (aktion === "steuer" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b) return h.fehler("Konnte die Anfrage nicht lesen.");
    const neu: Raum = { ...raum, aus: raum.aus.map((x) => [...x]) };
    if (b.loeschen === true) {
      for await (const e of kv.list({ prefix: ["rueckblick", code, "a"] })) await kv.delete(e.key);
      for await (const e of kv.list({ prefix: ["rueckblick", code, "s"] })) await kv.delete(e.key);
      neu.aus = [[], [], [], []];
      neu.soundtrack = false;
    } else if (typeof b.offen === "boolean") {
      neu.offen = b.offen;
    } else if (typeof b.soundtrack === "boolean") {
      neu.soundtrack = b.soundtrack;
    } else if (Number.isInteger(b.frage) && (b.frage as number) >= 0 && (b.frage as number) < FRAGEN &&
      typeof b.schluessel === "string" && typeof b.aus === "boolean") {
      const i = b.frage as number, s = einzeilig(b.schluessel, 200);
      const set = new Set(neu.aus[i]);
      if (b.aus) set.add(s); else set.delete(s);
      neu.aus[i] = [...set].slice(0, 200);
    } else return h.fehler("Unbekannte Steuerung.");
    await speichereRaum(kv, neu);
    await kv.set(...versionHoch(code));
    return h.json(stand(neu, await abgaben(kv, code), await stimmen(kv, code)));
  }

  /* ---------- Schüler*innen ---------- */
  if (aktion === "zustand" && req.method === "GET") {
    const vl = vorlage(raum);
    return h.json({
      name: raum.name, fragen: vl.fragen, kurz: vl.kurz, optionen: vl.optionen, offen: raum.offen,
      soundtrack: raum.soundtrack === true,
    });
  }

  /* Soundtrack der Reihe: ein Song je Handy, Wechsel erlaubt, solange die Wahl offen ist */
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
    if (!raum.offen) return h.fehler("Der Rückblick ist schon geschlossen. Schauen Sie zum Beamer.", 409);
    const vl = vorlage(raum);
    const roh = Array.isArray(b.antworten) ? b.antworten.slice(0, FRAGEN) : [];
    const v: string[] = [];
    for (let i = 0; i < FRAGEN; i++) {
      const t = einzeilig(roh[i], 120);
      v.push(t && vl.optionen[i].includes(t) ? t : "");
    }
    if (!v.some(Boolean)) return h.fehler("Bitte mindestens eine Antwort antippen.");
    const pid = b.pid as string;
    const schluessel = k.abgabe(code, pid);
    const alt = await kv.get<Abgabe>(schluessel);
    if (!alt.value && (await abgaben(kv, code)).length >= MAX_ABGABEN) {
      return h.fehler("Es haben schon sehr viele mitgemacht. Der Rückblick ist voll.", 409);
    }
    const abgabe: Abgabe = { pid, v, ts: Date.now() };
    await kv.atomic().set(schluessel, abgabe, { expireIn: ABLAUF }).set(...versionHoch(code)).commit();
    return h.json({ ok: true });
  }

  return h.fehler("Unbekannte Anfrage.", 404);
}
