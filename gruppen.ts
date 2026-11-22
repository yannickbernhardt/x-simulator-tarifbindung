/*
 * „Herzblatt“ – anonyme Gruppenwahl
 *
 * Schüler*innen öffnen /gruppen/<code> (QR-Code am Beamer), geben ihren Vornamen ein und bekommen einen
 * zufälligen Decknamen mit zufällig aussehender Figur. Sie füllen ein kurzes Profil aus (vier Fragen zur
 * Gruppenarbeit, zwei zum Spaß) und ziehen ihre Figur danach an einen Tisch – nur nach den Profilen der anderen.
 * Beim Auflösen stehen die Vornamen unter den Figuren. Vorher verlässt kein Vorname den Server (außer mit Rollen, s. u.).
 * Die Lehrkraft steuert am Beamer unter /gruppen/<code>?lehrer=<TOKEN>; der Token steht nie im QR-Code.
 * Gespeichert wird nur der Vorname. Alles liegt in Deno KV und läuft nach 12 Stunden ab.
 * Mit Rollen-Tischen (KFZ, 18.11.2026) ohne Profilfragen und mit Klarnamen: Die Vornamen sind von Anfang an
 * sichtbar, gesetzt wird ohne Profil.
 *
 * Sparsam mit KV-Lesezugriffen: Raum pro Instanz kurz zwischengespeichert, Teilnehmende und Sitzplan
 * werden nur neu gelesen, wenn sich der Versionsschlüssel ["gruppen",code,"v"] geändert hat.
 * Der Sitzplan liegt in einem Schlüssel und wird mit kv.atomic() geschrieben, damit zwei Personen
 * nie denselben letzten Platz bekommen.
 */

import { ADJEKTIVE, ANZAHL_NAMEN, AUSSEHEN, deckname, FRAGEN, NOMEN, obergrenzen, profilOk } from "./public/gruppen/daten.js";
import { ROLLENSETS } from "./public/gruppen/rollen.js";
import { berechneLayout } from "./public/gruppen/raum.js";

const ABLAUF = 12 * 60 * 60 * 1000;
const RAUM_CACHE_MS = 700;
const MAX_TEILNEHMER = 60;
const PHASEN = ["anmelden", "wahl", "aufloesen"];
const TISCHE = { min: 2, max: 8, start: 6 };
const PLAETZE = { min: 2, max: 6, start: 4 };

type Aussehen = Record<string, number>;
type Profil = Record<string, string>;
type Raum = {
  code: string;
  phase: string;
  tische: number;
  plaetze: number;
  rev: number; // steigt bei jeder Änderung durch die Lehrkraft
  erstellt: number;
  namenStart: number;
  namenSchritt: number;
  farbStart: number;
  rollen?: string | null; // Rollen-Tische (Schlüssel aus ROLLENSETS), sonst Tischnummern
};
type Teilnehmer = { pid: string; fid: string; nr: number; name: string; vorname: string; aussehen: Aussehen; profil: Profil | null; beigetreten: number };
type Sitze = Record<string, [number, number, number?]>; // fid -> [Tisch, Platz, seit wann]
type RollenSet = { rollen: unknown[] };
const rollenSet = (id: unknown): RollenSet | null =>
  typeof id === "string" && Object.hasOwn(ROLLENSETS, id) ? (ROLLENSETS as Record<string, RollenSet>)[id] : null;
const maxTische = (r: Raum) => Math.min(TISCHE.max, rollenSet(r.rollen)?.rollen.length ?? TISCHE.max);
/* Rollen an: keine Profilfragen, Vornamen offen */
const klar = (r: Raum) => !!rollenSet(r.rollen);

/* Personen je Tisch (Index 0 = Tisch 1), ohne eine bestimmte Figur */
function belegung(s: Sitze, tische: number, ohne?: string): number[] {
  const b = new Array(tische).fill(0);
  for (const [fid, [t]] of Object.entries(s)) if (fid !== ohne && t >= 1 && t <= tische) b[t - 1]++;
  return b;
}

/*
 * Gruppen ausgleichen (Knopf der Lehrkraft): Wer ein Profil hat (mit Rollen: alle) und noch steht, kommt an den kleinsten Tisch,
 * bei mehreren gleich kleinen an den, vor dem die Figur gerade steht (orte: Füße in Bühnen-Pixeln, mitte: Tische).
 * Danach gibt der größte Tisch an den kleinsten ab, bis alle Tische höchstens eine Person auseinander sind.
 * Wechseln muss immer, wer sich zuletzt gesetzt hat. Ergebnis: Zahl der umgesetzten Figuren.
 */
function ausgleichen(s: Sitze, leute: Teilnehmer[], tische: number, plaetze: number,
  orte: Record<string, [number, number]> = {}, mitte: [number, number][] = []): number {
  const gruppen: string[][] = Array.from({ length: tische }, () => []);
  const seit = (fid: string) => s[fid]?.[2] ?? 0;
  for (const [fid, [t]] of Object.entries(s)) if (t >= 1 && t <= tische) gruppen[t - 1].push(fid);
  for (const g of gruppen) g.sort((a, b) => seit(a) - seit(b));
  const jetzt = Date.now();
  let gesetzt = 0;
  const setze = (fid: string, t: number) => {
    const belegt = new Set(gruppen[t].map((f) => s[f][1]));
    let platz = 0;
    while (belegt.has(platz)) platz++;
    s[fid] = [t + 1, platz, jetzt + gesetzt]; // in dieser Reihenfolge gelten sie als zuletzt gesetzt
    gruppen[t].push(fid);
    gesetzt++;
  };
  const kleinster = (fid?: string) => {
    const min = Math.min(...gruppen.map((g) => g.length));
    const frei = gruppen.map((_, t) => t).filter((t) => gruppen[t].length === min);
    const ort = fid ? orte[fid] : undefined;
    if (!ort || frei.length < 2 || !mitte.length) return frei[0];
    const weg = (t: number) => Math.hypot(ort[0] - mitte[t][0], ort[1] - mitte[t][1]);
    return frei.reduce((k, t) => (weg(t) < weg(k) ? t : k));
  };
  const groesster = () => gruppen.reduce((k, g, t) => (g.length > gruppen[k].length ? t : k), 0);
  const sitzt = new Set(gruppen.flat());
  for (const p of leute) {
    if (!p.profil || sitzt.has(p.fid)) continue;
    const t = kleinster(p.fid);
    if (gruppen[t].length >= plaetze) break;
    delete s[p.fid];
    setze(p.fid, t);
  }
  for (let runde = 0; runde < 400; runde++) {
    const gross = groesster(), klein = kleinster();
    if (gruppen[gross].length - gruppen[klein].length <= 1 || gruppen[klein].length >= plaetze) break;
    setze(gruppen[gross].pop()!, klein);
  }
  return gesetzt;
}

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
const zufallsZahl = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const ggT = (a: number, b: number): number => (b ? ggT(b, a % b) : a);
const codeOk = (c: string) => /^[a-z0-9]{4}$/.test(c);
const pidOk = (p: unknown): p is string => typeof p === "string" && /^[a-z0-9]{12}$/.test(p);
/* Vorname: höchstens 20 Zeichen, keine Steuerzeichen, mindestens ein Buchstabe */
function vornameAus(roh: unknown): string | null {
  const v = String(roh ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 20);
  return /\p{L}/u.test(v) ? v : null;
}
const k = {
  raum: (c: string) => ["gruppen", c],
  version: (c: string) => ["gruppen", c, "v"],
  zaehler: (c: string) => ["gruppen", c, "n"],
  sitze: (c: string) => ["gruppen", c, "s"],
  tn: (c: string, pid: string) => ["gruppen", c, "p", pid],
  pos: (c: string, fid: string) => ["gruppen", c, "o", fid],
  /* zuletzt gestartete Gruppenwahl – Ziel des festen Links /gruppen/jetzt (z. B. als Material in Pult) */
  jetzt: ["gruppen_jetzt"],
};
const POS_CACHE_MS = 300;
const versionHoch = (code: string) => [k.version(code), Date.now(), { expireIn: ABLAUF }] as const;
const warte = () => new Promise((ok) => setTimeout(ok, 5 + Math.random() * 40));

/* Schrittweite für die Decknamen: teilerfremd zur Anzahl, und Adjektiv und Nomen wechseln jedes Mal */
function namenSchritt(): number {
  const nomen = NOMEN.length;
  for (;;) {
    const s = (3 + zufallsZahl(25)) * nomen + 5 + zufallsZahl(40);
    if (ggT(s, ANZAHL_NAMEN) === 1 && ggT(s % nomen, nomen) === 1 && ggT(Math.floor(s / nomen), ADJEKTIVE.length) === 1) return s;
  }
}

/* ---------- Zwischenspeicher dieser Instanz ---------- */
const raumCache = new Map<string, { zeit: number; raum: Raum | null }>();
type Stamm = { vs: string | null; leute: Teilnehmer[]; sitze: Sitze; zeit: number };
const stammCache = new Map<string, Stamm>();
const fidVon = new Map<string, string>(); // `${code}:${pid}` -> fid
const posCache = new Map<string, { zeit: number; pos: Record<string, [number, number]> }>();
function aufraeumen() {
  const grenze = Date.now() - ABLAUF;
  for (const [c, s] of stammCache) if (s.zeit < grenze) stammCache.delete(c);
  for (const [c, r] of raumCache) if (r.zeit < grenze) raumCache.delete(c);
  for (const [c, p] of posCache) if (p.zeit < grenze) posCache.delete(c);
  if (fidVon.size > 5000) fidVon.clear();
}

async function holeRaum(kv: Deno.Kv, code: string): Promise<Raum | null> {
  if (!codeOk(code)) return null;
  const raum = (await kv.get<Raum>(k.raum(code))).value;
  raumCache.set(code, { zeit: Date.now(), raum });
  return raum;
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

async function stammdaten(kv: Deno.Kv, code: string): Promise<Stamm> {
  const vs = (await kv.get(k.version(code))).versionstamp;
  const c = stammCache.get(code);
  if (c && c.vs === vs) return c;
  const leute: Teilnehmer[] = [];
  for await (const e of kv.list<Teilnehmer>({ prefix: ["gruppen", code, "p"] })) leute.push(e.value);
  leute.sort((a, b) => a.nr - b.nr);
  const sitze = (await kv.get<Sitze>(k.sitze(code))).value ?? {};
  const neu = { vs, leute, sitze, zeit: Date.now() };
  stammCache.set(code, neu);
  for (const t of leute) fidVon.set(`${code}:${t.pid}`, t.fid);
  return neu;
}

/* Sitzplan ändern: alles in einem Schlüssel, mit Prüfung gegen gleichzeitige Änderungen */
async function aendereSitze(kv: Deno.Kv, code: string, aendern: (m: Sitze) => string | null): Promise<string | null> {
  for (let i = 0; i < 14; i++) {
    const e = await kv.get<Sitze>(k.sitze(code));
    const m: Sitze = { ...(e.value ?? {}) };
    const problem = aendern(m);
    if (problem === "gleich") return null;
    if (problem) return problem;
    const r = await kv.atomic().check(e).set(k.sitze(code), m, { expireIn: ABLAUF }).set(...versionHoch(code)).commit();
    if (r.ok) return null;
    await warte();
  }
  return "Gerade setzen sich sehr viele gleichzeitig. Bitte noch einmal tippen.";
}

function raumOeffentlich(r: Raum) {
  return { code: r.code, phase: r.phase, tische: r.tische, plaetze: r.plaetze, rev: r.rev, rollen: rollenSet(r.rollen) ? r.rollen : null };
}

export async function gruppenRoute(req: Request, url: URL, pfad: string, lehrer: boolean, kv: Deno.Kv | null, h: Helfer): Promise<Response | null> {
  /* ---------- Seiten ---------- */
  if (req.method === "GET" && /^\/gruppen(\/[A-Za-z0-9]{4})?\/?$/.test(pfad) && url.searchParams.has("lehrer") && !lehrer) return null;
  if (req.method === "GET" && (pfad === "/gruppen" || pfad === "/gruppen/")) {
    return await h.statisch(lehrer ? "gruppen/beamer.html" : "gruppen/start.html");
  }
  const seite = pfad.match(/^\/gruppen\/([A-Za-z0-9]{4})\/?$/);
  if (req.method === "GET" && seite) {
    const code = seite[1].toLowerCase();
    if (code !== seite[1]) return Response.redirect(new URL(`/gruppen/${code}${url.search}`, url), 302);
    return await h.statisch(lehrer ? "gruppen/beamer.html" : "gruppen/schueler.html");
  }
  /* Fester Link: führt in die zuletzt gestartete Gruppenwahl, ohne Code; läuft sie nicht mehr, zur Code-Eingabe. */
  if (req.method === "GET" && /^\/gruppen\/jetzt\/?$/.test(pfad)) {
    const code = kv ? (await kv.get<string>(k.jetzt)).value : null;
    const ziel = kv && code && (await holeRaum(kv, code)) ? `/gruppen/${code}` : "/gruppen";
    return new Response(null, { status: 302, headers: { location: new URL(ziel + url.search, url).href, "cache-control": "no-store" } });
  }

  if (!pfad.startsWith("/api/gruppen")) return null;
  if (!kv) return h.kvFehlt();
  aufraeumen();

  /* ---------- Neue Gruppenwahl (Lehrkraft) ---------- */
  if (pfad === "/api/gruppen" && req.method === "POST") {
    if (!lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
    let code = "";
    do code = zufall(4); while (await holeRaum(kv, code));
    const raum: Raum = {
      code, phase: "anmelden", tische: TISCHE.start, plaetze: PLAETZE.start, rev: 1, erstellt: Date.now(),
      namenStart: zufallsZahl(ANZAHL_NAMEN), namenSchritt: namenSchritt(), farbStart: zufallsZahl(AUSSEHEN.f),
    };
    await speichereRaum(kv, raum);
    await kv.set(...versionHoch(code));
    await kv.set(k.jetzt, code, { expireIn: ABLAUF });
    return h.json({ code }, 201);
  }

  const m = pfad.match(/^\/api\/gruppen\/([a-z0-9]{4})\/([a-z]+)$/);
  if (!m) return h.fehler("Unbekannte Anfrage.", 404);
  const [, code, aktion] = m;
  if (aktion === "steuer" && !lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
  const raum = aktion === "steuer" ? await holeRaum(kv, code) : await raumGecacht(kv, code);
  if (!raum) return h.fehler("Diesen Raum gibt es nicht (mehr). Bitte den Code prüfen.", 404);

  /* ---------- Stand für Beamer und Handys (nur öffentliche Angaben, keine Geräte-IDs).
     Vornamen gibt es erst nach dem Auflösen – vorher stehen sie in keiner Antwort. ---------- */
  if (aktion === "stand" && req.method === "GET") {
    const stamm = await stammdaten(kv, code);
    const sig = `${raum.rev}.${stamm.vs}`;
    if (url.searchParams.get("sig") === sig) return h.json({ gleich: true, sig });
    const aufgeloest = raum.phase === "aufloesen";
    return h.json({
      raum: raumOeffentlich(raum),
      leute: stamm.leute.map((t) => ({
        fid: t.fid, name: t.name, aussehen: t.aussehen, profil: t.profil,
        tisch: stamm.sitze[t.fid]?.[0] ?? null, platz: stamm.sitze[t.fid]?.[1] ?? null,
        ...(aufgeloest || klar(raum) ? { vorname: t.vorname } : {}),
      })),
      sig,
    });
  }

  /* ---------- Wo laufen die Figuren gerade? (Fortnite-Steuerung auf dem Handy)
     Ein Schlüssel pro Figur, damit sich niemand gegenseitig überschreibt. Die Liste wird pro Instanz
     300 ms zwischengespeichert, so bleibt es bei wenigen KV-Lesezugriffen, egal wie viele Geräte fragen. ---------- */
  if (aktion === "pos" && req.method === "GET") {
    const c = posCache.get(code);
    if (c && Date.now() - c.zeit < POS_CACHE_MS) return h.json({ pos: c.pos });
    const pos: Record<string, [number, number]> = {};
    for await (const e of kv.list<[number, number]>({ prefix: ["gruppen", code, "o"] })) pos[e.key[3] as string] = [e.value[0], e.value[1]];
    posCache.set(code, { zeit: Date.now(), pos });
    return h.json({ pos });
  }

  /* ---------- Lehrkraft: Steuerung ---------- */
  if (aktion === "steuer" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b) return h.fehler("Konnte die Anfrage nicht lesen.");
    const neu: Raum = { ...raum, rev: (raum.rev ?? 1) + 1 };
    if (typeof b.phase === "string" && PHASEN.includes(b.phase)) neu.phase = b.phase;
    let groesse = false;
    /* Rollen-Tische an („sprit“) oder aus („“). Beim Einschalten gibt es so viele Tische wie Rollen. */
    if (typeof b.rollen === "string" && (b.rollen === "" || rollenSet(b.rollen))) {
      neu.rollen = b.rollen || null;
      if (neu.rollen && !Number.isInteger(b.tische)) {
        neu.tische = maxTische(neu);
        groesse = true;
      }
    }
    if (Number.isInteger(b.tische)) {
      neu.tische = Math.min(maxTische(neu), Math.max(TISCHE.min, b.tische as number));
      groesse = true;
    }
    if (Number.isInteger(b.plaetze)) {
      neu.plaetze = Math.min(PLAETZE.max, Math.max(PLAETZE.min, b.plaetze as number));
      groesse = true;
    }
    /* Gruppen ausgleichen: nur, solange gewählt wird oder nach dem Auflösen */
    if (b.ausgleichen === true) {
      if (neu.phase !== "wahl" && neu.phase !== "aufloesen") return h.fehler("Ausgleichen geht, sobald die Tische offen sind.", 409);
      const stamm = await stammdaten(kv, code);
      const orte: Record<string, [number, number]> = {};
      for await (const e of kv.list<[number, number]>({ prefix: ["gruppen", code, "o"] })) orte[e.key[3] as string] = e.value;
      const mitte = berechneLayout(neu.tische, neu.plaetze).tische.map((T: { cx: number; cy: number }) => [T.cx, T.cy] as [number, number]);
      let umgesetzt = 0;
      const problem = await aendereSitze(kv, code, (s) => {
        /* Mit Rollen gibt es keine Profile: Dann zählen alle, die angemeldet sind */
        const leute = klar(neu) ? stamm.leute.map((t) => (t.profil ? t : { ...t, profil: {} })) : stamm.leute;
        umgesetzt = ausgleichen(s, leute, neu.tische, neu.plaetze, orte, mitte);
        return umgesetzt ? null : "gleich";
      });
      if (problem) return h.fehler(problem, 503);
      return h.json({ raum: raumOeffentlich(raum), umgesetzt });
    }
    await speichereRaum(kv, neu);
    /* Wer an einem weggefallenen Tisch oder Platz saß, steht wieder am Eingang */
    if (groesse) {
      const problem = await aendereSitze(kv, code, (s) => {
        let geaendert = false;
        for (const [fid, [t, p]] of Object.entries(s)) {
          if (t > neu.tische || p >= neu.plaetze) { delete s[fid]; geaendert = true; }
        }
        return geaendert ? null : "gleich";
      });
      if (problem) return h.fehler(problem, 503);
    }
    return h.json({ raum: raumOeffentlich(neu) });
  }

  /* ---------- Schüler*innen ---------- */
  if (aktion === "beitreten" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (pidOk(b?.pid)) {
      const alt = (await kv.get<Teilnehmer>(k.tn(code, b!.pid as string))).value;
      if (alt) return h.json({ pid: alt.pid, fid: alt.fid, name: alt.name, vorname: alt.vorname, aussehen: alt.aussehen, profil: alt.profil });
    }
    const vorname = vornameAus(b?.vorname);
    if (!vorname) return h.json({ error: "Bitte deinen Vornamen eingeben.", brauchtName: true }, 400);
    const pid = zufall(12), fid = zufall(8);
    for (let i = 0; i < 12; i++) {
      const zaehler = await kv.get<number>(k.zaehler(code));
      const nr = zaehler.value ?? 0;
      if (nr >= MAX_TEILNEHMER) return h.fehler("Hier sind schon alle Plätze vergeben.", 409);
      const aussehen: Aussehen = {};
      for (const [teil, n] of Object.entries(AUSSEHEN)) aussehen[teil] = zufallsZahl(n as number);
      aussehen.f = (raum.farbStart + nr * 5) % AUSSEHEN.f; // Farben gut gemischt: 5 ist teilerfremd zu 12
      const name = deckname((raum.namenStart + nr * raum.namenSchritt) % ANZAHL_NAMEN);
      const t: Teilnehmer = { pid, fid, nr, name, vorname, aussehen, profil: null, beigetreten: Date.now() };
      const r = await kv.atomic().check(zaehler)
        .set(k.zaehler(code), nr + 1, { expireIn: ABLAUF })
        .set(k.tn(code, pid), t, { expireIn: ABLAUF })
        .set(...versionHoch(code)).commit();
      if (r.ok) {
        fidVon.set(`${code}:${pid}`, fid);
        return h.json({ pid, fid, name, vorname, aussehen, profil: null }, 201);
      }
      await warte();
    }
    return h.fehler("Gerade kommen sehr viele gleichzeitig. Bitte noch einmal versuchen.", 503);
  }

  const b = await h.leseBody(req);
  if (!b || !pidOk(b.pid)) return h.fehler("Bitte die Seite neu laden.", 400);
  const pid = b.pid as string;

  if (aktion === "profil" && req.method === "POST") {
    if (raum.phase !== "anmelden" && raum.phase !== "wahl") return h.fehler("Die Profile sind jetzt fest.", 409);
    const roh = (b.profil ?? {}) as Record<string, unknown>;
    const profil: Profil = {};
    for (const f of FRAGEN) profil[f.id] = String(roh[f.id] ?? "");
    if (!profilOk(profil)) return h.fehler("Bitte alle Fragen beantworten.");
    const t = (await kv.get<Teilnehmer>(k.tn(code, pid))).value;
    if (!t) return h.fehler("Du bist hier nicht angemeldet. Bitte die Seite neu laden.", 404);
    await kv.atomic().set(k.tn(code, pid), { ...t, profil }, { expireIn: ABLAUF }).set(...versionHoch(code)).commit();
    return h.json({ ok: true });
  }

  if (aktion === "pos" && req.method === "POST") {
    if (raum.phase !== "anmelden" && raum.phase !== "wahl") return h.json({ ok: false });
    const x = Number(b.x), y = Number(b.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1250 || y < 90 || y > 900) return h.fehler("Ungültige Position.");
    let fid = fidVon.get(`${code}:${pid}`);
    if (!fid) {
      const t = (await kv.get<Teilnehmer>(k.tn(code, pid))).value;
      if (!t) return h.fehler("Du bist hier nicht angemeldet. Bitte die Seite neu laden.", 404);
      fid = t.fid;
      fidVon.set(`${code}:${pid}`, fid);
    }
    await kv.set(k.pos(code, fid), [Math.round(x), Math.round(y)], { expireIn: ABLAUF });
    return h.json({ ok: true });
  }

  if (aktion === "setzen" && req.method === "POST") {
    if (raum.phase !== "wahl") return h.fehler("Die Tische sind gerade nicht offen.", 409);
    const tisch = Number(b.tisch);
    if (!Number.isInteger(tisch) || tisch < 0 || tisch > raum.tische) return h.fehler("Diesen Tisch gibt es nicht.");
    let fid = fidVon.get(`${code}:${pid}`);
    if (!fid || tisch > 0) {
      const t = (await kv.get<Teilnehmer>(k.tn(code, pid))).value;
      if (!t) return h.fehler("Du bist hier nicht angemeldet. Bitte die Seite neu laden.", 404);
      if (tisch > 0 && !t.profil && !klar(raum)) return h.fehler("Bitte erst das Profil ausfüllen.", 409);
      fid = t.fid;
      fidVon.set(`${code}:${pid}`, fid);
    }
    const ich = fid;
    /* Mit Rollen füllen sich die Tische gleichmäßig. Dafür zählen alle Angemeldeten, auch wer noch das Profil ausfüllt. */
    const anzahl = rollenSet(raum.rollen) && tisch > 0 ? (await stammdaten(kv, code)).leute.length : 0;
    let grundzahl = 0;
    const problem = await aendereSitze(kv, code, (s) => {
      if (tisch === 0) {
        if (!(ich in s)) return "gleich";
        delete s[ich];
        return null;
      }
      if (s[ich]?.[0] === tisch && s[ich][1] < raum.plaetze) return "gleich";
      if (anzahl) {
        const belegt = belegung(s, raum.tische, ich);
        if (belegt[tisch - 1] >= obergrenzen(anzahl, belegt, raum.plaetze)[tisch - 1]) {
          grundzahl = Math.floor(anzahl / raum.tische);
          return belegt[tisch - 1] >= raum.plaetze ? "voll" : "gleichmaessig";
        }
      }
      const belegt = new Set(Object.entries(s).filter(([f, [t]]) => t === tisch && f !== ich).map(([, [, p]]) => p));
      let platz = -1;
      for (let p = 0; p < raum.plaetze; p++) if (!belegt.has(p)) { platz = p; break; }
      if (platz < 0) return "voll";
      s[ich] = [tisch, platz, Date.now()];
      return null;
    });
    if (problem === "voll") return h.fehler("Der Tisch ist schon voll.", 409);
    if (problem === "gleichmaessig") {
      return h.fehler(grundzahl > 1
        ? `Hier ist erst mal voll: Zuerst bekommt jeder Tisch ${grundzahl} Leute, damit keine Rolle leer bleibt.`
        : "Hier ist erst mal voll: Zuerst kommt an jeden Tisch jemand, damit keine Rolle leer bleibt.", 409);
    }
    if (problem) return h.fehler(problem, 503);
    return h.json({ ok: true });
  }

  return h.fehler("Unbekannte Anfrage.", 404);
}
