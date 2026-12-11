/*
 * Duo für die Selbstversuche zu den Wahrnehmungsfehlern (/api/duo)
 *
 * Zwei Handys machen denselben Selbstversuch gemeinsam (/spiel/versuch-erwartung, -halo, -eindruck, -sympathie):
 * Wer „Duo starten“ tippt, bekommt einen vierstelligen Code, der auch als QR-Code auf dem Display steht. Die zweite
 * Person scannt ihn oder tippt ihn ein. Der Server gibt beiden verschiedene Fassungen (1 und 2), startet beide
 * gleichzeitig, sobald beide „Bereit“ getippt haben, und tauscht am Ende die Antworten aus. Die Antwort des Partners
 * gibt es erst, wenn man selbst fertig ist. Keine Namen, nur Zufalls-IDs; ein Duo läuft nach 45 Minuten ab.
 *
 *   POST /api/duo                      { versuch }        → { code, id, fassung, jetzt }
 *   POST /api/duo/<code>/beitreten     { versuch, id? }   → { code, id, fassung, jetzt }
 *   GET  /api/duo/<code>?id=<id>                          → Stand des Duos für diese Person
 *   POST /api/duo/<code>/bereit        { id }             → Stand (setzt den Start, sobald beide bereit sind)
 *   POST /api/duo/<code>/ergebnis      { id, ergebnis }   → Stand
 */

const ABLAUF = 45 * 60 * 1000;
const VORLAUF = 3500; // Millisekunden vom zweiten „Bereit“ bis zum gemeinsamen Start
const VERSUCHE = new Set(["erwartung", "halo", "eindruck", "sympathie"]);
const MAX_ERGEBNIS = 1500; // Zeichen JSON

type Spieler = { id: string; fassung: 1 | 2; bereit: boolean; ergebnis: Record<string, unknown> | null; seit: number };
type Duo = { code: string; versuch: string; erstellt: number; start: number | null; spieler: Spieler[] };
type Helfer = {
  json: (body: unknown, status?: number) => Response;
  fehler: (text: string, status?: number) => Response;
  leseBody: (req: Request) => Promise<Record<string, unknown> | null>;
  kvFehlt: () => Response;
};

const schluessel = (code: string) => ["duo", code];
const idOk = (x: unknown): x is string => typeof x === "string" && /^[a-z0-9]{16}$/.test(x);

function neueId(): string {
  const z = "abcdefghijkmnpqrstuvwxyz23456789";
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => z[x % z.length]).join("");
}

function neuerCode(): string {
  const b = crypto.getRandomValues(new Uint16Array(1));
  return String(1000 + (b[0] % 9000));
}

/* Was eine Person über ihr Duo erfährt: eigene Fassung, ob der Partner da, bereit und fertig ist, den Start und
   die Antwort des Partners erst dann, wenn die eigene schon eingegangen ist. */
function stand(d: Duo, id: string) {
  const ich = d.spieler.find((s) => s.id === id)!;
  const partner = d.spieler.find((s) => s.id !== id) ?? null;
  return {
    code: d.code,
    versuch: d.versuch,
    jetzt: Date.now(),
    start: d.start,
    fassung: ich.fassung,
    bereit: ich.bereit,
    fertig: ich.ergebnis !== null,
    partner: partner
      ? {
        da: true,
        fassung: partner.fassung,
        bereit: partner.bereit,
        fertig: partner.ergebnis !== null,
        ergebnis: ich.ergebnis !== null ? partner.ergebnis : null,
      }
      : { da: false, fassung: null, bereit: false, fertig: false, ergebnis: null },
  };
}

/* Liest das Duo, ändert es mit aendern() und schreibt es nur, wenn es sich seither nicht geändert hat.
   aendern() gibt eine fertige Antwort zurück, wenn nichts geschrieben werden soll. */
async function aendere(
  kv: Deno.Kv,
  code: string,
  aendern: (d: Duo) => Response | void,
  h: Helfer,
): Promise<{ duo: Duo } | Response> {
  for (let versuch = 0; versuch < 6; versuch++) {
    const e = await kv.get<Duo>(schluessel(code));
    if (!e.value) return h.fehler("Diesen Duo-Code gibt es nicht (mehr). Bitte neu starten.", 404);
    const d: Duo = structuredClone(e.value);
    const antwort = aendern(d);
    if (antwort) return antwort;
    const ok = await kv.atomic().check(e).set(schluessel(code), d, { expireIn: ABLAUF }).commit();
    if (ok.ok) return { duo: d };
  }
  return h.fehler("Gerade ist viel los. Bitte noch einmal tippen.", 503);
}

export async function duoRoute(
  req: Request,
  url: URL,
  pfad: string,
  kv: Deno.Kv | null,
  h: Helfer,
): Promise<Response | null> {
  if (pfad !== "/api/duo" && !pfad.startsWith("/api/duo/")) return null;
  if (!kv) return h.kvFehlt();

  /* Neues Duo */
  if (pfad === "/api/duo") {
    if (req.method !== "POST") return h.fehler("Nicht erlaubt.", 405);
    const b = await h.leseBody(req);
    const versuch = String(b?.versuch ?? "");
    if (!VERSUCHE.has(versuch)) return h.fehler("Unbekannter Selbstversuch.", 400);
    const ich: Spieler = { id: neueId(), fassung: crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? 1 : 2, bereit: false, ergebnis: null, seit: Date.now() };
    for (let versuchNr = 0; versuchNr < 25; versuchNr++) {
      const code = neuerCode();
      const d: Duo = { code, versuch, erstellt: Date.now(), start: null, spieler: [ich] };
      const ok = await kv.atomic().check({ key: schluessel(code), versionstamp: null })
        .set(schluessel(code), d, { expireIn: ABLAUF }).commit();
      if (ok.ok) return h.json({ code, id: ich.id, fassung: ich.fassung, versuch, jetzt: Date.now() }, 201);
    }
    return h.fehler("Gerade sind alle Codes belegt. Bitte gleich noch einmal versuchen.", 503);
  }

  const m = pfad.match(/^\/api\/duo\/([0-9]{4})(?:\/(beitreten|bereit|ergebnis))?\/?$/);
  if (!m) return h.fehler("Unbekannte Anfrage.", 404);
  const code = m[1];
  const aktion = m[2] ?? "";

  /* Stand abfragen */
  if (!aktion) {
    if (req.method !== "GET") return h.fehler("Nicht erlaubt.", 405);
    const id = url.searchParams.get("id");
    if (!idOk(id)) return h.fehler("Ungültige Anfrage.", 400);
    const d = (await kv.get<Duo>(schluessel(code))).value;
    if (!d) return h.fehler("Diesen Duo-Code gibt es nicht (mehr). Bitte neu starten.", 404);
    if (!d.spieler.some((s) => s.id === id)) return h.fehler("Sie gehören nicht zu diesem Duo.", 403);
    return h.json(stand(d, id));
  }

  if (req.method !== "POST") return h.fehler("Nicht erlaubt.", 405);
  const b = await h.leseBody(req);
  if (!b) return h.fehler("Konnte die Anfrage nicht lesen.", 400);

  /* Beitreten: zweite Person bekommt die andere Fassung. Wer schon drin ist (neu geladen), bekommt seine Daten. */
  if (aktion === "beitreten") {
    const versuch = String(b.versuch ?? "");
    const alteId = idOk(b.id) ? b.id : null;
    let neu: Spieler | null = null;
    const r = await aendere(kv, code, (d) => {
      if (alteId && d.spieler.some((s) => s.id === alteId)) { neu = d.spieler.find((s) => s.id === alteId)!; return h.json({ code, id: neu.id, fassung: neu.fassung, versuch: d.versuch, jetzt: Date.now() }); }
      if (d.versuch !== versuch) {
        return h.json({ error: "Dieser Code gehört zu einem anderen Selbstversuch.", versuch: d.versuch }, 409);
      }
      if (d.spieler.length >= 2) return h.fehler("Dieses Duo ist schon voll. Starten Sie ein eigenes Duo.", 409);
      neu = { id: neueId(), fassung: d.spieler[0].fassung === 1 ? 2 : 1, bereit: false, ergebnis: null, seit: Date.now() };
      d.spieler.push(neu);
    }, h);
    if (r instanceof Response) return r;
    const ich = neu as unknown as Spieler;
    return h.json({ code, id: ich.id, fassung: ich.fassung, versuch: r.duo.versuch, jetzt: Date.now() }, 201);
  }

  const id = b.id;
  if (!idOk(id)) return h.fehler("Ungültige Anfrage.", 400);

  /* Bereit: Sind beide bereit, legt der Server den gemeinsamen Start fest. */
  if (aktion === "bereit") {
    const r = await aendere(kv, code, (d) => {
      const ich = d.spieler.find((s) => s.id === id);
      if (!ich) return h.fehler("Sie gehören nicht zu diesem Duo.", 403);
      if (ich.bereit && (d.start || d.spieler.length < 2)) return h.json(stand(d, id));
      ich.bereit = true;
      if (d.spieler.length === 2 && d.spieler.every((s) => s.bereit) && !d.start) d.start = Date.now() + VORLAUF;
    }, h);
    if (r instanceof Response) return r;
    return h.json(stand(r.duo, id));
  }

  /* Ergebnis: die eigenen Antworten (ohne Namen) für den Vergleich */
  const ergebnis = b.ergebnis;
  if (!ergebnis || typeof ergebnis !== "object" || Array.isArray(ergebnis)) return h.fehler("Kein Ergebnis.", 400);
  if (JSON.stringify(ergebnis).length > MAX_ERGEBNIS) return h.fehler("Das Ergebnis ist zu groß.", 413);
  const r = await aendere(kv, code, (d) => {
    const ich = d.spieler.find((s) => s.id === id);
    if (!ich) return h.fehler("Sie gehören nicht zu diesem Duo.", 403);
    ich.ergebnis = ergebnis as Record<string, unknown>;
  }, h);
  if (r instanceof Response) return r;
  return h.json(stand(r.duo, id));
}
