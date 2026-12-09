/*
 * „Soundtrack der Stunde“ – Reflexion mit Songs, als eigene Anwendung
 *
 * Die Lehrkraft startet unter /soundtrack?lehrer=<TOKEN> eine Runde (die Frage an die Klasse ist frei wählbar,
 * Vorgabe: „Welcher Song lief heute bei Ihnen?“). Der Beamer zeigt unter /soundtrack/<code>?lehrer=<TOKEN> eine
 * Playlist in der Desktop-Ansicht einer Musik-App mit QR-Code. Die Klasse öffnet /soundtrack/<code>, sucht in der
 * Playlist und wählt mit einem Tippen ihren Song (Wechsel erlaubt). Der Beamer zählt live mit und sortiert auf
 * Klick nach Stimmen. Warum jemand seinen Song gewählt hat, erzählt die Klasse mündlich.
 *
 * Die Songs stehen in public/soundtrack/songs.json (Titel und Interpret), die Cover sind eigene Muster
 * (public/soundtrack/cover.js). Keine Namen, eine Stimme je Handy, alles läuft nach 12 Stunden ab.
 */
import SONGS from "./public/soundtrack/songs.json" with { type: "json" };

const ABLAUF = 12 * 60 * 60 * 1000;
const RAUM_CACHE_MS = 700;
const MAX_STIMMEN = 80;
const FRAGE_VORGABE = "Welcher Song lief heute bei Ihnen?";

type Raum = { code: string; frage: string; offen: boolean; erstellt: number };
type Stimme = { pid: string; s: number; ts: number };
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
  raum: (c: string) => ["soundtrack", c],
  version: (c: string) => ["soundtrack", c, "v"],
  stimme: (c: string, pid: string) => ["soundtrack", c, "s", pid],
};
const versionHoch = (code: string) => [k.version(code), Date.now(), { expireIn: ABLAUF }] as const;

function einzeilig(x: unknown, max: number): string {
  return typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/* ---------- Zwischenspeicher dieser Instanz ---------- */
const raumCache = new Map<string, { zeit: number; raum: Raum | null }>();
const stimmenCache = new Map<string, { vs: string | null; liste: Stimme[]; zeit: number }>();
function aufraeumen() {
  const grenze = Date.now() - ABLAUF;
  for (const [c, r] of raumCache) if (r.zeit < grenze) raumCache.delete(c);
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
async function stimmen(kv: Deno.Kv, code: string): Promise<Stimme[]> {
  const vs = (await kv.get(k.version(code))).versionstamp;
  const c = stimmenCache.get(code);
  if (c && c.vs === vs) return c.liste;
  const liste: Stimme[] = [];
  for await (const e of kv.list<Stimme>({ prefix: ["soundtrack", code, "s"] })) liste.push(e.value);
  stimmenCache.set(code, { vs, liste, zeit: Date.now() });
  return liste;
}
/* Nur gewählte Songs: { Index: Stimmen } */
function stand(raum: Raum, wahl: Stimme[]) {
  const songs: Record<number, number> = {};
  for (const st of wahl) if (st.s >= 0 && st.s < SONGS.length) songs[st.s] = (songs[st.s] ?? 0) + 1;
  return { raum, songs, stimmen: wahl.length };
}

export async function soundtrackRoute(req: Request, url: URL, pfad: string, lehrer: boolean, kv: Deno.Kv | null, h: Helfer): Promise<Response | null> {
  /* ---------- Seiten ---------- */
  if (req.method === "GET" && /^\/soundtrack(\/[A-Za-z0-9]{4})?\/?$/.test(pfad) && url.searchParams.has("lehrer") && !lehrer) return null;
  if (req.method === "GET" && (pfad === "/soundtrack" || pfad === "/soundtrack/")) {
    return await h.statisch(lehrer ? "soundtrack/beamer.html" : "soundtrack/start.html");
  }
  const seite = pfad.match(/^\/soundtrack\/([A-Za-z0-9]{4})\/?$/);
  if (req.method === "GET" && seite) {
    const code = seite[1].toLowerCase();
    if (code !== seite[1]) return Response.redirect(new URL(`/soundtrack/${code}${url.search}`, url), 302);
    return await h.statisch(lehrer ? "soundtrack/beamer.html" : "soundtrack/schueler.html");
  }

  if (!pfad.startsWith("/api/soundtrack")) return null;
  if (!kv) return h.kvFehlt();
  aufraeumen();

  /* ---------- Neue Runde (Lehrkraft) ---------- */
  if (pfad === "/api/soundtrack" && req.method === "POST") {
    if (!lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
    const b = await h.leseBody(req);
    const frage = einzeilig(b?.frage, 120) || FRAGE_VORGABE;
    let code = "";
    do code = zufall(4); while (await holeRaum(kv, code));
    await speichereRaum(kv, { code, frage, offen: true, erstellt: Date.now() });
    await kv.set(...versionHoch(code));
    return h.json({ code }, 201);
  }

  const m = pfad.match(/^\/api\/soundtrack\/([a-z0-9]{4})\/([a-z]+)$/);
  if (!m) return h.fehler("Unbekannte Anfrage.", 404);
  const [, code, aktion] = m;
  const istLehrerAktion = aktion === "lehrer" || aktion === "steuer";
  if (istLehrerAktion && !lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
  const raum = istLehrerAktion ? await holeRaum(kv, code) : await raumGecacht(kv, code);
  if (!raum) return h.fehler("Diesen Soundtrack gibt es nicht (mehr). Bitte den Code prüfen.", 404);

  if (aktion === "lehrer" && req.method === "GET") return h.json(stand(raum, await stimmen(kv, code)));

  /* Songwahl auf/zu oder alle Stimmen löschen */
  if (aktion === "steuer" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b) return h.fehler("Konnte die Anfrage nicht lesen.");
    const neu: Raum = { ...raum };
    if (b.loeschen === true) {
      for await (const e of kv.list({ prefix: ["soundtrack", code, "s"] })) await kv.delete(e.key);
    } else if (typeof b.offen === "boolean") {
      neu.offen = b.offen;
    } else return h.fehler("Unbekannte Steuerung.");
    await speichereRaum(kv, neu);
    await kv.set(...versionHoch(code));
    return h.json(stand(neu, await stimmen(kv, code)));
  }

  /* ---------- Klasse ---------- */
  if (aktion === "zustand" && req.method === "GET") return h.json({ frage: raum.frage, offen: raum.offen });

  if (aktion === "song" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || !pidOk(b.pid)) return h.fehler("Bitte die Seite neu laden.", 400);
    if (!raum.offen) return h.fehler("Die Songwahl ist geschlossen.", 409);
    const s = b.song;
    if (!Number.isInteger(s) || (s as number) < 0 || (s as number) >= SONGS.length) return h.fehler("Diesen Song gibt es nicht.");
    const pid = b.pid as string;
    const schluessel = k.stimme(code, pid);
    const alt = await kv.get<Stimme>(schluessel);
    if (!alt.value && (await stimmen(kv, code)).length >= MAX_STIMMEN) return h.fehler("Es haben schon sehr viele gewählt.", 409);
    await kv.atomic().set(schluessel, { pid, s: s as number, ts: Date.now() }, { expireIn: ABLAUF }).set(...versionHoch(code)).commit();
    return h.json({ ok: true });
  }

  return h.fehler("Unbekannte Anfrage.", 404);
}
