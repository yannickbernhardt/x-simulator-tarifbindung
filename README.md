# X-Simulator

Schüler*innen schreiben auf dem Handy X-Nachrichten (max. 280 Zeichen) zu einer Aufgabe,
die Lehrkraft zeigt alle Posts live auf dem Beamer. Jede Klasse/Aufgabe ist ein **Raum**.

| Wer | Adresse |
|---|---|
| Klasse (QR-Code) | `https://x-simulator-tarifbindung.yannickbernhardt.deno.net/r/<code>` |
| Klasse ohne QR | Startseite `/` → Raumcode eingeben |
| Lehrkraft: alle Räume | `/?lehrer=<LEHRER_TOKEN>` |
| Lehrkraft: Wand eines Raums | `/r/<code>?lehrer=<LEHRER_TOKEN>` (auch per Knopf in der Verwaltung) |
| Hörseiten zu Arbeitsblättern | `/hoeren/<name>` zeigt `public/hoeren/<name>.html` |
| Lernspiele | `/spiel/<name>` zeigt `public/spiel/<name>.html`, z. B. `/spiel/auftrag-wallbox` (ELT-O, Ablauforganisation) |

## Räume verwalten (`/?lehrer=…`)
- **Neuer Raum:** Klasse, Code (optional, sonst zufällig), angehefteter Aufgaben-Post
  (Absender, Emoji, Text, optional Bild), Bewertungskriterien, Referenzzahlen, Erwartungshorizont.
  Rechts eine Live-Vorschau im X-Look.
- **Für andere Klasse kopieren:** übernimmt alles außer den Posts.
- **Status:** offen (Posten möglich) · pausiert (nur lesen/liken) · geschlossen (nicht erreichbar).
- **QR-Code:** groß anzeigen, als PNG speichern, Link kopieren.

## Thread-Räume mit Community Notes
Ein vorbereiteter Raum (`VORBEREITET` in `main.ts`) kann `antworten` und `notes: true` haben,
z. B. `eltu2-tim`: Unter dem angehefteten Post stehen feste Antworten (Likes möglich).
Die Klasse schlägt zu einer Antwort eine **Community Note** vor („Community Note vorschlagen“).
Vorschläge stehen unter „Vorschläge für Community Notes“, auf der Wand unter der jeweiligen Antwort.
Mit ✓ schaltet die Lehrkraft eine Note **live**, dann erscheint sie bei allen als Kasten unter der Antwort.
Live geschaltete Notes lassen sich nicht mehr bearbeiten. Antworten und Notes-Modus werden nur im Code
gepflegt; Speichern in der Verwaltung lässt sie unverändert.

## Streitfall: Post-Ansicht wie in X
In Streitfall-Räumen öffnet der Raum auf dem Handy direkt den angehefteten Post wie einen geteilten Link in X:
Kopfzeile „← Post“, der Post groß mit Uhrzeit, Datum und Aufrufen, darunter alle Antworten und Kommentare, unten
die Leiste „Poste deine Antwort“ (nach dem Gruppenbilden steht die Antwort der eigenen Gruppe schon unter „Antwort an“).
Im Feed „Für dich“ (Pfeil zurück oder Startseite) steht nur der angeheftete Post; Antippen öffnet ihn wieder.
Beiträge ohne Bezug gibt es dort nicht: Sie stehen als Antwort unter dem angehefteten Post. Die Wand bleibt unverändert.

## Streitfall: Gruppen bilden
In Streitfall-Räumen (`kommentare: true`, z. B. `eah12-piaget`) gibt es an der Wand den Knopf **„Gruppen bilden“**.
Er öffnet eine eigene Bühne für den Beamer: ein Feld je Antwort, nebeneinander, mit Nummer, Schlagzeile und Anzahl.
Die Nummer des Feldes ist die Nummer der Antwort und der Infokarte, die vorn liegt.
- **Schlagzeilen:** je Antwort eine Zeile (z. B. aus der Vorstunde). Vorschläge stehen als `kartenTitel` im Raum in
  `main.ts`; was die Lehrkraft einträgt, gilt für diesen Raum (bleibt bei „Neue Runde“ erhalten, läuft nach 14 Tagen ab).
- **Gruppenwahl starten:** Auf den Handys erscheint die Phase über dem Thread. Wer sie sieht, steht als Figur mit
  Benutzernamen am Rand; wer eine Schlagzeile antippt, läuft in sein Feld, bei einem Wechsel weiter. Keine Sperre:
  Die Klasse achtet selbst auf die Verteilung, die Bühne zeigt „2 bis 3 je Gruppe“ und färbt zu volle Felder gelb.
- **Einteilung festhalten:** Die Felder leuchten, die Handys zeigen „Deine Gruppe: Karte N“, danach oben im Thread.
  „Wieder öffnen“ behält die Wahl, „Zurücksetzen“ löscht sie (Schlagzeilen bleiben). Wird die Wand während der Wahl
  neu geladen, öffnet sie gleich die Bühne.
- An den Antworten im Thread steht „Gruppe N: Anzahl“ (Benutzernamen beim Darüberfahren).
Gespeichert werden je Gerät Feld, Benutzername und Avatar (läuft nach 14 Tagen ab, „Neue Runde“ löscht es).

## Aufbau
- `main.ts` – Deno-Server (nur Standardbibliothek), alles in Deno KV.
  Posts, Likes und Benutzernamen laufen nach 14 Tagen ab; Räume bleiben.
- `public/start.html` – Code-Eingabe · `public/index.html` – Schüler-App ·
  `public/lehrer.html` – Wand · `public/verwaltung.html` – Räume.
- `public/zaehlen.js` – Zeichenzählung wie X (Emoji/CJK = 2, Link = 23), Server und Browser.
- `public/m4.svg` – Schaubild des ersten Raums (`eltm2-a4`), wird beim ersten Start übernommen.

## Live-Spiel „Alle ziehen an Finn“ (Rollentheorie nach Dahrendorf)
| Wer | Adresse |
|---|---|
| Lehrkraft (Beamer) | `/rolle?lehrer=<LEHRER_TOKEN>` → „Neues Spiel starten“ |
| Klasse (QR-Code am Beamer) | `/rolle/<code>`, ohne QR: `/rolle` → Code eingeben |

Jedes Handy bekommt reihum eine Bezugsgruppe (Anleiterin, Leitung, Team, Fahrlehrer, Trainer, Lehrerin,
Freunde, Eltern, Kinder) und zieht per Knopf an Finn. Phasen am Beamer (Tasten 1–6):
Anmelden · Ziehen (Karte anklicken = Gruppe aufrufen, Blitze bei unvereinbaren Erwartungen) ·
Aufdecken (Positionen, Intra/Inter) · Einordnen (Muss/Soll/Kann abstimmen, L = Auflösung) ·
Quiz (6 Fälle, ←/→, L = Ergebnis) · Beispiele (anonym, „Abstimmen lassen“). H blendet die Leiste aus.
Keine Namen, alles läuft nach 12 Stunden ab. Inhalte stehen in `public/rolle/szenario.js`,
Server in `rolle.ts` (sparsam mit KV-Lesezugriffen: Raum-Cache, Versionsschlüssel, ein Zug-Schlüssel pro Gruppe).

## Live-Schätzspiel „Wohin gehen 2,11 Euro?“ (Spritpreis)
| Wer | Adresse |
|---|---|
| Lehrkraft (Beamer) | `/preis?lehrer=<LEHRER_TOKEN>` → „Neue Schätzrunde starten“ |
| Klasse (QR-Code am Beamer) | `/preis/<code>`, ohne QR: `/preis` → Code eingeben |

Jedes Handy verteilt 211 Cent auf Staat, Einkauf und Rest (zwei Regler, der Rest ergibt sich). Der Beamer zählt
die Schätzungen. „Auflösen“ zeigt jede Schätzung als Punkt, den Klassenschnitt und den echten Wert, dazu den
Merksatz; jedes Handy sieht die eigene Abweichung („Cent im falschen Topf“). „Neue Runde“ löscht alle Schätzungen.
Keine Namen, alles läuft nach 12 Stunden ab. Zahlen in `preis.ts` (en2x, Realitätscheck Kraftstoffmarkt,
Stand 26.10.2026, S. 9: Staat 101, Einkauf 80, Rest 30 Cent), Seiten in `public/preis/`.

## Steckbrief „Wer ist …?“ mit Rückblick (Wahrnehmungsfehler)
| Wer | Adresse |
|---|---|
| Lehrkraft (Beamer) | `/steckbrief?lehrer=<LEHRER_TOKEN>` → Namen der Person und sie/er eintragen, „Steckbrief starten“ |
| Lehrkraft (Handy, Freigabe) | `/steckbrief/<code>?lehrer=<LEHRER_TOKEN>&ansicht=freigabe` (auf der Startseite: Code eingeben, „Zur Freigabe“) |
| Klasse (QR-Code am Beamer) | `/steckbrief/<code>`, ohne QR: `/steckbrief` → Code eingeben |
| Feste Seite (Code AUGE) | Lehrkraft: auf der Startseite „Feste Seite starten“ (fängt leer an) oder direkt `/steckbrief/auge?lehrer=<LEHRER_TOKEN>`; Klasse: `/steckbrief/auge`. Code und QR-Code bleiben immer gleich, der Raum läuft wie jeder andere nach 12 Stunden ab und wird beim Öffnen mit der Vorlage des Geräts neu angelegt, ein Raum vom Vortag leer mit denselben Angaben. Name, Pronomen und Antworten der festen Seite merkt sich auch der Server (Deno KV, `steckbrief-fest`, nur mit Lehrer-Link abrufbar, eine Woche ab der letzten Nutzung), damit sie in jedem Browser bereitstehen; Antworten übernimmt er nur bei gleichem Namen |

Die Klasse vermutet am Handy zu vier Fragen (Freizeit, Musik, Urlaub, Haustier), jeweils „Meine Vermutung“ und
„Woran sehe ich das?“. Zum Server gehen nur die Vermutungen; die Begründungen bleiben im Browser des Handys, dort
steht danach „Ihr Steckbrief“ für die Gruppenarbeit. Ähnliche Vermutungen fasst der Server zusammen („Lesen“, „liest
gern“, „Bücher lesen“). Am Handy der Lehrkraft lässt sich jede Gruppe für den Beamer ausblenden; am Beamer stehen je
Frage höchstens die ersten fünf sichtbaren. Keine Namen der Klasse, alles läuft nach 12 Stunden ab, „Alle
Vermutungen löschen“ in der Freigabe löscht sofort.

Der Rückblick am Beamer im Look eines Musik-Jahresrückblicks (nach einer Bildschirmaufnahme, Dezember 2026; kein
Logo, kein Name, keine Bilder oder Texte des Vorbilds): Einstieg, hochzählende Zahl der Vermutungen, ein
Folienpäckchen zum Aufreißen, vier Sammelkarten (häufigste Vermutung, Platz 2 und 3; umgedreht die Top 5) und eine
Glitzerkarte „Der Steckbrief der Klasse“. Bedienung: Pfeil rechts, Leertaste oder Klick weiter, Pfeil links oder
Klick am linken Rand zurück, U oder Klick auf die Karte dreht sie um, S Soundtrack, B schwarz, F Vollbild, Esc zurück zum
QR-Code.
Auflösung (optional): Beim Anlegen oder später in der Freigabe trägt die Lehrkraft die echten Antworten der Person ein.
Dann folgt nach der Glitzerkarte eine sechste Karte „Die Auflösung“ mit den vier Antworten, darunter jeweils die
häufigste Vermutung der Klasse; die Karten zählen dann bis 6. Die Antworten stehen nur im Raum (Deno KV), nicht in den
Seiten und nicht auf den Handys der Klasse, bleiben beim Löschen der Vermutungen erhalten und laufen mit dem Raum nach
12 Stunden ab (in der Freigabe: Felder leeren und speichern). Ohne Antworten endet der Rückblick wie bisher mit der
Glitzerkarte.
Nach der Glitzerkarte bzw. der Auflösung (oder direkt mit S) folgt der „Soundtrack der Stunde“ als Reflexion: Der Beamer zeigt eine
Playlist in der Desktop-Ansicht einer Musik-App, alle Handys bekommen sie automatisch und wählen mit einem Tippen
„ihren“ Song (Wechsel erlaubt). Der Beamer zählt live mit, der nächste Klick sortiert nach Stimmen. Warum jemand seinen Song
gewählt hat, erzählt die Klasse mündlich. Die gut 1.000 Songs stehen in `public/soundtrack/songs.json` (oben die 20 für
die Stunde, dann deutsche Songs, aktuelle und frühere Hits, Weihnachten, Klassiker; Titel und Interpreten der
internationalen Hits aus den Billboard-Hot-100-Daten, ohne Titel zu Sex, Drogen und Gewalt), am Handy mit „In Playlist
suchen“. Die Cover sind eigene Muster aus `public/soundtrack/cover.js`, keine Plattencover. In der Freigabe lässt sich die
Songwahl schließen. Den Soundtrack gibt es auch als eigene Anwendung für jede Stunde (nächster Abschnitt).
Die ganze Stunde auf einer Seite (seit 16.12.2026): Auf der QR-Folie startet T einen Timer über drei Minuten fürs stille
Ausfüllen (T hält an, nach Ablauf blendet T ihn aus). Nach der Glitzerkarte bzw. der Auflösung folgt eine schwarze Folie für
die Arbeit am Whiteboard; damit ein einzelner Klick nicht mitten in der Arbeit den Soundtrack öffnet, geht es dort erst mit
einem zweiten Weiter innerhalb von vier Sekunden weiter (S springt wie bisher direkt). Nach dem sortierten Soundtrack kommt
der Ausblick: Der Beamer bittet um ein Bildschirmfoto vom Steckbrief, die Songwahl schließt, und die Handys springen zurück
zum eigenen Steckbrief. Soundtrack und Ausblick zeigen klein den QR-Code für alle, deren Handy die Seite verloren hat. Auf der
Startseite bleiben gespeicherte Antworten der Person verdeckt, bis jemand „Antworten zeigen“ klickt.
Server in `steckbrief.ts`, Seiten in `public/steckbrief/`, Schrift Archivo mit Breitenachse (SIL OFL,
`public/steckbrief/fonts/OFL.txt`).

## Soundtrack der Stunde (Reflexion mit Songs)
| Wer | Adresse |
|---|---|
| Lehrkraft (Beamer) | `/soundtrack?lehrer=<LEHRER_TOKEN>` → Frage an die Klasse eintragen, „Soundtrack starten“ (auch per Knopf in der Verwaltung) |
| Klasse (QR-Code am Beamer) | `/soundtrack/<code>`, ohne QR: `/soundtrack` → Code eingeben |

Der Soundtrack aus dem Steckbrief als eigene Anwendung, mit freier Frage (Vorgabe „Welcher Song lief heute bei
Ihnen?“). Der Beamer zeigt die Playlist in der Desktop-Ansicht einer Musik-App, im Kopf QR-Code und Code. Die Handys
wählen mit einem Tippen aus den gut 1.000 Songs (Suche, Wechsel bis zum Schluss); warum, erzählt die Klasse mündlich.
Am Beamer: Pfeil rechts, Leertaste oder Klick sortiert nach Stimmen, Pfeil links oder Klick am linken Rand zeigt
wieder die Playlist mit QR-Code, Z schließt oder öffnet die Songwahl, B schwarz, F Vollbild. Die Startseite der
Lehrkraft bietet den zuletzt geöffneten Soundtrack zum Weitermachen an. Keine Namen, eine Stimme je Handy (höchstens
80 je Soundtrack), alles läuft nach 12 Stunden ab. Server in `soundtrack.ts`, Seiten in `public/soundtrack/`; Songs
(`songs.json`) und Cover (`cover.js`) teilt sich die Anwendung mit dem Steckbrief.

## Rückblick auf eine Reihe (vorgegebene Fragen, Jahresrückblick am Beamer)
| Wer | Adresse |
|---|---|
| Lehrkraft (Beamer) | `/rueckblick?lehrer=<LEHRER_TOKEN>` → Reihe wählen, „Rückblick starten“ (auch per Knopf in der Verwaltung) |
| Lehrkraft (Handy, Freigabe) | `/rueckblick/<code>?lehrer=<LEHRER_TOKEN>&ansicht=freigabe` |
| Klasse (QR-Code am Beamer) | `/rueckblick/<code>`, ohne QR: `/rueckblick` → Code eingeben |

Wie der Steckbrief, aber für schwächere Lerngruppen: Die Klasse tippt am Handy zu vier vorgegebenen Fragen je eine
Antwort an, es gibt kein Freitextfeld. Der Server zählt nur Antworten aus der Vorlage. Am Beamer folgt derselbe
Rückblick im Look eines Musik-Jahresrückblicks (Zahl, Folienpäckchen, vier Sammelkarten, Glitzerkarte „Ihre Reihe“),
danach mit S der „Soundtrack der Reihe“. Bedienung wie beim Steckbrief. Die Fragen stehen als Vorlage in
`rueckblick.ts` (`VORLAGEN`, bisher `spritpreise` für die Politik-Reihe der KFZ-Klassen: Highlight, Top-Akteur,
Das kann ich, Instrument). Keine Namen, eine Abgabe je Handy, alles läuft nach 12 Stunden ab. Server in
`rueckblick.ts`, Seiten in `public/rueckblick/`; Schrift, Songs und Cover kommen aus `public/steckbrief/` und
`public/soundtrack/`.

## Weihnachtsquiz (alle am eigenen Handy, Fragen und Bestenliste am Beamer)
| Wer | Adresse |
|---|---|
| Lehrkraft (Beamer) | `/quiz?lehrer=<LEHRER_TOKEN>` (auch per Knopf in der Verwaltung): Klasse (Fragenset), Spielweise und Runden wählen, „Quiz anlegen“ |
| Klasse (QR-Code) | `/quiz/<code>` am Handy, Spitznamen eingeben (oder im Teamspiel ein Team antippen), dann alles am Handy spielen |
| Buzzer vorne (kleiner QR-Code) | `/quiz/<code>/buzzer` auf einem Gerät je Team (z. B. iPad), Team antippen; nur für die Buzzer-Runde |

Quiz für Berufsschulklassen (Anlage A), gebaut für die KFZ-Klassen im Dezember 2026. Standard: jede und jeder spielt für
sich mit selbst gewähltem Spitznamen (2 bis 16 Zeichen, jeder Name nur einmal, umbenennen nur vor dem Start); die
Lehrkraft nimmt unpassende Namen in der Lobby mit dem × am Namen heraus, das Handy fragt dann nach einem neuen. Wahlweise
in 2 bis 6 Teams, oder „Für sich, mit Teamwertung“ (wie Mario Kart im Team, Dezember 2026, Modus `mix`): Jedes Handy
gibt Spitznamen und Team an und wird gewertet wie im Einzelspiel, mit eigener Bestenliste. Die Teampunkte jeder Frage
sind der Schnitt pro Kopf (wer im Team nicht antwortet, zählt mit 0; `mitEinzelwertung`), dazu kommen die Teamrunden
(Buzzer, Glücksrad, Tresor, Bluff), deren Punkte nur aufs Teamkonto gehen. Intern ist das ein Teamspiel (`modus: "teams"`,
`mix: true`, Einzelpunkte in `einzelpunkte`); Zwischenstand mit Teams und den besten Einzelnen, Siegerehrung mit den Teams
auf dem Podest und den besten Einzelnen darunter, am Handy eigener Platz und Teamplatz. Zwölf Runden, zusammen etwa 45 bis 50 Minuten: Stimmt das?, Wo bin ich? (wie GeoGuessr, siehe unten),
Vollbremsung! (Reaktionstest: Handy wird rot, dann grün, drei Versuche, die beste Zeit zählt; Art `reaktion`), Echt oder
Fake? (Art `urteil`), Wie geht das Lied
weiter? (gemeinfreie Lieder vor 1900), Was ist das? (Bild zoomt am Beamer und am Handy heraus, Noto Emoji, Apache 2.0),
Frohe Weihnachten weltweit (Grüße und Sprachen zuordnen, Art `paare`), Was kommt zuerst? (Art `reihenfolge`), Reifen
aufpumpen! (nach 3-2-1 zehn Sekunden lang tippen, das Zeitfenster kommt vom Server; Art `tippen`), Werkstatt im Winter,
Wo bin ich? Teil 2 und Schätzen als Finale. Die Reihe Spritpreise ist abgeschlossen und hat keine eigene Runde. Die Handys
bekommen Lösungen erst bei der Auflösung; bei Zuordnen und Zeitstrahl antworten sie mit Positionen in der gemischten Anzeige.

Zweites Fragenset „Sozialassistenz“ (BFS-U, Anlage B, Praktikum in Seniorenheim, Tagespflege und ambulantem Dienst,
Dezember 2026): Die Startseite fragt zuerst „Für welche Klasse?“ (gemerkt im Browser), die Runden-IDs der Sets stehen in
`SETS` in `quiz.ts`. Die Weihnachtsrunden (Wo bin ich?, Echt oder Fake?, Lied, Grüße) sind dieselben wie bei KFZ, einzelne
Fragen werden mit `kfzFrage()` übernommen. Ersetzt sind die Auto-Runden: Stimmt das? (Silvesteransprache statt Benzin),
Blitzschnell! (Reaktionstest), Was ist das? (Rollstuhl und Stethoskop statt Reifen und Batterie), Was kommt zuerst? (Pflege
und Politik statt Autogeschichte), Schneeball rollen! (Tipp-Spiel mit `motiv: "schnee"` statt Reifen), Pflege im Advent
statt Werkstatt im Winter und beim Schätzen die Zahl der Pflegebedürftigen statt der Pkw. „Wo bin ich? Teil 2“ ist dort
zuerst abgewählt (`aus`), dann passt das Quiz in 45 Minuten. Ohne Angabe eines Sets legt die Schnittstelle das KFZ-Quiz an.

Viertes Fragenset „Elektroniker“ (ELT-O, Elektroniker für Energie- und Gebäudetechnik, Oberstufe, Doppelstunde,
Dezember 2026): 14 Runden vorgewählt, zusammen rund 70 Minuten. Eigene Runden: Stimmt das? (Blitz statt Benzin),
Schneller als der FI? (Reaktionstest mit dem Vergleich zur Abschaltzeit eines FI), Was ist das? mit echten Fotos
(Rentier, Hebelklemme, Christbaumkugeln, FI-Schutzschalter), Was kommt zuerst? (Stille Nacht, Dynamo, erster elektrisch
beleuchteter Weihnachtsbaum, Schuko, Mondlandung, erste SMS), Strom im Advent (FI 30 mA, IP44, Stromkosten einer
Lichterkette, Wallbox nach NAV, Feiertagszuschlag), Buzzer-Runde mit Fragen zu Strom und Beruf, Wann war das? mit einer
Elektromonteurin bei Robotron 1979, Bluffen mit Elmsfeuer, Was denkt die Klasse? (Meister, Ausbildungsbetrieb) und beim
Schätzen die Zahl der Betriebe im E-Handwerk. Fragen aus den Pflege-Runden übernimmt `pflegeFrage()`. Zoom-Rätsel mit
Foto: `bild.foto` ist der Pfad der 1920er-Vorschau auf Wikimedia Commons, `bild.format` die Größe des Originals. Der
Rahmen hat das Seitenverhältnis des Fotos, `x` und `y` zählen im ganzen Foto. Der Beamer zeigt 1920 Pixel, die Handys
höchstens 1280; beide laden die Fotos schon während der Rundenkarte vor, der Bildnachweis steht bei der Auflösung.

Buzzer-Runde (Art `buzzer`, nur im Teamspiel, im Set „Sozialassistenz“, Dezember 2026): wie das Buzzer-Spiel im
Weihnachtsquiz der FSL13, nur mit Geräten als Buzzer. Jedes Team sitzt in einer Stuhlreihe, gut zwei Meter vor jeder Reihe
liegt ein Gerät mit `/quiz/<code>/buzzer` (kleiner QR-Code in der Lobby und auf der Rundenkarte). Buzzern darf nur, wer
vorne sitzt; nach jeder Frage Platzwechsel. Die Lehrkraft liest vor, Leertaste startet 3-2-1, wer davor drückt, hat einen
Fehlstart (Team setzt den Durchgang aus). Es zählt die Reaktionszeit, die das Gerät selbst misst (Uhr mit dem Server
abgeglichen, beste von 15 Abfragen), aber nur von Buzzen, die bis 0,4 Sekunden nach dem ersten ankommen; danach steht der
Sieger fest. Teamfragen: Der Beamer zeigt 5 Sekunden zum Flüstern, Solofragen: Die Person vorne antwortet allein. R richtig
(20 Punkte), F falsch (das Team ist raus, die anderen buzzern nach neuem 3-2-1), A auflösen ohne Punkte. 12 Fragen zu
Pflege, Weihnachten weltweit, Politik in NRW und Allgemeinwissen (Quellen an jeder Frage). Mit der Buzzer-Runde sind bei der
Sozialassistenz Blitzschnell!, Echt oder Fake?, Lied, Grüße und Was kommt zuerst? zuerst abgewählt; die Startseite wählt
dann „In Teams“ mit 6 Teams vor. Wer jede und jeder für sich spielt, spielt ohne Buzzer-Runde.

Spielepool (Dezember 2026, im Set „Sozialassistenz“, zuerst abgewählt): drei Runden zum Dazuwählen auf der Startseite.

- „Wann war das?“ (Art `jahr`, 5 Fotos, je 25 Sekunden), Gestaltung nach dem Spiel Chronophoto: dunkler Verlauf, schwarze
  Leiste, Schriften Bungee und Jockey One, Jahresskala 1900 bis 2025 mit Strichen, grüne Punktzahl. Der Beamer zeigt das
  Foto, die Handys einen Jahres-Regler (Start irgendwo zwischen 1950 und 1975, Jahr auch eintippbar) und „Abschicken“.
  Punkte: 10 × ((30 − Jahre daneben) / 30)^1,3, also genau 10, 2 Jahre daneben 9, 10 Jahre 6, ab 30 Jahren 0. Die
  Auflösung zeigt alle Tipps als Punkte über der Skala (nach Abstand von Grün bis Rot gefärbt, dicht beieinander gestapelt)
  und die Nächsten; jedes Handy zeigt Tipp, Punkte, Balken und Skala wie im Vorbild. Fotos mit gesichertem Datum vom
  Bundesarchiv und von Wikimedia Commons (freie Lizenzen, Nachweis bei der Auflösung), geladen nur vom Beamer. Die
  Bildleiste des Bundesarchivs mit dem Datum schneidet `ausschnitt` unten ab.
- „Wie geht die Kurve weiter?“ (Art `kurve`, 3 Kurven, je 45 Sekunden), Gestaltung nach „You Draw It“ der New York Times
  in der offenen Fassung des WDR: heller Grund, Schrift Libre Franklin, dunkelblaue Linie mit Verlauf, Feld „Ihre
  Einschätzung“, orange gepunktete Schätzung. Die Handys bekommen nur den Anfang der Kurve und zeichnen mit dem Finger
  weiter (schnelles Wischen füllt übersprungene Punkte auf). Punkte nach der mittleren Abweichung, gemessen an der Höhe
  der Achse: kein Abstand 10, ab einem Viertel der Achse 0. Die Auflösung zeigt alle Linien dünn, die Linie der Klasse
  (Median) gepunktet und dann die echte Kurve. Daten: Mindestlohn, Wahlbeteiligung bei Landtagswahlen in NRW, Geburten
  (Quellen bei jeder Kurve).
- Team-Tresor (Art `tresor`, nur im Teamspiel, 2 Tresore, je 3:30 Minuten): eigene Zahlenschloss-Rätsel. Jedes Handy im
  Team zeigt andere Hinweise (bei weniger Handys als Hinweisen mehrere je Handy), nur zusammen ergibt sich der Code. Beim
  Start prüft der Server, dass jeder Tresor genau eine Lösung hat und jeder Hinweis gebraucht wird. Ein falscher Code
  sperrt das Team 5 Sekunden. Punkte nach Reihenfolge: 10, 8, 6, 5, 4, 3. Sind alle Teams fertig, löst der Beamer auf;
  die Auflösung zeigt den Code und den Lösungsweg.

Zweiter Teil des Spielepools (Dezember 2026, ebenfalls zuerst abgewählt):

- Bild-Detektiv (Art `detektiv`, 4 Fotos, je 30 Sekunden): Beamer und Handys zeigen dasselbe echte Foto von Wikimedia
  Commons (am Handy höchstens 1280 Pixel breit), alle tippen auf die gesuchte Stelle (eine Gefahr oder ein wichtiges
  Detail). Ein Ausschnitt entsteht durch Verschieben des Fotos im Kasten (`zuschnitt` als Anteile links, oben, rechts,
  unten); der Ausschnitt ist 1000 Einheiten breit, die Höhe folgt aus dem Seitenverhältnis, darin liegt das Zielfeld.
  Punkte: im Zielfeld 10, daneben weniger, ab 180 Einheiten Abstand 0 (je Frage einstellbar mit `grenze`). Die
  Auflösung legt einen Scheinwerfer auf die Stelle und zeigt alle Tipps in Teamfarben. Fotos: Gehweg in Kiel,
  zugestellter Notausgang, Handfeuermelder neben einem Defibrillator, Betrugs-SMS (Bildnachweise in
  `public/quiz/bilder/LIZENZ.txt`). Die Fotos laden Beamer und Handys schon während der Rundenkarte vor.
- Bluffen (Art `bluff`, nur im Teamspiel, 3 Begriffe, 75 Sekunden zum Schreiben, 35 zum Wählen), Spielprinzip wie bei
  „Nobody is perfect“: Jedes Team erfindet am Handy eine Erklärung zu einem seltenen Begriff (es zählt die zuletzt
  gespeicherte). Haben alle Teams geschrieben, geht es nach 3 Sekunden zum Wählen, sonst nach Ablauf der Zeit oder mit →
  bzw. „Zum Wählen“. Dann stehen alle Erklärungen gemischt mit der echten am Beamer, ohne Teams; die eigene ist am Handy
  gesperrt. Unpassende nimmt die Lehrkraft mit dem × an der Karte heraus (die echte bleibt stehen, ohne Meldung). Punkte:
  6 anteilig für die Handys im Team, die die echte finden, dazu 2 für jedes Handy aus einem anderen Team, das auf die
  eigene reinfällt (höchstens 4). Die Auflösung zeigt die echte groß und die erfundenen mit Team und Stimmen.
- Höher oder tiefer? (Art `hoeher`, 3 Ketten, je 60 Sekunden), Gestaltung nach The Higher Lower Game: zwei Hälften mit
  abgedunkeltem Bild (hier Emoji statt Fotos), Begriff in Anführungszeichen, Zahl in Hellgelb, weißer VS-Kreis, der grün
  oder rot wird, Knöpfe „Mehr“ und „Weniger“ mit weißem Rand, Schrift Nunito statt der Schrift des Originals. Jedes Handy
  spielt die Kette in eigener Reihenfolge, der Server prüft jeden Tipp (gleich große Zahlen zählen als richtig). Punkte:
  10 × Serie / 8, höchstens 10; wer bei Zeitablauf noch spielt, behält seine Serie. Ketten: Gehälter von 14 Berufen
  (Entgeltatlas, Stichtag 31.12.2025), Einwohner der 11 Orte im Tecklenburger Land (IT.NRW, 31.12.2024), Kalorien von
  15 Weihnachtsessen (Bundeslebensmittelschlüssel 4.0). Der Beamer zeigt live die längsten Serien, die Auflösung die
  ganze Kette.
- Was denkt die Klasse? (Art `meinung`, 4 Aussagen, je 30 Sekunden): erst Ja oder Nein (geheim, am Beamer steht nur das
  Ergebnis), dann schätzen, wie viel Prozent Ja sagen. Punkte nur für die Schätzung: genau 10, ab 40 Prozentpunkten
  daneben 0. Wer gewählt, aber nicht abgeschickt hat, dessen Handy schickt kurz vor Schluss ab (Schätzung sonst 50 %).

Drittes Fragenset „FOS“ (Gesundheit und Soziales, Dezember 2026, zuerst für die FOS 11C): Weihnachtsrunden und Spielepool
wie bei der Sozialassistenz, dazu Wiederholungsrunden zu den Themen der Klasse. Kamera oder Kopf? (Urteil-Spiel mit den
Knöpfen „Kamera“ und „Kopf“: Beobachtung oder Deutung, je vier Sätze aus Kita und Pflege), Welcher Fehler ist das? (die fünf
Wahrnehmungsfehler der Stationen: Erwartung, Halo, erster Eindruck, Sympathie, Hawthorne; nur im Pool, weil die FOS 11C die
Beobachtungsfehler noch nicht hatte, und sonst in keiner FOS-Runde), Wie wird hier beobachtet?
(Paare zu den Beobachtungsformen), Was wollen alle von Finn? (Rollen nach Dahrendorf, Finn wie im Live-Spiel „Alle ziehen an
Finn“), Okay oder tabu? (Datenschutz im Praktikum, Knöpfe „Okay“ und „Tabu“), Praktikum im Advent (Kita und Pflege, drei
Fragen aus „Pflege im Advent“ mit `pflegeFrage()`), eine eigene Buzzer-Runde (sechs Fragen zu den Themen, sechs aus der
Buzzer-Runde der Sozialassistenz) und Was denkt die Klasse? mit einer Aussage zu Kita und Pflege. Vorausgewählt sind 11 Runden
mit dem Glücksrad (etwa 59 Minuten), der Rest des Pools ist abgewählt. Beim Paare-Spiel nennt `paarWorte` die Hinweise für links
und rechts („erst die Situation antippen, dann die Form“).

Glücksrad (Art `rad`, nur im Teamspiel, Idee aus dem TikTok-Video einer Lehrkraft, Dezember 2026), je Set eine eigene Runde:
`rad-f` (FOS, vorausgewählt vor dem Finale), `rad-p` (Sozialassistenz) und `rad-k` (KFZ), die beiden letzten zuerst abgewählt.
Am Beamer ein Rad mit acht Feldern, je zwei für Quiz, Erklären, Pantomime und Summen; darüber die Punkte der Teams. Die Teams
mit Handys sind reihum dran (Reihenfolge fest ab der Rundenkarte), jedes Team gleich oft, zusammen etwa sechs Züge
(`RAD.zuege`). Leertaste dreht (4,6 Sekunden, mit Klicken), der Server zieht Feld und Aufgabe, keine Aufgabe kommt zweimal.
Bei Erklären, Pantomime und Summen bekommt ein Handy aus dem Team am Zug das Wort groß aufs Display (wer noch nicht vorne
war, zuerst); der Beamer zeigt es erst bei der Auflösung, andere Handys bekommen es nie. Quizfragen stehen am Beamer und
an den Handys des Teams. Die Uhr läuft erst, wenn das Rad steht (Quiz 30, Erklären 60, Pantomime 60, Summen 45 Sekunden), und
löst nicht von selbst auf: R richtig (20 Punkte), F falsch, N neu drehen (gleiches Team, andere Aufgabe), Z 10 Sekunden mehr,
A auflösen ohne Punkte. Die Aufgaben stehen je Runde in `aufgaben` (Quiz mit Antwort, Info und Quelle; Begriffe und Liedtitel
ohne Liedtexte); beim Start prüft der Server, dass jedes Feld genug Aufgaben hat und keine doppelt ist.

„Wo bin ich?“ (Art `geo`, je 4 Fotos): Der Beamer zeigt ein Straßenfoto, die Handys eine Weltkarte zum Zoomen (zwei Finger,
Plus und Minus, Ziehen) und Antippen. Punkte wie bei GeoGuessr: 10 × e^(−km/1500), also bei 100 km noch 9, bei 1000 km 5.
Die Auflösung zeigt alle Tipps als Punkte mit Linien zum Ziel und die fünf Nächsten. Die Fotos lädt nur der Beamer direkt
von Wikimedia Commons (zwei Server, sonst ein Hinweis), weil der Dateiname den Ort verrät; Bildnachweise am Beamer und in
`public/quiz/bilder/LIZENZ.txt`. Weltkarte aus Natural Earth (gemeinfrei): `public/quiz/welt.svg` (grob, für die Handys) und
`welt-fein.svg` (Beamer), beide Mercator mit gleichen Zahlen, damit Tipp und Karte zusammenpassen.

Punkte: Jede Frage bringt bis zu 10 Punkte, anteilig (Minispiele: Anteil richtig; Reaktion: 10 Punkte bis 250 ms, dann
weniger, für jede gültige Zeit mindestens 1, nur Fehlstarts 0; Pumpen im Verhältnis zum Besten). Schätzen: 15 Punkte für den nächsten Tipp, dann gleichmäßig
weniger (im Teamspiel zählt der Median des Teams, 15, 10, 6, 3, 1). Im Teamspiel zählt der Schnitt aller Handys im Team.
Wer bei einem Minispiel nicht fertig wird, dessen Handy schickt kurz vor Zeitende ab, was schon getippt ist.
„Zur Siegerehrung“ (Knopf oder Taste S) geht jederzeit; eine laufende Frage wird dabei noch gewertet, „Zurück zum Quiz“
macht es rückgängig. Tasten am Beamer: → oder Leertaste weiter, ← zurück, A auflösen, Z zehn Sekunden mehr, S
Siegerehrung, B schwarz, F Vollbild (bei der Buzzer-Runde: Leertaste 3-2-1, R richtig, F falsch, sobald ein Team gebuzzert
hat); Punkte lassen sich im Zwischenstand von Hand korrigieren. Der Zwischenstand zeigt
mit Pfeilen, wer seit dem letzten Stand auf- oder abgestiegen ist.

Technik: `quiz.ts`. Das Spiel ist ein KV-Eintrag, jede Antwort, jeder Name und jedes Ergebnis ein eigener. Zwei
Versionszähler (Spieler, Antworten) und Zwischenspeicher von 0,5 Sekunden je Instanz halten die Lesezugriffe klein; die
Steuerung schreibt mit Versionsprüfung, damit nichts doppelt zählt. Gestaltung: dunkles Pflaume, Creme, Pastellkacheln,
Schrift DM Sans; für den Spielepool Bungee, Jockey One, Libre Franklin und Nunito (alle SIL Open Font License, unverändert
in `public/quiz/fonts/`). Alles läuft nach 12 Stunden ab.

## Debatte im Feed (Streitfall „Deckel drauf?“, Politik KFZ)
| Wer | Adresse |
|---|---|
| Klasse (QR-Code) | `/r/kfzu1-deckel` (KFZU1), `/r/kfzu2-deckel` (KFZU2) |
| Lehrkraft (Wand) | `/r/kfzu1-deckel?lehrer=<LEHRER_TOKEN>` (auch per Knopf in der Verwaltung) |

Die Pro-Contra-Debatte zum Spritpreisdeckel schriftlich als Thread, für Klassen, denen die mündliche Debatte zu schwer
ist. Unter dem Post des erfundenen „Pendler-Kuriers“ steht je Gruppe ein Post mit Rolle, Ziel und Position aus den
Akteurskarten (SPD, CDU, SoVD, en2x, Leon, Petra), dazu die erfundene Reporterin Jana mit echten Zitaten der Opposition.
Runde 1: Jede Gruppe postet unter ihrem Gruppen-Post ihr stärkstes Argument mit Plakette. Runde 2: Antwort an den
Partnertisch („Sie sagen …, aber …“). Die Eskalation „Kalle“ ist eine bloße Meinung ohne Grund und Beleg: „Plakette oder
Mängelbericht?“ Like heißt Plakette, die Wand sortiert nach Likes, Enter zeigt den besten Post groß mit den Prüfpunkten.
Inhalte in `main.ts` (`DECKEL_DEBATTE`), Ablauf im Erwartungshorizont an der Wand.

## Anonyme Gruppenwahl „Herzblatt“
| Wer | Adresse |
|---|---|
| Lehrkraft (Beamer) | `/gruppen?lehrer=<LEHRER_TOKEN>` → „Neue Gruppenwahl starten“ |
| Klasse (QR-Code am Beamer) | `/gruppen/<code>`, ohne QR: `/gruppen` → Code eingeben |
| Klasse (fester Link, z. B. als Material in Pult) | `/gruppen/jetzt` → zuletzt gestartete Gruppenwahl, ohne Code |

Jede Person gibt ihren Vornamen ein und bekommt einen zufälligen Decknamen („Melancholische Bratwurst“)
mit einer zufälligen Figur (Farbe, Form, Augen, Mund, Hut, Brille, Extra). Danach ein Profil mit sechs Fragen:
Rolle, Tempo, Präsentieren, Konflikte, dazu zwei Spaßfragen (Pizza Hawaii, Getränk – das hält die Figur in der Hand).
Auf dem Handy steuert man die eigene Figur wie in Fortnite durch den Raum: links ein Joystick, der dort erscheint,
wo der Daumen aufsetzt (am Rechner WASD oder Pfeiltasten), rechts unten der Knopf „Hinsetzen“ bzw. „Aufstehen“.
Die Kamera folgt der Figur, Tische sind Hindernisse. Steht man an einem Tisch, zeigt das Handy die Profile dort.
Am Beamer laufen alle Figuren live mit (Positionen über `/api/gruppen/<code>/pos`, ein KV-Schlüssel pro Figur,
die Liste wird pro Instanz 300 ms zwischengespeichert). Volle Tische sind gesperrt, „Noch gesucht“ zeigt
fehlende Rollen, ein Spruch pro Tisch bei auffälliger Mischung. Die Geometrie des Raums steht in `public/gruppen/raum.js`.
Phasen am Beamer (Tasten 1–3): Anmelden · Tische öffnen · Auflösen (die Vornamen erscheinen unter den Figuren).
Tische 2–8 und Plätze 2–6 stellt man in der Leiste ein. H blendet die Leiste aus.
Vornamen verlassen den Server erst in der Phase „Auflösen“. Alles läuft nach 12 Stunden ab.
Ausnahme mit „🎭 Rollen an“ (seit 18.11.2026, KFZ-Klasse): keine Profilfragen und keine Ausweisseite, die Vornamen
stehen von Anfang an bei den Figuren, Hinsetzen und „Ausgleichen“ gehen ohne Profil.
Figuren ohne Profil (z. B. doppelt gescannt) verschwinden beim Auflösen. Fragen und Decknamen in
`public/gruppen/daten.js`, Figuren in `public/gruppen/figur.js`, Server in `gruppen.ts` (Sitzplan in einem
KV-Schlüssel mit `kv.atomic()`, damit kein Platz doppelt vergeben wird).

### 3D-Welt auf Handy und Beamer (Zinssturm-Welt)

Die Spielansicht ist eine 3D-Welt: ein Platz mit Häusern und Bäumen ringsum, die Tische stehen genau an den
Stellen aus `raum.js`. Server, Phasen, Fragen und Decknamen sind unverändert.

**Handy:** Die Kamera schaut der eigenen Figur über die Schulter. Links erscheint der Joystick unter dem Daumen,
Wischen auf der rechten Bildhälfte dreht die Kamera, am Rechner WASD oder Pfeiltasten und Maus ziehen.
Kopfzeile, Tischkarte, Knopf und Meldungen sind dieselben wie vorher.

**Beamer:** dieselbe Welt mit fester Kamera schräg von oben, alle Tische und der Eingang sind im Bild.
Tafel, Steuerleiste und die Listen der Tische bleiben HTML. Die Listen liegen wie Matten auf dem Boden vor den
Tischen: Die Leinwand hat dort ein Fenster, die Figuren laufen darüber. Bei zwei Tischreihen stehen die Listen
der hinteren Tische als Karten über dem Platz. Beim Auflösen erscheinen die Vornamen kurz nacheinander als
Schild an den Figuren, die Figur jubelt, der Tisch leuchtet in seiner Farbe.

- `public/gruppen/platz3d.js`: der Platz (Boden, Tische, Stühle, Schilder, Figuren, Kamera) für Handy
  (`sicht: "verfolger"`) und Beamer (`sicht: "fest"`).
- `public/gruppen/figur3d.js`: die Figur mit dem Aussehen aus `daten.js` und das Getränk als kleines Modell.
- `public/welt3d/`: gemeinsamer Bausatz mit Zinssturm (Welt, Grundfigur, Kamera, Steuerung, three.js 0.185.0
  als lokale Datei mit Lizenz). Der Ordner wird immer als Ganzes kopiert, siehe `public/welt3d/LIESMICH.md`.
- **Koordinaten:** Server und alle Geräte rechnen weiter in Bühnen-Pixeln (x 0 bis 1250, y 90 bis 900).
  Die Welt rechnet um: 1 Pixel = 1,25 cm nach rechts und 2 cm in die Tiefe. Kollision und „Tisch in der Nähe“
  kommen weiter aus `raum.js`. 2D- und 3D-Geräte passen deshalb zusammen.
- **Schilder:** Über jeder Figur steht klein der Deckname, nach dem Auflösen groß der Vorname. Nachbarn tragen
  ihr Schild auf verschiedenen Höhen. Am Beamer hängt es in der vorderen Tischreihe am Rücken, damit es niemandem
  am Tisch das Gesicht verdeckt.
- **Ohne WebGL** (oder wenn die Bausteine nicht laden) bleibt die 2D-Ansicht. Erzwingen: `?2d` an die Adresse
  hängen (am Beamer `&2d`).
- **Leistung:** Pixeldichte höchstens 1,5, keine echten Schatten, Bäume und Häuser als InstancedMesh. Fällt die
  Bildrate drei Sekunden unter 25, schaltet die Seite eine Qualitätsstufe herunter. Wer steht oder sitzt, wird
  als eine Geometrie gezeichnet. Prüfanzeige: `?fps=1` (am Beamer `&fps=1`), feste Stufe: `?stufe=0` bis `3`.

### Rollen-Tische und Ausgleichen

- **Rollen** (Leiste: „🎭 Rollen an/aus“): Die Tische heißen dann wie Rollen, für die KFZ-Reihe zum
  Spritpreisdeckel Leon, SPD, CDU, en2x, SoVD und Petra (`public/gruppen/rollen.js`, eigene Bilder ohne Logos).
  Wer an einem Tisch steht, sieht auf dem Handy die Rollenkarte (wer, Ziel, Position). In der 3D-Welt steht neben
  jedem Tisch eine Infotafel mit Bild. Mit Rollen sind die Karten schon beim Anmelden zu sehen. Stellt man
  weniger Tische ein, fallen die letzten Rollen weg (bei fünf Tischen Petra).
- **Gleich große Gruppen** (nur mit Rollen): Jeder Tisch nimmt erst die Grundzahl auf (25 Personen an 6 Tischen:
  4). Die übrigen Plätze gehen erst auf, wenn alle Tische die Grundzahl haben. Es zählen alle Angemeldeten.
  Server und Handy rechnen mit derselben Funktion (`obergrenzen` in `daten.js`). So bleibt keine Rolle leer.
- **Ausgleichen** (Leiste, ab „Tische öffnen“, auch nach dem Auflösen): Wer ein Profil hat und noch steht, kommt
  an den kleinsten Tisch, bei Gleichstand an den, vor dem er steht. Danach gibt der größte Tisch an den kleinsten
  ab, bis alle Tische höchstens eine Person auseinander sind. Wechseln muss, wer sich zuletzt gesetzt hat (der
  Sitzplan speichert dafür die Zeit). Das Handy meldet „Die Lehrkraft hat dich umgesetzt“. Der Knopf leuchtet
  gelb, wenn es etwas auszugleichen gibt. Geht auch ohne Rollen.

## Hörseiten (`/hoeren/<name>`)
Hörfassungen und Podcasts zu Arbeitsblättern, die Klasse öffnet sie per QR-Code. Seit 09.12.2026 sehen alle Seiten
aus wie eine Podcast-App: dunkel, großes Cover, Folgenliste, Miniplayer. Den Look erzeugt ein gemeinsamer Player.

- **Player:** `public/hoeren/_player/player.css` und `player.js`. Die Seite bringt nur schlichtes HTML mit, das Skript
  baut daraus Cover, Kopf, Folgenliste, Miniplayer und Vollbild-Player (Handy) bzw. Leiste unten (Rechner).
  Eine Änderung am Player gilt sofort für alle Seiten. Ohne JavaScript bleibt die einfache Liste lesbar.
- **Neue Seite:** `public/hoeren/_player/vorlage.html` nach `public/hoeren/<name>.html` kopieren, MP3s nach
  `public/hoeren/<name>/`. Die Vorlage erklärt alle Felder (Typ, Farbe, Folgen, Abschnitte, Sprungmarken).
  Sie selbst ist nicht abrufbar, weil der Server keine Adressen auf `.html` ausliefert.
- **Farbe:** Jede Seite bekommt eine eigene `data-farbe` für Cover und Farbverlauf, weiße Schrift muss darauf gut
  lesbar sein. Vergebene Farben: `grep -o 'data-farbe="#[0-9a-f]*"' public/hoeren/*.html`
- **Länge:** steht in `data-dauer` (Sekunden), der Player zeigt sie selbst. „etwa 1:26 Minuten“ in `.meta`
  blendet er aus.
- **Einzelne Aufnahme per QR-Code:** `/hoeren/<name>#teil-2` wählt sie aus. Nach dem Ende spielt nichts
  automatisch weiter, damit Stationen funktionieren.
- **Abspielen:** Tempo 1× oder 0,85× (gilt für alle Folgen), 10 Sekunden zurück, Steuerung auf dem Sperrbildschirm
  mit Cover (Media Session). MP3s lädt das Skript als Ganzes, weil der Server keine Teilabrufe (Range) kann.
  So spielt auch iOS sie sicher ab.
- **Schrift:** Hanken Grotesk (SIL Open Font License) liegt in `_player/fonts/`, nichts wird von Google geladen.
- **Ausnahme:** `sprit-rollen.html` (Rollenkarten mit Sprachwahl) hat einen eigenen Aufbau, dort sind nur Farben,
  Schrift und Play-Knopf angeglichen.

## Deno Deploy
KV-Datenbank muss angehängt sein, `LEHRER_TOKEN` als Secret. Update = auf `main` pushen.
Notschalter für die ganze Seite: `DEAKTIVIERT = true` in `main.ts`.

## Lokal
```
LEHRER_TOKEN=test PORT=8123 KV_PATH=./test.kv deno run -A --unstable-kv main.ts
```
