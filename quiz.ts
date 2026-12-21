/*
 * Weihnachtsquiz – Quiz mit Beamer und Handys (gebaut für die KFZ-Klassen, Dezember 2026, Anlage A; dazu ein
 * zweites Fragenset für die Sozialassistenz mit Praktikum in der Pflege, BFS-U, Anlage B)
 *
 * Die Lehrkraft legt unter /quiz?lehrer=<TOKEN> ein Quiz an: erst das Fragenset (KFZ oder Sozialassistenz), dann
 * jeder für sich (Standard) oder in Teams, dazu die Runden. Der Beamer zeigt unter /quiz/<code>?lehrer=<TOKEN> den QR-Code, dann Runde für Runde die Fragen mit Zeitring,
 * die Auflösung und die Bestenliste, zum Schluss die Siegerehrung. „Zur Siegerehrung“ geht jederzeit.
 *
 * Die Klasse öffnet /quiz/<code>. Jede und jeder gibt sich einen Spitznamen (die Lehrkraft kann Namen am Beamer
 * entfernen) oder wählt im Teammodus ein Team. Gespielt wird alles am Handy: antippen, schätzen, Karten beurteilen,
 * Karten der Reihe nach antippen, Paare zuordnen, Reaktionstest und um die Wette tippen (Reifen aufpumpen oder
 * Schneeball rollen). Jede Frage bringt bis zu
 * 10 Punkte, beim Schätzen bis zu 15. Alles läuft nach 12 Stunden ab.
 *
 * Buzzer-Runde (nur im Teamspiel, Dezember 2026 für die BFS-U): Jedes Team sitzt in einer Reihe, vor jeder Reihe
 * liegt ein Gerät als Buzzer (/quiz/<code>/buzzer, Team wählen). Die Lehrkraft liest die Frage vor und startet
 * 3-2-1; wer davor drückt, hat einen Fehlstart. Es zählt die Reaktionszeit, die das Gerät selbst misst, damit
 * nicht das WLAN entscheidet. Wer zuerst da ist, antwortet; bei Teamfragen darf das Team vorher 5 Sekunden
 * flüstern. Die Lehrkraft drückt R (richtig, 20 Punkte) oder F (falsch, dann buzzern die anderen Teams).
 * Nach jeder Frage Platzwechsel: Wer vorne saß, geht nach hinten.
 *
 * Spielepool (Dezember 2026, bei der Sozialassistenz zum Dazuwählen): „Wann war das?“ (Foto am Beamer, Jahr am Regler,
 * gestaltet nach Chronophoto), „Wie geht die Kurve weiter?“ (Kurve am Handy weiterzeichnen, gestaltet nach „You Draw It“)
 * und Team-Tresor (jedes Handy eines Teams zeigt andere Hinweise, nur zusammen ergibt sich der Code; nur im Teamspiel).
 * Dazu drei weitere: Bluffen (Teams erfinden Erklärungen zu einem seltenen Begriff, alle suchen die echte; nur im
 * Teamspiel), „Höher oder tiefer?“ (gestaltet nach The Higher Lower Game, jedes Handy spielt seine eigene Kette) und
 * „Was denkt die Klasse?“ (Meinung geheim, Punkte für die Schätzung, wie viele Ja sagen) und Bild-Detektiv (auf echten
 * Fotos von Wikimedia Commons die gesuchte Stelle antippen; das Foto zeigen Beamer und Handys).
 *
 * Speichern: Das Spiel (Phase, Punkte) ist ein KV-Eintrag, jede Antwort und jedes Ergebnis ein eigener. Zwei
 * Versionszähler (Spieler, Antworten) und kurze Zwischenspeicher je Instanz halten die Zahl der Lesezugriffe klein,
 * auch wenn 30 Handys jede Sekunde nachfragen. Die Steuerung schreibt mit Versionsprüfung, damit nichts doppelt zählt.
 */

const ABLAUF = 12 * 60 * 60 * 1000;
const CACHE_MS = 500;
const MAX_SPIELER = 80;
const KULANZ_MS = 1500;
const SCHAETZ_PUNKTE = [15, 10, 6, 3, 1, 0];
const FALSCH_ZU_VIEL = 60;        // Töpfe: Wer 60 Cent oder mehr falsch verteilt, bekommt nichts
const REAKT = { schnell: 250, langsam: 700, min: 100, max: 3000 }; // Reaktionstest in Millisekunden
// Reifen aufpumpen und Schneeball rollen: nur eine Sicherheitsgrenze gegen Unsinn. 150 war zu knapp, in der Klasse kamen
// viele mit mehreren Fingern hin und lagen dann gleichauf (Dez 2026). 999 in 10 Sekunden schafft niemand.
const TIPP_MAX = 999;
const NAME_MIN = 2, NAME_MAX = 16;
const GEO_KM = 1500;              // Wo bin ich?: Punkte wie bei GeoGuessr, 10 × e^(−km / 1500)

type Art = "wahr" | "wahl" | "zoom" | "schaetzen" | "urteil" | "reihenfolge" | "paare" | "reaktion" | "tippen" | "toepfe" | "geo" | "buzzer"
  | "jahr" | "kurve" | "tresor" | "detektiv" | "bluff" | "hoeher" | "meinung" | "rad";
/* Buzzer: 20 Punkte für die richtige Antwort, 3 Sekunden 3-2-1, nach dem ersten Buzz 0,4 Sekunden Fenster für
   Geräte mit langsamerem WLAN, 5 Sekunden Flüstern bei Teamfragen (zeigt nur der Beamer) */
const BUZZ = { punkte: 20, countdown: 3000, fenster: 400, beraten: 5000, maxMs: 60000 };
/* Wann war das? (im Stil von Chronophoto): Wer das Jahr trifft, bekommt 10 Punkte; ab 30 Jahren daneben keine mehr.
   Wie geht die Kurve weiter? (im Stil von „You Draw It“): Abweichung im Schnitt, gemessen an der Höhe der Achse;
   ab einem Viertel der Achse keine Punkte mehr. Team-Tresor: Rangpunkte für die schnellsten Teams. */
const JAHR = { von: 1900, bis: 2025, grenze: 30, kurve: 1.3 };
const KURVE = { grenze: 0.25, maxLinien: 80 };
const TRESOR = { sperre: 5000, punkte: [10, 8, 6, 5, 4, 3] };
/* Bild-Detektiv: Das Foto (oder sein Ausschnitt) ist 1000 Einheiten breit, die Höhe folgt aus dem Seitenverhältnis.
   Wer im Zielfeld tippt, bekommt 10 Punkte, daneben weniger, ab 180 Einheiten Abstand (oder der Grenze der Frage)
   keine mehr. Bluffen: 6 Punkte, wenn alle im Team die echte Erklärung finden, dazu 2 Punkte für jedes
   Handy aus einem anderen Team, das auf die eigene Erklärung reinfällt (höchstens 4). Höher oder tiefer: 10 Punkte ab
   8 richtigen am Stück. Was denkt die Klasse?: Wer den Ja-Anteil genau schätzt, bekommt 10 Punkte, ab 40 Prozentpunkten
   daneben keine mehr. */
const DETEKTIV = { b: 1000, grenze: 180 };
const BLUFF = { waehlen: 35, min: 3, max: 120, erkannt: 6, proStimme: 2, maxStimmen: 4 };
const HOEHER = { ziel: 8 };
const MEINUNG = { grenze: 40 };
/* Glücksrad (Idee aus einem Lehrer-Video, Dezember 2026): acht Felder, je zwei für Quiz, Erklären, Pantomime und Summen.
   Die Teams sind reihum dran. Die Lehrkraft dreht, das Rad bleibt auf einem Feld stehen, das Team löst die Aufgabe. Wer
   erklärt, vorspielt oder summt, sieht den Begriff nur auf dem eigenen Handy. Richtig: 20 Punkte für das Team am Zug.
   Jedes Team ist gleich oft dran, insgesamt etwa sechs Züge. */
type RadTyp = "quiz" | "erklaeren" | "pantomime" | "summen";
const RAD = { punkte: 20, drehMs: 4600, zuege: 6, dauer: { quiz: 30, erklaeren: 60, pantomime: 60, summen: 45 } as Record<RadTyp, number>,
  felder: ["quiz", "erklaeren", "pantomime", "summen", "quiz", "erklaeren", "pantomime", "summen"] as RadTyp[] };
const NUR_TEAMS: Art[] = ["buzzer", "tresor", "bluff", "rad"]; // Diese Runden gibt es nur, wenn in Teams gespielt wird
const MINI: Art[] = ["urteil", "reihenfolge", "paare", "reaktion", "tippen", "toepfe"];
type Modus = "einzeln" | "teams";
export type Karte = { wer: string; text: string; ok: boolean; warum: string }; // ok: das erste Urteil stimmt (z. B. echt)
export type Schritt = { text: string; datum: string };
export type Topf = { name: string; sub: string; wert: number; farbe: string };
export type Paar = { links: string; rechts: string };
export type Frage = {
  text: string;
  emoji?: string;                 // Emoji-Rätsel, groß am Beamer und am Handy
  bild?: ZoomBild;                // Zoom-Rätsel: gezeichnetes Bild oder Foto, Startpunkt in %
  optionen?: string[];
  richtig?: number;
  wert?: number;                  // Schätzfrage: richtige Zahl
  einheit?: string;
  min?: number;
  max?: number;
  karten?: Karte[];               // Urteil-Spiel: Karten nacheinander beurteilen
  schritte?: Schritt[];           // Zeitstrahl in richtiger Reihenfolge; die Handys bekommen die Karten gemischt
  paare?: Paar[];                 // Paare-Spiel: rechte Seite wird gemischt
  foto?: string;                  // Wo bin ich?, Wann war das?, Bild-Detektiv: Pfad des Fotos auf Wikimedia Commons
  ort?: string;                   // Wo bin ich?: Ort für die Auflösung
  lat?: number;
  lon?: number;
  toepfe?: Topf[];                // Töpfe-Spiel: Töpfe mit richtigem Wert
  summe?: number;                 // so viele Cent werden verteilt
  info?: string;                  // Erklärung bei der Auflösung
  quelle?: string;
  antwort?: string;               // Buzzer: Lösung zum Vorlesen, erst bei der Auflösung am Beamer
  kat?: string;                   // Buzzer: Kategorie
  team?: boolean;                 // Buzzer: Teamfrage (5 Sekunden flüstern) statt Solofrage
  jahr?: number;                  // Wann war das?: Jahr der Aufnahme (Foto wie bei „Wo bin ich?“ nur am Beamer)
  format?: [number, number];      // Wann war das?, Bild-Detektiv: Breite und Höhe des Fotos in Pixeln
  ausschnitt?: number;            // Wann war das?: so viel vom unteren Rand abschneiden (Bildleiste des Bundesarchivs mit Datum)
  kurve?: Kurve;                  // Wie geht die Kurve weiter?
  tresor?: Tresor;                // Team-Tresor
  zuschnitt?: [number, number, number, number]; // Bild-Detektiv: Ausschnitt (links, oben, rechts, unten als Anteil 0 bis 1)
  ziel?: Ziel;                    // Bild-Detektiv: gesuchte Stelle in Einheiten des Ausschnitts (1000 breit)
  grenze?: number;                // Bild-Detektiv: ab diesem Abstand keine Punkte mehr (sonst 180)
  begriff?: string;               // Bluffen: der Begriff
  erklaerung?: string;            // Bluffen: die echte Erklärung, so kurz wie die erfundenen
  kette?: HoeherKette;            // Höher oder tiefer
};
/* Zoom-Rätsel: entweder ein gezeichnetes Bild in public/quiz/bilder (datei) oder ein Foto von Wikimedia Commons
   (foto: Pfad der 1920er-Vorschau wie bei „Wo bin ich?“, format: Breite und Höhe des Originals). x und y sind der
   Startpunkt des Zooms in Prozent des ganzen Bildes. */
export type ZoomBild = { datei?: string; foto?: string; format?: [number, number]; x: number; y: number; zoom: number };
/* Bild-Detektiv: Rechteck um die gesuchte Stelle (Mitte, Breite, Höhe) */
export type Ziel = { x: number; y: number; b: number; h: number };
/* Höher oder tiefer: alle Glieder in derselben Einheit; „vergleich“ steht unter den Knöpfen, {name} wird ersetzt */
export type HoeherKette = { verb: string; nach: string; vergleich: string; einheit: string; glieder: { name: string; wert: number; e: string }[] };
/* Kurve: x und y vollständig; die ersten „bekannt“ Punkte sind sichtbar, den Rest zeichnen die Handys */
export type Kurve = { x: number[]; y: number[]; bekannt: number; min: number; max: number; einheit: string; stellen: number; schritt: number; hinweis?: string };
/* Tresor: Jedes Handy eines Teams zeigt einen anderen Hinweis, nur zusammen ergibt sich der Code */
export type Tresor = { hinweise: TresorHinweis[]; code: string; weg: string[] };
/* stelle: so viele Ziffern stimmen und stehen richtig; sonst: so viele stimmen, stehen aber falsch */
export type TresorHinweis = { zahl: string; stelle: number; sonst: number };
export type RadAufgabe = { typ: RadTyp; text: string; antwort?: string; info?: string; quelle?: string };
export type Runde = {
  id: string;
  titel: string;
  regel: string;
  art: Art;
  motiv?: "reifen" | "schnee";    // Tipp-Spiel: Reifen aufpumpen (Standard) oder Schneeball rollen
  urteil?: { ja: string; nein: string }; // Urteil-Spiel: Beschriftung der beiden Knöpfe
  paarWorte?: [string, string];   // Paare-Spiel: was links und was rechts steht, für die Hinweise („den Gruß“, „die Sprache“)
  aufgaben?: RadAufgabe[];        // Glücksrad: Aufgaben je Feld (Quiz mit Antwort, Begriffe zum Erklären, Vorspielen, Summen)
  zeichen: string;
  dauer: number;                  // Sekunden je Frage
  fragen: Frage[];
};

export const TEAMS = [
  { id: "rentiere", name: "Rentiere", e: "🦌", c: "#FFB38A" },
  { id: "schneemaenner", name: "Schneemänner", e: "⛄", c: "#9FE0D4" },
  { id: "lebkuchen", name: "Lebkuchen", e: "🍪", c: "#F0C48E" },
  { id: "tannen", name: "Tannen", e: "🎄", c: "#BCE39F" },
  { id: "sterne", name: "Sterne", e: "⭐", c: "#F2E58A" },
  { id: "glocken", name: "Glocken", e: "🔔", c: "#C9B7F2" },
];
const FARBEN = ["#FFB38A", "#9FE0D4", "#C9B7F2", "#F2E58A", "#FFA3BE", "#A9D2FF", "#BCE39F", "#F0C48E"];

const STIMMT = ["Stimmt", "Stimmt nicht"];
const ECHT = { ja: "Echt", nein: "Fake" };

/* Inhalte. Fakten geprüft am 16.12.2026, Quellen stehen bei der Frage. Einfache Sprache für Anlage A,
   aber mit Fallen: Die falschen Antworten klingen bewusst plausibel. Die Reihe Spritpreise ist abgeschlossen
   und kommt hier bewusst nicht als eigene Runde vor. Liedzeilen nur aus gemeinfreien Liedern (vor 1900). */
const RUNDEN_KFZ: Runde[] = [
  {
    id: "stimmt", titel: "Stimmt das?", zeichen: "👍", art: "wahr", dauer: 15,
    regel: "Tippen Sie: Stimmt oder stimmt nicht. Vorsicht, hier stecken Fallen drin.",
    fragen: [
      { text: "Den Adventskranz gibt es schon seit über 500 Jahren.", optionen: STIMMT, richtig: 1,
        info: "Stimmt nicht. Den ersten Adventskranz gab es 1839 bei Hamburg. Er ist also knapp 190 Jahre alt.",
        quelle: "evangelisch.de" },
      { text: "Wer dem Weihnachtsmann einen Brief schreibt, kann eine Antwort bekommen.", optionen: STIMMT, richtig: 0,
        info: "Stimmt. Die Deutsche Post beantwortet Kinderbriefe, zum Beispiel in der Weihnachtspostfiliale Himmelpfort.",
        quelle: "Deutsche Post" },
      { text: "Ein Liter Benzin ist leichter als ein Liter Wasser.", optionen: STIMMT, richtig: 0,
        info: "Stimmt. Ein Liter Benzin wiegt nur rund drei Viertel Kilogramm. Darum schwimmt Benzin auf Wasser.",
        quelle: "DIN EN 228: Dichte 0,720 bis 0,775 kg pro Liter" },
      { text: "Coca-Cola hat den Weihnachtsmann erfunden.", optionen: STIMMT, richtig: 1,
        info: "Stimmt nicht. Den Weihnachtsmann gab es schon vorher. Coca-Cola macht nur Werbung mit ihm.",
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
    id: "geo", titel: "Wo bin ich?", zeichen: "📍", art: "geo", dauer: 35,
    regel: "Wie bei GeoGuessr: Schauen Sie sich das Foto am Beamer genau an. Dann tippen Sie am Handy auf die Weltkarte. Je näher dran, desto mehr Punkte.",
    fragen: [
      { text: "Wo ist dieses Foto entstanden?", foto: "2/27/Taxi-cabs-New-York-0986.jpg/1920px-Taxi-cabs-New-York-0986.jpg",
        ort: "New York, USA", lat: 40.7551, lon: -73.9875,
        info: "Manhattan in New York. Woran man es erkennt: überall gelbe Taxis, Leuchtreklame und breite Straßen.",
        quelle: "Foto: Loadmaster (David R. Tribble), CC BY-SA 3.0, Wikimedia Commons" },
      { text: "Wo ist dieses Foto entstanden?",
        foto: "8/83/Buses_on_route_390_and_73_on_Oxford_Street%2C_July_2025.jpg/1920px-Buses_on_route_390_and_73_on_Oxford_Street%2C_July_2025.jpg",
        ort: "London, Großbritannien", lat: 51.5152, lon: -0.1418,
        info: "Die Oxford Street in London. Woran man es erkennt: rote Doppeldeckerbusse und ein schwarzes Londoner Taxi.",
        quelle: "Foto: No Swan So Fine, CC BY-SA 4.0, Wikimedia Commons" },
      { text: "Wo ist dieses Foto entstanden?",
        foto: "4/41/Shibuya_Scramble_Crossing%2C_Tokyo%2C_23_June_2023.jpg/1920px-Shibuya_Scramble_Crossing%2C_Tokyo%2C_23_June_2023.jpg",
        ort: "Tokio, Japan", lat: 35.6588, lon: 139.7,
        info: "Die Shibuya-Kreuzung in Tokio. Woran man es erkennt: japanische Schriftzeichen auf Schildern und Leuchtreklame, sehr viele Menschen auf einer riesigen Kreuzung.",
        quelle: "Foto: PEPSI697, CC BY-SA 4.0, Wikimedia Commons" },
      { text: "Wo ist dieses Foto entstanden?",
        foto: "6/66/Dog_sled_pulled_by_dogs_%28Unsplash%29.jpg/1920px-Dog_sled_pulled_by_dogs_%28Unsplash%29.jpg",
        ort: "Rovaniemi, Finnland", lat: 66.5436, lon: 25.8472,
        info: "Beim Weihnachtsmanndorf in Rovaniemi in Finnland, direkt am Polarkreis. Woran man es erkennt: tiefer Schnee, Nadelwald und Huskys vor dem Schlitten.",
        quelle: "Foto: fox jia (foxjeef), CC0, Wikimedia Commons (Unsplash). Polarkreis: Visit Rovaniemi" },
    ],
  },
  {
    id: "bremsen", titel: "Vollbremsung!", zeichen: "🚦", art: "reaktion", dauer: 35,
    regel: "Ihr Handy wird rot. Sobald es grün wird: sofort tippen! Zu früh getippt heißt Fehlstart. Drei Versuche, der beste zählt.",
    fragen: [
      { text: "Wie schnell reagieren Sie?",
        info: "Im Straßenverkehr rechnet man mit etwa 1 Sekunde, bis der Fuß auf der Bremse ist. Bei 50 km/h sind das 15 Meter, bevor das Auto überhaupt bremst.",
        quelle: "ADAC: Reaktionsweg berechnen, Faustformel (km/h ÷ 10) × 3" },
    ],
  },
  {
    id: "echt", titel: "Echt oder Fake?", zeichen: "🌍", art: "urteil", dauer: 50, urteil: ECHT,
    regel: "Weihnachten in anderen Ländern. Prüfen Sie am Handy jede Karte: echt oder Fake?",
    fragen: [
      { text: "Weihnachten in Europa: echt oder Fake?", karten: [
          { wer: "Schweden", text: "An Heiligabend um 15 Uhr schauen viele Familien Donald Duck im Fernsehen.", ok: true,
            warum: "Das ist dort seit Jahrzehnten Tradition." },
          { wer: "Spanien", text: "An Heiligabend bewerfen sich die Menschen auf der Straße mit Tomaten.", ok: false,
            warum: "Die Tomatenschlacht gibt es wirklich, aber im August in Buñol." },
          { wer: "Norwegen", text: "An Heiligabend verstecken Familien alle Besen, damit Hexen sie nicht finden.", ok: true,
            warum: "Ein alter Brauch gegen Hexen und Geister." },
          { wer: "Österreich", text: "An Heiligabend bringt der Krampus die Geschenke.", ok: false,
            warum: "Der Krampus kommt Anfang Dezember mit dem Nikolaus. Die Geschenke bringt das Christkind." },
        ],
        info: "Was komisch klingt, kann trotzdem echt sein.",
        quelle: "The Local Sweden; weg.de; spain.info; austria.info" },
      { text: "Weihnachten weltweit: echt oder Fake?", karten: [
          { wer: "Japan", text: "Viele Familien essen an Weihnachten Brathähnchen aus dem Fast-Food-Restaurant.", ok: true,
            warum: "Seit einer Werbung von 1974 ist das dort Tradition." },
          { wer: "Katalonien", text: "Kinder schlagen mit Stöcken auf einen Holzklotz, bis er Süßigkeiten herausgibt.", ok: true,
            warum: "Der Holzklotz heißt Tió de Nadal." },
          { wer: "Japan", text: "Der 25. Dezember ist ein gesetzlicher Feiertag.", ok: false,
            warum: "In Japan ist Weihnachten ein normaler Arbeitstag." },
          { wer: "Italien", text: "Am 6. Januar bringt eine Hexe namens Befana den Kindern Süßigkeiten.", ok: true,
            warum: "Die Befana gehört in Italien fest zum 6. Januar." },
        ],
        info: "In Japan feiern viele Weihnachten, aber es ist kein Feiertag.",
        quelle: "Smithsonian Magazine; heidelberg24.de; timeanddate.com; italia.it" },
    ],
  },
  {
    id: "lied", titel: "Wie geht das Lied weiter?", zeichen: "🎵", art: "wahl", dauer: 20,
    regel: "Alte Weihnachtslieder: Welche Worte fehlen? Achten Sie auf den Reim.",
    fragen: [
      { text: "„O Tannenbaum, o Tannenbaum, wie treu sind …“",
        optionen: ["deine Nadeln", "deine Blätter", "deine Zweige", "deine Kerzen"], richtig: 1,
        info: "„… wie treu sind deine Blätter!“ Ein Tannenbaum hat Nadeln, im Lied heißen sie aber Blätter.",
        quelle: "Ernst Anschütz, 1824" },
      { text: "„Leise rieselt der Schnee, still und starr ruht …“",
        optionen: ["der Klee", "der See", "die Fee", "der Tee"], richtig: 1,
        info: "„… still und starr ruht der See.“ Der See ist zugefroren.", quelle: "Eduard Ebel, 1895" },
      { text: "„Alle Jahre wieder kommt …“",
        optionen: ["der Weihnachtsmann", "der Nikolaus", "das Christuskind", "das Rentier"], richtig: 2,
        info: "„… kommt das Christuskind auf die Erde nieder, wo wir Menschen sind.“", quelle: "Wilhelm Hey (1789–1854)" },
      { text: "„Kling, Glöckchen, klingelingeling … Lasst mich ein, ihr Kinder, ist so kalt …“",
        optionen: ["die Straße", "der Winter", "mein Schlitten", "die Nacht"], richtig: 1,
        info: "„… ist so kalt der Winter.“ Das Christkind möchte ins Warme.", quelle: "Karl Enslin (1819–1875)" },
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
    id: "gruesse", titel: "Frohe Weihnachten weltweit", zeichen: "💬", art: "paare", dauer: 55, paarWorte: ["den Gruß", "die Sprache"],
    regel: "Welcher Gruß gehört zu welcher Sprache? Erst den Gruß antippen, dann die Sprache.",
    fragen: [
      { text: "Welcher Gruß gehört zu welcher Sprache?", paare: [
          { links: "Feliz Navidad", rechts: "Spanisch" },
          { links: "Feliz Natal", rechts: "Portugiesisch" },
          { links: "Joyeux Noël", rechts: "Französisch" },
          { links: "Wesołych Świąt", rechts: "Polnisch" },
          { links: "Mutlu Noeller", rechts: "Türkisch" },
          { links: "Gëzuar Krishtlindjet", rechts: "Albanisch" },
        ],
        info: "Falle: „Feliz Navidad“ ist Spanisch, „Feliz Natal“ Portugiesisch. Wer spricht eine dieser Sprachen?",
        quelle: "Stuttgarter Zeitung; jakubmarian.com" },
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
      { text: "Was gab es zuerst?", schritte: [
          { text: "„Stille Nacht“ wird zum ersten Mal gesungen.", datum: "1818" },
          { text: "Carl Benz meldet sein Auto zum Patent an.", datum: "1886" },
          { text: "Henry Ford lässt Autos am Fließband bauen.", datum: "1913" },
          { text: "Die erste Mondlandung", datum: "1969" },
          { text: "Die erste SMS der Welt: „Merry Christmas“", datum: "1992" },
          { text: "WhatsApp startet.", datum: "2009" },
        ],
        info: "Die erste SMS war ein Weihnachtsgruß: Am 3. Dezember 1992 kam „Merry Christmas“ auf einem Handy in England an.",
        quelle: "Salzburger Nachrichten; Mercedes-Benz Group; Ford; Vodafone; t3n" },
    ],
  },
  {
    id: "pumpen", titel: "Reifen aufpumpen!", zeichen: "💨", art: "tippen", dauer: 18,
    regel: "Tippen Sie 10 Sekunden lang so schnell wie möglich auf den Reifen. Jeder Tipp pumpt Luft hinein.",
    fragen: [
      { text: "Wer pumpt am schnellsten?",
        info: "Den richtigen Reifendruck für Ihr Auto finden Sie zum Beispiel innen im Tankdeckel, an der Fahrertür oder in der Bedienungsanleitung.",
        quelle: "ADAC: Der richtige Reifendruck" },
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
    id: "geo2", titel: "Wo bin ich? Teil 2", zeichen: "🧭", art: "geo", dauer: 35,
    regel: "Jetzt wird es kniffliger. Achten Sie auf Autos, Kennzeichen, Schilder und Häuser. Dann am Handy auf die Weltkarte tippen.",
    fragen: [
      { text: "Wo ist dieses Foto entstanden?",
        foto: "c/cf/Fiat_Nuova_500_-_Poilizia_di_Stato_%285892685352%29.jpg/1920px-Fiat_Nuova_500_-_Poilizia_di_Stato_%285892685352%29.jpg",
        ort: "Rom, Italien", lat: 41.9108, lon: 12.4763,
        info: "Auf der Piazza del Popolo in Rom. Woran man es erkennt: „Polizia“ an der Tür und auf dem Kennzeichen, dazu das Kopfsteinpflaster. Das Auto ist ein alter Fiat 500 der italienischen Polizei.",
        quelle: "Foto: sv1ambo, CC BY 2.0, Wikimedia Commons" },
      { text: "Wo ist dieses Foto entstanden?", foto: "5/5e/Tram_28_%2834791358090%29.jpg/1920px-Tram_28_%2834791358090%29.jpg",
        ort: "Lissabon, Portugal", lat: 38.7122, lon: -9.1303,
        info: "Die Straßenbahnlinie 28 in Lissabon. Woran man es erkennt: die alte gelbe Straßenbahn, steile Gassen mit Kopfsteinpflaster und bemalte Kacheln an der Hauswand.",
        quelle: "Foto: Shadowgate, CC BY 2.0, Wikimedia Commons" },
      { text: "Wo ist dieses Foto entstanden?", foto: "2/26/Istanbul_nostalgic_tram_5.jpg/1920px-Istanbul_nostalgic_tram_5.jpg",
        ort: "Istanbul, Türkei", lat: 41.0335, lon: 28.978,
        info: "Die İstiklal-Straße in Istanbul. Woran man es erkennt: die rote Straßenbahn mit dem Schild „Taksim – Tünel“ und die türkische Flagge oben links.",
        quelle: "Foto: Antoine Taveneaux, CC BY-SA 3.0, Wikimedia Commons" },
      { text: "Wo ist dieses Foto entstanden?", foto: "7/7e/Street_3_La_Habana_Vieja.JPG/1920px-Street_3_La_Habana_Vieja.JPG",
        ort: "Havanna, Kuba", lat: 23.1434, lon: -82.3586,
        info: "Die Altstadt von Havanna auf Kuba. Woran man es erkennt: alte amerikanische Autos aus den 1950er-Jahren, die dort bis heute fahren, und Kolonialhäuser mit Säulengängen.",
        quelle: "Foto: gildemax, CC BY-SA 4.0, Wikimedia Commons" },
    ],
  },
  {
    id: "schaetzen", titel: "Finale: Schätzen", zeichen: "🎯", art: "schaetzen", dauer: 30,
    regel: "Tippen Sie eine Zahl ein. Wer am nächsten dran ist, bekommt 15 Punkte.",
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

/* Sozialassistenz (BFS-U, Anlage B, Praktikum in Seniorenheim, Tagespflege und ambulantem Dienst), Dezember 2026.
   Die Weihnachtsrunden kommen unverändert aus dem KFZ-Quiz, die Auto-Runden sind ersetzt: Pflege im Advent statt
   Werkstatt, Schneeball statt Reifen, Pflege und Politik im Zeitstrahl, Pflegebedürftige statt Pkw beim Schätzen.
   Neue Fakten geprüft am 18.12.2026, Quellen stehen bei der Frage. */
const kfzFrage = (id: string, i: number): Frage => {
  const f = RUNDEN_KFZ.find((r) => r.id === id)?.fragen[i];
  if (!f) throw new Error(`Quiz: Frage ${i} der Runde ${id} fehlt.`);
  return f;
};
const RUNDEN_PFLEGE: Runde[] = [
  {
    id: "stimmt-p", titel: "Stimmt das?", zeichen: "👍", art: "wahr", dauer: 15,
    regel: "Tippen Sie: Stimmt oder stimmt nicht. Vorsicht, hier stecken Fallen drin.",
    fragen: [
      kfzFrage("stimmt", 0),
      kfzFrage("stimmt", 1),
      { text: "An Silvester hält der Bundespräsident eine Ansprache im Fernsehen.", optionen: STIMMT, richtig: 1,
        info: "Stimmt nicht. An Silvester spricht seit 1970 der Bundeskanzler. Der Bundespräsident hält die Weihnachtsansprache.",
        quelle: "Berliner Zeitung; ZDF" },
      kfzFrage("stimmt", 3),
      kfzFrage("stimmt", 4),
      kfzFrage("stimmt", 5),
    ],
  },
  {
    id: "blitz", titel: "Blitzschnell!", zeichen: "⚡", art: "reaktion", dauer: 35,
    regel: "Ihr Handy wird rot. Sobald es grün wird: sofort tippen! Zu früh getippt heißt Fehlstart. Drei Versuche, der beste zählt.",
    fragen: [kfzFrage("bremsen", 0)],
  },
  {
    id: "zoom-p", titel: "Was ist das?", zeichen: "🔍", art: "zoom", dauer: 20,
    regel: "Das Bild zoomt langsam heraus, am Beamer und am Handy. Wer früh tippt, ist mutig.",
    fragen: [
      kfzFrage("zoom", 0),
      { text: "Was ist das?", bild: { datei: "rollstuhl.svg", x: 74, y: 62, zoom: 7 },
        optionen: ["Fahrrad", "Rollator", "Rollstuhl", "Kinderwagen"], richtig: 2 },
      kfzFrage("zoom", 2),
      { text: "Was ist das?", bild: { datei: "stethoskop.svg", x: 88, y: 24, zoom: 6 },
        optionen: ["Kopfhörer", "Stethoskop", "Lupe", "Springseil"], richtig: 1 },
    ],
  },
  {
    id: "zuerst-p", titel: "Was kommt zuerst?", zeichen: "📅", art: "reihenfolge", dauer: 45,
    regel: "Tippen Sie die Karten am Handy der Reihe nach an: das Früheste zuerst.",
    fragen: [
      kfzFrage("zuerst", 0),
      { text: "Was gab es zuerst?", schritte: [
          { text: "„Stille Nacht“ wird zum ersten Mal gesungen.", datum: "1818" },
          { text: "Florence Nightingale gründet in London ihre Pflegeschule.", datum: "1860" },
          { text: "Frauen dürfen in Deutschland zum ersten Mal wählen.", datum: "1919" },
          { text: "Die erste Mondlandung", datum: "1969" },
          { text: "Die Pflegeversicherung startet.", datum: "1995" },
          { text: "WhatsApp startet.", datum: "2009" },
        ],
        info: "Die Pflegeversicherung gibt es erst seit dem 1. Januar 1995. Sie ist die fünfte und jüngste Säule der Sozialversicherung.",
        quelle: "Salzburger Nachrichten; King's College London; Deutscher Bundestag; Bundesgesundheitsministerium; t3n" },
    ],
  },
  {
    id: "schnee", titel: "Schneeball rollen!", zeichen: "⛄", art: "tippen", motiv: "schnee", dauer: 18,
    regel: "Tippen Sie 10 Sekunden lang so schnell wie möglich auf den Schneeball. Mit jedem Tipp wird er größer.",
    fragen: [
      { text: "Wer rollt den größten Schneeball?",
        info: "Die höchste Schneefigur der Welt war eine Schneefrau namens Olympia: 37,21 Meter hoch, gebaut 2008 in Bethel in den USA.",
        quelle: "Guinness World Records: Tallest snowperson" },
    ],
  },
  {
    id: "pflege", titel: "Pflege im Advent", zeichen: "🩺", art: "wahl", dauer: 25,
    regel: "Sie kommen gerade aus dem Praktikum. Jetzt sind Sie die Profis. Aber Vorsicht: Die falschen Antworten klingen richtig.",
    fragen: [
      { text: "Menschen mit Demenz vergessen vieles. Woran erinnern sie sich oft noch lange?",
        optionen: ["An das Frühstück von heute", "An Lieder aus ihrer Jugend", "An neue Namen", "An die Uhrzeit"], richtig: 1,
        info: "Lieder aus der Jugend bleiben oft Strophe für Strophe im Gedächtnis. Darum lohnt sich gemeinsames Singen, gerade im Advent.",
        quelle: "Deutsche Alzheimer Gesellschaft, Pressemitteilung vom 11.08.2025; Ärzte Zeitung" },
      { text: "Herr K. lebt im Seniorenheim und ist geistig fit. An Heiligabend will er nicht zur Feier, sondern in seinem Zimmer bleiben. Wer entscheidet?",
        optionen: ["Die Pflegekraft", "Seine Kinder", "Die Heimleitung", "Herr K. selbst"], richtig: 3,
        info: "Herr K. selbst. Pflegebedürftige Menschen haben ein Recht auf Selbstbestimmung. Man darf ihn einladen, aber nicht zwingen.",
        quelle: "Pflege-Charta, Artikel 1 (Bundesfamilienministerium)" },
      { text: "Wo werden die meisten pflegebedürftigen Menschen in Deutschland versorgt?",
        optionen: ["Im Pflegeheim", "Im Krankenhaus", "Zu Hause", "In der Kurzzeitpflege"], richtig: 2,
        info: "Zu Hause: knapp neun von zehn (87 Prozent). Meist pflegen Angehörige, gut eine Million bekommt Hilfe von einem ambulanten Dienst.",
        quelle: "Statistisches Bundesamt, Pflegestatistik, Pressemitteilung vom 17.12.2026" },
      { text: "Eine Pflegehilfskraft arbeitet in der Altenpflege. Wie viel muss sie seit Juli 2026 mindestens pro Stunde verdienen?",
        optionen: ["12,82 Euro", "13,90 Euro", "16,52 Euro", "21,03 Euro"], richtig: 2,
        info: "16,52 Euro brutto. Das ist mehr als der normale Mindestlohn von 13,90 Euro. Pflegefachkräfte bekommen mindestens 21,03 Euro.",
        quelle: "Bundesregierung: Mindestlöhne Altenpflege (7. Pflegearbeitsbedingungenverordnung)" },
      { text: "Pflegekräfte arbeiten auch an Heiligabend. Ab 14 Uhr kann es dafür einen Zuschlag geben. Bis zu wie viel Prozent des Stundenlohns bleibt er steuerfrei?",
        optionen: ["25 Prozent", "50 Prozent", "125 Prozent", "150 Prozent"], richtig: 3,
        info: "150 Prozent, auch am 25. und 26. Dezember. Bei 20 Euro Stundenlohn sind das bis zu 30 Euro Zuschlag pro Stunde ohne Steuern.",
        quelle: "EStG, § 3b Abs. 1 Nr. 4" },
    ],
  },
  {
    id: "schaetzen-p", titel: "Finale: Schätzen", zeichen: "🎯", art: "schaetzen", dauer: 30,
    regel: "Tippen Sie eine Zahl ein. Wer am nächsten dran ist, bekommt 15 Punkte.",
    fragen: [
      { text: "Wie viele Menschen in Deutschland sind pflegebedürftig? (in Millionen)", wert: 6.4, einheit: "Millionen",
        min: 0, max: 20, info: "Gut 6,4 Millionen im Dezember 2025. Das sind mehr als doppelt so viele wie zehn Jahre vorher.",
        quelle: "Statistisches Bundesamt, Pflegestatistik, Pressemitteilung vom 17.12.2026" },
      kfzFrage("schaetzen", 1),
      kfzFrage("schaetzen", 2),
    ],
  },
  /* Buzzer-Runde wie im Weihnachtsquiz der FSL13 (Stuhlreihen, vorne buzzern, Platzwechsel), nur mit Geräten als
     Buzzer. Gemischt: Solofragen leichter, Teamfragen schwerer. Fakten geprüft am 18.12.2026. */
  {
    id: "buzzer-p", titel: "Buzzer-Runde", zeichen: "🛎️", art: "buzzer", dauer: 15,
    regel: "Jedes Team sitzt in einer Reihe. Buzzern darf nur, wer ganz vorne sitzt. Nach jeder Frage: Wer vorne saß, geht nach hinten.",
    fragen: [
      { text: "Welche Nummer wählen Sie in Deutschland, wenn Sie Rettungsdienst oder Feuerwehr brauchen?", antwort: "112",
        kat: "Pflege und Praktikum", team: false,
        info: "Die 112 ist kostenlos und gilt in der ganzen EU. Die Polizei erreichen Sie unter 110.",
        quelle: "Innenministerium Baden-Württemberg; Europäische Union (Your Europe)" },
      { text: "In welchem Land holen sich viele Familien an Weihnachten Brathähnchen bei KFC?", antwort: "Japan",
        kat: "Weihnachten weltweit", team: true,
        info: "Seit einer Werbekampagne von 1974 („Kentucky für Weihnachten“) gehört KFC dort zu Weihnachten dazu.",
        quelle: "Smithsonian Magazine; SBS News" },
      { text: "Wie heißt die Landeshauptstadt von Nordrhein-Westfalen?", antwort: "Düsseldorf",
        kat: "Politik in NRW", team: false,
        info: "In Düsseldorf arbeiten der Landtag und die Landesregierung.",
        quelle: "Landtag NRW; Landesregierung NRW" },
      { text: "Wie viele Rentiere ziehen den Schlitten des Weihnachtsmanns, wenn man Rudolph nicht mitzählt?", antwort: "Acht",
        kat: "Allgemeinwissen", team: true,
        info: "Acht Rentiere mit Namen stehen in einem Gedicht von 1823. Rudolph mit der roten Nase kam erst 1939 dazu.",
        quelle: "The Saturday Evening Post; Snopes" },
      { text: "Welche Sängerin singt den Weihnachtshit „All I Want for Christmas Is You“?", antwort: "Mariah Carey",
        kat: "Allgemeinwissen", team: false,
        info: "Der Song erschien 1994. Auf Platz 1 in den USA kam er erst 25 Jahre später.",
        quelle: "Grazia; Wikipedia" },
      { text: "Wie viele Pflegegrade gibt es in Deutschland?", antwort: "Fünf (Pflegegrad 1 bis 5)",
        kat: "Pflege und Praktikum", team: true,
        info: "Seit dem 1. Januar 2017 gibt es fünf Pflegegrade. Sie haben die drei alten Pflegestufen ersetzt.",
        quelle: "Bundesministerium für Gesundheit" },
      { text: "In welchem Land feiern viele Menschen Weihnachten im Hochsommer, oft mit Grillen am Strand? Tipp: Dort leben Kängurus.",
        antwort: "Australien", kat: "Weihnachten weltweit", team: false,
        info: "Auf der Südhalbkugel ist im Dezember Sommer, oft mit über 30 Grad. Viele feiern mit Barbecue am Strand oder im Garten.",
        quelle: "t-online; SBS" },
      { text: "Ab welchem Alter dürfen Sie bei der Landtagswahl 2027 in NRW wählen?", antwort: "Ab 16 Jahren",
        kat: "Politik in NRW", team: true,
        info: "Neu: Der Landtag hat das Wahlalter im Dezember 2025 von 18 auf 16 gesenkt. Am 25. April 2027 dürfen zum ersten Mal auch 16- und 17-Jährige den Landtag wählen.",
        quelle: "Landtag NRW; Landesregierung NRW (Wahltermin)" },
      { text: "Wie lange sollten Sie Ihre Hände beim Waschen mit Seife einreiben?", antwort: "20 bis 30 Sekunden",
        kat: "Pflege und Praktikum", team: false,
        info: "So empfiehlt es infektionsschutz.de: 20 bis 30 Sekunden einseifen, auch zwischen den Fingern, dann gründlich abspülen.",
        quelle: "infektionsschutz.de" },
      { text: "Wie heißt der Nikolaus in den Niederlanden, der schon am 5. Dezember die Geschenke bringt?", antwort: "Sinterklaas",
        kat: "Weihnachten weltweit", team: true,
        info: "Am 5. Dezember ist in den Niederlanden „Pakjesavond“, der Päckchenabend. Dann packen viele Familien ihre Geschenke aus.",
        quelle: "newstime; DutchNews" },
      { text: "Welcher Tag ist 2026 der kürzeste Tag des Jahres?", antwort: "Der 21. Dezember (Wintersonnenwende)",
        kat: "Allgemeinwissen", team: false,
        info: "2026 fällt die Wintersonnenwende auf Montag, den 21. Dezember, um 21:50 Uhr. Danach werden die Tage wieder länger.",
        quelle: "sterngucker.de; Stuttgarter Zeitung" },
      { text: "Wie heißt der Ministerpräsident von Nordrhein-Westfalen?", antwort: "Hendrik Wüst (CDU)",
        kat: "Politik in NRW", team: true,
        info: "Hendrik Wüst ist seit Oktober 2021 Ministerpräsident. Gewählt wird er nicht direkt vom Volk, sondern vom Landtag.",
        quelle: "Landesregierung NRW; Justizportal NRW (Landesverfassung)" },
    ],
  },
  /* Spielepool, Dezember 2026: drei Runden zum Dazuwählen. Fotos mit gesichertem Datum (Bundesarchiv und
     Wikimedia Commons, freie Lizenzen), Zahlen aus amtlichen Quellen, geprüft am 18.12.2026. */
  {
    id: "jahr-p", titel: "Wann war das?", zeichen: "📷", art: "jahr", dauer: 25,
    regel: "Schauen Sie sich das Foto am Beamer genau an. Stellen Sie am Handy das Jahr ein, in dem es aufgenommen wurde. Je näher dran, desto mehr Punkte.",
    fragen: [
      { text: "In welchem Jahr wurde dieses Foto aufgenommen?", jahr: 1958, format: [800, 544], ausschnitt: 0.05,
        foto: "9/9f/Bundesarchiv_Bild_194-2600-18%2C_D%C3%BCsseldorf%2C_Weihnachtsfeier_im_Altenheim.jpg",
        info: "Weihnachtsfeier im Elisabethheim, einem Altenheim in Düsseldorf, im Dezember 1958. Woran man es erkennt: Schwarz-Weiß-Foto, Kleidung, Frisuren und Möbel der 1950er Jahre.",
        quelle: "Foto: Bundesarchiv, Bild 194-2600-18 / Hans Lachmann, CC BY-SA 3.0 DE, Wikimedia Commons" },
      { text: "In welchem Jahr wurde dieses Foto aufgenommen?", jahr: 1989, format: [1119, 1663],
        foto: "2/25/BerlinWall-BrandenburgGate.jpg",
        info: "Menschen auf der Berliner Mauer am Brandenburger Tor, kurz nachdem die Grenze am 9. November 1989 geöffnet wurde. Am 3. Oktober 1990 war Deutschland wiedervereinigt.",
        quelle: "Foto: Sue Ream, CC BY 3.0, Wikimedia Commons" },
      { text: "In welchem Jahr wurde dieses Foto aufgenommen?", jahr: 1919, format: [800, 575], ausschnitt: 0.05,
        foto: "5/52/Bundesarchiv_Bild_146-1993-088-09-A%2C_M%C3%BCnchen%2C_Schwestern_vor_Wahllokal.jpg",
        info: "Ordensschwestern vor einem Wahllokal in München am 19. Januar 1919. An diesem Tag wurde die Nationalversammlung gewählt, und Frauen durften in Deutschland zum ersten Mal wählen und gewählt werden.",
        quelle: "Foto: Bundesarchiv, Bild 146-1993-088-09-A, CC BY-SA 3.0 DE, Wikimedia Commons. Frauenwahlrecht: Bundeszentrale für politische Bildung" },
      { text: "In welchem Jahr wurde dieses Foto aufgenommen?", jahr: 1972, format: [784, 477],
        foto: "5/52/Bundesarchiv_Bild_183-L0714-0019%2C_Berlin%2C_Charit%C3%A9%2C_Pflege.jpg",
        info: "Krankenpflege an der Charité in Ost-Berlin im Juli 1972. Medizinstudierende der Humboldt-Universität halfen in ihren Semesterferien drei Wochen lang in der Pflege.",
        quelle: "Foto: Bundesarchiv, Bild 183-L0714-0019, CC BY-SA 3.0 DE, Wikimedia Commons" },
      { text: "In welchem Jahr wurde dieses Foto aufgenommen?", jahr: 2020, format: [5472, 3648],
        foto: "b/ba/360_Kreise_als_Abstandsmarkierungen_in_der_Corona-Krise%2C_D%C3%BCsseldorf_Rheinufer%2C_11._Juni_2020_%281%29.JPG/1920px-360_Kreise_als_Abstandsmarkierungen_in_der_Corona-Krise%2C_D%C3%BCsseldorf_Rheinufer%2C_11._Juni_2020_%281%29.JPG",
        info: "Abstandskreise am Rheinufer in Düsseldorf im Juni 2020, während der Corona-Pandemie. Die Stadt hatte 360 Kreise mit je drei Metern Durchmesser markiert, damit die Menschen Abstand halten.",
        quelle: "Foto: Kürschner, CC0, Wikimedia Commons" },
    ],
  },
  {
    id: "kurve-p", titel: "Wie geht die Kurve weiter?", zeichen: "📈", art: "kurve", dauer: 45,
    regel: "Der Anfang der Kurve ist schon da. Zeichnen Sie am Handy mit dem Finger weiter, wie es Ihrer Meinung nach weitergeht. Je näher an der echten Kurve, desto mehr Punkte.",
    fragen: [
      { text: "Wie hat sich der gesetzliche Mindestlohn entwickelt?",
        kurve: { x: [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026],
          y: [8.5, 8.5, 8.84, 8.84, 9.19, 9.35, 9.5, 9.82, 12, 12.41, 12.82, 13.9], bekannt: 7, min: 6, max: 16, einheit: "€", stellen: 2, schritt: 2,
          hinweis: "Euro pro Stunde, Stand jeweils 1. Januar" },
        info: "Im Oktober 2022 stieg der Mindestlohn auf einen Schlag auf 12 Euro. Das hat der Bundestag per Gesetz beschlossen, sonst entscheidet die Mindestlohnkommission. Seit Januar 2026 sind es 13,90 Euro, ab Januar 2027 werden es 14,60 Euro.",
        quelle: "Mindestlohnkommission; Institut für Arbeitsmarkt- und Berufsforschung (IAB), Stellungnahme 1/2025" },
      { text: "Wie hat sich die Wahlbeteiligung bei den Landtagswahlen in NRW entwickelt?",
        kurve: { x: [1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2012, 2017, 2022],
          y: [86.1, 80, 75.2, 71.8, 64, 56.7, 63, 59.3, 59.6, 65.2, 55.5], bekannt: 5, min: 40, max: 90, einheit: "%", stellen: 1, schritt: 10,
          hinweis: "So viel Prozent der Wahlberechtigten haben gewählt" },
        info: "2022 gingen nur 55,5 Prozent wählen, so wenige wie noch nie bei einer Landtagswahl in NRW. Die nächste Landtagswahl ist am 25. April 2027, zum ersten Mal ab 16 Jahren.",
        quelle: "Landeswahlleiterin NRW und IT.NRW, amtliche Ergebnisse; Konrad-Adenauer-Stiftung, Wahldaten NRW" },
      { text: "Wie viele Babys kamen in Deutschland pro Jahr zur Welt?",
        kurve: { x: [2000, 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025],
          y: [767, 734, 719, 707, 706, 686, 673, 685, 683, 665, 678, 663, 674, 682, 715, 738, 792, 785, 788, 778, 773, 795, 739, 693, 677, 654],
          bekannt: 12, min: 550, max: 850, einheit: "Tsd.", stellen: 0, schritt: 50, hinweis: "Geburten pro Jahr in Tausend" },
        info: "Ab 2012 stieg die Zahl der Geburten wieder, 2021 auf rund 795.000. Seitdem sinkt sie: 2025 kamen rund 654.000 Kinder zur Welt, so wenige wie seit 1946 nicht mehr.",
        quelle: "Statistisches Bundesamt (Destatis), Lebendgeborene 2000 bis 2025" },
    ],
  },
  /* Team-Tresor: eigene Zahlenschloss-Rätsel, jedes Mal genau eine Lösung, und jeder Hinweis wird gebraucht
     (per Programm geprüft). Jedes Handy im Team zeigt einen anderen Hinweis. */
  {
    id: "tresor-p", titel: "Team-Tresor", zeichen: "🔐", art: "tresor", dauer: 210,
    regel: "Jedes Handy in Ihrem Team zeigt einen anderen Hinweis. Nur wenn Sie alle Hinweise zusammenlegen, finden Sie den dreistelligen Code. Wer ihn hat, tippt ihn ein. Das schnellste Team bekommt die meisten Punkte.",
    fragen: [
      { text: "Knacken Sie den Weihnachtstresor!",
        tresor: { code: "083",
          hinweise: [
            { zahl: "943", stelle: 1, sonst: 0 },
            { zahl: "810", stelle: 0, sonst: 2 },
            { zahl: "427", stelle: 0, sonst: 0 },
            { zahl: "701", stelle: 0, sonst: 1 },
            { zahl: "260", stelle: 0, sonst: 1 },
          ],
          weg: [
            "427: Keine Ziffer stimmt. Also fallen 4, 2 und 7 weg.",
            "943: Vorne steht die 9 oder hinten die 3, denn die 4 ist raus.",
            "Ohne die 0 müssten die 1 (701), die 6 (260) und die 8 (810) dabei sein. Dann wäre kein Platz mehr für die 9 oder die 3. Also ist die 0 dabei.",
            "Die 0 steht nicht in der Mitte (701) und nicht hinten (260), also vorne. Dann steht hinten die 3: 0 _ 3.",
            "810: Neben der 0 stimmt noch die 8 oder die 1. Bei 701 stimmt aber nur eine Ziffer, und das ist die 0. Also kommt die 8 in die Mitte: 083.",
          ] },
        info: "Jeder einzelne Hinweis war nötig. Ohne auch nur einen davon passen mehrere Codes." },
      { text: "Knacken Sie den zweiten Tresor!",
        tresor: { code: "461",
          hinweise: [
            { zahl: "403", stelle: 1, sonst: 0 },
            { zahl: "158", stelle: 0, sonst: 1 },
            { zahl: "618", stelle: 0, sonst: 2 },
            { zahl: "048", stelle: 0, sonst: 1 },
            { zahl: "593", stelle: 0, sonst: 0 },
          ],
          weg: [
            "593: Keine Ziffer stimmt. Also fallen 5, 9 und 3 weg.",
            "403: Die 3 ist raus. Also steht vorne die 4 oder in der Mitte die 0.",
            "Wäre die 8 dabei, wäre sie bei 048 die eine richtige Ziffer. Dann fielen 0 und 4 weg, und 403 ginge nicht mehr auf. Also ist die 8 nicht dabei.",
            "158: Übrig bleibt die 1, sie steht nicht vorne. 618: Ohne die 8 stimmen 6 und 1. Die 6 steht nicht vorne, die 1 nicht in der Mitte.",
            "Also steht die 1 hinten und die 6 in der Mitte. Vorne bleibt die 4 (403): 461.",
          ] },
        info: "Jeder einzelne Hinweis war nötig. Ohne auch nur einen davon passen mehrere Codes." },
    ],
  },
  /* Bild-Detektiv mit echten Fotos von Wikimedia Commons (Lizenzen geprüft am 19.12.2026). Ziel und Ausschnitt in
     Einheiten: Breite 1000, Höhe nach Seitenverhältnis des Ausschnitts. */
  {
    id: "detektiv-p", titel: "Bild-Detektiv", zeichen: "🔍", art: "detektiv", dauer: 30,
    regel: "Auf jedem Foto gibt es etwas zu finden: eine Gefahr oder ein wichtiges Detail. Tippen Sie am Handy genau auf die Stelle. Je näher dran, desto mehr Punkte.",
    fragen: [
      { text: "Spaziergang mit Rollator: Wo droht hier am ehesten ein Sturz?", format: [3958, 2968], zuschnitt: [0.24, 0.12, 1, 0.83],
        foto: "9/96/Stolperfalle_B%C3%BCrgersteig_in_Kiel.jpg/1920px-Stolperfalle_B%C3%BCrgersteig_in_Kiel.jpg",
        ziel: { x: 579, y: 417.5, b: 362, h: 153 },
        info: "Am Schachtdeckel: Er liegt schief und nicht bündig mit den Platten, ringsum klaffen Lücken. Wer mit Rollator oder unsicher geht, bleibt an solchen Kanten leicht hängen. Schäden am Gehweg kann man der Stadt melden.",
        quelle: "Foto: Michael Brandtner, CC BY 4.0, Wikimedia Commons (Gehweg in Kiel, 2025)" },
      { text: "Was wäre hier bei einem Brand gefährlich?", format: [4000, 2256],
        foto: "8/82/Blocked_exit_in_Songjiang%2C_Shanghai_16_Feb_2026.jpg/1920px-Blocked_exit_in_Songjiang%2C_Shanghai_16_Feb_2026.jpg",
        ziel: { x: 424, y: 290, b: 472, h: 540 },
        info: "Der Notausgang ist zugestellt: Vor der Tür stehen Paletten mit Ware und ein Einkaufswagen. Im Brandfall kommt hier niemand schnell raus. In Deutschland muss der Arbeitgeber dafür sorgen, dass Fluchtwege und Notausgänge ständig frei sind.",
        quelle: "Foto: Xzkdeng, CC0, Wikimedia Commons (Supermarkt in Shanghai, 2026); § 4 Abs. 4 Arbeitsstättenverordnung" },
      { text: "Es brennt! Wo lösen Sie hier den Alarm aus?", format: [2736, 3648], zuschnitt: [0.06, 0, 1, 0.62],
        foto: "a/aa/Feuermelder%2C_Defibrillator_und_Fluchtplan_im_Brauhaus_Distelhausen.jpg/1920px-Feuermelder%2C_Defibrillator_und_Fluchtplan_im_Brauhaus_Distelhausen.jpg",
        ziel: { x: 588.3, y: 480.3, b: 112.8, h: 113.8 },
        info: "Am roten Kasten neben dem Defibrillator: Das ist ein Handfeuermelder, auch Druckknopfmelder genannt. Scheibe einschlagen oder eindrücken, je nach Melder dann noch den Knopf drücken. Das rote Schild an der Tür ist nur das Hinweiszeichen „Brandmelder“.",
        quelle: "Foto: Triplec85, CC BY-SA 4.0, Wikimedia Commons; ZVEI-Merkblatt Handsteuereinrichtungen (2024); ASR A1.3, Zeichen F005" },
      { text: "Woran erkennen Sie am sichersten, dass diese SMS Betrug ist?", format: [4320, 9360], zuschnitt: [0.195, 0.655, 1, 0.785], grenze: 80,
        foto: "a/ad/Betrugs-SMS_%28Deutschland_2023%29.jpg/1920px-Betrugs-SMS_%28Deutschland_2023%29.jpg",
        ziel: { x: 277.5, y: 292, b: 545, h: 60 },
        info: "Am Link: „sparkasse-spushtan.net“ ist keine Adresse der Sparkasse, auch wenn „sparkasse“ darin steht. Banken schicken keine Links per SMS, über die man sich einloggen soll. Weitere Warnzeichen: Zeitdruck („läuft ab“) und Fehler wie „lauft“ und „registrierung“.",
        quelle: "Screenshot: gemeinfrei, Wikimedia Commons (Betrugs-SMS, 2023); Berliner Sparkasse: Sicherheit im Internet; PC-Welt: Warnungen vor Phishing-SMS zur pushTAN-Registrierung" },
    ],
  },
  /* Spielepool, zweiter Teil (Dezember 2026). Höher oder tiefer: Zahlen aus amtlichen Quellen, geprüft am 18.12.2026.
     Bluffen: Begriffe und Erklärungen nach Duden, Bundestag und Fachliteratur. */
  {
    id: "bluff-p", titel: "Bluffen", zeichen: "🃏", art: "bluff", dauer: 75,
    regel: "Am Beamer steht ein seltener Begriff. Ihr Team erfindet eine Erklärung, die echt klingt, und schreibt sie am Handy auf. Dann stehen alle Erklärungen und die echte am Beamer: Wählen Sie die echte. Punkte gibt es für die richtige Wahl und für jedes Handy, das auf Ihre Erklärung reinfällt.",
    fragen: [
      { text: "Was ist ein Hammelsprung?", begriff: "Hammelsprung",
        erklaerung: "Eine Abstimmung im Parlament: Alle gehen raus und kommen durch die Tür für Ja, Nein oder Enthaltung zurück.",
        info: "So wird im Bundestag gezählt, wenn das Ergebnis nicht klar ist. An jeder Tür zählen zwei Schriftführer*innen. Im alten Reichstag hing über der Ja-Tür ein Bild des Riesen Polyphem, der seine Hammel zählt.",
        quelle: "Deutscher Bundestag, Glossar; Datenhandbuch zur Geschichte des Deutschen Bundestages, Kapitel 7.12" },
      { text: "Was ist Snoezelen?", begriff: "Snoezelen",
        erklaerung: "Entspannen in einem Raum mit sanftem Licht, leiser Musik und Düften, zum Beispiel für Menschen mit Demenz.",
        info: "Das Wort kommt aus dem Niederländischen: snuffelen heißt schnüffeln, doezelen heißt dösen. Entwickelt wurde Snoezelen in den Niederlanden für Menschen mit schweren Mehrfachbehinderungen. Heute gibt es Snoezel-Räume auch in vielen Pflegeeinrichtungen.",
        quelle: "Reuschenbach und Mallau, Pflegezeitschrift 5/2005; CURAVIVA und INSOS Schweiz, 2018" },
      { text: "Was sind die Raunächte?", begriff: "Raunächte",
        erklaerung: "Die zwölf Nächte zwischen Weihnachten und dem Dreikönigstag, um die sich viele alte Bräuche ranken.",
        info: "„Rau“ meint wohl „haarig“: Man stellte sich Dämonen mit Fell vor, die in diesen Nächten umgehen. Andere leiten das Wort vom Räuchern ab.",
        quelle: "Duden; evangelisch.de" },
    ],
  },
  {
    id: "hoeher-p", titel: "Höher oder tiefer?", zeichen: "↕️", art: "hoeher", dauer: 60,
    regel: "Oben steht eine Zahl, unten nicht. Tippen Sie: mehr oder weniger? Richtig: Es geht weiter. Falsch: Ihre Serie ist vorbei. Jedes Handy spielt für sich, 8 richtige am Stück bringen volle 10 Punkte.",
    fragen: [
      { text: "Welcher Beruf verdient mehr?",
        kette: { verb: "verdient", nach: "brutto im Monat", vergleich: "als {name}", einheit: "€", glieder: [
          { name: "Friseur*in", wert: 2236, e: "💇" },
          { name: "Kaufmann*frau im Einzelhandel", wert: 2976, e: "🛒" },
          { name: "Koch*Köchin", wert: 3018, e: "🧑‍🍳" },
          { name: "Medizinische*r Fachangestellte*r", wert: 3329, e: "🩺" },
          { name: "Altenpflegehelfer*in", wert: 3335, e: "👵" },
          { name: "Sozialassistent*in", wert: 3469, e: "🤝" },
          { name: "Kfz-Mechatroniker*in", wert: 3755, e: "🔧" },
          { name: "Elektroniker*in", wert: 3935, e: "⚡" },
          { name: "Erzieher*in", wert: 4314, e: "🧸" },
          { name: "Pflegefachkraft in der Altenpflege", wert: 4438, e: "💉" },
          { name: "Notfallsanitäter*in", wert: 4447, e: "🚑" },
          { name: "Heilerziehungs\u00adpfleger*in", wert: 4525, e: "🫶" }, // weiche Trennstelle für schmale Bildschirme
          { name: "Fachinformatiker*in", wert: 4612, e: "💻" },
          { name: "Bankkaufmann*frau", wert: 5980, e: "🏦" },
        ] },
        info: "Gezählt ist der Median in Vollzeit: Die Hälfte verdient mehr, die Hälfte weniger. Sozialassistent*innen zählt der Entgeltatlas zur Berufsgruppe Haus- und Familienpflege. Wer danach Erzieher*in oder Heilerziehungspfleger*in wird, verdient deutlich mehr.",
        quelle: "Bundesagentur für Arbeit, Entgeltatlas (Stichtag 31.12.2025), Median brutto im Monat, Vollzeit, Deutschland" },
      { text: "Welcher Ort hat mehr Einwohner*innen?",
        kette: { verb: "hat", nach: "Einwohner*innen", vergleich: "Einwohner*innen als {name}", einheit: "", glieder: [
          { name: "Ibbenbüren", wert: 51803, e: "⛏️" },
          { name: "Lengerich", wert: 22557, e: "🚉" },
          { name: "Hörstel", wert: 20166, e: "🚢" },
          { name: "Lotte", wert: 13770, e: "⚽" },
          { name: "Mettingen", wert: 11654, e: "🧵" },
          { name: "Recke", wert: 11341, e: "⛵" },
          { name: "Westerkappeln", wert: 10876, e: "🌾" },
          { name: "Tecklenburg", wert: 9098, e: "🏰" },
          { name: "Lienen", wert: 8512, e: "⛰️" },
          { name: "Hopsten", wert: 7717, e: "🌲" },
          { name: "Ladbergen", wert: 6906, e: "🌳" },
        ] },
        info: "Ibbenbüren ist die größte Stadt im Tecklenburger Land, Ladbergen die kleinste Gemeinde. Zusammen leben in den elf Städten und Gemeinden gut 174.000 Menschen.",
        quelle: "IT.NRW, Bevölkerung am 31.12.2024 (Basis Zensus 2022)" },
      { text: "Was hat mehr Kalorien?",
        kette: { verb: "pro 100 Gramm", nach: "Kilokalorien", vergleich: "Kalorien als {name}", einheit: "", glieder: [
          { name: "Mandarine", wert: 53, e: "🍊" },
          { name: "Rotkohl mit Apfel", wert: 62, e: "🥬" },
          { name: "Glühwein", wert: 96, e: "🍷" },
          { name: "Kartoffelklöße", wert: 98, e: "🥔" },
          { name: "Kartoffelsalat mit Mayonnaise", wert: 154, e: "🥗" },
          { name: "Eierpunsch", wert: 170, e: "🥚" },
          { name: "Gänsebraten", wert: 257, e: "🍗" },
          { name: "Dominosteine", wert: 361, e: "🍬" },
          { name: "Christstollen", wert: 388, e: "🍞" },
          { name: "Lebkuchen", wert: 409, e: "❤️" },
          { name: "Zimtsterne", wert: 473, e: "⭐" },
          { name: "Spekulatius", wert: 486, e: "🍪" },
          { name: "Vanillekipferl", wert: 543, e: "🌙" },
          { name: "Vollmilchschokolade", wert: 555, e: "🍫" },
          { name: "Walnüsse", wert: 721, e: "🌰" },
        ] },
        info: "Walnüsse haben die meisten Kalorien, Mandarinen die wenigsten. Plätzchen liegen fast alle zwischen 400 und 550 Kilokalorien pro 100 Gramm.",
        quelle: "Max Rubner-Institut, Bundeslebensmittelschlüssel (BLS) 4.0" },
    ],
  },
  {
    id: "meinung-p", titel: "Was denkt die Klasse?", zeichen: "🗳️", art: "meinung", dauer: 30,
    regel: "Erst sagen Sie Ihre Meinung: Ja oder Nein. Das sieht niemand, am Beamer steht nur das Ergebnis. Dann schätzen Sie, wie viel Prozent der Klasse Ja sagen. Punkte gibt es nur für die Schätzung.",
    fragen: [
      { text: "An Heiligabend gehört Kartoffelsalat mit Würstchen auf den Tisch." },
      { text: "Ich kann mir vorstellen, nach der Ausbildung in der Pflege zu arbeiten." },
      { text: "Mit 16 sollte man bei Landtagswahlen wählen dürfen.",
        info: "In NRW ist das schon beschlossen: Der Landtag hat im Dezember 2025 die Landesverfassung geändert. Bei der Landtagswahl 2027 dürfen 16- und 17-Jährige zum ersten Mal wählen.",
        quelle: "evangelisch.de (epd), 17.12.2025; Landtag NRW" },
      { text: "Ein soziales Pflichtjahr für alle nach der Schule wäre eine gute Idee." },
    ],
  },
];

/* Elektroniker*innen (ELT-O, Elektroniker für Energie- und Gebäudetechnik, Oberstufe), Dezember 2026. Die
   Weihnachtsrunden und der Spielepool kommen aus den anderen Sets; neu sind Strom im Advent statt Werkstatt und
   Pflege, echte Fotos im Zoom-Rätsel, Elektro-Fragen im Zeitstrahl, in der Buzzer-Runde, beim Bluffen und beim
   Schätzen. Neue Fakten geprüft am 19.12.2026, Quellen stehen bei der Frage. */
const pflegeFrage = (id: string, i: number): Frage => {
  const f = RUNDEN_PFLEGE.find((r) => r.id === id)?.fragen[i];
  if (!f) throw new Error(`Quiz: Frage ${i} der Runde ${id} fehlt.`);
  return f;
};
const RUNDEN_ELT: Runde[] = [
  {
    id: "stimmt-e", titel: "Stimmt das?", zeichen: "👍", art: "wahr", dauer: 15,
    regel: "Tippen Sie: Stimmt oder stimmt nicht. Vorsicht, hier stecken Fallen drin.",
    fragen: [
      kfzFrage("stimmt", 0),
      kfzFrage("stimmt", 1),
      { text: "Ein Blitz ist heißer als die Oberfläche der Sonne.", optionen: STIMMT, richtig: 0,
        info: "Stimmt. Ein Blitz erhitzt die Luft auf bis zu 30.000 Grad. Die Oberfläche der Sonne hat nur etwa 5.500 bis 6.000 Grad.",
        quelle: "Deutscher Wetterdienst, Thema des Tages" },
      kfzFrage("stimmt", 3),
      kfzFrage("stimmt", 4),
      kfzFrage("stimmt", 5),
    ],
  },
  {
    id: "blitz-e", titel: "Schneller als der FI?", zeichen: "⚡", art: "reaktion", dauer: 35,
    regel: "Ihr Handy wird rot. Sobald es grün wird: sofort tippen! Zu früh getippt heißt Fehlstart. Drei Versuche, der beste zählt.",
    fragen: [
      { text: "Wie schnell reagieren Sie?",
        info: "Ein FI-Schutzschalter schaltet bei einem Fehlerstrom meist schon nach 20 bis 40 Millisekunden ab. So schnell reagiert kein Mensch. Vergleichen Sie mit Ihrer besten Zeit!",
        quelle: "Baunetz Wissen: Fehlerstrom-Schutzeinrichtungen" },
    ],
  },
  /* Fotos von Wikimedia Commons, Bildnachweis bei der Auflösung. x und y: Startpunkt des Zooms im Foto */
  {
    id: "zoom-e", titel: "Was ist das?", zeichen: "🔍", art: "zoom", dauer: 20,
    regel: "Das Foto zoomt langsam heraus, am Beamer und am Handy. Wer früh tippt, ist mutig.",
    fragen: [
      { text: "Was ist das?",
        bild: { foto: "a/af/20070818-0001-strolling_reindeer.jpg/1920px-20070818-0001-strolling_reindeer.jpg", format: [2482, 1650], x: 73, y: 38, zoom: 6 },
        optionen: ["Reh", "Rentier", "Elch", "Ziege"], richtig: 1,
        info: "Ein Rentier in Lappland im Norden von Schweden.",
        quelle: "Foto: Alexandre Buisse (Nattfodd), CC BY-SA 3.0, Wikimedia Commons" },
      { text: "Was ist das?",
        bild: { foto: "6/61/Wago_221-413_splicing_connector_with_stranded_wire.jpg/1920px-Wago_221-413_splicing_connector_with_stranded_wire.jpg", format: [5263, 3509], x: 47, y: 64, zoom: 6 },
        optionen: ["Lüsterklemme", "Steckklemme", "Hebelklemme", "Aderendhülse"], richtig: 2,
        info: "Eine Hebelklemme von Wago (Serie 221): Hebel hoch, Leiter rein, Hebel runter. Daneben liegt eine abisolierte Ader.",
        quelle: "Foto: Lucasbosch, CC BY-SA 4.0, Wikimedia Commons" },
      { text: "Was ist das?",
        bild: { foto: "b/b2/Weihnachtsbaumkugeln_--_2021_--_9190.jpg/1920px-Weihnachtsbaumkugeln_--_2021_--_9190.jpg", format: [6637, 4148], x: 50, y: 58, zoom: 6 },
        optionen: ["Christbaumkugeln", "Glühbirnen", "Orangen", "Türknäufe"], richtig: 0,
        info: "Zwei Christbaumkugeln, dahinter leuchtet eine Lichterkette.",
        quelle: "Foto: Dietmar Rabich, CC BY-SA 4.0, Wikimedia Commons" },
      { text: "Was ist das?",
        bild: { foto: "a/af/Moeller_Xpole_PXF-40-4-003-A-2288.jpg/1920px-Moeller_Xpole_PXF-40-4-003-A-2288.jpg", format: [3092, 3092], x: 25, y: 77, zoom: 6 },
        optionen: ["Leitungsschutzschalter", "Motorschutzschalter", "Zeitschaltuhr", "FI-Schutzschalter"], richtig: 3,
        info: "Ein vierpoliger FI-Schutzschalter: 40 A Bemessungsstrom und 30 mA Bemessungsfehlerstrom (I∆n = 0,03 A). Mit der Taste T prüft man, ob er auslöst.",
        quelle: "Foto: Raimond Spekking, CC BY-SA 4.0, Wikimedia Commons" },
    ],
  },
  {
    id: "zuerst-e", titel: "Was kommt zuerst?", zeichen: "📅", art: "reihenfolge", dauer: 45,
    regel: "Tippen Sie die Karten am Handy der Reihe nach an: das Früheste zuerst.",
    fragen: [
      kfzFrage("zuerst", 0),
      { text: "Was gab es zuerst?", schritte: [
          { text: "„Stille Nacht“ wird zum ersten Mal gesungen.", datum: "1818" },
          { text: "Werner von Siemens entdeckt das dynamoelektrische Prinzip.", datum: "1866" },
          { text: "Der erste Weihnachtsbaum mit elektrischem Licht leuchtet.", datum: "1882" },
          { text: "Der Schutzkontakt-Stecker (Schuko) wird erfunden.", datum: "1926" },
          { text: "Die erste Mondlandung", datum: "1969" },
          { text: "Die erste SMS der Welt: „Merry Christmas“", datum: "1992" },
        ],
        info: "Den ersten elektrisch beleuchteten Weihnachtsbaum hatte 1882 Edward H. Johnson in New York, ein Geschäftspartner von Thomas Edison: 80 Glühlampen in Weiß, Rot und Blau, und der Baum drehte sich sogar.",
        quelle: "Salzburger Nachrichten; Siemens Historical Institute; Guinness World Records; Deutsches Patent- und Markenamt; Vodafone" },
    ],
  },
  {
    id: "elektro", titel: "Strom im Advent", zeichen: "🔌", art: "wahl", dauer: 25,
    regel: "Jetzt sind Sie die Profis. Aber Vorsicht: Die falschen Antworten klingen richtig.",
    fragen: [
      { text: "Steckdosen bis 32 A, die Laien benutzen, brauchen einen FI-Schutzschalter. Wie groß darf sein Bemessungsfehlerstrom höchstens sein?",
        optionen: ["10 mA", "30 mA", "100 mA", "300 mA"], richtig: 1,
        info: "Höchstens 30 mA, das ist der zusätzliche Schutz. Seit der Ausgabe 2018 gilt er für Steckdosen bis 32 A statt bis 20 A, in Wohnungen auch für alle Beleuchtungsstromkreise.",
        quelle: "DIN VDE 0100-410 (VDE 0100-410):2018-10, Abschnitte 411.3.3 und 411.3.4; DKE, Erläuterungen" },
      { text: "Die Lichterkette soll draußen ans Carport. Welche Schutzart braucht sie mindestens?",
        optionen: ["IP20", "IP44", "IP65", "IP68"], richtig: 1,
        info: "IP44: geschützt gegen Fremdkörper ab 1 Millimeter und gegen Spritzwasser. Lichterketten mit dem Haus-Symbol dürfen nur drinnen hängen.",
        quelle: "VDE: Weihnachtsbeleuchtung (Verbraucherschutz); DIN EN 60529" },
      { text: "Eine LED-Lichterkette hat 5 Watt. Sie leuchtet im Advent 30 Tage lang 6 Stunden am Tag. Was kostet der Strom bei 37 Cent pro Kilowattstunde?",
        optionen: ["Etwa 3 Cent", "Etwa 33 Cent", "Etwa 3,30 Euro", "Etwa 33 Euro"], richtig: 1,
        info: "5 W mal 180 Stunden sind 900 Wh, also 0,9 kWh. 0,9 mal 37 Cent sind gut 33 Cent. 37 Cent pro Kilowattstunde zahlen Haushalte 2026 im Schnitt.",
        quelle: "BDEW-Strompreisanalyse 2026" },
      { text: "Ein Kunde möchte seine neue Wallbox selbst anschließen. Wer darf das laut Gesetz?",
        optionen: ["Jeder, der vorher die Sicherung ausschaltet", "Jede Elektrofachkraft, auch privat", "Ein Betrieb im Installateurverzeichnis des Netzbetreibers", "Nur der Hersteller der Wallbox"],
        richtig: 2,
        info: "Arbeiten an der Elektroanlage dürfen außer dem Netzbetreiber nur Betriebe machen, die in einem Installateurverzeichnis eingetragen sind. Jede Wallbox muss außerdem vor der Inbetriebnahme beim Netzbetreiber angemeldet werden.",
        quelle: "Niederspannungsanschlussverordnung (NAV), § 13 Abs. 2 und § 19 Abs. 2; Bundesnetzagentur" },
      { text: "Notdienst an Heiligabend um 16 Uhr: Bis zu wie viel Prozent Zuschlag auf den Stundenlohn bleiben steuerfrei?",
        optionen: ["25 Prozent", "50 Prozent", "125 Prozent", "150 Prozent"], richtig: 3,
        info: "150 Prozent: am 24. Dezember ab 14 Uhr, am 25. und 26. Dezember und am 1. Mai. Bei 20 Euro Stundenlohn sind das bis zu 30 Euro Zuschlag pro Stunde ohne Lohnsteuer.",
        quelle: "EStG, § 3b Abs. 1 Nr. 4" },
    ],
  },
  {
    id: "schaetzen-e", titel: "Finale: Schätzen", zeichen: "🎯", art: "schaetzen", dauer: 30,
    regel: "Tippen Sie eine Zahl ein. Wer am nächsten dran ist, bekommt 15 Punkte.",
    fragen: [
      { text: "Wie viele Betriebe gibt es im Elektrohandwerk in Deutschland?", wert: 49113, einheit: "Betriebe", min: 0, max: 200000,
        info: "49.113 Betriebe im Jahr 2025, ein halbes Prozent mehr als im Jahr davor. Dort arbeiten rund 451.000 Menschen sozialversicherungspflichtig.",
        quelle: "ZVEH, Branchenkennzahlen 2025 (Deutsches Handwerksblatt)" },
      kfzFrage("schaetzen", 1),
      kfzFrage("schaetzen", 2),
    ],
  },
  /* Buzzer-Runde wie bei der Sozialassistenz, die Pflege-Fragen sind durch Fragen zu Strom und Beruf ersetzt */
  {
    id: "buzzer-e", titel: "Buzzer-Runde", zeichen: "🛎️", art: "buzzer", dauer: 15,
    regel: "Jedes Team sitzt in einer Reihe. Buzzern darf nur, wer ganz vorne sitzt. Nach jeder Frage: Wer vorne saß, geht nach hinten.",
    fragen: [
      { text: "Wie viel Volt liegen an einer normalen Steckdose in Deutschland an?", antwort: "230 Volt",
        kat: "Strom und Beruf", team: false,
        info: "230 Volt bei 50 Hertz. Früher waren es 220 Volt. Heute darf die Spannung um bis zu 10 Prozent nach oben oder unten abweichen.",
        quelle: "NAV, § 7; DIN EN 60038 (VDE 0175-1)" },
      pflegeFrage("buzzer-p", 1),
      pflegeFrage("buzzer-p", 2),
      pflegeFrage("buzzer-p", 3),
      pflegeFrage("buzzer-p", 4),
      { text: "Wofür steht die Abkürzung VDE?", antwort: "Verband der Elektrotechnik Elektronik Informationstechnik (früher: Verband Deutscher Elektrotechniker)",
        kat: "Strom und Beruf", team: true,
        info: "Gegründet wurde der VDE 1893 als Verband Deutscher Elektrotechniker. Seit 1998 heißt er Verband der Elektrotechnik Elektronik Informationstechnik.",
        quelle: "VDE: Geschichte" },
      pflegeFrage("buzzer-p", 6),
      pflegeFrage("buzzer-p", 7),
      { text: "Welche Farbe hat der Schutzleiter?", antwort: "Grün-gelb",
        kat: "Strom und Beruf", team: false,
        info: "Grün-gelb ist für den Schutzleiter reserviert. Bis 1965 war der Schutzleiter in Deutschland noch rot.",
        quelle: "DIN EN 60445 (VDE 0197); Bosch: Stromkabel-Farben" },
      pflegeFrage("buzzer-p", 9),
      pflegeFrage("buzzer-p", 10),
      pflegeFrage("buzzer-p", 11),
    ],
  },
  {
    id: "jahr-e", titel: "Wann war das?", zeichen: "📷", art: "jahr", dauer: 25,
    regel: "Schauen Sie sich das Foto am Beamer genau an. Stellen Sie am Handy das Jahr ein, in dem es aufgenommen wurde. Je näher dran, desto mehr Punkte.",
    fragen: [
      pflegeFrage("jahr-p", 0),
      pflegeFrage("jahr-p", 1),
      pflegeFrage("jahr-p", 2),
      { text: "In welchem Jahr wurde dieses Foto aufgenommen?", jahr: 1979, format: [800, 591], ausschnitt: 0.112,
        foto: "e/ef/Bundesarchiv_Bild_183-U0130-019%2C_VEB_Robotron_Elektronik_Dresden%2C_Computer_EC_2640.jpg",
        info: "Die Elektromonteurin Regine Hahn verdrahtet im Januar 1979 beim VEB Robotron-Elektronik in Dresden Paneele für die Zentraleinheit eines Rechners. Woran man es erkennt: Schwarz-Weiß-Foto, Frisur und Kleidung der 1970er Jahre, Computer mit Verdrahtung von Hand.",
        quelle: "Foto: Bundesarchiv, Bild 183-U0130-019 / Ulrich Häßler, CC BY-SA 3.0 DE, Wikimedia Commons" },
      pflegeFrage("jahr-p", 4),
    ],
  },
  {
    id: "bluff-e", titel: "Bluffen", zeichen: "🃏", art: "bluff", dauer: 75,
    regel: "Am Beamer steht ein seltener Begriff. Ihr Team erfindet eine Erklärung, die echt klingt, und schreibt sie am Handy auf. Dann stehen alle Erklärungen und die echte am Beamer: Wählen Sie die echte. Punkte gibt es für die richtige Wahl und für jedes Handy, das auf Ihre Erklärung reinfällt.",
    fragen: [
      pflegeFrage("bluff-p", 0),
      { text: "Was ist ein Elmsfeuer?", begriff: "Elmsfeuer",
        erklaerung: "Ein Leuchten an Masten, Turmspitzen oder Blitzableitern bei Gewitter, ausgelöst durch elektrische Entladungen.",
        info: "Bei Gewitter ist das elektrische Feld so stark, dass es an Spitzen zu kleinen Entladungen kommt, die bläulich leuchten. Der Name kommt vom heiligen Erasmus, italienisch Elmo, dem Schutzpatron der Seeleute.",
        quelle: "Duden; Spektrum der Wissenschaft, Lexikon der Geographie" },
      pflegeFrage("bluff-p", 2),
    ],
  },
  {
    id: "hoeher-e", titel: "Höher oder tiefer?", zeichen: "↕️", art: "hoeher", dauer: 60,
    regel: "Oben steht eine Zahl, unten nicht. Tippen Sie: mehr oder weniger? Richtig: Es geht weiter. Falsch: Ihre Serie ist vorbei. Jedes Handy spielt für sich, 8 richtige am Stück bringen volle 10 Punkte.",
    fragen: [
      { ...pflegeFrage("hoeher-p", 0),
        info: "Gezählt ist der Median in Vollzeit: Die Hälfte verdient mehr, die Hälfte weniger. Elektroniker*innen liegen bei 3.935 Euro brutto im Monat." },
      pflegeFrage("hoeher-p", 1),
      pflegeFrage("hoeher-p", 2),
    ],
  },
  {
    id: "meinung-e", titel: "Was denkt die Klasse?", zeichen: "🗳️", art: "meinung", dauer: 30,
    regel: "Erst sagen Sie Ihre Meinung: Ja oder Nein. Das sieht niemand, am Beamer steht nur das Ergebnis. Dann schätzen Sie, wie viel Prozent der Klasse Ja sagen. Punkte gibt es nur für die Schätzung.",
    fragen: [
      pflegeFrage("meinung-p", 0),
      { text: "Nach der Gesellenprüfung möchte ich meinen Meister machen.",
        info: "Das Elektrotechniker-Handwerk ist zulassungspflichtig. Wer einen eigenen Betrieb gründen will, braucht dafür in der Regel den Meisterbrief.",
        quelle: "Handwerksordnung, Anlage A Nr. 25" },
      pflegeFrage("meinung-p", 2),
      { text: "Nach der Ausbildung möchte ich in meinem Ausbildungsbetrieb bleiben." },
    ],
  },
];

/* Fragensets: Die Lehrkraft wählt beim Anlegen die Klasse. „aus“ sind Runden, die zuerst abgewählt sind
   (mit allen zwölf Runden dauert das Quiz rund 50 Minuten). Die Buzzer-Runde gibt es nur im Teamspiel; bei der
   Sozialassistenz sind dafür einige Runden und der ganze Spielepool zuerst abgewählt, damit alles in 45 Minuten passt.
   Die Elektroniker haben eine Doppelstunde: Vorgewählt sind 14 Runden mit rund 70 Minuten Spielzeit. */
type Fragenset = { id: string; name: string; info: string; runden: string[]; aus?: string[] };
export const SETS: Fragenset[] = [
  { id: "kfz", name: "KFZ", info: "Auto und Werkstatt",
    runden: ["stimmt", "geo", "bremsen", "echt", "lied", "zoom", "gruesse", "zuerst", "pumpen", "werkstatt", "geo2", "rad-k", "schaetzen"],
    aus: ["rad-k"] },
  { id: "pflege", name: "Sozialassistenz", info: "Pflege und Praktikum",
    runden: ["stimmt-p", "geo", "blitz", "echt", "lied", "zoom-p", "buzzer-p", "gruesse", "zuerst-p", "schnee", "pflege", "jahr-p", "kurve-p", "tresor-p",
      "detektiv-p", "bluff-p", "hoeher-p", "meinung-p", "geo2", "rad-p", "schaetzen-p"],
    aus: ["blitz", "echt", "lied", "gruesse", "zuerst-p", "jahr-p", "kurve-p", "tresor-p", "detektiv-p", "bluff-p", "hoeher-p", "meinung-p", "geo2", "rad-p"] },
  { id: "fos", name: "FOS", info: "Gesundheit und Soziales",
    runden: ["stimmt-p", "geo", "kamera-f", "fehler-f", "blitz", "schnee", "rollen-f", "echt", "lied", "zoom-p", "buzzer-f", "gruesse", "datenschutz-f",
      "detektiv-p", "formen-f", "zuerst-p", "praktikum-f", "pflege", "jahr-p", "kurve-p", "tresor-p", "bluff-p", "hoeher-p", "meinung-f", "geo2", "rad-f", "schaetzen-p"],
    // „Welcher Fehler ist das?“ nur für Klassen, die die Beobachtungsfehler schon hatten (die FOS 11C noch nicht, Dez 2026)
    aus: ["stimmt-p", "fehler-f", "blitz", "echt", "lied", "zoom-p", "gruesse", "zuerst-p", "pflege", "jahr-p", "kurve-p", "tresor-p", "bluff-p", "hoeher-p", "meinung-f", "geo2"] },
  { id: "elt", name: "Elektroniker", info: "Strom und Elektrohandwerk",
    runden: ["stimmt-e", "geo", "blitz-e", "echt", "lied", "zoom-e", "buzzer-e", "gruesse", "zuerst-e", "schnee", "elektro", "jahr-e", "kurve-p", "tresor-p",
      "detektiv-p", "bluff-e", "hoeher-e", "meinung-e", "geo2", "schaetzen-e"],
    aus: ["lied", "gruesse", "kurve-p", "tresor-p", "detektiv-p", "geo2"] },
];
/* Fragen aus den Runden der Sozialassistenz wiederverwenden (gleiche Quellen): pflegeFrage() steht bei den Elektronikern */
const KAMERA = { ja: "Kamera", nein: "Kopf" };
const OKAY = { ja: "Okay", nein: "Tabu" };
const ROLLE_ERWARTUNG = ["Muss-Erwartung", "Soll-Erwartung", "Kann-Erwartung", "Keine Erwartung"];
const Q_FINN = "Dahrendorf, Homo Sociologicus (1958); Arbeitsblatt „Was wollen eigentlich alle von Finn?“, M1; Live-Spiel „Alle ziehen an Finn“";
const Q_FEHLER = "Infoblätter zu den Stationen 1 bis 5 (Wahrnehmungsfehler)";
/* FOS Gesundheit und Soziales (Dezember 2026): Wiederholung von Wahrnehmung und Beobachtung („Kamera gegen Kopf“,
   Beobachtungsformen), Rollen nach Dahrendorf, Datenschutz im Praktikum und Praktikum in Kita und Pflege. Die
   Beobachtungsfehler stehen nur in „Welcher Fehler ist das?“ (im Pool, nicht angehakt), sonst nirgends. Die Fälle sind erfunden, Namen wie in den Materialien der Klasse. Gesetze und Zahlen geprüft am
   19.12.2026. */
const RUNDEN_FOS: Runde[] = [
  {
    id: "kamera-f", titel: "Kamera oder Kopf?", zeichen: "🎥", art: "urteil", dauer: 50, urteil: KAMERA,
    regel: "Sätze aus Beobachtungsberichten. Beschreibt der Satz nur, was eine Kamera sehen und hören würde? Oder steckt schon eine Deutung aus dem Kopf drin? Prüfen Sie am Handy jede Karte.",
    fragen: [
      { text: "Kita: Kamera oder Kopf?", karten: [
          { wer: "Kita", text: "Ben malt zehn Minuten lang mit dem roten Stift.", ok: true,
            warum: "Das sieht jede Kamera: wer, was, wie lange." },
          { wer: "Kita", text: "Lea langweilt sich im Morgenkreis.", ok: false,
            warum: "„Langweilt sich“ ist eine Deutung. Die Kamera sieht zum Beispiel: Sie gähnt und schaut zum Fenster." },
          { wer: "Kita", text: "Max wirft im Sandkasten zweimal Sand in Richtung von Tim.", ok: true,
            warum: "Beobachtbar und genau beschrieben." },
          { wer: "Kita", text: "Jana nimmt Tom das Auto weg, weil sie ihn ärgern will.", ok: false,
            warum: "Die Kamera sieht nur, dass Jana das Auto nimmt. „Weil sie ihn ärgern will“ ist eine Vermutung." },
        ],
        info: "Im Beobachtungsbericht steht zuerst, was die Kamera sieht. Deutungen kommen danach und werden als Deutung gekennzeichnet, etwa mit „Ich vermute, dass …“.",
        quelle: "Unterricht „Kamera gegen Kopf“ (Stationen 1 bis 5)" },
      { text: "Pflege: Kamera oder Kopf?", karten: [
          { wer: "Pflege", text: "Frau Weber isst heute die Hälfte ihres Mittagessens.", ok: true,
            warum: "Messbar und ohne Wertung." },
          { wer: "Pflege", text: "Herr Schulz ist ein sehr netter Patient.", ok: false,
            warum: "„Nett“ ist ein Urteil. Die Kamera sieht zum Beispiel: Er bedankt sich und lächelt." },
          { wer: "Pflege", text: "Frau Hoffmann geht mit dem Rollator langsam bis zum Fenster.", ok: true,
            warum: "Genau so würde es die Kamera zeigen." },
          { wer: "Pflege", text: "Herr Brandt ist traurig, weil seine Tochter nicht anruft.", ok: false,
            warum: "Gefühl und Grund sind Vermutungen. Die Kamera sieht zum Beispiel: Er sitzt still am Fenster und spricht wenig." },
        ],
        info: "Gefühle und Gründe zeigt keine Kamera. Wer eine Vermutung aufschreibt, kennzeichnet sie als Vermutung.",
        quelle: "Unterricht „Kamera gegen Kopf“ (Stationen 1 bis 5)" },
    ],
  },
  {
    id: "fehler-f", titel: "Welcher Fehler ist das?", zeichen: "🧠", art: "wahl", dauer: 25,
    regel: "In jeder Szene aus dem Praktikum steckt einer der fünf Wahrnehmungsfehler aus den Stationen. Welcher ist es?",
    fragen: [
      { text: "Die Erzieherin sagt Ihnen vorher: „Paul ist unser Wildfang.“ Beim Freispiel fallen Ihnen danach nur die Momente auf, in denen Paul laut ist.",
        optionen: ["Erwartungsfehler", "Halo-Effekt", "Hawthorne-Effekt", "Erster Eindruck"], richtig: 0,
        info: "Erwartungsfehler: Man sieht, was man erwartet. Die Vorinformation lenkt den Blick, ruhige Momente gehen unter.",
        quelle: Q_FEHLER },
      { text: "Herr Schulz ist immer freundlich und bedankt sich. Sie schreiben: „Herr Schulz kommt mit allem gut zurecht.“ Beim Anziehen braucht er aber viel Hilfe.",
        optionen: ["Erster Eindruck", "Halo-Effekt", "Erwartungsfehler", "Hawthorne-Effekt"], richtig: 1,
        info: "Halo-Effekt: Eine auffällige Eigenschaft, hier die Freundlichkeit, überstrahlt alles andere.",
        quelle: Q_FEHLER + "; Thorndike (1920)" },
      { text: "Herr Brandt schimpft an Ihrem ersten Tag laut über das Essen. Zwei Wochen später lacht er viel mit Ihnen. Für Sie bleibt er trotzdem „der Schwierige“.",
        optionen: ["Halo-Effekt", "Hawthorne-Effekt", "Erster Eindruck", "Erwartungsfehler"], richtig: 2,
        info: "Erster Eindruck: Was man zuerst erlebt, prägt das Bild. Alles Spätere wird daran gemessen.",
        quelle: Q_FEHLER + "; Asch (1946)" },
      { text: "Mia erinnert Sie an Ihre kleine Schwester. Dass sie heute zweimal ein anderes Kind geschubst hat, schreiben Sie lieber nicht auf.",
        optionen: ["Erster Eindruck", "Sympathie und Antipathie", "Hawthorne-Effekt", "Erwartungsfehler"], richtig: 1,
        info: "Sympathie: Wen man mag, beurteilt man milder. Bei Antipathie ist es umgekehrt, dann fällt vor allem das Negative auf.",
        quelle: Q_FEHLER },
      { text: "Sie setzen sich mit Block an die Bauecke. Die Kinder spielen plötzlich ganz leise und schauen immer wieder zu Ihnen.",
        optionen: ["Hawthorne-Effekt", "Halo-Effekt", "Erster Eindruck", "Sympathie und Antipathie"], richtig: 0,
        info: "Hawthorne-Effekt: Wer merkt, dass er beobachtet wird, verhält sich anders als sonst.",
        quelle: Q_FEHLER },
    ],
  },
  {
    id: "formen-f", titel: "Wie wird hier beobachtet?", zeichen: "🔭", art: "paare", dauer: 60, paarWorte: ["die Situation", "die Form"],
    regel: "Welche Beobachtungsform passt? Erst die Situation antippen, dann die Form.",
    fragen: [
      { text: "Welche Beobachtungsform passt?", paare: [
          { links: "Mitbauen und dabei Emil beobachten", rechts: "teilnehmend" },
          { links: "Am Rand sitzen, nicht mitspielen", rechts: "nicht teilnehmend" },
          { links: "Herr Brandt weiß, dass Sie ihn beobachten", rechts: "offen" },
          { links: "Die Kinder merken nichts davon", rechts: "verdeckt" },
          { links: "Mit Bogen, alle 5 Minuten ein Eintrag", rechts: "systematisch" },
          { links: "Beim Mittagessen zufällig bemerkt", rechts: "unsystematisch" },
        ],
        info: "Beobachtungsformen gibt es paarweise: teilnehmend oder nicht, offen oder verdeckt, systematisch oder unsystematisch. Dazu kommen Selbst- und Fremdbeobachtung.",
        quelle: "Infokarten 1 bis 4 „Wie beobachtet man im Praktikum?“ (nach Jaszus u. a.)" },
    ],
  },
  {
    id: "rollen-f", titel: "Was wollen alle von Finn?", zeichen: "🎭", art: "wahl", dauer: 20,
    regel: "Finn ist 17, geht in die FOS 11 und macht sein Praktikum in der Kita Schneckenhaus. Alle erwarten etwas von ihm. Ordnen Sie ein, mit den Begriffen von Ralf Dahrendorf.",
    fragen: [
      { text: "Die Kita-Leitung sagt: „Was du hier über die Kinder erfährst, bleibt in der Kita.“ Welche Erwartung ist das?",
        optionen: ROLLE_ERWARTUNG, richtig: 0,
        info: "Muss-Erwartung: verbindlich, oft durch Gesetz oder Vertrag geregelt. Wer die Schweigepflicht bricht, muss mit rechtlichen Folgen rechnen, das Praktikum kann beendet werden.",
        quelle: Q_FINN },
      { text: "Das Team erwartet, dass Finn morgens alle begrüßt und beim Aufräumen mit anpackt. Welche Erwartung ist das?",
        optionen: ROLLE_ERWARTUNG, richtig: 1,
        info: "Soll-Erwartung: fast genauso verbindlich, aber ohne Vertrag. Wer sie nicht erfüllt, bekommt soziale Folgen: Ärger, Ausgrenzung, schlechter Ruf.",
        quelle: Q_FINN },
      { text: "Finn bringt in der Adventszeit selbst gebackene Plätzchen für das Team mit. Welche Erwartung erfüllt er damit?",
        optionen: ROLLE_ERWARTUNG, richtig: 2,
        info: "Kann-Erwartung: freiwillig. Wer sie erfüllt, bekommt Anerkennung. Wer sie nicht erfüllt, muss kaum mit Folgen rechnen.",
        quelle: Q_FINN },
      { text: "Die Kinder wollen, dass Finn sofort mit ihnen Fußball spielt. Das Team will, dass erst aufgeräumt wird. Welcher Konflikt ist das?",
        optionen: ["Intrarollenkonflikt", "Interrollenkonflikt", "Soll-Erwartung", "Sanktion"], richtig: 0,
        info: "Intrarollenkonflikt: Zwei Bezugsgruppen erwarten an dieselbe Position Gegensätzliches, hier Kinder und Team an Finn als Praktikant.",
        quelle: Q_FINN },
      { text: "Finns Dienst in der Kita geht bis 16:30 Uhr. Um 16:15 Uhr beginnt aber sein Fußballtraining. Welcher Konflikt ist das?",
        optionen: ["Intrarollenkonflikt", "Interrollenkonflikt", "Bezugsgruppe", "Kann-Erwartung"], richtig: 1,
        info: "Interrollenkonflikt: Zwei Positionen derselben Person passen nicht zusammen, hier Praktikant und Spieler im Verein.",
        quelle: Q_FINN },
      { text: "Kinder, Eltern, Team und Anleitung erwarten etwas von Finn. Wie heißen diese Gruppen bei Dahrendorf?",
        optionen: ["Bezugsgruppen", "Positionen", "Sanktionen", "Rollen"], richtig: 0,
        info: "Bezugsgruppen stellen Erwartungen an eine Position. Finns Position ist „Praktikant“, seine Rolle das Bündel aller Erwartungen an diese Position.",
        quelle: Q_FINN },
    ],
  },
  {
    id: "buzzer-f", titel: "Buzzer-Runde", zeichen: "🛎️", art: "buzzer", dauer: 15,
    regel: "Jedes Team sitzt in einer Reihe. Buzzern darf nur, wer ganz vorne sitzt. Nach jeder Frage: Wer vorne saß, geht nach hinten.",
    fragen: [
      { text: "Wer eine Erwartung erfüllt, bekommt Lob. Wer sie verletzt, bekommt Ärger. Wie heißen diese Folgen bei Dahrendorf?",
        antwort: "Sanktionen (positive und negative)", kat: "Rollen", team: false,
        info: "Positive Sanktionen belohnen, negative bestrafen. Je verbindlicher die Erwartung, desto härter die negative Sanktion.",
        quelle: "Dahrendorf, Homo Sociologicus (1958)" },
      pflegeFrage("buzzer-p", 1),
      { text: "Was gehört in einen Beobachtungsbericht zuerst: die Beobachtung oder die Deutung?", antwort: "Die Beobachtung, also nur das, was eine Kamera sehen und hören würde",
        kat: "Beobachtung", team: false,
        info: "Erst die Kamera, dann der Kopf. Deutungen kommen danach und werden als Deutung gekennzeichnet.",
        quelle: "Unterricht „Kamera gegen Kopf“" },
      { text: "Wie heißen die drei Arten von Erwartungen an eine Rolle nach Ralf Dahrendorf?", antwort: "Muss-, Soll- und Kann-Erwartungen",
        kat: "Rollen", team: true,
        info: "Muss-Erwartungen sind verbindlich festgelegt, Soll-Erwartungen gelten als selbstverständlich, Kann-Erwartungen sind freiwillig.",
        quelle: "Dahrendorf, Homo Sociologicus (1958)" },
      pflegeFrage("buzzer-p", 4),
      pflegeFrage("buzzer-p", 3),
      { text: "Im Praktikum erfahren Sie, dass ein Kind eine Allergie hat. Zu welcher Art von Daten gehört das?",
        antwort: "Gesundheitsdaten, die die DSGVO besonders schützt", kat: "Datenschutz", team: false,
        info: "Gesundheitsdaten gehören zu den besonderen Kategorien. Verarbeiten darf man sie nur in engen Ausnahmen, weitererzählen im Praktikum gar nicht.",
        quelle: "Art. 9 Abs. 1 DSGVO" },
      pflegeFrage("buzzer-p", 7),
      pflegeFrage("buzzer-p", 6),
      { text: "Sie sind Praktikantin und Tochter. Die Kita braucht Sie bis 17 Uhr, Ihre Mutter erwartet Sie um 16 Uhr zum Babysitten. Welcher Rollenkonflikt ist das?",
        antwort: "Interrollenkonflikt (zwei Rollen einer Person)", kat: "Rollen", team: true,
        info: "Bei einem Intrarollenkonflikt gibt es dagegen gegensätzliche Erwartungen an dieselbe Rolle.",
        quelle: "Dahrendorf, Homo Sociologicus (1958)" },
      pflegeFrage("buzzer-p", 10),
      { text: "Auf einem Foto ist ein Kind ohne Namen zu sehen, aber gut zu erkennen. Sind das personenbezogene Daten?", antwort: "Ja, denn das Kind ist erkennbar",
        kat: "Datenschutz", team: true,
        info: "Personenbezogen sind alle Informationen über einen Menschen, der direkt oder indirekt erkennbar ist. Ein Name ist dafür nicht nötig.",
        quelle: "Art. 4 Nr. 1 DSGVO" },
    ],
  },
  {
    id: "datenschutz-f", titel: "Okay oder tabu?", zeichen: "🔒", art: "urteil", dauer: 50, urteil: OKAY,
    regel: "Datenschutz im Praktikum. Prüfen Sie am Handy jede Karte: okay oder tabu?",
    fragen: [
      { text: "Fotos und Posts: okay oder tabu?", karten: [
          { wer: "Story", text: "Finn postet ein Foto vom Basteln. Man sieht ein Kind von der Seite, ohne Namen.", ok: false,
            warum: "Das Kind ist trotzdem erkennbar, an Gesicht, Kleidung oder Ort. Ohne Einwilligung der Eltern bleibt das Foto offline." },
          { wer: "Privat", text: "Finn zeigt ein Video aus der Kita nur auf seinem privaten Account mit 50 Followern.", ok: false,
            warum: "Auch das ist eine Veröffentlichung. Bildnisse dürfen nur mit Einwilligung verbreitet werden, bei Kindern mit der der Eltern." },
          { wer: "Kita-Flur", text: "Die Kita hängt Fotos vom Laternenfest auf. Alle Eltern haben schriftlich zugestimmt.", ok: true,
            warum: "Mit der Einwilligung der Eltern ist das in Ordnung." },
          { wer: "Bericht", text: "Lara schreibt im Praktikumsbericht „Kind A, 4 Jahre“ statt des echten Namens.", ok: true,
            warum: "So bleibt das Kind geschützt. Echte Namen gehören nicht in den Bericht." },
        ],
        info: "Auch ohne Namen kann ein Mensch erkennbar sein. Dann sind es personenbezogene Daten, und für Fotos braucht man eine Einwilligung.",
        quelle: "Art. 4 Nr. 1 DSGVO; § 22 Kunsturhebergesetz; Arbeitsblatt „Wer ist das Kind auf Finns Post?“" },
      { text: "Infos aus dem Praktikum: okay oder tabu?", karten: [
          { wer: "Pause", text: "Ben erzählt in der Pause, welche Bewohnerin Diabetes hat.", ok: false,
            warum: "Gesundheitsdaten sind besonders geschützt. Was Ben im Praktikum erfährt, bleibt dort." },
          { wer: "Backen", text: "Mia liest vor dem Plätzchenbacken die Allergieliste der Gruppe.", ok: true,
            warum: "Das braucht sie für die Arbeit, damit kein Kind etwas Falsches isst. Die Liste bleibt in der Kita." },
          { wer: "Übergabe", text: "Tom sagt in der Übergabe, dass Herr K. heute kaum gegessen hat.", ok: true,
            warum: "Im Team gibt man weiter, was für die Pflege wichtig ist. Das gehört sogar zu seinen Aufgaben." },
          { wer: "Abholen", text: "Eine Mutter fragt Finn, warum ein anderer Junge heute so geweint hat. Finn erzählt es ihr.", ok: false,
            warum: "Was Finn über die Kinder erfährt, bleibt in der Kita. Auskünfte an Eltern geben nur die Fachkräfte." },
        ],
        info: "Gesundheitsdaten gehören zu den besonders geschützten Daten. Im Team darf weitergegeben werden, was für die Arbeit nötig ist, nach draußen nichts.",
        quelle: "Art. 9 Abs. 1 DSGVO; Arbeitsblatt „Wer ist das Kind auf Finns Post?“, M2" },
    ],
  },
  {
    id: "praktikum-f", titel: "Praktikum im Advent", zeichen: "🧸", art: "wahl", dauer: 25,
    regel: "Sie kommen gerade aus dem Praktikum, aus der Kita oder aus der Pflege. Jetzt sind Sie die Profis. Aber Vorsicht: Die falschen Antworten klingen richtig.",
    fragen: [
      { text: "Ab welchem Alter hat ein Kind in Deutschland einen Rechtsanspruch auf einen Platz in der Kita oder in der Kindertagespflege?",
        optionen: ["Ab der Geburt", "Ab dem 1. Geburtstag", "Ab dem 3. Geburtstag", "Ab der Einschulung"], richtig: 1,
        info: "Ab dem ersten Geburtstag, und zwar seit dem 1. August 2013. Vorher galt der Rechtsanspruch erst ab drei Jahren.",
        quelle: "§ 24 Abs. 2 SGB VIII; Deutscher Bildungsserver" },
      pflegeFrage("pflege", 0),
      { text: "In wie viele Bildungsbereiche teilen die Bildungsgrundsätze NRW die Bildung von Kindern bis zehn Jahre ein?",
        optionen: ["4", "7", "10", "16"], richtig: 2,
        info: "Zehn Bildungsbereiche, zum Beispiel Sprache und Kommunikation, Bewegung, Körper und Gesundheit oder Mathematik. Im Januar 2026 hat das Land sie aktualisiert.",
        quelle: "Familienministerium NRW: Bildungsgrundsätze NRW; Landesregierung NRW, Pressemitteilung vom 23.01.2026" },
      pflegeFrage("pflege", 1),
      pflegeFrage("pflege", 2),
    ],
  },
  {
    id: "meinung-f", titel: "Was denkt die Klasse?", zeichen: "🗳️", art: "meinung", dauer: 30,
    regel: "Erst sagen Sie Ihre Meinung: Ja oder Nein. Das sieht niemand, am Beamer steht nur das Ergebnis. Dann schätzen Sie, wie viel Prozent der Klasse Ja sagen. Punkte gibt es nur für die Schätzung.",
    fragen: [
      pflegeFrage("meinung-p", 0),
      { text: "Ich kann mir vorstellen, später in einer Kita oder in der Pflege zu arbeiten." },
      pflegeFrage("meinung-p", 2),
      pflegeFrage("meinung-p", 3),
    ],
  },
];

/* Glücksrad (Idee aus dem Video einer Lehrkraft, Dezember 2026): je Klasse eine Runde mit eigenen Aufgaben.
   Quizfragen mit Antwort und Quelle (Fakten geprüft am 20.12.2026), Begriffe zum Erklären und Vorspielen, Lieder zum
   Summen (nur die Titel). */
const radQuiz = (text: string, antwort: string, info: string, quelle?: string): RadAufgabe => ({ typ: "quiz", text, antwort, info, quelle });
const radListe = (typ: RadTyp, texte: string[]): RadAufgabe[] => texte.map((text) => ({ typ, text }));
const RAD_REGEL = "Die Teams sind reihum dran. Das Rad entscheidet: Quizfrage, Erklären, Pantomime oder Summen. Bei Erklären, " +
  "Pantomime und Summen kommt eine Person aus dem Team nach vorne. Den Begriff sieht nur sie auf ihrem Handy. Ihr Team rät laut. Richtig: 20 Punkte.";
const RAD_LIEDER = ["Stille Nacht", "Jingle Bells", "Last Christmas", "O Tannenbaum", "Alle Jahre wieder", "Feliz Navidad",
  "All I Want for Christmas Is You", "Rudolph the Red-Nosed Reindeer", "Lasst uns froh und munter sein", "Let It Snow",
  "Alle meine Entchen", "Bruder Jakob", "Hänschen klein"];
const RAD_WEIHNACHTSWORTE = ["Wichteln", "Adventskalender", "Weihnachtsmarkt"];
const RAD_WEIHNACHTSSZENEN = ["Geschenk einpacken", "Plätzchen ausstechen", "Weihnachtsbaum schmücken", "Schneeballschlacht", "Schlittschuh laufen"];
const RAD_WICHERN = radQuiz("Wer hängte 1839 im „Rauhen Haus“ in Hamburg den ersten Adventskranz auf?", "Johann Hinrich Wichern",
  "Der Theologe und Erzieher betreute dort Waisen und Straßenkinder. Sein Kranz war ein Wagenrad mit einer Kerze für jeden Tag bis Weihnachten.",
  "evangelisch.de, „Woher kommt der Adventskranz?“ (2022); Stuttgarter Zeitung");
const RAD_STILLE_NACHT = radQuiz("In welchem Land wurde „Stille Nacht“ zum ersten Mal gesungen?",
  "In Österreich: am 24. Dezember 1818 in Oberndorf bei Salzburg", "Den Text schrieb Joseph Mohr, die Melodie Franz Xaver Gruber.",
  "Deutsches Patent- und Markenamt, „Stille Nacht, heilige Nacht“");

const RAD_FOS: Runde = {
  id: "rad-f", titel: "Glücksrad", zeichen: "🎡", art: "rad", dauer: 50, regel: RAD_REGEL, fragen: [{ text: "Glücksrad" }],
  aufgaben: [
    radQuiz("Nennen Sie drei Bezugsgruppen, die im Kita-Praktikum etwas von Ihnen erwarten.",
      "Zum Beispiel Kinder, Eltern, Team, Anleitung, Kita-Leitung oder die Schule",
      "So nennt Dahrendorf die Gruppen, die Erwartungen an eine Rolle haben.", "Dahrendorf, Homo Sociologicus (1958)"),
    radQuiz("Was ist der Unterschied zwischen Position und Rolle?",
      "Die Position ist der Platz in einer Gruppe (z. B. Praktikant*in), die Rolle sind alle Erwartungen an diese Position",
      "Bezugsgruppen wie Kinder, Eltern und Team stellen die Erwartungen. Zusammen ergeben sie die Rolle.", "Dahrendorf, Homo Sociologicus (1958)"),
    radQuiz("Was ist der Unterschied zwischen offener und verdeckter Beobachtung?",
      "Bei der offenen wissen die Beobachteten davon, bei der verdeckten nicht.",
      "Im Praktikum beobachten Sie meist offen: Kinder und Bewohner*innen sehen ja, dass Sie dabei sind.",
      "Infokarten 1 bis 4 „Wie beobachtet man im Praktikum?“ (nach Jaszus u. a.)"),
    radQuiz("Welche Daten schützt die DSGVO besonders? Nennen Sie zwei Beispiele.",
      "Zum Beispiel Gesundheit, Religion, ethnische Herkunft, politische Meinung, Gewerkschaft, genetische und biometrische Daten, sexuelle Orientierung",
      "Diese besonderen Daten darf man nur in engen Ausnahmen verarbeiten, z. B. mit ausdrücklicher Einwilligung.", "Art. 9 Abs. 1 und 2 DSGVO"),
    radQuiz("Wofür steht die Abkürzung DSGVO?", "Datenschutz-Grundverordnung", "Sie gilt seit dem 25. Mai 2018 in der ganzen EU.", "Art. 99 Abs. 2 DSGVO"),
    radQuiz("An welchem Tag beginnt in NRW das Kindergartenjahr?", "Am 1. August",
      "Es entspricht dem Schuljahr und endet am 31. Juli des nächsten Jahres.", "§ 1 Abs. 3 KiBiz"),
    RAD_WICHERN,
    RAD_STILLE_NACHT,
    ...radListe("erklaeren", ["Muss-Erwartung", "Kann-Erwartung", "Datenschutz", "Bezugsgruppe", "Interrollenkonflikt", "Intrarollenkonflikt",
      "Schweigepflicht", "Einwilligung", "Beobachtungsbogen", "Praktikumsbericht", "Morgenkreis", "Freispiel", "Praxisanleitung", ...RAD_WEIHNACHTSWORTE]),
    ...radListe("pantomime", ["Windel wechseln", "Hände desinfizieren", "Bilderbuch vorlesen", "Mit Block beobachten", "Sandburg bauen",
      "Rollator schieben", "Blutdruck messen", "Fieber messen", "Essen anreichen", ...RAD_WEIHNACHTSSZENEN]),
    ...radListe("summen", RAD_LIEDER),
  ],
};
const RAD_PFLEGE: Runde = {
  id: "rad-p", titel: "Glücksrad", zeichen: "🎡", art: "rad", dauer: 50, regel: RAD_REGEL, fragen: [{ text: "Glücksrad" }],
  aufgaben: [
    radQuiz("Welcher Pflegegrad steht für die schwersten Beeinträchtigungen?", "Pflegegrad 5",
      "Es gibt fünf Pflegegrade: von geringen Beeinträchtigungen (1) bis zu den schwersten mit besonderen Anforderungen an die Pflege (5).", "§ 15 SGB XI"),
    radQuiz("In welchem Sozialgesetzbuch steht die Pflegeversicherung?", "Im SGB XI, dem Elften Buch", "Es heißt „Soziale Pflegeversicherung“. Das Gesetz ist vom 26. Mai 1994.",
      "SGB XI, Artikel 1 des Gesetzes vom 26. Mai 1994"),
    radQuiz("Frühestens an welchem Tag kann der 1. Advent sein?", "Am 27. November",
      "Der 4. Advent ist der letzte Sonntag vor Weihnachten, also zwischen dem 18. und 24. Dezember. Drei Wochen vorher liegt der 1. Advent: zwischen dem 27. November und dem 3. Dezember."),
    radQuiz("Wie heißt die Arbeit mit der Lebensgeschichte eines Menschen, z. B. mit alten Fotos oder Liedern?", "Biografiearbeit",
      "Wer die Geschichte eines Menschen kennt, kann besser auf ihn eingehen."),
    radQuiz("Nennen Sie zwei Dinge, die Stürzen im Seniorenheim vorbeugen.",
      "Zum Beispiel gutes Licht, Stolperfallen wegräumen, Haltegriffe, feste Schuhe, Gehhilfen, Bewegung",
      "Vorbeugen heißt in der Pflege Prophylaxe, gegen Stürze also Sturzprophylaxe."),
    radQuiz("Wie heißt die Pflege, bei der ein Pflegedienst zu den Menschen nach Hause kommt?", "Ambulante Pflege",
      "Das Gegenteil ist die stationäre Pflege, z. B. im Pflegeheim."),
    RAD_WICHERN,
    RAD_STILLE_NACHT,
    ...radListe("erklaeren", ["Demenz", "Tagespflege", "Sturzprophylaxe", "Rollator", "Hausnotruf", "Essen auf Rädern", "Pflegegrad",
      "Schweigepflicht", "Übergabe", "Seniorenheim", "Pflegedienst", "Hörgerät", ...RAD_WEIHNACHTSWORTE]),
    ...radListe("pantomime", ["Rollator schieben", "Rollstuhl schieben", "Blutdruck messen", "Essen anreichen", "Hände desinfizieren",
      "Bett beziehen", "Haare kämmen", "Fieber messen", "Zähne putzen", ...RAD_WEIHNACHTSSZENEN]),
    ...radListe("summen", RAD_LIEDER),
  ],
};
const RAD_KFZ: Runde = {
  id: "rad-k", titel: "Glücksrad", zeichen: "🎡", art: "rad", dauer: 50, regel: RAD_REGEL, fragen: [{ text: "Glücksrad" }],
  aufgaben: [
    radQuiz("Wie viel Prozent Mehrwertsteuer stecken im Spritpreis?", "19 Prozent",
      "Sie kommt auf den Nettopreis oben drauf, also auch auf die Energiesteuer. Vom Preis an der Zapfsäule sind das etwa 16 Prozent.",
      "Statista, Zusammensetzung des Benzinpreises 2025"),
    radQuiz("Wohin müssen Tankstellen jede Preisänderung melden?", "An die Markttransparenzstelle für Kraftstoffe beim Bundeskartellamt",
      "Innerhalb von fünf Minuten. Von dort bekommen die Spritpreis-Apps ihre Daten.", "§ 47k GWB; Bundeswirtschaftsministerium"),
    radQuiz("Wofür stehen das E und die 10 bei Super E10?", "E für Ethanol, 10 für höchstens 10 Prozent Ethanol im Benzin",
      "Super E5 darf höchstens 5 Prozent Ethanol enthalten.", "ADAC; Bundesumweltministerium"),
    radQuiz("Was dürfen Tankstellen wegen der 12-Uhr-Regel nur einmal am Tag, um 12 Uhr?", "Die Preise erhöhen. Senken dürfen sie jederzeit.",
      "Die Regel gilt seit dem 1. April 2026.", "§ 2 KPAnG"),
    radQuiz("Seit Oktober gilt wieder ein Tankrabatt. Um wie viel Cent pro Liter soll Sprit dadurch höchstens billiger werden?", "Um rund 17 Cent",
      "Die Energiesteuer sinkt um gut 14 Cent, dadurch sinkt auch die Mehrwertsteuer: zusammen rund 17 Cent. Der Rabatt gilt bis zum 31. Dezember 2026.",
      "Bundesregierung; Deutscher Bundestag, hib 730/2026"),
    radQuiz("Wie nennt man verbotene Preisabsprachen zwischen Firmen?", "Kartell", "Kartelle verfolgt in Deutschland das Bundeskartellamt.", "§ 1 GWB"),
    radQuiz("Seit 2021 zahlt man beim Tanken einen Aufschlag fürs Klima. Wie heißt er?", "CO₂-Preis (oft „CO₂-Steuer“ genannt)",
      "2026 kostet eine Tonne CO₂ zwischen 55 und 65 Euro. Beim Benzin sind das bis zu gut 18 Cent pro Liter.",
      "Brennstoffemissionshandelsgesetz (BEHG); Finanztip"),
    radQuiz("Wofür steht die Abkürzung HU beim Auto?", "Hauptuntersuchung („TÜV“)",
      "Neuwagen müssen nach drei Jahren hin, danach alle zwei Jahre.", "§ 29 StVZO mit Anlage VIII"),
    RAD_STILLE_NACHT,
    ...radListe("erklaeren", ["Mehrwertsteuer", "Zylinderkopfdichtung", "Katalysator", "Zündkerze", "Ölwechsel", "Frostschutzmittel",
      "Wagenheber", "Starthilfekabel", "Scheibenwischer", "Lichtmaschine", "Winterreifen", "Spritpreis-App", ...RAD_WEIHNACHTSWORTE]),
    ...radListe("pantomime", ["Reifen wechseln", "Ölstand prüfen", "Tanken", "Scheibe freikratzen", "Schneeketten aufziehen",
      "Auto anschieben", "Rückwärts einparken", "Weihnachtsbaum aufs Autodach binden", "Motorhaube öffnen", ...RAD_WEIHNACHTSSZENEN]),
    ...radListe("summen", ["Driving Home for Christmas", ...RAD_LIEDER]),
  ],
};

export const RUNDEN: Runde[] = [...RUNDEN_KFZ, ...RUNDEN_PFLEGE, ...RUNDEN_FOS, ...RUNDEN_ELT, RAD_KFZ, RAD_PFLEGE, RAD_FOS];
// Beim Start: Jedes Glücksrad hat für jedes Feld Aufgaben, Quizfragen haben eine Antwort, kein Begriff doppelt
for (const r of RUNDEN) {
  if (r.art !== "rad") continue;
  const a = r.aufgaben ?? [];
  for (const typ of new Set(RAD.felder)) if (a.filter((x) => x.typ === typ).length < 4) throw new Error(`Quiz: Glücksrad ${r.id} hat zu wenig Aufgaben für ${typ}.`);
  if (a.some((x) => !x.text || (x.typ === "quiz" && !x.antwort))) throw new Error(`Quiz: Glücksrad ${r.id} hat eine unvollständige Aufgabe.`);
  if (new Set(a.map((x) => x.typ + x.text)).size !== a.length) throw new Error(`Quiz: Glücksrad ${r.id} hat eine Aufgabe doppelt.`);
}
const RUNDE = new Map(RUNDEN.map((r) => [r.id, r]));
if (RUNDE.size !== RUNDEN.length) throw new Error("Quiz: Eine Runden-ID kommt doppelt vor.");
for (const set of SETS) {
  for (const id of [...set.runden, ...(set.aus ?? [])]) if (!RUNDE.has(id)) throw new Error(`Quiz: Runde ${id} im Set ${set.id} fehlt.`);
}

/* ---------- Team-Tresor: Hinweise prüfen ---------- */
export function hinweisText(h: TresorHinweis): string {
  if (h.stelle === 0 && h.sonst === 0) return "Keine Ziffer stimmt.";
  if (h.stelle === 1 && h.sonst === 0) return "Eine Ziffer stimmt und steht an der richtigen Stelle.";
  if (h.stelle === 0 && h.sonst === 1) return "Eine Ziffer stimmt, steht aber an der falschen Stelle.";
  if (h.stelle === 0 && h.sonst === 2) return "Zwei Ziffern stimmen, stehen aber beide an der falschen Stelle.";
  if (h.stelle === 1 && h.sonst === 1) return "Zwei Ziffern stimmen: Eine steht richtig, eine an der falschen Stelle.";
  if (h.stelle === 2 && h.sonst === 0) return "Zwei Ziffern stimmen und stehen an der richtigen Stelle.";
  return `${h.stelle} Ziffern stehen richtig, ${h.sonst} stimmen, stehen aber falsch.`;
}
function passtZu(code: string, h: TresorHinweis): boolean {
  let stelle = 0, sonst = 0;
  for (let i = 0; i < h.zahl.length; i++) {
    if (h.zahl[i] === code[i]) stelle++;
    else if (code.includes(h.zahl[i])) sonst++;
  }
  return stelle === h.stelle && sonst === h.sonst;
}
function tresorCodes(t: Tresor, ohne = -1): string[] {
  const n = t.code.length, out: string[] = [];
  for (let i = 0; i < 10 ** n; i++) {
    const c = String(i).padStart(n, "0");
    if (new Set(c).size !== n) continue; // Codes ohne doppelte Ziffern
    if (t.hinweise.every((h, j) => j === ohne || passtZu(c, h))) out.push(c);
  }
  return out;
}
// Beim Start: Jeder Tresor hat genau eine Lösung, und ohne einen der Hinweise wäre sie nicht eindeutig
for (const r of RUNDEN) for (const f of r.fragen) {
  if (!f.tresor) continue;
  const l = tresorCodes(f.tresor);
  if (l.length !== 1 || l[0] !== f.tresor.code) throw new Error(`Quiz: Tresor ${f.tresor.code} hat ${l.length} Lösungen.`);
  f.tresor.hinweise.forEach((_, j) => {
    if (tresorCodes(f.tresor!, j).length < 2) throw new Error(`Quiz: Tresor ${f.tresor!.code}, Hinweis ${j + 1} wird nicht gebraucht.`);
  });
}

// Beim Start: Höher-oder-tiefer-Ketten, Bild-Detektiv und Bluffen sind vollständig
for (const r of RUNDEN) for (const f of r.fragen) {
  if (r.art === "hoeher") {
    const g = f.kette?.glieder ?? [];
    if (g.length < HOEHER.ziel + 1) throw new Error(`Quiz: „${f.text}“ braucht mindestens ${HOEHER.ziel + 1} Glieder.`);
    if (g.some((x) => !x.name || !x.e || !Number.isFinite(x.wert) || x.wert < 0)) throw new Error(`Quiz: „${f.text}“ hat ein unvollständiges Glied.`);
    if (new Set(g.map((x) => x.name)).size !== g.length) throw new Error(`Quiz: „${f.text}“ hat einen Namen doppelt.`);
  }
  if (r.art === "detektiv") {
    const z = f.ziel, fm = f.format, zs = f.zuschnitt ?? [0, 0, 1, 1];
    if (!f.foto || !fm || !(fm[0] > 0 && fm[1] > 0)) throw new Error(`Quiz: Bild-Detektiv „${f.text}“ braucht Foto und Format.`);
    if (!(zs[0] >= 0 && zs[1] >= 0 && zs[2] <= 1 && zs[3] <= 1 && zs[0] < zs[2] && zs[1] < zs[3])) {
      throw new Error(`Quiz: Bild-Detektiv „${f.text}“ hat einen ungültigen Ausschnitt.`);
    }
    const hoch = detektivHoehe(f);
    if (!z || z.b <= 0 || z.h <= 0 || z.x - z.b / 2 < 0 || z.x + z.b / 2 > DETEKTIV.b || z.y - z.h / 2 < 0 || z.y + z.h / 2 > hoch) {
      throw new Error(`Quiz: Bild-Detektiv „${f.text}“ hat kein gültiges Ziel (Höhe ${hoch}).`);
    }
  }
  if (r.art === "bluff" && (!f.begriff || !f.erklaerung || Array.from(f.erklaerung).length > BLUFF.max)) {
    throw new Error(`Quiz: Bluffen „${f.text}“ braucht Begriff und eine Erklärung bis ${BLUFF.max} Zeichen.`);
  }
}

type Phase = "lobby" | "runde" | "frage" | "aufloesung" | "stand" | "ende";
type TeamErgebnis = { n: number; richtig: number; punkte: number; anteil?: number; tipp?: number | null; platz?: number };
type Bestwert = { id: string; pid: string; wert: number };
type Ergebnis = {
  teams: Record<string, TeamErgebnis>; // je Einheit: Team oder Spieler
  einzeln?: Record<string, TeamErgebnis>; // für sich mit Teamwertung: je Handy, wie im Einzelspiel gewertet
  einzelTop?: Bestwert[];                 // für sich mit Teamwertung: Bestenliste der Handys (statt nur der Teams)
  antworten: number;
  verteilung?: number[];          // Auswahl: wie oft jede Antwort
  karten?: { richtig: number; ja: number; nein: number }[]; // Urteil-Spiel je Karte
  paare?: { richtig: number; gesamt: number }[];             // Paare-Spiel je Paar
  perfekt?: number;               // Zeitstrahl und Paare: so viele Handys ganz richtig
  schnitt?: number;               // Minispiele: mittlerer Anteil richtig (0 bis 1)
  toepfe?: number[];              // Töpfe-Spiel: Mittelwert der Klasse je Topf
  bester?: number | null;         // Töpfe-Spiel: am wenigsten falsch verteilte Cent
  bestzeit?: number | null;       // Reaktionstest: schnellste Zeit in ms
  schnittMs?: number | null;      // Reaktionstest: Mittelwert der gültigen Zeiten
  maxTipps?: number;              // Reifen aufpumpen: meiste Tipps
  schnittTipps?: number;
  top?: Bestwert[];               // Reaktionstest, Pumpen, Wo bin ich?: die fünf Besten
  pins?: [string, number, number, number][]; // Wo bin ich?: alle Tipps (Einheit, Breite, Länge, km daneben)
  schnittKm?: number | null;
  buzz?: { richtig: string | null; raus: string[] }; // Buzzer: Team mit der richtigen Antwort, Teams mit falscher
  jahre?: [string, number, number][];  // Wann war das?: alle Tipps (Einheit, Jahr, Jahre daneben)
  schnittJahre?: number | null;
  kurven?: [string, number[]][];       // Kurve: gezeichnete Linien (Einheit, Werte der versteckten Punkte)
  median?: number[];                   // Kurve: Linie der Klasse (Median je Punkt)
  schnittFehler?: number | null;       // Kurve: so weit lagen alle im Schnitt daneben (in der Einheit der Kurve)
  tresor?: { team: string; zeit: number; versuche: number; platz: number }[]; // Team-Tresor: geknackt, schnellstes zuerst
  taps?: [string, number, number, number][];  // Bild-Detektiv: alle Tipps (Einheit, x, y, Abstand zum Ziel)
  treffer?: number;
  bluff?: { optionen: { text: string; team: string | null; stimmen: number; weg: boolean }[] };
  serien?: [string, number][];                // Höher oder tiefer: Serie je Handy (Einheit, richtige am Stück)
  schnittSerie?: number | null;
  meinung?: { ja: number; nein: number; prozent: number | null; schaetzungen: [string, number, number][]; schnitt: number | null };
  rad?: { team: string | null; typ: RadTyp | null; wertung: "richtig" | "falsch" | null }; // Glücksrad: wer dran war, wie es ausging
};
type BluffOption = { text: string; team: string | null; weg?: boolean }; // team null: die echte Erklärung
type BluffStand = { q: string; teil: "schreiben" | "waehlen"; optionen?: BluffOption[] };
type BluffText = { team: string; pid: string; text: string; ts: number };
type HoeherStand = { pid: string; team: string; schritt: number; serie: number; aus: boolean; fertig: boolean; ts: number };
type TresorEintrag = { team: string; pid: string; zeit: number; versuche: number; ts: number };
/* Buzzerfrage: versuch zählt die Durchgänge (nach „falsch“ buzzern die übrigen Teams neu), frei ist der
   Zeitpunkt nach 3-2-1 (0 = noch nicht gestartet), raus sind Teams mit falscher Antwort */
type Buzz = { q: string; versuch: number; frei: number; raus: string[]; richtig: string | null };
type Geraet = { bid: string; team: string; ts: number };
type BuzzEintrag = { team: string; bid: string; ms: number; fehl: boolean; ts: number };
type Spiel = {
  code: string;
  erstellt: number;
  modus: Modus;
  teams: string[];
  runden: string[];
  phase: Phase;
  r: number;
  f: number;
  start: number;
  zusatz: number;
  punkte: Record<string, number>;     // Summe je Einheit (Team oder Spieler-ID)
  korrektur: Record<string, number>;  // von Hand im Zwischenstand
  geloest: string[];                  // schon ausgewertete Fragen
  lauf: number;                       // zählt „Neu starten“ mit
  bz?: Buzz;                          // nur während einer Buzzerfrage
  bl?: BluffStand;                    // nur bei einer Bluff-Frage: erst schreiben, dann wählen
  rad?: RadStand;                     // nur bei einem Zug am Glücksrad
  radReihe?: string[];                // Glücksrad: Teams mit Handys, in dieser Reihenfolge dran (fest ab dem ersten Zug)
  radWeg?: number[];                  // Glücksrad: Aufgaben, die in diesem Spiel schon dran waren
  radVorne?: string[];                // Glücksrad: Handys, die schon vorne waren (die anderen kommen zuerst dran)
  /* Für sich, mit Teamwertung (wie bei Mario Kart im Team): intern ein Teamspiel, dazu Spitznamen und eigene Punkte.
     punkte zählt weiter je Team (Schnitt pro Kopf plus Teamrunden), einzelpunkte je Handy (ohne Teamrunden). */
  mix?: boolean;
  einzelpunkte?: Record<string, number>;
};
/* Ein Zug am Glücksrad: team ist dran, pid erklärt, spielt vor oder summt (beim Quiz niemand), a ist die Aufgabe,
   feld das Feld, auf dem das Rad stehen bleibt, gedreht der Zeitpunkt des Drehens (0 = noch nicht gedreht) */
type RadStand = { q: string; team: string | null; pid: string | null; typ: RadTyp | null; a: number; feld: number; gedreht: number;
  wertung: "richtig" | "falsch" | null };
type Spieler = { pid: string; team: string; name?: string; ts: number }; // team: Team-ID oder im Einzelmodus die eigene ID
type Antwort = { pid: string; team: string; w: number | number[]; ts: number };
type Wertung = { anteil: number; richtig: number; von: number; falsch?: number; wert?: number };

type Helfer = {
  statisch: (rel: string) => Promise<Response>;
  json: (body: unknown, status?: number) => Response;
  fehler: (text: string, status?: number) => Response;
  leseBody: (req: Request) => Promise<Record<string, unknown> | null>;
  kvFehlt: () => Response;
};

const TIPP_FENSTER = { ab: 3000, bis: 13000 }; // Pumpen: 3-2-1, dann 10 Sekunden tippen (ab Fragestart)
const ZEICHEN = "abcdefghjkmnpqrstuvwxyz23456789";
function zufall(n: number): string {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (x) => ZEICHEN[x % ZEICHEN.length]).join("");
}
const codeOk = (c: string) => /^[a-z0-9]{4}$/.test(c);
const pidOk = (p: unknown): p is string => typeof p === "string" && /^[a-z0-9]{12}$/.test(p);
const k = {
  spiel: (c: string) => ["quiz", c],
  vSpieler: (c: string) => ["quiz", c, "vs"],
  vAntworten: (c: string) => ["quiz", c, "va"],
  spieler: (c: string, pid: string) => ["quiz", c, "s", pid],
  name: (c: string, n: string) => ["quiz", c, "n", n],
  antwort: (c: string, q: string, pid: string) => ["quiz", c, "a", q, pid],
  ergebnis: (c: string, q: string) => ["quiz", c, "e", q],
  geraet: (c: string, bid: string) => ["quiz", c, "b", bid],                           // Buzzer-Gerät eines Teams
  buzz: (c: string, q: string, v: number, team: string) => ["quiz", c, "z", q, v, team], // erster Buzz je Team und Durchgang
  tresor: (c: string, q: string, team: string) => ["quiz", c, "t", q, team],            // Tresor geknackt
  tresorVersuch: (c: string, q: string, team: string) => ["quiz", c, "tv", q, team],    // falsche Versuche und Sperre
  bluff: (c: string, q: string, team: string) => ["quiz", c, "bl", q, team],            // erfundene Erklärung eines Teams
  hoeher: (c: string, q: string, pid: string) => ["quiz", c, "h", q, pid],              // Höher oder tiefer: Stand je Handy
};
const zaehler = (key: Deno.KvKey) => [key, Date.now(), { expireIn: ABLAUF }] as const;

/* ---------- Hilfen zum Ablauf ---------- */
const runde = (s: Spiel): Runde | null => RUNDE.get(s.runden[s.r]) ?? null;
// Beim Glücksrad gibt es eine Frage als Platzhalter, die Aufgabe kommt erst beim Drehen
const frage = (s: Spiel): Frage | null => { const rd = runde(s); return rd ? rd.fragen[rd.art === "rad" ? 0 : s.f] ?? null : null; };
/* Züge am Glücksrad: jedes Team gleich oft, zusammen etwa sechs */
function radZuege(s: Spiel) { const n = Math.max(1, (s.radReihe?.length || s.teams.length)); return n * Math.max(1, Math.round(RAD.zuege / n)); }
const fragenZahl = (s: Spiel, rd: Runde) => (rd.art === "rad" ? radZuege(s) : rd.fragen.length);
/* Wer beim Glücksrad gerade dran ist (reihum) */
const radTeam = (s: Spiel) => { const reihe = s.radReihe?.length ? s.radReihe : s.teams; return reihe.length ? reihe[s.f % reihe.length] : null; };
const qKey = (s: Spiel) => `${s.runden[s.r]}-${s.f}`;
const dauerMs = (s: Spiel) => {
  // Glücksrad: Die Uhr läuft erst nach dem Drehen, je nach Feld unterschiedlich lang
  if (runde(s)?.art === "rad") return s.rad?.typ ? (RAD.dauer[s.rad.typ] + s.zusatz) * 1000 : 3600000;
  return ((s.bl?.teil === "waehlen" ? BLUFF.waehlen : runde(s)?.dauer ?? 20) + s.zusatz) * 1000;
};
const istBuzzer = (s: Spiel) => runde(s)?.art === "buzzer";
/* Neue Frage: Uhr auf null, bei Buzzerfragen ein frischer Durchgang, der erst mit 3-2-1 losgeht */
function frageStarten(s: Spiel, jetzt: number) {
  s.phase = "frage"; s.start = jetzt; s.zusatz = 0;
  if (istBuzzer(s)) s.bz = { q: qKey(s), versuch: 0, frei: 0, raus: [], richtig: null };
  else delete s.bz;
  if (runde(s)?.art === "bluff") s.bl = { q: qKey(s), teil: "schreiben" };
  else delete s.bl;
  if (runde(s)?.art === "rad") s.rad = { q: qKey(s), team: radTeam(s), pid: null, typ: null, a: -1, feld: 0, gedreht: 0, wertung: null };
  else delete s.rad;
}
/* Glücksrad drehen: ein Feld, dessen Art noch freie Aufgaben hat, daraus eine Aufgabe; bei Erklären, Pantomime und
   Summen eine Person aus dem Team (wer noch nicht vorne war, zuerst). Nochmal drehen legt die Aufgabe zurück. */
function radDrehen(s: Spiel, rd: Runde, spieler: Spieler[], jetzt: number): string | null {
  const pool = rd.aufgaben ?? [], weg = new Set(s.radWeg ?? []), jetzige = s.rad?.a ?? -1;
  const frei = (typ: RadTyp) => pool.map((_, i) => i).filter((i) => pool[i].typ === typ && !weg.has(i) && i !== jetzige);
  const felder = RAD.felder.map((_, i) => i).filter((i) => frei(RAD.felder[i]).length > 0);
  if (!felder.length) return "Alle Aufgaben waren schon dran.";
  const feld = felder[Math.floor(Math.random() * felder.length)], typ = RAD.felder[feld];
  const kandidaten = frei(typ), a = kandidaten[Math.floor(Math.random() * kandidaten.length)];
  const team = radTeam(s);
  let pid: string | null = null;
  if (typ !== "quiz") {
    const leute = spieler.filter((x) => x.team === team), vorne = new Set(s.radVorne ?? []);
    const zuerst = leute.filter((x) => !vorne.has(x.pid) && x.pid !== s.rad?.pid);
    const wahl = zuerst.length ? zuerst : leute;
    pid = wahl.length ? wahl[Math.floor(Math.random() * wahl.length)].pid : null;
  }
  s.rad = { q: qKey(s), team, pid, typ, a, feld, gedreht: jetzt, wertung: null };
  s.start = jetzt + RAD.drehMs; s.zusatz = 0;
  return null;
}
function frageNr(s: Spiel) {
  let nr = 0, von = 0;
  s.runden.forEach((id, i) => {
    const rr = RUNDE.get(id), n = rr ? fragenZahl(s, rr) : 0;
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
/* Spiele aus der ersten Fassung (ohne Modus und Punktesumme) laufen als Teamspiel weiter */
function normalisiere(s: Spiel): Spiel {
  s.modus ??= "teams";
  s.teams ??= [];
  s.punkte ??= {};
  s.korrektur ??= {};
  s.geloest ??= [];
  s.lauf ??= 0;
  return s;
}
const einheiten = (s: Spiel, spieler: Spieler[]) => (s.modus === "teams" ? s.teams : spieler.map((x) => x.pid));
function farbeVon(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return FARBEN[h % FARBEN.length];
}
/* Spitznamen: Steuerzeichen und spitze Klammern raus, Leerraum zusammenziehen, höchstens 16 Zeichen */
function bereinigeText(x: unknown, max: number): string {
  if (typeof x !== "string") return "";
  const roh = x.normalize("NFC").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]/g, " ").replace(/\s+/g, " ").trim();
  return Array.from(roh).slice(0, max).join("").trim();
}
const bereinigeName = (x: unknown) => bereinigeText(x, NAME_MAX);
const nameSchluessel = (n: string) => n.toLocaleLowerCase("de-DE").replace(/\s+/g, " ");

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
    const fest = a.filter((x, i) => x === i).length;
    if (n < 3 || versuch > 60 || (!umgekehrt && laengsteFolge(a) <= Math.ceil(n / 2) && fest <= 1)) return a;
  }
}
const saat = (s: Spiel) => `${s.code}/${qKey(s)}`;

/* Entfernung zweier Punkte auf der Erde in km (Haversine, Erdradius 6371 km) */
function km(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}
const geoOk = (w: unknown): w is number[] => Array.isArray(w) && w.length === 2 && w.every((x) => typeof x === "number" && Number.isFinite(x)) &&
  Math.abs(w[0]) <= 85 && Math.abs(w[1]) <= 180;

/* Bild-Detektiv: Höhe des Ausschnitts in Einheiten (die Breite ist immer 1000) */
function detektivHoehe(fr: Frage): number {
  const [w, h] = fr.format ?? [4, 3], [x0, y0, x1, y1] = fr.zuschnitt ?? [0, 0, 1, 1];
  return Math.round((DETEKTIV.b * (y1 - y0) * h) / ((x1 - x0) * w) * 10) / 10;
}
const detektivGrenze = (fr: Frage) => fr.grenze ?? DETEKTIV.grenze;
const detektivOk = (w: unknown, hoch: number): w is number[] => Array.isArray(w) && w.length === 2 &&
  w.every((x) => typeof x === "number" && Number.isFinite(x)) && w[0] >= 0 && w[0] <= DETEKTIV.b && w[1] >= 0 && w[1] <= hoch;
/* Bild-Detektiv: Abstand eines Tipps zum Zielfeld (0 = getroffen) */
function abstandZiel(z: Ziel, x: number, y: number): number {
  return Math.hypot(Math.max(0, Math.abs(x - z.x) - z.b / 2), Math.max(0, Math.abs(y - z.y) - z.h / 2));
}
/* Höher oder tiefer: Jedes Handy bekommt eine eigene Reihenfolge (fest je Quiz, Frage und Handy) */
const hoeherReihe = (s: Spiel, pid: string, n: number) => mischung(n, `${saat(s)}/${pid}`);

/* Wie gut liegt eine einzelne Antwort? anteil zwischen 0 und 1. zahl: beim Pumpen die meisten Tipps, bei
   „Was denkt die Klasse?“ der Ja-Anteil der Klasse in Prozent */
function bewerte(s: Spiel, rd: Runde, fr: Frage, w: number | number[], zahl = 0): Wertung {
  const maxTipps = zahl;
  const liste = Array.isArray(w) ? w : [];
  switch (rd.art) {
    case "urteil": {
      const karten = fr.karten ?? [];
      const richtig = karten.filter((p, i) => liste[i] === (p.ok ? 1 : 0)).length;
      return { anteil: karten.length ? richtig / karten.length : 0, richtig, von: karten.length };
    }
    case "reihenfolge": {
      const n = fr.schritte?.length ?? 0, a = mischung(n, saat(s));
      const folge = liste.length ? laengsteFolge(liste.map((j) => a[j])) : 0;
      return { anteil: n > 1 ? Math.max(0, folge - 1) / (n - 1) : 0, richtig: folge, von: n };
    }
    case "paare": {
      const n = fr.paare?.length ?? 0, a = mischung(n, saat(s));
      const richtig = liste.filter((j, i) => j >= 0 && a[j] === i).length;
      return { anteil: n ? richtig / n : 0, richtig, von: n };
    }
    case "toepfe": {
      const falsch = (fr.toepfe ?? []).reduce((sum, t, i) => sum + Math.abs((liste[i] ?? 0) - t.wert), 0) / 2;
      return { anteil: Math.max(0, 1 - falsch / FALSCH_ZU_VIEL), richtig: 0, von: 0, falsch };
    }
    case "reaktion": {
      const ms = typeof w === "number" ? w : 0;
      const anteil = ms > 0 ? Math.min(1, Math.max(0.1, (REAKT.langsam - ms) / (REAKT.langsam - REAKT.schnell))) : 0;
      return { anteil, richtig: 0, von: 0, wert: ms };
    }
    case "tippen": {
      const n = typeof w === "number" ? w : 0;
      return { anteil: maxTipps > 0 ? n / maxTipps : 0, richtig: 0, von: 0, wert: n };
    }
    case "geo": {
      if (!geoOk(w)) return { anteil: 0, richtig: 0, von: 1, wert: 0 };
      const d = km(w[0], w[1], fr.lat ?? 0, fr.lon ?? 0);
      return { anteil: Math.exp(-d / GEO_KM), richtig: d <= 50 ? 1 : 0, von: 1, wert: Math.round(d) };
    }
    case "jahr": {
      if (typeof w !== "number" || !Number.isFinite(w)) return { anteil: 0, richtig: 0, von: 1, wert: 0 };
      const d = Math.abs(Math.round(w) - (fr.jahr ?? 0));
      return { anteil: d >= JAHR.grenze ? 0 : Math.pow((JAHR.grenze - d) / JAHR.grenze, JAHR.kurve), richtig: d === 0 ? 1 : 0, von: 1, wert: d };
    }
    case "kurve": {
      const kv = fr.kurve;
      if (!kv || !Array.isArray(w)) return { anteil: 0, richtig: 0, von: 1, wert: 0 };
      const echt = kv.y.slice(kv.bekannt);
      const fehler = echt.reduce((summe, y, i) => summe + Math.abs((liste[i] ?? kv.min) - y), 0) / Math.max(echt.length, 1);
      const anteil = Math.max(0, 1 - fehler / (kv.max - kv.min) / KURVE.grenze);
      return { anteil, richtig: anteil >= 0.9 ? 1 : 0, von: 1, wert: Math.round(fehler * 10 ** (kv.stellen + 1)) / 10 ** (kv.stellen + 1) };
    }
    case "detektiv": {
      if (!fr.ziel || !detektivOk(w, detektivHoehe(fr))) return { anteil: 0, richtig: 0, von: 1, wert: 0 };
      const d = abstandZiel(fr.ziel, w[0], w[1]);
      return { anteil: d === 0 ? 1 : Math.max(0, 1 - d / detektivGrenze(fr)), richtig: d === 0 ? 1 : 0, von: 1, wert: Math.round(d) };
    }
    case "meinung": {
      if (!Array.isArray(w) || w.length !== 2) return { anteil: 0, richtig: 0, von: 1, wert: 0 };
      const d = Math.abs(w[1] - zahl);
      return { anteil: Math.max(0, 1 - d / MEINUNG.grenze), richtig: d <= 5 ? 1 : 0, von: 1, wert: d };
    }
    case "bluff": {
      const o = typeof w === "number" ? s.bl?.optionen?.[w] : undefined;
      const ok = !!o && !o.weg && o.team === null;
      return { anteil: ok ? 1 : 0, richtig: ok ? 1 : 0, von: 1 };
    }
    case "hoeher": {
      const n = typeof w === "number" ? w : 0;
      return { anteil: Math.min(1, n / HOEHER.ziel), richtig: n >= HOEHER.ziel ? 1 : 0, von: 1, wert: n };
    }
    default: {
      const ok = w === fr.richtig;
      return { anteil: ok ? 1 : 0, richtig: ok ? 1 : 0, von: 1 };
    }
  }
}

/* Auswertung einer Frage je Einheit (Team oder Spieler): anteilig danach, wie gut die Mitglieder lagen.
   Beim Schätzen zählt der Median jeder Einheit: Teams bekommen 15, 10, 6, 3, 1 Punkte, einzeln gibt es
   15 Punkte für den nächsten Tipp und dann gleichmäßig weniger bis 1 Punkt. */
function auswerten(s: Spiel, rd: Runde, fr: Frage, antworten: Antwort[], spieler: Spieler[], extra?: { tresor?: TresorEintrag[]; hoeher?: HoeherStand[] }): Ergebnis {
  const ids = einheiten(s, spieler);
  const teams: Record<string, TeamErgebnis> = {};
  for (const id of ids) teams[id] = { n: 0, richtig: 0, punkte: 0 };
  for (const sp of spieler) if (teams[sp.team]) teams[sp.team].n++;
  const e: Ergebnis = { teams, antworten: antworten.length };
  if (rd.art === "tresor") {
    // Rangpunkte: Das schnellste Team bekommt 10, dann 8, 6, 5, 4, 3. Wer den Tresor nicht knackt, bekommt nichts.
    const liste = [...(extra?.tresor ?? [])].filter((t) => teams[t.team]).sort((a, b) => a.zeit - b.zeit || a.ts - b.ts);
    e.tresor = liste.map((t, i) => ({ team: t.team, zeit: t.zeit, versuche: t.versuche, platz: i + 1 }));
    liste.forEach((t, i) => { teams[t.team].punkte = TRESOR.punkte[i] ?? 2; teams[t.team].richtig = 1; teams[t.team].platz = i + 1; });
    e.antworten = liste.length;
    return e;
  }
  // Im Teamspiel steht jedes Team nur einmal in der Bestenliste (mit seinem besten Handy)
  const nurBeste = (l: Bestwert[]) => (s.modus === "teams" ? l.filter((w, i) => l.findIndex((x) => x.id === w.id) === i) : l);
  // Anteilige Punkte: Schnitt der Handys einer Einheit (wer nicht mitmacht, zählt mit 0)
  const anteilig = (summe2: Record<string, number>, beantw: Record<string, number>) => {
    for (const id of ids) {
      const n = Math.max(teams[id].n, beantw[id] ?? 0);
      teams[id].n = n;
      teams[id].anteil = n ? (summe2[id] ?? 0) / n : 0;
      teams[id].punkte = n ? Math.round((10 * (summe2[id] ?? 0)) / n) : 0;
    }
  };
  if (rd.art === "bluff") {
    // Echte Erklärung gefunden: Anteil der Handys im Team. Reingelegt: Stimmen anderer Teams für die eigene Erklärung.
    const opts = s.bl?.optionen ?? [];
    const stimmen = opts.map(() => 0), erkannt: Record<string, number> = {}, reingelegt: Record<string, number> = {}, beantw: Record<string, number> = {};
    for (const a of antworten) {
      const o = typeof a.w === "number" ? opts[a.w] : undefined;
      if (!o || o.weg || o.team === a.team) continue;
      stimmen[a.w as number]++;
      if (o.team !== null) reingelegt[o.team] = (reingelegt[o.team] ?? 0) + 1;
      if (!teams[a.team]) continue;
      beantw[a.team] = (beantw[a.team] ?? 0) + 1;
      if (o.team === null) { erkannt[a.team] = (erkannt[a.team] ?? 0) + 1; teams[a.team].richtig++; }
    }
    for (const id of ids) {
      const n = Math.max(teams[id].n, beantw[id] ?? 0);
      teams[id].n = n;
      teams[id].anteil = n ? (erkannt[id] ?? 0) / n : 0;
      teams[id].punkte = Math.round(BLUFF.erkannt * teams[id].anteil!) + Math.min(BLUFF.maxStimmen, BLUFF.proStimme * (reingelegt[id] ?? 0));
    }
    e.bluff = { optionen: opts.map((o, i) => ({ text: o.text, team: o.team, stimmen: stimmen[i], weg: !!o.weg })) };
    return e;
  }
  if (rd.art === "hoeher") {
    // Serie je Handy: Wer bei Zeitablauf noch spielt, bekommt seine Serie bis dahin
    const stand = new Map<string, HoeherStand>();
    for (const x of extra?.hoeher ?? []) stand.set(x.pid, x);
    for (const a of antworten) if (typeof a.w === "number" && !stand.has(a.pid)) stand.set(a.pid, { pid: a.pid, team: a.team, schritt: 0, serie: a.w, aus: true, fertig: false, ts: a.ts });
    const summe2: Record<string, number> = {}, beantw: Record<string, number> = {}, tipps: Bestwert[] = [];
    e.serien = [];
    for (const x of stand.values()) {
      const wt = bewerte(s, rd, fr, x.serie);
      e.serien.push([x.team, x.serie]);
      tipps.push({ id: x.team, pid: x.pid, wert: x.serie });
      if (!teams[x.team]) continue;
      beantw[x.team] = (beantw[x.team] ?? 0) + 1;
      summe2[x.team] = (summe2[x.team] ?? 0) + wt.anteil;
      if (wt.richtig) teams[x.team].richtig++;
    }
    anteilig(summe2, beantw);
    tipps.sort((a, b) => b.wert - a.wert);
    e.top = nurBeste(tipps).slice(0, 5);
    e.schnittSerie = tipps.length ? Math.round((tipps.reduce((x, y) => x + y.wert, 0) / tipps.length) * 10) / 10 : null;
    e.antworten = stand.size;
    return e;
  }
  if (rd.art === "detektiv") {
    const summe2: Record<string, number> = {}, beantw: Record<string, number> = {}, tipps: Bestwert[] = [];
    e.taps = []; e.treffer = 0;
    const hoch = detektivHoehe(fr);
    for (const a of antworten) {
      const wt = bewerte(s, rd, fr, a.w);
      if (detektivOk(a.w, hoch)) {
        if (e.taps.length < 120) e.taps.push([a.team, a.w[0], a.w[1], wt.wert ?? 0]);
        tipps.push({ id: a.team, pid: a.pid, wert: wt.wert ?? 0 });
        if (wt.richtig) e.treffer++;
      }
      if (!teams[a.team]) continue;
      beantw[a.team] = (beantw[a.team] ?? 0) + 1;
      summe2[a.team] = (summe2[a.team] ?? 0) + wt.anteil;
      if (wt.richtig) teams[a.team].richtig++;
    }
    anteilig(summe2, beantw);
    tipps.sort((a, b) => a.wert - b.wert);
    e.top = nurBeste(tipps).slice(0, 5);
    return e;
  }
  if (rd.art === "meinung") {
    // Meinungen zählen nur zusammen (Ja-Anteil), einzeln bleibt nur die Schätzung sichtbar
    const gueltig = antworten.filter((a) => Array.isArray(a.w) && a.w.length === 2);
    const ja = gueltig.filter((a) => (a.w as number[])[0] === 1).length;
    const prozent = gueltig.length ? Math.round((100 * ja) / gueltig.length) : null;
    const summe2: Record<string, number> = {}, beantw: Record<string, number> = {}, tipps: Bestwert[] = [];
    const schaetzungen: [string, number, number][] = [];
    for (const a of gueltig) {
      const wt = bewerte(s, rd, fr, a.w, prozent ?? 0);
      if (schaetzungen.length < 120) schaetzungen.push([a.team, (a.w as number[])[1], wt.wert ?? 0]);
      tipps.push({ id: a.team, pid: a.pid, wert: wt.wert ?? 0 });
      if (!teams[a.team]) continue;
      beantw[a.team] = (beantw[a.team] ?? 0) + 1;
      summe2[a.team] = (summe2[a.team] ?? 0) + wt.anteil;
      if (wt.richtig) teams[a.team].richtig++;
    }
    anteilig(summe2, beantw);
    tipps.sort((a, b) => a.wert - b.wert);
    e.top = nurBeste(tipps).slice(0, 5);
    e.meinung = { ja, nein: gueltig.length - ja, prozent, schaetzungen,
      schnitt: gueltig.length ? Math.round(gueltig.reduce((x, a) => x + (a.w as number[])[1], 0) / gueltig.length) : null };
    return e;
  }
  if (rd.art === "jahr" || rd.art === "kurve") {
    // Wie bei „Wo bin ich?“: anteilig, wie nah jede Antwort lag; dazu alle Tipps für den Beamer
    const ids2 = new Set(ids), summe2: Record<string, number> = {}, beantw: Record<string, number> = {};
    const tipps: Bestwert[] = [];
    const reihen: number[][] = [];
    if (rd.art === "jahr") e.jahre = []; else e.kurven = [];
    for (const a of antworten) {
      const wt = bewerte(s, rd, fr, a.w);
      if (rd.art === "jahr" && typeof a.w === "number") e.jahre!.push([a.team, a.w, wt.wert ?? 0]);
      if (rd.art === "kurve" && Array.isArray(a.w)) { reihen.push(a.w); if (e.kurven!.length < KURVE.maxLinien) e.kurven!.push([a.team, a.w]); }
      tipps.push({ id: a.team, pid: a.pid, wert: wt.wert ?? 0 });
      if (!ids2.has(a.team)) continue;
      beantw[a.team] = (beantw[a.team] ?? 0) + 1;
      summe2[a.team] = (summe2[a.team] ?? 0) + wt.anteil;
      if (wt.richtig) teams[a.team].richtig++;
    }
    for (const id of ids) {
      const n = Math.max(teams[id].n, beantw[id] ?? 0);
      teams[id].n = n;
      teams[id].anteil = n ? (summe2[id] ?? 0) / n : 0;
      teams[id].punkte = n ? Math.round((10 * (summe2[id] ?? 0)) / n) : 0;
    }
    tipps.sort((a, b) => a.wert - b.wert);
    e.top = (s.modus === "teams" ? tipps.filter((w, i) => tipps.findIndex((x) => x.id === w.id) === i) : tipps).slice(0, 5);
    const schnitt = tipps.length ? tipps.reduce((x, y) => x + y.wert, 0) / tipps.length : null;
    if (rd.art === "jahr") e.schnittJahre = schnitt === null ? null : Math.round(schnitt * 10) / 10;
    else {
      const kv = fr.kurve!, st = 10 ** kv.stellen;
      e.schnittFehler = schnitt === null ? null : Math.round(schnitt * st * 10) / (st * 10);
      e.median = reihen.length ? kv.y.slice(kv.bekannt).map((_, i) => Math.round((median(reihen.map((r) => r[i])) ?? 0) * st) / st) : [];
    }
    return e;
  }
  if (rd.art === "rad") {
    // Glücksrad: Punkte nur für das Team am Zug, wenn die Lehrkraft „richtig“ gedrückt hat
    const z = s.rad;
    if (z?.wertung === "richtig" && z.team && teams[z.team]) { teams[z.team].punkte = RAD.punkte; teams[z.team].richtig = 1; }
    e.rad = { team: z?.team ?? null, typ: z?.typ ?? null, wertung: z?.wertung ?? null };
    return e;
  }
  if (rd.art === "buzzer") {
    // Punkte nur für das Team, dessen Antwort die Lehrkraft als richtig gewertet hat
    const w = s.bz?.richtig ?? null;
    if (w && teams[w]) { teams[w].punkte = BUZZ.punkte; teams[w].richtig = 1; }
    e.buzz = { richtig: w, raus: [...(s.bz?.raus ?? [])] };
    return e;
  }
  if (rd.art === "schaetzen") {
    const tipps: Record<string, number[]> = {};
    for (const a of antworten) if (teams[a.team] && typeof a.w === "number") (tipps[a.team] ??= []).push(a.w);
    for (const id of ids) teams[id].tipp = median(tipps[id] ?? []);
    const mitTipp = ids.filter((id) => teams[id].tipp !== null);
    const abstand = (id: string) => Math.abs((teams[id].tipp as number) - (fr.wert ?? 0));
    mitTipp.sort((a, b) => abstand(a) - abstand(b));
    mitTipp.forEach((id, i) => {
      const platz = i > 0 && abstand(id) === abstand(mitTipp[i - 1]) ? teams[mitTipp[i - 1]].platz! : i + 1;
      teams[id].platz = platz;
      teams[id].punkte = s.modus === "teams" ? SCHAETZ_PUNKTE[platz - 1] ?? 0
        : Math.max(1, Math.round(15 * (1 - (platz - 1) / mitTipp.length)));
    });
    for (const id of ids) teams[id].richtig = teams[id].platz === 1 ? 1 : 0;
    return e;
  }
  if (rd.art === "geo") {
    const ids2 = new Set(ids), summe2: Record<string, number> = {}, beantw: Record<string, number> = {};
    const tipps: Bestwert[] = [];
    e.pins = [];
    for (const a of antworten) {
      const wt = bewerte(s, rd, fr, a.w);
      if (geoOk(a.w)) { e.pins.push([a.team, a.w[0], a.w[1], wt.wert ?? 0]); tipps.push({ id: a.team, pid: a.pid, wert: wt.wert ?? 0 }); }
      if (!ids2.has(a.team)) continue;
      beantw[a.team] = (beantw[a.team] ?? 0) + 1;
      summe2[a.team] = (summe2[a.team] ?? 0) + wt.anteil;
      if (wt.richtig) teams[a.team].richtig++;
    }
    for (const id of ids) {
      const n = Math.max(teams[id].n, beantw[id] ?? 0);
      teams[id].n = n;
      teams[id].anteil = n ? (summe2[id] ?? 0) / n : 0;
      teams[id].punkte = n ? Math.round((10 * (summe2[id] ?? 0)) / n) : 0;
    }
    tipps.sort((a, b) => a.wert - b.wert);
    e.top = (s.modus === "teams" ? tipps.filter((w, i) => tipps.findIndex((x) => x.id === w.id) === i) : tipps).slice(0, 5);
    e.schnittKm = tipps.length ? Math.round(tipps.reduce((x, y) => x + y.wert, 0) / tipps.length) : null;
    return e;
  }
  const mini = MINI.includes(rd.art);
  if (!mini) e.verteilung = new Array((fr.optionen ?? []).length).fill(0);
  if (rd.art === "urteil") e.karten = (fr.karten ?? []).map(() => ({ richtig: 0, ja: 0, nein: 0 }));
  if (rd.art === "paare") e.paare = (fr.paare ?? []).map(() => ({ richtig: 0, gesamt: 0 }));
  const maxTipps = rd.art === "tippen" ? Math.max(0, ...antworten.map((a) => (typeof a.w === "number" ? a.w : 0))) : 0;
  const topf = (fr.toepfe ?? []).map(() => 0);
  const beantwortet: Record<string, number> = {}, summe: Record<string, number> = {};
  const werte: Bestwert[] = [];
  let perfekt = 0, alle = 0, bester: number | null = null;
  const nPaare = fr.paare?.length ?? 0, mPaare = rd.art === "paare" ? mischung(nPaare, saat(s)) : [];
  for (const a of antworten) {
    const wt = bewerte(s, rd, fr, a.w, maxTipps);
    alle += wt.anteil;
    if (e.verteilung && typeof a.w === "number" && a.w >= 0 && a.w < e.verteilung.length) e.verteilung[a.w]++;
    if (Array.isArray(a.w)) {
      const liste = a.w;
      if (e.karten) (fr.karten ?? []).forEach((p, i) => {
        if (liste[i] === 1) e.karten![i].ja++; else if (liste[i] === 0) e.karten![i].nein++;
        if (liste[i] === (p.ok ? 1 : 0)) e.karten![i].richtig++;
      });
      if (e.paare) liste.forEach((j, i) => {
        if (i >= nPaare || j < 0) return;
        e.paare![i].gesamt++;
        if (mPaare[j] === i) e.paare![i].richtig++;
      });
      if ((rd.art === "reihenfolge" || rd.art === "paare") && wt.richtig === wt.von && wt.von > 0) perfekt++;
      if (rd.art === "toepfe") {
        liste.forEach((x, i) => { if (i < topf.length) topf[i] += x; });
        bester = bester === null ? wt.falsch! : Math.min(bester, wt.falsch!);
      }
    } else if ((rd.art === "reaktion" || rd.art === "tippen") && typeof a.w === "number" && a.w > 0) {
      werte.push({ id: a.team, pid: a.pid, wert: a.w });
    }
    if (!teams[a.team]) continue;
    beantwortet[a.team] = (beantwortet[a.team] ?? 0) + 1;
    summe[a.team] = (summe[a.team] ?? 0) + wt.anteil;
    if (wt.anteil === 1) teams[a.team].richtig++;
  }
  for (const id of ids) {
    const n = Math.max(teams[id].n, beantwortet[id] ?? 0);
    teams[id].n = n;
    teams[id].anteil = n ? (summe[id] ?? 0) / n : 0;
    teams[id].punkte = n ? Math.round((10 * (summe[id] ?? 0)) / n) : 0;
  }
  if (mini) e.schnitt = antworten.length ? alle / antworten.length : 0;
  if (rd.art === "reihenfolge" || rd.art === "paare") e.perfekt = perfekt;
  // Im Teamspiel steht jedes Team nur einmal in der Bestenliste (mit seinem besten Handy)
  const einmalJeTeam = (l: Bestwert[]) => (s.modus === "teams" ? l.filter((w, i) => l.findIndex((x) => x.id === w.id) === i) : l);
  if (rd.art === "reaktion") {
    werte.sort((a, b) => a.wert - b.wert);
    e.bestzeit = werte.length ? werte[0].wert : null;
    e.schnittMs = werte.length ? Math.round(werte.reduce((x, y) => x + y.wert, 0) / werte.length) : null;
    e.top = einmalJeTeam(werte).slice(0, 5);
  }
  if (rd.art === "tippen") {
    werte.sort((a, b) => b.wert - a.wert);
    e.maxTipps = maxTipps;
    e.schnittTipps = werte.length ? Math.round(werte.reduce((x, y) => x + y.wert, 0) / werte.length) : 0;
    e.top = einmalJeTeam(werte).slice(0, 5);
  }
  if (rd.art === "toepfe") {
    const mittel = topf.map((x) => (antworten.length ? Math.round(x / antworten.length) : 0));
    if (mittel.length && antworten.length) mittel[mittel.length - 1] = (fr.summe ?? 0) - mittel.slice(0, -1).reduce((a, b) => a + b, 0);
    e.toepfe = antworten.length ? mittel : [];
    e.bester = bester;
  }
  return e;
}

/* ---------- Zwischenspeicher dieser Instanz ---------- */
type Zeitwert<T> = { zeit: number; wert: T };
const spielCache = new Map<string, Zeitwert<Spiel | null>>();
const versionCache = new Map<string, Zeitwert<{ vs: string | null; va: string | null }>>();
const spielerCache = new Map<string, { vs: string | null; liste: Spieler[]; zeit: number }>();
const antwortCache = new Map<string, { va: string | null; liste: Antwort[]; zeit: number }>();
const ergebnisCache = new Map<string, { zeit: number; wert: Ergebnis }>();
function aufraeumen() {
  const grenze = Date.now() - ABLAUF;
  for (const m of [spielCache, versionCache, spielerCache, antwortCache, ergebnisCache, geraetCache, buzzCache, tresorCache, versuchCache, bluffCache, hoeherCache] as Map<string, { zeit: number }>[]) {
    for (const [c, x] of m) if (x.zeit < grenze) m.delete(c);
  }
}
async function holeSpiel(kv: Deno.Kv, code: string): Promise<Spiel | null> {
  if (!codeOk(code)) return null;
  const roh = (await kv.get<Spiel>(k.spiel(code))).value;
  const s = roh ? normalisiere(roh) : null;
  spielCache.set(code, { zeit: Date.now(), wert: s });
  return s;
}
async function spielGecacht(kv: Deno.Kv, code: string): Promise<Spiel | null> {
  const c = spielCache.get(code);
  if (c && Date.now() - c.zeit < CACHE_MS) return c.wert;
  return await holeSpiel(kv, code);
}
async function versionen(kv: Deno.Kv, code: string, frisch = false) {
  const c = versionCache.get(code);
  if (!frisch && c && Date.now() - c.zeit < CACHE_MS) return c.wert;
  const [vs, va] = await kv.getMany([k.vSpieler(code), k.vAntworten(code)]);
  const wert = { vs: vs.versionstamp, va: va.versionstamp };
  versionCache.set(code, { zeit: Date.now(), wert });
  return wert;
}
async function alleSpieler(kv: Deno.Kv, code: string, frisch = false): Promise<Spieler[]> {
  const { vs } = await versionen(kv, code, frisch);
  const c = spielerCache.get(code);
  if (c && c.vs === vs) return c.liste;
  const liste: Spieler[] = [];
  for await (const e of kv.list<Spieler>({ prefix: ["quiz", code, "s"] })) liste.push(e.value);
  liste.sort((a, b) => a.ts - b.ts);
  spielerCache.set(code, { vs, liste, zeit: Date.now() });
  return liste;
}
async function alleAntworten(kv: Deno.Kv, code: string, q: string, frisch = false): Promise<Antwort[]> {
  const { va } = await versionen(kv, code, frisch);
  const schluessel = `${code}/${q}`;
  const c = antwortCache.get(schluessel);
  if (c && c.va === va) return c.liste;
  const liste: Antwort[] = [];
  for await (const e of kv.list<Antwort>({ prefix: ["quiz", code, "a", q] })) liste.push(e.value);
  antwortCache.set(schluessel, { va, liste, zeit: Date.now() });
  return liste;
}
async function holeErgebnis(kv: Deno.Kv, s: Spiel, q: string): Promise<Ergebnis | null> {
  const schluessel = `${s.code}/${s.lauf}/${q}`;
  const c = ergebnisCache.get(schluessel);
  if (c) return c.wert;
  const e = (await kv.get<Ergebnis>(k.ergebnis(s.code, q))).value;
  if (e) ergebnisCache.set(schluessel, { zeit: Date.now(), wert: e });
  return e;
}
/* ---------- Buzzer ---------- */
const geraetCache = new Map<string, { zeit: number; liste: Geraet[] }>();
const buzzCache = new Map<string, { zeit: number; liste: BuzzEintrag[] }>();
async function alleGeraete(kv: Deno.Kv, code: string, frisch = false): Promise<Geraet[]> {
  const c = geraetCache.get(code);
  if (!frisch && c && Date.now() - c.zeit < 1000) return c.liste;
  const liste: Geraet[] = [];
  for await (const e of kv.list<Geraet>({ prefix: ["quiz", code, "b"] })) liste.push(e.value);
  geraetCache.set(code, { zeit: Date.now(), liste });
  return liste;
}
async function buzzListe(kv: Deno.Kv, code: string, q: string, v: number, frisch = false): Promise<BuzzEintrag[]> {
  const schluessel = `${code}/${q}/${v}`, c = buzzCache.get(schluessel);
  if (!frisch && c && Date.now() - c.zeit < 150) return c.liste;
  const liste: BuzzEintrag[] = [];
  for await (const e of kv.list<BuzzEintrag>({ prefix: ["quiz", code, "z", q, v] })) liste.push(e.value);
  buzzCache.set(schluessel, { zeit: Date.now(), liste });
  return liste;
}
/* Wer war zuerst? Es zählt die am Gerät gemessene Reaktionszeit, aber nur von Buzzen, die bis 0,4 Sekunden nach
   dem ersten gültigen Buzz ankommen. Danach steht der Sieger fest und kann nicht mehr kippen. Haben alle übrigen
   Teams gebuzzert (oder einen Fehlstart), steht er sofort fest. */
function buzzLage(s: Spiel, liste: BuzzEintrag[], jetzt: number) {
  const bz = s.bz, leer = { sieger: null as string | null, entschieden: false, um: 0, erster: 0 };
  if (!bz || !bz.frei || bz.richtig) return leer;
  const gueltig = liste.filter((b) => !b.fehl && !bz.raus.includes(b.team));
  if (!gueltig.length) return leer;
  const erster = Math.min(...gueltig.map((b) => b.ts)), schluss = erster + BUZZ.fenster;
  const imFenster = gueltig.filter((b) => b.ts <= schluss).sort((a, b) => a.ms - b.ms || a.ts - b.ts);
  const offen = s.teams.filter((t) => !bz.raus.includes(t) && !liste.some((b) => b.team === t));
  const alleDa = offen.length === 0;
  const entschieden = alleDa || jetzt >= schluss;
  const um = alleDa ? Math.min(schluss, Math.max(...gueltig.map((b) => b.ts))) : schluss;
  return { sieger: entschieden ? imFenster[0].team : null, entschieden, um, erster };
}
/* Für Beamer und Buzzer: Stand der laufenden Buzzerfrage */
async function buzzStand(kv: Deno.Kv, s: Spiel) {
  if (!istBuzzer(s) || !s.bz || (s.phase !== "frage" && s.phase !== "aufloesung")) return null;
  const bz = s.bz, liste = await buzzListe(kv, s.code, bz.q, bz.versuch);
  const lage = buzzLage(s, liste, Date.now());
  const sortiert = [...liste].sort((a, b) => Number(a.fehl) - Number(b.fehl) || a.ms - b.ms || a.ts - b.ts);
  return { versuch: bz.versuch, frei: bz.frei, raus: bz.raus, richtig: bz.richtig, sieger: lage.sieger,
    entschieden: lage.entschieden, um: lage.um, beraten: BUZZ.beraten, punkte: BUZZ.punkte,
    liste: sortiert.map((b) => ({ team: b.team, ms: b.ms, fehl: b.fehl, spaet: !b.fehl && !!lage.erster && b.ts > lage.erster + BUZZ.fenster })) };
}
const hatBuzzer = (s: Spiel) => s.modus === "teams" && s.runden.some((id) => RUNDE.get(id)?.art === "buzzer");

/* ---------- Team-Tresor ---------- */
const tresorCache = new Map<string, { zeit: number; liste: TresorEintrag[] }>();
const versuchCache = new Map<string, { zeit: number; liste: Record<string, { n: number; bis: number }> }>();
async function tresorListe(kv: Deno.Kv, code: string, q: string, frisch = false): Promise<TresorEintrag[]> {
  const schluessel = `${code}/${q}`, c = tresorCache.get(schluessel);
  if (!frisch && c && Date.now() - c.zeit < CACHE_MS) return c.liste;
  const liste: TresorEintrag[] = [];
  for await (const e of kv.list<TresorEintrag>({ prefix: ["quiz", code, "t", q] })) liste.push(e.value);
  liste.sort((a, b) => a.zeit - b.zeit || a.ts - b.ts);
  tresorCache.set(schluessel, { zeit: Date.now(), liste });
  return liste;
}
async function tresorVersuche(kv: Deno.Kv, code: string, q: string, frisch = false) {
  const schluessel = `${code}/${q}`, c = versuchCache.get(schluessel);
  if (!frisch && c && Date.now() - c.zeit < CACHE_MS) return c.liste;
  const liste: Record<string, { n: number; bis: number }> = {};
  for await (const e of kv.list<{ n: number; bis: number }>({ prefix: ["quiz", code, "tv", q] })) liste[String(e.key[4])] = e.value;
  versuchCache.set(schluessel, { zeit: Date.now(), liste });
  return liste;
}
/* Welche Hinweise zeigt dieses Handy? Die Handys eines Teams in der Reihenfolge, in der sie dazukamen. Hat das Team
   weniger Handys als Hinweise, bekommen manche mehrere; hat es mehr, kommen Hinweise doppelt vor. */
function meineHinweise(t: Tresor, spieler: Spieler[], ich: Spieler): number[] {
  const team = spieler.filter((x) => x.team === ich.team).sort((a, b) => a.ts - b.ts || a.pid.localeCompare(b.pid));
  const n = team.length, p = team.findIndex((x) => x.pid === ich.pid), k = t.hinweise.length;
  if (p < 0 || !n) return [];
  if (n >= k) return [p % k];
  return t.hinweise.map((_, i) => i).filter((i) => i % n === p);
}
const nurTeams = (r: Runde | undefined) => !!r && NUR_TEAMS.includes(r.art);

/* ---------- Bluffen und Höher oder tiefer ---------- */
const bluffCache = new Map<string, { zeit: number; liste: BluffText[] }>();
const hoeherCache = new Map<string, { zeit: number; liste: HoeherStand[] }>();
async function bluffListe(kv: Deno.Kv, code: string, q: string, frisch = false): Promise<BluffText[]> {
  const schluessel = `${code}/${q}`, c = bluffCache.get(schluessel);
  if (!frisch && c && Date.now() - c.zeit < CACHE_MS) return c.liste;
  const liste: BluffText[] = [];
  for await (const e of kv.list<BluffText>({ prefix: ["quiz", code, "bl", q] })) liste.push(e.value);
  liste.sort((a, b) => a.ts - b.ts);
  bluffCache.set(schluessel, { zeit: Date.now(), liste });
  return liste;
}
async function hoeherListe(kv: Deno.Kv, code: string, q: string, frisch = false): Promise<HoeherStand[]> {
  const schluessel = `${code}/${q}`, c = hoeherCache.get(schluessel);
  if (!frisch && c && Date.now() - c.zeit < CACHE_MS) return c.liste;
  const liste: HoeherStand[] = [];
  for await (const e of kv.list<HoeherStand>({ prefix: ["quiz", code, "h", q] })) liste.push(e.value);
  hoeherCache.set(schluessel, { zeit: Date.now(), liste });
  return liste;
}
/* Höher oder tiefer: was ein Handy sieht (oben mit Zahl, unten ohne) */
function hoeherSicht(s: Spiel, kt: HoeherKette, pid: string, st: HoeherStand | null) {
  const n = kt.glieder.length, reihe = hoeherReihe(s, pid, n), schritt = Math.min(st?.schritt ?? 0, n - 1);
  const oben = kt.glieder[reihe[schritt]], unten = schritt + 1 < n ? kt.glieder[reihe[schritt + 1]] : null;
  return { schritt, serie: st?.serie ?? 0, aus: !!st?.aus, fertig: !!st?.fertig, max: n - 1,
    oben: { name: oben.name, e: oben.e, wert: oben.wert }, unten: unten ? { name: unten.name, e: unten.e } : null };
}

async function loescheAlles(kv: Deno.Kv, code: string, mitSpielern: boolean) {
  for (const schl of [...buzzCache.keys()]) if (schl.startsWith(`${code}/`)) buzzCache.delete(schl);
  for (const m of [tresorCache, versuchCache, bluffCache, hoeherCache] as Map<string, unknown>[]) for (const schl of [...m.keys()]) if (schl.startsWith(`${code}/`)) m.delete(schl);
  geraetCache.delete(code);
  for (const prefix of mitSpielern ? ["a", "e", "z", "t", "tv", "bl", "h", "s", "n", "b"] : ["a", "e", "z", "t", "tv", "bl", "h"]) {
    for await (const e of kv.list({ prefix: ["quiz", code, prefix] })) await kv.delete(e.key);
  }
  for (const [kk] of ergebnisCache) if (kk.startsWith(`${code}/`)) ergebnisCache.delete(kk);
}

/* ---------- Bestenliste ---------- */
type Zeile = { id: string; name: string; e: string; c: string; punkte: number; platz: number; mitglieder: number; beantwortet: number; korrektur: number;
  team?: string };
function rangliste(s: Spiel, spieler: Spieler[], antworten: Antwort[]): Zeile[] {
  const ids = einheiten(s, spieler);
  const zeilen: Zeile[] = ids.map((id) => {
    const p = (s.punkte[id] ?? 0) + (s.korrektur[id] ?? 0);
    const beantwortet = antworten.filter((a) => a.team === id).length;
    if (s.modus === "teams") {
      const t = TEAMS.find((x) => x.id === id)!;
      return { id, name: t.name, e: t.e, c: t.c, punkte: p, platz: 0, mitglieder: spieler.filter((x) => x.team === id).length,
        beantwortet, korrektur: s.korrektur[id] ?? 0 };
    }
    const sp = spieler.find((x) => x.pid === id);
    const name = sp?.name ?? "?";
    return { id, name, e: Array.from(name)[0]?.toLocaleUpperCase("de-DE") ?? "?", c: farbeVon(id), punkte: p, platz: 0, mitglieder: 1,
      beantwortet, korrektur: s.korrektur[id] ?? 0 };
  });
  zeilen.sort((a, b) => b.punkte - a.punkte || a.name.localeCompare(b.name, "de"));
  zeilen.forEach((z, i) => (z.platz = i > 0 && z.punkte === zeilen[i - 1].punkte ? zeilen[i - 1].platz : i + 1));
  return zeilen;
}
const kurzeZeile = ({ id, name, e, c, punkte, platz }: Zeile) => ({ id, name, e, c, punkte, platz });
/* Für sich mit Teamwertung: Bestenliste der Einzelnen, Bild und Farbe vom eigenen Team */
function einzelListe(s: Spiel, spieler: Spieler[]): Zeile[] {
  const zeilen: Zeile[] = spieler.filter((x) => x.name).map((x) => {
    const t = TEAMS.find((y) => y.id === x.team);
    return { id: x.pid, name: x.name!, e: t?.e ?? "?", c: t?.c ?? farbeVon(x.pid), punkte: s.einzelpunkte?.[x.pid] ?? 0, platz: 0, mitglieder: 1,
      beantwortet: 0, korrektur: 0, team: x.team };
  });
  zeilen.sort((a, b) => b.punkte - a.punkte || a.name.localeCompare(b.name, "de"));
  zeilen.forEach((z, i) => (z.platz = i > 0 && z.punkte === zeilen[i - 1].punkte ? zeilen[i - 1].platz : i + 1));
  return zeilen;
}
/* Für sich mit Teamwertung: Jedes Handy wird gewertet wie im Einzelspiel. Die Teampunkte dieser Frage sind der Schnitt
   pro Kopf (wer im Team nicht antwortet, zählt mit 0). Teamrunden (Buzzer, Glücksrad, Tresor, Bluff) zählen nur fürs Team. */
function mitEinzelwertung(s: Spiel, rd: Runde, fr: Frage, e: Ergebnis, antworten: Antwort[], spieler: Spieler[], extra?: { hoeher?: HoeherStand[] }) {
  const sicht: Spiel = { ...s, modus: "einzeln" };
  const ei = auswerten(sicht, rd, fr, antworten.map((a) => ({ ...a, team: a.pid })), spieler.map((x) => ({ ...x, team: x.pid })),
    extra?.hoeher ? { hoeher: extra.hoeher.map((x) => ({ ...x, team: x.pid })) } : undefined);
  e.einzeln = ei.teams;
  e.einzelTop = ei.top;
  for (const t of s.teams) {
    const leute = spieler.filter((x) => x.team === t);
    if (!e.teams[t]) continue;
    e.teams[t].punkte = leute.length ? Math.round(leute.reduce((n, x) => n + (ei.teams[x.pid]?.punkte ?? 0), 0) / leute.length) : 0;
  }
}

/* ---------- Antworten an Beamer und Handys ---------- */
function rundeOeffentlich(s: Spiel) {
  const rd = runde(s);
  if (!rd) return null;
  return { nr: s.r + 1, von: s.runden.length, id: rd.id, titel: rd.titel, regel: rd.regel, art: rd.art,
    zeichen: rd.zeichen, fragen: fragenZahl(s, rd), dauer: rd.dauer, mini: MINI.includes(rd.art), urteil: rd.urteil ?? null,
    motiv: rd.motiv ?? null, nurTeams: nurTeams(rd), paarWorte: rd.paarWorte ?? null,
    // Bild-Detektiv und Zoom-Rätsel mit Fotos: Die Fotos laden Beamer und Handys schon während der Rundenkarte vor
    bilder: rundenFotos(rd),
    felder: rd.art === "rad" ? RAD.felder : null, radPunkte: rd.art === "rad" ? RAD.punkte : null,
    radReihe: rd.art === "rad" ? (s.radReihe?.length ? s.radReihe : s.teams) : null };
}
function rundenFotos(rd: Runde): string[] | null {
  const fotos = rd.art === "detektiv" ? rd.fragen.map((f) => f.foto) : rd.art === "zoom" ? rd.fragen.map((f) => f.bild?.foto) : [];
  const liste = fotos.filter((x): x is string => !!x);
  return liste.length ? liste : null;
}
/* Die Handys bekommen die Lösung erst bei der Auflösung: kein Urteil an den Karten, keine richtige Reihenfolge,
   keine richtigen Paare. Bei Zeitstrahl und Paaren kennen sie nur die gemischte Reihenfolge und antworten mit
   Positionen darin. */
function frageOeffentlich(s: Spiel, mitLoesung: boolean) {
  const fr = frage(s), rd = runde(s);
  if (!fr || !rd) return null;
  const o: Record<string, unknown> = { nr: s.f + 1, von: fragenZahl(s, rd), text: fr.text, emoji: fr.emoji ?? null,
    optionen: fr.optionen ?? null, einheit: fr.einheit ?? null, art: rd.art, gesamt: frageNr(s) };
  if (rd.art === "zoom") o.bild = fr.bild;
  if (rd.art === "rad") {
    // Glücksrad: Eine Quizfrage sehen alle, einen Begriff zum Erklären, Vorspielen oder Summen nur der Beamer (zeigt ihn
    // erst bei der Auflösung) und das Handy der Person vorne (über den Zustand der Handys)
    const z = s.rad, auf = z && z.a >= 0 ? rd.aufgaben?.[z.a] : undefined;
    const offen = !!auf && (auf.typ === "quiz" || mitLoesung);
    Object.assign(o, { felder: RAD.felder, team: z?.team ?? radTeam(s), typ: z?.typ ?? null, feld: z?.gedreht ? z.feld : null,
      gedreht: z?.gedreht ?? 0, wertung: z?.wertung ?? null, mitPerson: !!z?.pid, punkte: RAD.punkte,
      aufgabe: offen ? auf!.text : null, antwort: offen && mitLoesung ? auf!.antwort ?? null : null,
      info: offen && mitLoesung ? auf!.info ?? null : null, quelle: offen && mitLoesung ? auf!.quelle ?? null : null });
  }
  if (rd.art === "urteil") o.karten = (fr.karten ?? []).map((p) => (mitLoesung ? { ...p } : { wer: p.wer, text: p.text }));
  if (rd.art === "reihenfolge") {
    const liste = fr.schritte ?? [], a = mischung(liste.length, saat(s));
    o.schritte = a.map((i) => liste[i].text);
    if (mitLoesung) Object.assign(o, { loesung: liste, rang: a });
  }
  if (rd.art === "paare") {
    const liste = fr.paare ?? [], a = mischung(liste.length, saat(s));
    o.links = liste.map((p) => p.links);
    o.rechts = a.map((i) => liste[i].rechts);
    if (mitLoesung) Object.assign(o, { loesungPaare: liste, rang: a });
  }
  if (rd.art === "tippen") o.fenster = TIPP_FENSTER;
  if (rd.art === "buzzer") Object.assign(o, { kat: fr.kat ?? null, team: !!fr.team, ...(mitLoesung ? { antwort: fr.antwort ?? null } : {}) });
  // Wann war das?: Die Handys bekommen nur die Spanne des Reglers; Foto und Jahr erst bei der Auflösung
  if (rd.art === "jahr") {
    Object.assign(o, { ab: fr.min ?? JAHR.von, bis: fr.max ?? JAHR.bis }); // „von“ ist schon die Zahl der Fragen
    if (mitLoesung) Object.assign(o, { foto: fr.foto ?? null, format: fr.format ?? null, ausschnitt: fr.ausschnitt ?? 0, jahr: fr.jahr ?? null });
  }
  // Kurve: Die Handys bekommen nur den bekannten Anfang, die ganze Kurve erst bei der Auflösung
  if (rd.art === "kurve" && fr.kurve) {
    const kv = fr.kurve;
    o.kurve = { x: kv.x, y: mitLoesung ? kv.y : kv.y.slice(0, kv.bekannt), bekannt: kv.bekannt, min: kv.min, max: kv.max,
      einheit: kv.einheit, stellen: kv.stellen, schritt: kv.schritt, hinweis: kv.hinweis ?? null };
  }
  // Tresor: Hinweise bekommt jedes Handy einzeln (siehe zustand), Code und Lösungsweg erst bei der Auflösung
  if (rd.art === "tresor" && fr.tresor) {
    const t = fr.tresor;
    o.tresor = { n: t.hinweise.length, stellen: t.code.length,
      ...(mitLoesung ? { code: t.code, weg: t.weg, hinweise: t.hinweise.map((h) => ({ zahl: h.zahl, text: hinweisText(h) })) } : {}) };
  }
  // Bild-Detektiv: Das Foto zeigen Beamer und Handys, die gesuchte Stelle kommt erst bei der Auflösung
  if (rd.art === "detektiv") {
    Object.assign(o, { foto: fr.foto ?? null, format: fr.format ?? null, zuschnitt: fr.zuschnitt ?? [0, 0, 1, 1], hoehe: detektivHoehe(fr),
      grenze: detektivGrenze(fr), ...(mitLoesung ? { ziel: fr.ziel ?? null } : {}) });
  }
  // Bluffen: In der Wahl nur die Texte ohne Teams; welche echt ist und wer was geschrieben hat, erst bei der Auflösung
  if (rd.art === "bluff") {
    Object.assign(o, { begriff: fr.begriff ?? null, teil: s.bl?.teil ?? "schreiben" });
    if (s.bl?.teil === "waehlen") o.wahl = (s.bl.optionen ?? []).map((x, i) => ({ i, text: x.text, weg: !!x.weg })).filter((x) => !x.weg);
    if (mitLoesung) o.erklaerung = fr.erklaerung ?? null;
  }
  // Höher oder tiefer: Jedes Handy holt sich sein Paar selbst (siehe zustand), alle Werte erst bei der Auflösung
  if (rd.art === "hoeher" && fr.kette) {
    const kt = fr.kette;
    o.kette = { verb: kt.verb, nach: kt.nach, vergleich: kt.vergleich, einheit: kt.einheit, n: kt.glieder.length, ziel: HOEHER.ziel,
      ...(mitLoesung ? { glieder: [...kt.glieder].sort((a, b) => b.wert - a.wert) } : {}) };
  }
  // Wo bin ich?: Das Foto zeigt nur der Beamer (der Dateiname verrät den Ort); Ort und Lösung erst bei der Auflösung
  if (rd.art === "geo" && mitLoesung) Object.assign(o, { foto: fr.foto ?? null, ort: fr.ort ?? null, lat: fr.lat ?? null, lon: fr.lon ?? null });
  if (rd.art === "toepfe") {
    o.toepfe = (fr.toepfe ?? []).map((t) => ({ name: t.name, sub: t.sub, farbe: t.farbe, ...(mitLoesung ? { wert: t.wert } : {}) }));
    o.summe = fr.summe ?? 0;
  }
  // Beim Glücksrad stehen Info und Quelle an der Aufgabe, nicht an der Platzhalter-Frage
  if (mitLoesung && rd.art !== "rad") Object.assign(o, { richtig: fr.richtig ?? null, wert: fr.wert ?? null, info: fr.info ?? null,
    quelle: fr.quelle ?? null, min: fr.min ?? null, max: fr.max ?? null });
  return o;
}
/* Namen zu den Bestwerten (Reaktionstest, Pumpen) und zur Schätzrangliste */
function mitNamen(liste: Zeile[], top: Bestwert[] | undefined) {
  return (top ?? []).map((t) => {
    const z = liste.find((x) => x.id === t.id);
    return { id: t.id, name: z?.name ?? "?", e: z?.e ?? "?", c: z?.c ?? FARBEN[0], wert: t.wert };
  });
}

async function lehrerStand(kv: Deno.Kv, s: Spiel) {
  const spieler = await alleSpieler(kv, s.code);
  const imSpiel = s.phase === "frage" || s.phase === "aufloesung";
  const antworten = imSpiel ? await alleAntworten(kv, s.code, qKey(s)) : [];
  const liste = rangliste(s, spieler, antworten);
  const ergebnis = s.phase === "aufloesung" ? await holeErgebnis(kv, s, qKey(s)) : null;
  // Buzzer-Geräte je Team (für Lobby, Rundenkarte und die laufende Buzzerfrage)
  let geraete: Record<string, number> | null = null;
  if (hatBuzzer(s) && ["lobby", "runde", "frage"].includes(s.phase)) {
    const g = await alleGeraete(kv, s.code);
    geraete = Object.fromEntries(s.teams.map((t) => [t, g.filter((x) => x.team === t).length]));
  }
  // Team-Tresor: welche Teams schon offen haben (schnellstes zuerst) und wie oft jedes Team falsch lag
  let tresor: { geknackt: { team: string; zeit: number; versuche: number; platz: number }[]; versuche: Record<string, number> } | null = null;
  if (imSpiel && runde(s)?.art === "tresor") {
    const q = qKey(s);
    const [geknackt, versuche] = await Promise.all([tresorListe(kv, s.code, q), tresorVersuche(kv, s.code, q)]);
    tresor = { geknackt: geknackt.map((t, i) => ({ team: t.team, zeit: t.zeit, versuche: t.versuche, platz: i + 1 })),
      versuche: Object.fromEntries(Object.entries(versuche).map(([t, v]) => [t, v.n])) };
  }
  // Bluffen: welche Teams schon eine Erklärung haben (ohne den Text: der Beamer hängt an der Wand)
  let bluff: { teil: string; geschrieben: string[] } | null = null;
  if (imSpiel && runde(s)?.art === "bluff") {
    const texte = await bluffListe(kv, s.code, qKey(s));
    bluff = { teil: s.bl?.teil ?? "schreiben", geschrieben: texte.filter((t) => s.teams.includes(t.team)).map((t) => t.team) };
  }
  // Höher oder tiefer: die längsten Serien gerade, wie viele noch spielen
  let hoeher: { spielen: number; fertig: number; top: { id: string; name: string; e: string; c: string; serie: number; aus: boolean }[] } | null = null;
  if (s.phase === "frage" && runde(s)?.art === "hoeher") {
    const alle = await hoeherListe(kv, s.code, qKey(s));
    const sortiert = [...alle].sort((a, b) => b.serie - a.serie || a.ts - b.ts);
    const beste = s.modus === "teams" && !s.mix ? sortiert.filter((x, i) => sortiert.findIndex((y) => y.team === x.team) === i) : sortiert;
    hoeher = { spielen: alle.filter((x) => !x.aus && !x.fertig).length, fertig: alle.filter((x) => x.aus || x.fertig).length,
      top: beste.slice(0, 5).map((x) => {
        // Für sich mit Teamwertung: die Serien der Einzelnen mit Spitznamen
        const z = s.mix ? einzelListe(s, spieler).find((y) => y.id === x.pid) : liste.find((y) => y.id === x.team);
        return { id: s.mix ? x.pid : x.team, name: z?.name ?? "?", e: z?.e ?? "?", c: z?.c ?? FARBEN[0], serie: x.serie, aus: x.aus };
      }) };
  }
  return {
    code: s.code, modus: s.modus, mix: !!s.mix, einzeln: s.mix ? einzelListe(s, spieler) : null,
    phase: s.phase, r: s.r, f: s.f, start: s.start, dauer: dauerMs(s), jetzt: Date.now(), teams: s.teams,
    runden: s.runden.map((id) => ({ id, titel: RUNDE.get(id)!.titel, zeichen: RUNDE.get(id)!.zeichen })),
    runde: rundeOeffentlich(s), frage: frageOeffentlich(s, true), spieler: spieler.length, antworten: antworten.length,
    liste, ergebnis, bestwerte: ergebnis ? (ergebnis.einzelTop ? mitNamen(einzelListe(s, spieler), ergebnis.einzelTop) : mitNamen(liste, ergebnis.top)) : [],
    hatBuzzer: hatBuzzer(s), geraete, buzz: await buzzStand(kv, s), tresor, bluff, hoeher,
  };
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
  // Buzzer-Gerät vorne vor der Reihe (ohne Lehrer-Link)
  const buzzerSeite = pfad.match(/^\/quiz\/([A-Za-z0-9]{4})\/buzzer\/?$/);
  if (req.method === "GET" && buzzerSeite) {
    const code = buzzerSeite[1].toLowerCase();
    if (code !== buzzerSeite[1]) return Response.redirect(new URL(`/quiz/${code}/buzzer`, url), 302);
    return await h.statisch("quiz/buzzer.html");
  }

  if (!pfad.startsWith("/api/quiz")) return null;
  if (!kv) return h.kvFehlt();
  aufraeumen();

  /* ---------- Neues Quiz (Lehrkraft) ---------- */
  if (pfad === "/api/quiz" && req.method === "GET") {
    if (!lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
    return h.json({ teams: TEAMS, sets: SETS, runden: RUNDEN.map((r) => ({ id: r.id, titel: r.titel, zeichen: r.zeichen, art: r.art,
      fragen: r.art === "rad" ? RAD.zuege : r.fragen.length, dauer: r.dauer, regel: r.regel, mini: MINI.includes(r.art), nurTeams: nurTeams(r) })) });
  }
  if (pfad === "/api/quiz" && req.method === "POST") {
    if (!lehrer) return h.fehler("Nur mit Lehrer-Link.", 403);
    const b = await h.leseBody(req);
    // „mix“: für sich spielen, mit Teamwertung. Intern ein Teamspiel, damit Buzzer, Glücksrad, Tresor und Bluff gehen.
    const mix = b?.modus === "mix";
    const modus: Modus = b?.modus === "teams" || mix ? "teams" : "einzeln";
    const anzahl = Number.isInteger(b?.teams) ? Math.min(6, Math.max(2, b!.teams as number)) : 5;
    const gewaehlt = Array.isArray(b?.runden) ? (b!.runden as unknown[]).filter((x): x is string => typeof x === "string") : [];
    const set = SETS.find((x) => x.id === b?.set) ?? SETS[0]; // ältere Startseiten schicken kein Set: KFZ
    // Buzzer-Runde und Team-Tresor brauchen Teams: Wer jede und jeder für sich spielt, spielt ohne sie
    const runden = set.runden.filter((id) => (!gewaehlt.length || gewaehlt.includes(id)) && (modus === "teams" || !nurTeams(RUNDE.get(id))));
    if (!runden.length) return h.fehler("Bitte mindestens eine Runde auswählen.");
    let code = "";
    do code = zufall(4); while (await holeSpiel(kv, code));
    const s: Spiel = { code, erstellt: Date.now(), modus, teams: modus === "teams" ? TEAMS.slice(0, anzahl).map((t) => t.id) : [],
      runden, phase: "lobby", r: 0, f: 0, start: 0, zusatz: 0, punkte: {}, korrektur: {}, geloest: [], lauf: 0, ...(mix ? { mix: true, einzelpunkte: {} } : {}) };
    await kv.atomic().set(k.spiel(code), s, { expireIn: ABLAUF }).set(...zaehler(k.vSpieler(code))).set(...zaehler(k.vAntworten(code))).commit();
    spielCache.set(code, { zeit: Date.now(), wert: s }); // die Prüfung oben hat „gibt es nicht“ zwischengespeichert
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

  /* ---------- Lehrkraft: Steuerung. „von“ schützt vor doppeltem Weiterschalten (Klick und Zeitablauf),
     die Versionsprüfung beim Speichern davor, dass zwei gleichzeitige Klicks doppelt Punkte vergeben. ---------- */
  if (aktion === "steuer" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || typeof b.aktion !== "string") return h.fehler("Konnte die Anfrage nicht lesen.");
    const eintrag = await kv.get<Spiel>(k.spiel(code));
    if (!eintrag.value) return h.fehler("Dieses Quiz gibt es nicht (mehr).", 404);
    const alt = normalisiere(eintrag.value);
    const von = b.von as Record<string, unknown> | undefined;
    // Bei Buzzerfragen gehört der Durchgang dazu: Ein zweites R oder F nach einem Falsch wertet nicht das nächste Team
    const passt = !von || (von.phase === alt.phase && von.r === alt.r && von.f === alt.f && (von.v === undefined || von.v === alt.bz?.versuch) &&
      (von.t === undefined || von.t === alt.bl?.teil) && (von.d === undefined || von.d === (alt.rad?.gedreht ?? 0)));
    const neu: Spiel = structuredClone(alt);
    const jetzt = Date.now();
    const atomar = kv.atomic().check(eintrag);
    let spielerGeaendert = false;
    const loesen = async () => {
      const rd = runde(neu), fr = frage(neu);
      if (!rd || !fr) return;
      const q = qKey(neu);
      if (!neu.geloest.includes(q)) {
        const extra = rd.art === "tresor" ? { tresor: await tresorListe(kv, code, q, true) }
          : rd.art === "hoeher" ? { hoeher: await hoeherListe(kv, code, q, true) } : undefined;
        const antworten = await alleAntworten(kv, code, q, true), spieler = await alleSpieler(kv, code, true);
        const e = auswerten(neu, rd, fr, antworten, spieler, extra);
        if (neu.mix && !nurTeams(rd)) mitEinzelwertung(neu, rd, fr, e, antworten, spieler, extra);
        atomar.set(k.ergebnis(code, q), e, { expireIn: ABLAUF });
        // Glücksrad: Die Aufgabe ist verbraucht, wer vorne war, kommt später wieder dran
        if (rd.art === "rad" && neu.rad && neu.rad.a >= 0) {
          (neu.radWeg ??= []).push(neu.rad.a);
          if (neu.rad.pid) (neu.radVorne ??= []).push(neu.rad.pid);
        }
        for (const [id, x] of Object.entries(e.teams)) neu.punkte[id] = (neu.punkte[id] ?? 0) + x.punkte;
        if (e.einzeln) for (const [pid, x] of Object.entries(e.einzeln)) (neu.einzelpunkte ??= {})[pid] = (neu.einzelpunkte[pid] ?? 0) + x.punkte;
        neu.geloest.push(q);
      }
      neu.phase = "aufloesung";
    };
    /* Bluffen: Schreiben vorbei, jetzt wählen. Die echte Erklärung und die der Teams werden gemischt (fest je Frage). */
    const bluffWaehlen = async () => {
      const fr = frage(neu), q = qKey(neu);
      if (!fr) return;
      const texte = (await bluffListe(kv, code, q, true)).filter((t) => neu.teams.includes(t.team) && t.text);
      const roh: BluffOption[] = [{ text: fr.erklaerung ?? "", team: null }, ...texte.map((t) => ({ text: t.text, team: t.team }))];
      const a = mischung(roh.length, saat(neu));
      neu.bl = { q, teil: "waehlen", optionen: a.map((i) => roh[i]) };
      neu.start = jetzt; neu.zusatz = 0;
    };
    const frageZuEnde = async () => { if (neu.bl?.teil === "schreiben") await bluffWaehlen(); else await loesen(); };
    switch (b.aktion) {
      case "weiter":
        if (!passt) return h.json(await lehrerStand(kv, alt));
        if (neu.phase === "lobby") { neu.phase = "runde"; neu.r = 0; neu.f = 0; }
        else if (neu.phase === "runde") {
          neu.f = 0;
          // Glücksrad: Reihenfolge der Teams festlegen, nur Teams mit Handys sind dran
          if (runde(neu)?.art === "rad") {
            const sp = await alleSpieler(kv, code, true);
            neu.radReihe = neu.teams.filter((t) => sp.some((x) => x.team === t));
          }
          frageStarten(neu, jetzt);
        }
        else if (neu.phase === "frage" && runde(neu)?.art === "rad" && neu.rad) {
          // Glücksrad: Weiter dreht das Rad. Ist es schon gedreht, wertet die Lehrkraft mit R oder F (oder löst mit A auf).
          if (neu.rad.gedreht) return h.json(await lehrerStand(kv, alt));
          const fehler = radDrehen(neu, runde(neu)!, await alleSpieler(kv, code, true), jetzt);
          if (fehler) return h.fehler(fehler);
        }
        else if (neu.phase === "frage" && istBuzzer(neu) && neu.bz) {
          // Buzzerfrage: Weiter startet 3-2-1. Läuft es schon, ändert Weiter nichts (Auflösen geht mit A).
          if (neu.bz.frei) return h.json(await lehrerStand(kv, alt));
          neu.bz.frei = jetzt + BUZZ.countdown;
        }
        else if (neu.phase === "frage") await frageZuEnde();
        else if (neu.phase === "aufloesung") {
          const rr = runde(neu);
          if (rr && neu.f + 1 < fragenZahl(neu, rr)) { neu.f++; frageStarten(neu, jetzt); }
          else neu.phase = "stand";
        } else if (neu.phase === "stand") {
          if (neu.r + 1 < neu.runden.length) { neu.r++; neu.f = 0; neu.phase = "runde"; }
          else neu.phase = "ende";
        }
        // Glücksrad: Schon die Rundenkarte zeigt, welche Teams in welcher Reihenfolge dran sind
        if (neu.phase === "runde" && runde(neu)?.art === "rad") {
          const sp = await alleSpieler(kv, code, true);
          neu.radReihe = neu.teams.filter((t) => sp.some((x) => x.team === t));
        }
        break;
      case "aufloesen":
        if (!passt || neu.phase !== "frage") return h.json(await lehrerStand(kv, alt));
        // Glücksrad: Vor dem Drehen gibt es nichts aufzulösen
        if (runde(neu)?.art === "rad" && !neu.rad?.gedreht) return h.json(await lehrerStand(kv, alt));
        await frageZuEnde();
        break;
      case "drehen": {
        // Glücksrad nochmal drehen (passt die Aufgabe nicht oder fehlt die Person): gleiches Team, neue Aufgabe
        if (!passt) return h.json(await lehrerStand(kv, alt));
        if (neu.phase !== "frage" || runde(neu)?.art !== "rad" || !neu.rad || neu.rad.wertung) return h.fehler("Gerade läuft kein Zug am Glücksrad.");
        const fehler = radDrehen(neu, runde(neu)!, await alleSpieler(kv, code, true), jetzt);
        if (fehler) return h.fehler(fehler);
        break;
      }
      case "bluffweg": {
        // Unpassende Erklärung: fällt aus der Wahl, Stimmen dafür zählen nicht
        const i = Number.isInteger(b.i) ? (b.i as number) : -1;
        const o = neu.bl?.optionen?.[i];
        if (neu.phase !== "frage" || neu.bl?.teil !== "waehlen" || !o) return h.fehler("Diese Erklärung gibt es nicht mehr.");
        // Die echte Erklärung bleibt stehen, ohne Meldung: Die stünde sonst am Beamer und verriete sie
        if (o.team === null || o.weg) return h.json(await lehrerStand(kv, alt));
        o.weg = true;
        break;
      }
      case "zeit":
        if (neu.phase !== "frage") return h.fehler("Mehr Zeit gibt es nur während einer Frage.");
        if (istBuzzer(neu)) return h.fehler("Bei Buzzerfragen läuft keine Uhr.");
        if (runde(neu)?.art === "rad" && !neu.rad?.gedreht) return h.fehler("Erst drehen, dann läuft die Uhr.");
        neu.zusatz = Math.min(120, neu.zusatz + 10);
        break;
      case "richtig":
      case "falsch": {
        if (!passt) return h.json(await lehrerStand(kv, alt));
        // Glücksrad: Die Lehrkraft wertet die Aufgabe des Teams am Zug
        if (neu.phase === "frage" && runde(neu)?.art === "rad" && neu.rad) {
          if (!neu.rad.gedreht) return h.fehler("Erst das Rad drehen.");
          if (jetzt < neu.start) return h.fehler("Das Rad dreht sich noch.");
          neu.rad.wertung = b.aktion === "richtig" ? "richtig" : "falsch";
          await loesen();
          break;
        }
        // Buzzer: Die Lehrkraft wertet die Antwort des Teams, das zuerst gebuzzert hat
        if (neu.phase !== "frage" || !istBuzzer(neu) || !neu.bz) return h.fehler("Gerade läuft keine Buzzerfrage.");
        const lage = buzzLage(neu, await buzzListe(kv, code, neu.bz.q, neu.bz.versuch, true), jetzt);
        if (!lage.sieger) return h.fehler("Noch hat kein Team gebuzzert.");
        if (typeof b.team === "string" && b.team !== lage.sieger) return h.json(await lehrerStand(kv, alt));
        if (b.aktion === "richtig") { neu.bz.richtig = lage.sieger; await loesen(); break; }
        neu.bz.raus.push(lage.sieger);
        if (neu.teams.every((t) => neu.bz!.raus.includes(t))) await loesen();
        else { neu.bz.versuch++; neu.bz.frei = jetzt + BUZZ.countdown; }
        break;
      }
      case "ueberspringen":
        if (!["runde", "frage", "aufloesung"].includes(neu.phase)) return h.fehler("Gerade läuft keine Runde.");
        neu.phase = "stand";
        break;
      case "ende":
        // Jederzeit zur Siegerehrung. Eine laufende Frage wird noch gewertet, damit keine Antwort verloren geht.
        if (neu.phase === "lobby") return h.fehler("Das Quiz hat noch nicht angefangen.");
        if (neu.phase === "frage") await loesen();
        neu.phase = "ende";
        break;
      case "zurueck":
        if (neu.phase === "runde" && neu.r > 0) { neu.r--; neu.phase = "stand"; }
        else if (neu.phase === "runde" && neu.r === 0) neu.phase = "lobby";
        else if (neu.phase === "ende") neu.phase = "stand";
        else return h.fehler("Hier geht es nicht zurück.");
        break;
      case "punkte": {
        const id = typeof b.id === "string" ? b.id : typeof b.team === "string" ? b.team : "";
        const d = Number.isInteger(b.delta) ? Math.max(-50, Math.min(50, b.delta as number)) : 0;
        const gueltig = neu.modus === "teams" ? neu.teams.includes(id) : (await alleSpieler(kv, code, true)).some((x) => x.pid === id);
        if (!gueltig || !d) return h.fehler("Unbekannter Eintrag.");
        neu.korrektur[id] = Math.max(-500, Math.min(500, (neu.korrektur[id] ?? 0) + d));
        break;
      }
      case "entfernen": {
        // Unpassender Spitzname: Eintrag weg, das Handy fragt dann nach einem neuen Namen
        const pid = typeof b.pid === "string" ? b.pid : "";
        const sp = (await alleSpieler(kv, code, true)).find((x) => x.pid === pid);
        if (!sp) return h.fehler("Diesen Eintrag gibt es nicht mehr.");
        atomar.delete(k.spieler(code, pid));
        if (sp.name) atomar.delete(k.name(code, nameSchluessel(sp.name)));
        if (neu.modus === "einzeln") { delete neu.punkte[pid]; delete neu.korrektur[pid]; }
        if (neu.einzelpunkte) delete neu.einzelpunkte[pid];
        spielerGeaendert = true;
        break;
      }
      case "neu":
        await loescheAlles(kv, code, b.spieler === true);
        Object.assign(neu, { phase: "lobby", r: 0, f: 0, start: 0, zusatz: 0, punkte: {}, korrektur: {}, geloest: [], lauf: alt.lauf + 1 });
        delete neu.rad; delete neu.radReihe; delete neu.radWeg; delete neu.radVorne;
        if (neu.mix) neu.einzelpunkte = {};
        spielerGeaendert = true;
        break;
      default:
        return h.fehler("Unbekannte Steuerung.");
    }
    atomar.set(k.spiel(code), neu, { expireIn: ABLAUF });
    if (spielerGeaendert) atomar.set(...zaehler(k.vSpieler(code))).set(...zaehler(k.vAntworten(code)));
    const res = await atomar.commit();
    const aktuell = res.ok ? neu : (await holeSpiel(kv, code)) ?? alt;
    spielCache.set(code, { zeit: Date.now(), wert: aktuell });
    if (spielerGeaendert) versionCache.delete(code);
    return h.json(await lehrerStand(kv, aktuell));
  }

  /* ---------- Handys ---------- */
  if (aktion === "zustand" && req.method === "GET") {
    const pid = url.searchParams.get("pid") ?? "";
    const spieler = await alleSpieler(kv, code);
    const ich = pidOk(pid) ? spieler.find((x) => x.pid === pid) ?? null : null;
    const imSpiel = s.phase === "frage" || s.phase === "aufloesung";
    const antworten = imSpiel ? await alleAntworten(kv, code, qKey(s)) : [];
    const meine = ich && imSpiel ? antworten.find((a) => a.pid === pid) ?? null : null;
    const out: Record<string, unknown> = {
      phase: s.phase, jetzt: Date.now(), start: s.start, dauer: dauerMs(s), modus: s.mix ? "mix" : s.modus, code: s.code,
      teams: s.modus === "teams" ? s.teams.map((id) => TEAMS.find((x) => x.id === id)!) : null,
      runde: rundeOeffentlich(s), frage: imSpiel ? frageOeffentlich(s, s.phase === "aufloesung") : null,
      meine: meine ? meine.w : null, ich: null,
    };
    if (ich) {
      const liste = rangliste(s, spieler, []);
      const zeile = liste.find((x) => x.id === ich.team);
      out.ich = zeile ? { ...kurzeZeile(zeile), pid } : null;
      out.von = liste.length;
      if (s.phase === "aufloesung" || s.phase === "stand" || s.phase === "ende") out.top = liste.slice(0, 5).map(kurzeZeile);
      // Für sich mit Teamwertung: Kopfzeile, Platz und Bestenliste sind die eigenen, das Team steht extra daneben
      const einzeln = s.mix ? einzelListe(s, spieler) : null;
      if (einzeln) {
        const mein = einzeln.find((x) => x.id === pid);
        out.team = zeile ? { ...kurzeZeile(zeile), von: liste.length } : null;
        out.ich = mein ? { ...kurzeZeile(mein), pid, team: ich.team } : null;
        out.von = einzeln.length;
        if (s.phase === "aufloesung" || s.phase === "stand" || s.phase === "ende") { out.top = einzeln.slice(0, 5).map(kurzeZeile); out.teamTop = liste.map(kurzeZeile); }
      }
      if (s.phase === "aufloesung") {
        const e = await holeErgebnis(kv, s, qKey(s));
        const rd = runde(s), fr = frage(s);
        out.ergebnis = e?.teams[ich.team] ?? null;
        if (einzeln && e?.einzeln) { out.ergebnis = e.einzeln[pid] ?? null; out.teamErgebnis = e.teams[ich.team] ?? null; }
        if (e) out.info = { bestzeit: e.bestzeit ?? null, schnittMs: e.schnittMs ?? null, maxTipps: e.maxTipps ?? null,
          schnittTipps: e.schnittTipps ?? null, bestwerte: einzeln && e.einzelTop ? mitNamen(einzeln, e.einzelTop) : mitNamen(liste, e.top),
          perfekt: e.perfekt ?? null, antworten: e.antworten,
          schnittKm: e.schnittKm ?? null, schnittJahre: e.schnittJahre ?? null, schnittFehler: e.schnittFehler ?? null, median: e.median ?? null,
          treffer: e.treffer ?? null, schnittSerie: e.schnittSerie ?? null,
          meinung: e.meinung ? { ja: e.meinung.ja, nein: e.meinung.nein, prozent: e.meinung.prozent, schnitt: e.meinung.schnitt } : null };
        if (meine && rd && fr && rd.art !== "schaetzen" && rd.art !== "buzzer" && rd.art !== "hoeher") {
          out.mein = bewerte(s, rd, fr, meine.w, rd.art === "meinung" ? e?.meinung?.prozent ?? 0 : e?.maxTipps ?? 0);
        }
        if (rd?.art === "hoeher" && fr) {
          // Auch wer bei Zeitablauf noch spielte, bekommt seine Serie bis dahin
          const st = (await kv.get<HoeherStand>(k.hoeher(code, qKey(s), pid))).value;
          out.serie = st ? st.serie : null;
          out.mein = st ? bewerte(s, rd, fr, st.serie) : null;
        }
        if (rd?.art === "bluff" && e?.bluff) {
          const eigene = e.bluff.optionen.findIndex((o) => o.team === ich.team);
          out.bluffErgebnis = { eigene, reingelegt: eigene >= 0 ? e.bluff.optionen[eigene].stimmen : 0,
            gewaehlt: typeof meine?.w === "number" ? meine.w : null,
            optionen: e.bluff.optionen.map((o) => { const z = o.team ? liste.find((x) => x.id === o.team) : undefined;
              return { text: o.text, echt: o.team === null, stimmen: o.stimmen, weg: o.weg, team: z ? kurzeZeile(z) : null }; }) };
        }
        if (rd?.art === "buzzer") {
          const z = e?.buzz?.richtig ? liste.find((x) => x.id === e.buzz!.richtig) : undefined;
          out.buzzRichtig = z ? kurzeZeile(z) : null;
        }
        if (rd?.art === "tresor" && e) {
          const meinTeam = e.tresor?.find((t) => t.team === ich.team) ?? null;
          out.tresorErgebnis = { meins: meinTeam, alle: (e.tresor ?? []).map((t) => {
            const z = liste.find((x) => x.id === t.team);
            return { ...t, name: z?.name ?? t.team, e: z?.e ?? "?", c: z?.c ?? FARBEN[0] };
          }) };
        }
      }
      // Team-Tresor: die eigenen Hinweise und wie weit das eigene Team ist
      const rdT = runde(s), frT = frage(s);
      // Glücksrad: Wer vorne ist, bekommt den Begriff aufs Handy, sobald das Rad steht (die Handys warten bis start)
      if (s.phase === "frage" && rdT?.art === "rad" && s.rad) {
        const z = s.rad, auf = z.a >= 0 ? rdT.aufgaben?.[z.a] : undefined;
        out.rad = { meinTeam: z.team === ich.team, vorne: !!z.pid && z.pid === pid,
          begriff: z.pid === pid && auf && !z.wertung ? auf.text : null };
      }
      // Bluffen: beim Schreiben die Erklärung des eigenen Teams, beim Wählen die Auswahl (die eigene ist gesperrt)
      if (s.phase === "frage" && rdT?.art === "bluff") {
        const texte = await bluffListe(kv, code, qKey(s));
        const meinT = texte.find((t) => t.team === ich.team) ?? null;
        out.bluff = { teil: s.bl?.teil ?? "schreiben", text: meinT?.text ?? "", vonMir: !!meinT && meinT.pid === pid,
          wahl: s.bl?.teil === "waehlen" ? (s.bl.optionen ?? []).map((x, i) => ({ i, text: x.text, eigen: x.team === ich.team, weg: !!x.weg })).filter((x) => !x.weg) : null };
      }
      // Höher oder tiefer: eigener Stand
      if (s.phase === "frage" && rdT?.art === "hoeher" && frT?.kette) {
        out.hoeher = hoeherSicht(s, frT.kette, pid, (await kv.get<HoeherStand>(k.hoeher(code, qKey(s), pid))).value);
      }
      if (s.phase === "frage" && rdT?.art === "tresor" && frT?.tresor) {
        const q = qKey(s);
        const [geknackt, versuche] = await Promise.all([tresorListe(kv, code, q), tresorVersuche(kv, code, q)]);
        const platz = geknackt.findIndex((t) => t.team === ich.team);
        const v = versuche[ich.team];
        out.tresor = {
          hinweise: meineHinweise(frT.tresor, spieler, ich).map((i) => ({ nr: i + 1, zahl: frT.tresor!.hinweise[i].zahl, text: hinweisText(frT.tresor!.hinweise[i]) })),
          anzahl: frT.tresor.hinweise.length, stellen: frT.tresor.code.length, mitglieder: spieler.filter((x) => x.team === ich.team).length,
          geknackt: platz >= 0 ? { platz: platz + 1, zeit: geknackt[platz].zeit } : null, teamsOffen: geknackt.length,
          versuche: v?.n ?? 0, sperreBis: v && v.bis > Date.now() ? v.bis : 0,
        };
      }
    }
    return h.json(out);
  }

  /* Team-Tresor: Code ausprobieren. Ein falscher Code sperrt das Team 5 Sekunden, damit niemand durchprobiert. */
  if (aktion === "tresor" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || !pidOk(b.pid)) return h.fehler("Bitte die Seite neu laden.", 400);
    const pid = b.pid as string;
    const ich = (await kv.get<Spieler>(k.spieler(code, pid))).value;
    if (!ich) return h.fehler("Bitte zuerst ein Team wählen.", 409);
    const aktuell = await holeSpiel(kv, code);
    const t = aktuell ? frage(aktuell)?.tresor : undefined;
    if (!aktuell || aktuell.phase !== "frage" || runde(aktuell)?.art !== "tresor" || !t) return h.fehler("Gerade ist kein Tresor zu knacken. Schauen Sie zum Beamer.", 409);
    if (aktuell.modus !== "teams") return h.fehler("Den Tresor gibt es nur im Teamspiel.", 409);
    if (Date.now() > aktuell.start + dauerMs(aktuell) + KULANZ_MS) return h.fehler("Die Zeit ist um.", 409);
    const eingabe = typeof b.code === "string" ? b.code.replace(/\D/g, "") : "";
    if (eingabe.length !== t.code.length) return h.fehler(`Bitte genau ${t.code.length} Ziffern eingeben.`);
    const q = qKey(aktuell), tk = k.tresor(code, q, ich.team);
    if ((await kv.get(tk)).value) return h.json({ ok: true, offen: true, schon: true });
    const vk = k.tresorVersuch(code, q, ich.team), v = await kv.get<{ n: number; bis: number }>(vk), jetzt = Date.now();
    if (v.value && v.value.bis > jetzt) {
      const sek = Math.ceil((v.value.bis - jetzt) / 1000);
      return h.fehler(`Noch ${sek} ${sek === 1 ? "Sekunde" : "Sekunden"} warten, dann geht der nächste Versuch.`, 429);
    }
    versuchCache.delete(`${code}/${q}`);
    if (eingabe !== t.code) {
      const n = (v.value?.n ?? 0) + 1;
      await kv.atomic().check(v).set(vk, { n, bis: jetzt + TRESOR.sperre }, { expireIn: ABLAUF }).commit();
      return h.json({ ok: true, offen: false, versuche: n, sperreBis: jetzt + TRESOR.sperre });
    }
    const eintrag: TresorEintrag = { team: ich.team, pid, zeit: jetzt - aktuell.start, versuche: (v.value?.n ?? 0) + 1, ts: jetzt };
    const res = await kv.atomic().check({ key: tk, versionstamp: null }).set(tk, eintrag, { expireIn: ABLAUF }).commit();
    tresorCache.delete(`${code}/${q}`);
    return h.json({ ok: true, offen: true, schon: !res.ok });
  }

  /* Bluffen: Das Team schreibt eine erfundene Erklärung. Jedes Handy im Team darf schreiben, die zuletzt gespeicherte zählt. */
  if (aktion === "bluff" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || !pidOk(b.pid)) return h.fehler("Bitte die Seite neu laden.", 400);
    const pid = b.pid as string;
    const ich = (await kv.get<Spieler>(k.spieler(code, pid))).value;
    if (!ich) return h.fehler("Bitte zuerst ein Team wählen.", 409);
    const aktuell = await holeSpiel(kv, code);
    if (!aktuell || aktuell.phase !== "frage" || runde(aktuell)?.art !== "bluff" || aktuell.bl?.teil !== "schreiben") return h.fehler("Gerade wird nicht geschrieben. Schauen Sie zum Beamer.", 409);
    if (aktuell.modus !== "teams") return h.fehler("Bluffen gibt es nur im Teamspiel.", 409);
    if (Date.now() > aktuell.start + dauerMs(aktuell) + KULANZ_MS) return h.fehler("Die Zeit ist um.", 409);
    const text = bereinigeText(b.text, BLUFF.max);
    if (Array.from(text).length < BLUFF.min) return h.fehler("Bitte eine Erklärung mit ein paar Wörtern schreiben.");
    const q = qKey(aktuell);
    await kv.set(k.bluff(code, q, ich.team), { team: ich.team, pid, text, ts: Date.now() } satisfies BluffText, { expireIn: ABLAUF });
    bluffCache.delete(`${code}/${q}`);
    return h.json({ ok: true, text });
  }

  /* Höher oder tiefer: Das Handy tippt „Mehr“ (1) oder „Weniger“ (−1) für das untere Glied. Richtig geht es weiter,
     falsch ist die Serie vorbei. Gleich große Zahlen zählen immer als richtig. Wer fertig ist, hat eine Antwort. */
  if (aktion === "hoeher" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || !pidOk(b.pid)) return h.fehler("Bitte die Seite neu laden.", 400);
    const pid = b.pid as string;
    const ich = (await kv.get<Spieler>(k.spieler(code, pid))).value;
    if (!ich) return h.fehler(s.modus === "teams" ? "Bitte zuerst ein Team wählen." : "Bitte zuerst einen Namen eingeben.", 409);
    const aktuell = await holeSpiel(kv, code);
    const kt = aktuell ? frage(aktuell)?.kette : undefined;
    if (!aktuell || aktuell.phase !== "frage" || runde(aktuell)?.art !== "hoeher" || !kt) return h.fehler("Gerade läuft kein „Höher oder tiefer?“. Schauen Sie zum Beamer.", 409);
    if (Date.now() > aktuell.start + dauerMs(aktuell) + KULANZ_MS) return h.fehler("Die Zeit ist um.", 409);
    const wahl = b.wahl === 1 ? 1 : b.wahl === -1 ? -1 : 0;
    if (!wahl || !Number.isInteger(b.schritt)) return h.fehler("Bitte „Mehr“ oder „Weniger“ antippen.");
    const q = qKey(aktuell), hk = k.hoeher(code, q, pid), alt = await kv.get<HoeherStand>(hk);
    const st: HoeherStand = alt.value ?? { pid, team: ich.team, schritt: 0, serie: 0, aus: false, fertig: false, ts: Date.now() };
    if (st.aus || st.fertig || b.schritt !== st.schritt) return h.json({ ok: true, schon: true, ...hoeherSicht(aktuell, kt, pid, st) });
    const n = kt.glieder.length, reihe = hoeherReihe(aktuell, pid, n);
    const oben = kt.glieder[reihe[st.schritt]], unten = kt.glieder[reihe[st.schritt + 1]];
    const richtig = unten.wert === oben.wert || (wahl > 0 ? unten.wert > oben.wert : unten.wert < oben.wert);
    const neu: HoeherStand = { ...st, ts: Date.now() };
    if (richtig) { neu.serie++; neu.schritt++; if (neu.schritt + 1 >= n) neu.fertig = true; } else neu.aus = true;
    const atomar = kv.atomic().check(alt).set(hk, neu, { expireIn: ABLAUF });
    if (neu.aus || neu.fertig) {
      const ak = k.antwort(code, q, pid);
      atomar.check({ key: ak, versionstamp: null }).set(ak, { pid, team: ich.team, w: neu.serie, ts: Date.now() }, { expireIn: ABLAUF }).set(...zaehler(k.vAntworten(code)));
    }
    const res = await atomar.commit();
    hoeherCache.delete(`${code}/${q}`);
    if (!res.ok) return h.json({ ok: true, schon: true, ...hoeherSicht(aktuell, kt, pid, (await kv.get<HoeherStand>(hk)).value) });
    return h.json({ ok: true, richtig, wert: unten.wert, ...hoeherSicht(aktuell, kt, pid, neu) });
  }

  /* Teammodus: Team wählen (wechseln nur vor dem Start) */
  if (aktion === "team" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || !pidOk(b.pid)) return h.fehler("Bitte die Seite neu laden.", 400);
    if (s.modus !== "teams") return h.fehler("In diesem Quiz spielt jede und jeder für sich.", 409);
    const team = typeof b.team === "string" ? b.team : "";
    if (!s.teams.includes(team)) return h.fehler("Dieses Team gibt es nicht.");
    const pid = b.pid as string;
    const alt = (await kv.get<Spieler>(k.spieler(code, pid))).value;
    if (alt && alt.team !== team && s.phase !== "lobby") return h.fehler("Das Team lässt sich nur vor dem Start wechseln.", 409);
    if (!alt && (await alleSpieler(kv, code, true)).length >= MAX_SPIELER) return h.fehler("Das Quiz ist voll.", 409);
    if (s.mix) {
      // Für sich mit Teamwertung: Spitzname und Team kommen zusammen, jeder Name nur einmal, ändern nur vor dem Start
      const name = bereinigeName(b.name);
      if (Array.from(name).length < NAME_MIN) return h.fehler(`Bitte zuerst einen Spitznamen mit ${NAME_MIN} bis ${NAME_MAX} Zeichen eingeben.`);
      if (alt?.name && alt.name !== name && s.phase !== "lobby") return h.fehler("Den Namen können Sie nur vor dem Start ändern.", 409);
      const nk = k.name(code, nameSchluessel(name));
      const gleich = !!alt?.name && nameSchluessel(alt.name) === nameSchluessel(name);
      const a = (gleich ? kv.atomic() : kv.atomic().check({ key: nk, versionstamp: null })).set(nk, pid, { expireIn: ABLAUF })
        .set(k.spieler(code, pid), { pid, team, name, ts: alt?.ts ?? Date.now() }, { expireIn: ABLAUF })
        .set(...zaehler(k.vSpieler(code)));
      if (alt?.name && !gleich) a.delete(k.name(code, nameSchluessel(alt.name)));
      if (!(await a.commit()).ok) return h.fehler("Diesen Namen gibt es schon. Bitte einen anderen wählen.", 409);
      versionCache.delete(code);
      return h.json({ ok: true, team, name });
    }
    await kv.atomic().set(k.spieler(code, pid), { pid, team, ts: alt?.ts ?? Date.now() }, { expireIn: ABLAUF })
      .set(...zaehler(k.vSpieler(code))).commit();
    versionCache.delete(code);
    return h.json({ ok: true, team });
  }

  /* Einzelmodus: Spitzname. Jeder Name nur einmal; umbenennen nur vor dem Start. */
  if (aktion === "name" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || !pidOk(b.pid)) return h.fehler("Bitte die Seite neu laden.", 400);
    if (s.modus !== "einzeln") return h.fehler("In diesem Quiz wird in Teams gespielt.", 409);
    const pid = b.pid as string;
    const name = bereinigeName(b.name);
    if (Array.from(name).length < NAME_MIN) return h.fehler(`Bitte einen Spitznamen mit ${NAME_MIN} bis ${NAME_MAX} Zeichen eingeben.`);
    const alt = (await kv.get<Spieler>(k.spieler(code, pid))).value;
    if (alt?.name === name) return h.json({ ok: true, name });
    if (alt && s.phase !== "lobby") return h.fehler("Den Namen können Sie nur vor dem Start ändern.", 409);
    if (!alt && (await alleSpieler(kv, code, true)).length >= MAX_SPIELER) return h.fehler("Das Quiz ist voll.", 409);
    const nk = k.name(code, nameSchluessel(name));
    const gleich = !!alt?.name && nameSchluessel(alt.name) === nameSchluessel(name);
    const a = (gleich ? kv.atomic() : kv.atomic().check({ key: nk, versionstamp: null })).set(nk, pid, { expireIn: ABLAUF })
      .set(k.spieler(code, pid), { pid, team: pid, name, ts: alt?.ts ?? Date.now() }, { expireIn: ABLAUF })
      .set(...zaehler(k.vSpieler(code)));
    if (alt?.name && !gleich) a.delete(k.name(code, nameSchluessel(alt.name)));
    const res = await a.commit();
    if (!res.ok) return h.fehler("Diesen Namen gibt es schon. Bitte einen anderen wählen.", 409);
    versionCache.delete(code);
    return h.json({ ok: true, name });
  }

  if (aktion === "antwort" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || !pidOk(b.pid)) return h.fehler("Bitte die Seite neu laden.", 400);
    const pid = b.pid as string;
    const ich = (await kv.get<Spieler>(k.spieler(code, pid))).value;
    if (!ich) return h.fehler(s.modus === "teams" ? "Bitte zuerst ein Team wählen." : "Bitte zuerst einen Namen eingeben.", 409);
    const aktuell = await holeSpiel(kv, code);
    if (!aktuell || aktuell.phase !== "frage") return h.fehler("Gerade läuft keine Frage. Schauen Sie zum Beamer.", 409);
    if (Date.now() > aktuell.start + dauerMs(aktuell) + KULANZ_MS) return h.fehler("Die Zeit ist um.", 409);
    const rd = runde(aktuell)!, fr = frage(aktuell)!;
    if (rd.art === "rad") return h.fehler("Beim Glücksrad antwortet das Team laut.");
    let w: number | number[];
    if (rd.art === "geo") {
      if (!geoOk(b.w)) return h.fehler("Bitte auf der Karte einen Ort antippen.");
      w = [Math.round((b.w as number[])[0] * 1e4) / 1e4, Math.round((b.w as number[])[1] * 1e4) / 1e4];
    } else if (rd.art === "jahr") {
      w = Number(b.w);
      const von = fr.min ?? JAHR.von, bis = fr.max ?? JAHR.bis;
      if (!Number.isInteger(w) || w < von || w > bis) return h.fehler(`Bitte ein Jahr zwischen ${von} und ${bis} einstellen.`);
    } else if (rd.art === "kurve") {
      // Gezeichnete Werte für die versteckten Punkte, gerundet und knapp auf die Achse begrenzt
      const ku = fr.kurve!, n = ku.y.length - ku.bekannt, spanne = ku.max - ku.min, st = 10 ** ku.stellen;
      const roh = Array.isArray(b.w) && b.w.length === n && b.w.every((x) => typeof x === "number" && Number.isFinite(x)) ? (b.w as number[]) : null;
      if (!roh) return h.fehler("Bitte die Kurve bis zum Ende zeichnen.");
      w = roh.map((y) => Math.round(Math.min(ku.max + spanne * 0.1, Math.max(ku.min - spanne * 0.1, y)) * st) / st);
    } else if (rd.art === "tresor") {
      return h.fehler("Beim Tresor tippen Sie den Code ein.", 409);
    } else if (rd.art === "hoeher") {
      return h.fehler("Bei „Höher oder tiefer?“ tippen Sie „Mehr“ oder „Weniger“.", 409);
    } else if (rd.art === "detektiv") {
      if (!detektivOk(b.w, detektivHoehe(fr))) return h.fehler("Bitte auf eine Stelle im Foto tippen.");
      w = [Math.round((b.w as number[])[0] * 10) / 10, Math.round((b.w as number[])[1] * 10) / 10];
    } else if (rd.art === "meinung") {
      const roh = Array.isArray(b.w) && b.w.length === 2 ? (b.w as unknown[]) : null;
      if (!roh || (roh[0] !== 0 && roh[0] !== 1) || !Number.isInteger(roh[1]) || (roh[1] as number) < 0 || (roh[1] as number) > 100) {
        return h.fehler("Bitte Ja oder Nein wählen und eine Zahl von 0 bis 100 einstellen.");
      }
      w = [roh[0] as number, roh[1] as number];
    } else if (rd.art === "bluff") {
      if (aktuell.bl?.teil !== "waehlen") return h.fehler("Erst wird geschrieben, dann gewählt.", 409);
      const i = Number(b.w), o = Number.isInteger(i) ? aktuell.bl.optionen?.[i] : undefined;
      if (!o || o.weg) return h.fehler("Diese Erklärung gibt es nicht.");
      if (o.team === ich.team) return h.fehler("Die eigene Erklärung zählt nicht. Bitte eine andere wählen.");
      w = i;
    } else if (rd.art === "reaktion" || rd.art === "tippen") {
      // Reaktionstest: beste Zeit in ms (0 = nur Fehlstarts), Pumpen: Zahl der Tipps
      w = Number(b.w);
      if (!Number.isInteger(w)) return h.fehler("Diese Antwort gibt es nicht.");
      if (rd.art === "reaktion" && w !== 0 && (w < REAKT.min || w > REAKT.max)) return h.fehler("Diese Zeit kann nicht stimmen.");
      if (rd.art === "tippen" && (w < 0 || w > TIPP_MAX)) return h.fehler("So schnell kann niemand tippen.");
    } else if (MINI.includes(rd.art)) {
      // Minispiele: eine Liste ganzer Zahlen. Wer bei Zeitablauf nicht fertig ist, schickt den Teil, der fertig ist.
      const liste = Array.isArray(b.w) && b.w.length <= 12 && b.w.every((x) => Number.isInteger(x)) ? (b.w as number[]) : null;
      if (!liste) return h.fehler("Diese Antwort gibt es nicht.");
      if (rd.art === "urteil") {
        if (liste.length !== (fr.karten ?? []).length || liste.some((x) => x < -1 || x > 1) || liste.every((x) => x === -1)) {
          return h.fehler("Bitte mindestens eine Karte beurteilen.");
        }
      } else if (rd.art === "reihenfolge") {
        const n = (fr.schritte ?? []).length;
        if (!liste.length || liste.length > n || liste.some((x) => x < 0 || x >= n) || new Set(liste).size !== liste.length) {
          return h.fehler("Bitte die Karten der Reihe nach antippen.");
        }
      } else if (rd.art === "paare") {
        const n = (fr.paare ?? []).length, belegt = liste.filter((x) => x >= 0);
        if (liste.length !== n || liste.some((x) => x < -1 || x >= n) || !belegt.length || new Set(belegt).size !== belegt.length) {
          return h.fehler("Bitte mindestens ein Paar verbinden.");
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
      .set(schluessel, { pid, team: ich.team, w, ts: Date.now() }, { expireIn: ABLAUF }).set(...zaehler(k.vAntworten(code))).commit();
    if (!res.ok) return h.fehler("Sie haben schon geantwortet.", 409);
    return h.json({ ok: true, w });
  }

  /* ---------- Buzzer-Geräte ---------- */
  // Ein Gerät wird zum Buzzer eines Teams (Team wechseln geht jederzeit, das letzte Wort gilt)
  if (aktion === "buzzer" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || !pidOk(b.bid)) return h.fehler("Bitte die Seite neu laden.", 400);
    if (s.modus !== "teams") return h.fehler("Buzzer gibt es nur, wenn in Teams gespielt wird.", 409);
    const team = typeof b.team === "string" ? b.team : "";
    if (!s.teams.includes(team)) return h.fehler("Dieses Team gibt es nicht.");
    const bid = b.bid as string;
    if (!(await kv.get(k.geraet(code, bid))).value && (await alleGeraete(kv, code, true)).length >= 24) return h.fehler("Es gibt schon genug Buzzer.", 409);
    await kv.set(k.geraet(code, bid), { bid, team, ts: Date.now() }, { expireIn: ABLAUF });
    geraetCache.delete(code);
    return h.json({ ok: true, team });
  }
  // Stand für ein Buzzer-Gerät: Phase, eigenes Team, laufende Buzzerfrage
  if (aktion === "buzzerstand" && req.method === "GET") {
    const bid = url.searchParams.get("bid") ?? "";
    const ich = pidOk(bid) ? (await alleGeraete(kv, code)).find((x) => x.bid === bid) ?? null : null;
    const rd = runde(s), fr = frage(s);
    const out: Record<string, unknown> = {
      jetzt: Date.now(), phase: s.phase, code: s.code, modus: s.modus,
      teams: s.modus === "teams" ? s.teams.map((id) => TEAMS.find((x) => x.id === id)!) : null,
      ich: ich ? { team: ich.team } : null,
      runde: rd ? { nr: s.r + 1, titel: rd.titel, art: rd.art, zeichen: rd.zeichen } : null,
      frage: null, buzz: null,
    };
    const bs = await buzzStand(kv, s);
    if (bs && fr) {
      out.frage = { nr: s.f + 1, von: rd!.fragen.length, team: !!fr.team };
      const meins = ich ? bs.liste.find((x) => x.team === ich.team) ?? null : null;
      out.buzz = { versuch: bs.versuch, frei: bs.frei, raus: bs.raus, richtig: bs.richtig, sieger: bs.sieger, entschieden: bs.entschieden,
        meins: meins ? { ms: meins.ms, fehl: meins.fehl, spaet: meins.spaet } : null, punkte: bs.punkte };
    }
    return h.json(out);
  }
  // Buzz: ms ist die Reaktionszeit ab „frei“, gemessen am Gerät; fehl heißt Fehlstart (während 3-2-1 gedrückt)
  if (aktion === "buzz" && req.method === "POST") {
    const b = await h.leseBody(req);
    if (!b || !pidOk(b.bid)) return h.fehler("Bitte die Seite neu laden.", 400);
    const g = (await kv.get<Geraet>(k.geraet(code, b.bid as string))).value;
    if (!g) return h.fehler("Dieser Buzzer gehört noch zu keinem Team.", 409);
    const aktuell = await holeSpiel(kv, code);
    const bz = aktuell?.bz;
    if (!aktuell || aktuell.phase !== "frage" || !istBuzzer(aktuell) || !bz || !bz.frei) return h.fehler("Gerade ist kein Buzzer frei.", 409);
    if (b.versuch !== bz.versuch || bz.richtig || bz.raus.includes(g.team)) return h.fehler("Für diese Frage ist der Buzzer Ihres Teams gesperrt.", 409);
    const jetzt = Date.now(), ms = Number(b.ms);
    // Weit vor dem Start kann kein gültiger Buzz ankommen: dann zählt er als Fehlstart
    const fehl = b.fehl === true || jetzt < bz.frei - 1000;
    if (!fehl && !(Number.isFinite(ms) && ms >= 0 && ms <= BUZZ.maxMs)) return h.fehler("Diese Zeit kann nicht stimmen.");
    const schluessel = k.buzz(code, bz.q, bz.versuch, g.team);
    const res = await kv.atomic().check({ key: schluessel, versionstamp: null })
      .set(schluessel, { team: g.team, bid: g.bid, ms: fehl ? -1 : Math.round(ms), fehl, ts: jetzt }, { expireIn: ABLAUF }).commit();
    buzzCache.delete(`${code}/${bz.q}/${bz.versuch}`);
    return h.json({ ok: true, schon: !res.ok, fehl });
  }

  return h.fehler("Unbekannte Anfrage.", 404);
}
