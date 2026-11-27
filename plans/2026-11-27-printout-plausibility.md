# Ausdrucke robust lesen: Prüfkatalog, gestufte Übernahme, klare Meldungen

Branch: `feat/printout-plausibility` · Stand: 27. November 2026 · Workflow: PIV (`/implement` autonom nach Freigabe)

## Context

Rückmeldung von Nutzern: Der Upload eines Meyton-PDFs „gehe nicht mehr“, die Meldung sage, es sei kein Meyton-PDF. Lokal
ließ sich das nicht nachstellen: 78 von 79 eigenen Ausdrucken werden über den echten Upload gelesen und angelegt, auch auf
einer frischen Datenbank. Die Prüfung hat aber gezeigt, wo das Lesen von PDFs nicht robust ist:

1. **Nur Seite 1.** `readPrintoutValues` liest nur die erste Seite. Probe-Ausdrucke mit 80 Schuss gehen über zwei Seiten
   (Serien 7 und 8 auf Seite 2, beide Layouts). Das Ergebnis auf Seite 1 zählt alle Serien, die Selbstprüfung lehnt mit
   `sums` ab.
2. **Umbrochene Zeilen.** Ghostscript bricht „Serien:“ nach sechs Werten um, die Fortsetzung steht ohne Beschriftung in
   der Zeile darunter. Der Leser verliert sie.
3. **Nur eine Schreibweise der Summen.** Freihand druckt „88 (92.7)“ (Ringe, Zehntel in Klammern), Auflage druckt
   „294.0 (279)“ (Zehntel, Ringe in Klammern). `parseSum` kennt nur die erste Form: Bei **jedem** Auflage-Ausdruck
   prüft der Leser deshalb keine Summe (heute 13 „ok“ ohne Summenprüfung). Im Modus Probe druckt Auflage
   „Ergebnis: 0 (469)“; das liest er als Ringe 0 und Zehntel 46,9 und lehnt ab.
4. **Alles oder nichts.** Jede einzelne fehlgeschlagene Prüfung verwirft alle Werte: eine Marke im Trefferbild, ein
   Teiler, ein Streuwert. Die Werte selbst sind dann oft durch Summen und Zähler belegt, gehen aber verloren.
5. **Meldungen ohne Weg.** Ein Foto, eine leere Datei (etwa am iPhone aus iCloud, noch nicht geladen), ein Scan ohne
   Text oder eine Datei mit mehreren Ausdrucken enden in „Das ist kein PDF.“, „Auf dem Ausdruck steht keine ID.“ oder
   „Auf dem Ausdruck stehen verschiedene IDs.“. Niemand erfährt, was stattdessen geht. Das ist der wahrscheinlichste
   Kern der Rückmeldung.

Befund an der Prod-Sicherung vom 16. November 2026 (137 Ausdrucke, 11 ohne Werte): 3 sind Fall 1 bis 3, 6 sind richtig
abgelehnt (Trainingsscheibe, Balken-Spiel, Ausdrucke ohne Schusswerte), 2 passen nicht zur Disziplin der Scheibe
(„Kleinkaliber 50 Meter Auflage“ mit dem Scheibenbild LG 10 m). An den 51 PDFs der Treffsicher-Sicherung dieselben
Fälle.

Ziel des Users: universell, robust, fehlertolerant, so gebaut, wie man Software mit gutem Gewissen verkaufen würde. Die
Leitlinie dafür: **großzügig beim Lesen, streng beim Übernehmen.** Toleranz kommt aus Plausibilitätsprüfungen: Jede
Angabe wird genommen, wenn sie sich gegen andere Angaben bestätigt. Was nicht passt, fällt einzeln weg, mit Grund. Nie
geraten wird weiter: Mehrdeutiges entscheidet nur der Ausdruck selbst, ein Widerspruch im Kern verwirft den Kern.

## Approach

### Schichten

| Schicht | Ort | Aufgabe |
|---|---|---|
| Rohwerte | `packages/meyton-pdf/src/values/read.ts` | Text und Zeichnung **aller Seiten** lesen; Zahlen roh mit ihrer Schreibweise (mit oder ohne Nachkommastelle), umbrochene Listen fortsetzen. Keine Deutung. |
| Deutung | neu `packages/meyton-pdf/src/values/notation.ts` | Was ist Ring, was Zehntel: Schreibweise je Ausdruck aus den eindeutigen Summen, mehrdeutige nur mit ihr. |
| Prüfkatalog | neu `packages/meyton-pdf/src/values/checks.ts`, genutzt von `reading.ts` | Benannte Prüfungen mit Ergebnis `pass`, `fail` oder `absent`, je Teil (`core`, `positions`). Kern braucht mindestens eine bestandene Bestätigung und keinen Widerspruch. Fällt nur `positions`, bleibt der Kern ohne Bilder. |
| Plausibilität gegen die Disziplin | `apps/spiegel/src/lib/printouts/values.ts` und neu `plausibility.ts` | Scheibenbild aus den gezeichneten Ringen erkennen und mit der Disziplin vergleichen; Schusszahl und Serienlänge; Lagen gestuft (Lagen weg statt alles weg). |
| Annahme der Datei | `apps/spiegel/src/lib/printouts/store.ts`, `packages/meyton-pdf/src/printout.ts`, `fetch-card/texts.ts` | Art der Datei erkennen (leer, Foto, PDF, anderes), Scan ohne Text erkennen, Meldungen mit Weg. |
| Werkzeug | neu `apps/spiegel/tools/printout-corpus.ts` | Vorher/nachher über beliebige Ordner mit Ausdrucken, nur Zahlen und Prüfsummen. |

### Rohwerte

- `readPrintoutValues` liest jede Seite (Grenzen `DEFAULT_LIMITS` über alle Seiten zusammen: Zeit, Textstücke, Zeichen;
  `maxPages` wie bisher) und gibt sie an die neue reine Funktion `valuesOfPages(pages: PageContent[])`
  (`PageContent = { pieces: TextPiece[]; shapes: PathShape[] }`). `valuesOf(pieces, shapes)` bleibt als
  `valuesOfPages([{ pieces, shapes }])`.
- Je Seite eigene Bilder (`readPictures`) und eigener Text (`readText` mit den Rahmen dieser Seite). Kopf (Disziplin,
  Modus, Stand, Beschriftungen) nur von Seite 1. Von Seite 2 an: Serienblöcke und Bilder, hinten angehängt.
  `PrintoutValues.pages` = Zahl der Seiten; `PrintoutValues.laterPageHead` = `true`, wenn auf einer späteren Seite eine
  Beschriftung aus `LABELS` über dem ersten Serienkopf steht (ein zweiter Ausdruck in derselben Datei).
- Zahlen roh: `PrintedNumber = { tenths: number; decimals: 0 | 1 }` („97“ → `{ tenths: 970, decimals: 0 }`, „99.9“ →
  `{ tenths: 999, decimals: 1 }`). `PrintedSum = { first: PrintedNumber | null; second: PrintedNumber | null }` für
  „a (b)“, „a“, „(b)“. Ersetzt `SumValue` (`result`, `SeriesValues.sum`). Die Zeile „Serien:“ wird
  `seriesList: PrintedNumber[] | null` (ersetzt `seriesRings`).
- Umbrochene Listen („Serien:“, „Zähler:“): Zeilen unter der Beschriftung, über der nächsten Beschriftung bzw. dem
  ersten Serienkopf, außerhalb der Bilder und links von ihnen, deren erstes Stück höchstens 2 pt links vom ersten Wert
  der Beschriftungszeile beginnt und die selbst keine Beschriftung (Stück mit „:“ am Ende) tragen, werden in
  Lesereihenfolge angehängt.

### Deutung (Schreibweise)

`sumNotation(values): "ringsFirst" | "tenthsFirst" | "unknown" | "mixed"` aus allen gedruckten Summen (Ergebnis, Köpfe
der Serien) und der Zeile „Serien:“:

| Beleg | spricht für |
|---|---|
| Summe mit `first.decimals 0` und `second.decimals 1` | `ringsFirst` |
| Summe mit `first.decimals 1` und `second.decimals 0` | `tenthsFirst` |
| „Serien:“ mit mindestens einem Wert mit Nachkommastelle | `tenthsFirst` |
| alles andere | nichts |

Belege für beide → `mixed` (Kern `fail`, Problem `notation`); keiner → `unknown`.

`interpretSum(sum, notation): { rings: number | null; tenths: number | null } | "invalid"`:

| Form | `ringsFirst` / `unknown` | `tenthsFirst` |
|---|---|---|
| ganz (ganz) | Ringe = erste; zweite ohne Nachkommastelle: `invalid` | Zehntel = erste (×10 schon in `tenths`), Ringe = zweite |
| ganz (Komma) | Ringe, Zehntel | `invalid` |
| Komma (ganz) | `invalid` | Zehntel, Ringe |
| Komma (Komma) | `invalid` | `invalid` |
| ganz allein | Ringe | Ringe |
| Komma allein | Zehntel | Zehntel |
| (ganz) allein | `invalid` | Ringe |
| (Komma) allein | Zehntel | `invalid` |

Bei `unknown` und „ganz (ganz)“: `invalid` (nie raten). `invalid` heißt: Diese gedruckte Summe ist nicht lesbar und
zählt als `absent`, nicht als Widerspruch.

**Platzhalter der Probe:** Im Modus Probe gilt ein gedeuteter Teil mit dem Wert 0 als nicht gedruckt, wenn es Schüsse
gibt (Meyton druckt dort 0 statt eines Ergebnisses). Nur im Modus Probe, nur der Wert 0.

### Prüfkatalog

`CheckId` (fest, Reihenfolge = Reihenfolge der Prüfung):

| Id | Teil | `pass` | `fail` | `absent` |
|---|---|---|---|---|
| `shots` | core | ≥ 1 Schuss | 0 Schüsse | – |
| `mode` | core | Probe, Vorbereitung/Probe, Wertung | anderer Modus | – |
| `shotValue` | core | jeder Wert 0 … 10,9, Innenzehner ≥ 10,0 | sonst | – |
| `pages` | core | eine Seite, oder später ohne Kopf | `laterPageHead` | – |
| `series` | core | Serien 1 … n (über alle Seiten; auch im Modus Probe) | Lücke, Doppel | keine Serien |
| `notation` | core | `ringsFirst`, `tenthsFirst`, `unknown` | `mixed` | – |
| `seriesSums` | core | jede lesbare Summe = Werte der Serie | eine weicht ab | keine lesbar |
| `seriesList` | core | Liste = Summen der Serien (alle oder nur mit Schüssen) | weicht ab | nicht gedruckt |
| `result` | core | = Summe aller Werte | weicht ab | nicht lesbar |
| `counts` | core | 11 Felder, je Ring 10 … 0 = Zählung | weicht ab | nicht gedruckt oder 12 Felder (Trainingsscheibe) |
| `innerTens` | core | = Zahl der Sterne | weicht ab | nicht gedruckt |
| `marks` | positions | Marken im Bild der Scheibe = Schüsse, Bilder je Serie passen (`picturedSeries`) | sonst | kein Bild |
| `teilerRefs` | positions | Schussnummern der Teiler gültig | sonst | keine Teiler |

Urteil (`printoutReading`):

- Ein `fail` im Kern → `{ kind: "rejected", problem, layout, discipline, checks }`; `problem` ist die Id der ersten
  fehlgeschlagenen Prüfung (bestehende Codes bleiben gleich: `empty` für `shots`, `mode`, `shotValue`, `series`,
  `sums` für `seriesSums`/`seriesList`/`result`, `innerTens`, `counts`; neu `pages`, `notation`, `unconfirmed`).
- Kein `fail` im Kern, aber keine der Bestätigungen `seriesSums`, `seriesList`, `result`, `counts`, `marks` mit `pass`
  → `rejected` mit `unconfirmed` (Werte, die nichts bestätigt, kommen nicht hinein).
- Sonst `ok`. Fällt ein Teil `positions`, ist `reading.pictures` leer und `reading.dropped` nennt die Ids
  (`["marks"]`). `reading.checks` hält jedes Ergebnis (`{ id, outcome }`), `reading.notation` die Schreibweise,
  `reading.pages` die Seiten.
- `READER_VERSION = "meyton-values@3"`: Spiegel liest gespeicherte Ausdrucke neu (`reread.ts`, beim Start und stündlich).

### Plausibilität gegen die Disziplin (Spiegel)

- `detailsFromReading` wird gestuft. Fatal bleiben nur: Scheibenbild der Disziplin passt nicht zum Bild (`target`, neu,
  siehe unten) und `checkDetails` (`details`). Alles, was nur die Lagen prüft (`rings`, `marks`, `center`, `circle`,
  `spread`, `teiler`, `verifyShots`), lässt die Lagen weg und behält Werte, Serien und Ergebnis:
  `{ ok: true; details; stand; dropped: ValuesProblem | null }`.
- Neu `apps/spiegel/src/lib/printouts/plausibility.ts`, rein:
  - `recognizeTarget(picture): TargetId | "other" | null`: Verhältnisse der gezeichneten Ringdurchmesser gegen
    `drawnRingDiametersMm` jedes Scheibenbilds aus `TARGETS` (dieselbe Toleranz wie `frameOf`, `SCALE_TOLERANCE`). Genau
    eins passt → seine Id; keins → `"other"`; kein Bild oder weniger als vier Ringe → `null`.
  - `disciplineFit(reading, discipline: { targetId; plannedShots; seriesShots; officialScoring }): { problems:
    ("target" | "shots" | "seriesLength")[]; notes: ("scoring")[] }`. `target`: erkannt ≠ Scheibenbild der Disziplin
    (`"other"` zählt als anders, `null` prüft nicht). `shots`: Wertung und `plannedShots` gesetzt (nicht 0) und Zahl der
    Schüsse ≠ `plannedShots`. `seriesLength`: Wertung, `seriesShots` gesetzt, eine Serie außer der letzten hat eine
    andere Länge. `scoring` (nur Hinweis, nie fatal): `notation` `tenthsFirst` und `officialScoring` `rings`, oder
    `ringsFirst` und `decimal`.
  - `detailsFromReading` ruft `disciplineFit` zuerst; ein Problem → `{ ok: false, problem }` (die Lesung bleibt
    gespeichert, Status `inconsistent`, wie heute bei „passt nicht zur Disziplin“).
  - **Änderung bei der Umsetzung (27. November 2026):** Fatal ist nur `target`. Schusszahl, Serienlänge und Wertung
    prüft `disciplineFit` nicht (nach dem Review ohne Hinweise, sie hatten keinen Verwender): Meyton kennt mehr Schüsse als das Soll (SF-08), Zwischenausdrucke weniger, und
    übernommene Treffsicher-Scheiben werten Probe-Ausdrucke als Training. Da v3 alle gespeicherten Ausdrucke neu
    liest und eine Scheibe ohne passenden Ausdruck ihre Werte verliert, hätte eine harte Schusszahl bestehende Werte
    gekostet. Ein anderes Scheibenbild war schon bisher eine Ablehnung (`rings`), jetzt mit eigenem Grund.
- `apply.ts` und `card-values.ts` übernehmen `dropped` nicht in die Datenbank (keine Migration); die Seite zeigt eine
  Scheibe ohne Lagen schon heute richtig (kein Trefferbild).

### Annahme der Datei und Meldungen

- `fileKind(bytes): "empty" | "pdf" | "image" | "other"` in `packages/meyton-pdf/src/header.ts` (rein): Länge 0 →
  `empty`; PDF-Kopf im Fenster → `pdf`; JPEG `FF D8 FF`, PNG `89 50 4E 47`, GIF `47 49 46 38`, WebP `RIFF….WEBP`, HEIC/HEIF
  `ftyp` an Byte 4 mit `heic|heix|hevc|mif1|msf1|avif` → `image`; sonst `other`.
- `readPrintout` gibt zusätzlich `textChars` zurück (Zeichen über alle Seiten); Protokoll (`childResultSchema`) trägt es.
- `storePrintout`: `empty` → `empty`, `image` → `image`, `other` → `notPdf`; ID `missing` und `textChars === 0` →
  `scanned`, sonst `noId`. `idConflict` bleibt der Code, der Text sagt „mehrere Ausdrucke“.
- `fetchCardByUpload`: `file.size === 0` → `empty` statt `notPdf`.
- **Texte zur Freigabe** (erst ins Textbuch Spiegel, dann in den Code; Regeln aus `vault/conventions.md` §10):

  | Code | Text |
  |---|---|
  | `empty` (neu) | „Die Datei ist leer. Liegt sie in iCloud, öffne sie einmal in der App Dateien und wähle sie dann noch einmal.“ |
  | `image` (neu) | „Das ist ein Foto, kein PDF. Tippe die ID unten vom Ausdruck ein. Oder trage die Scheibe von Hand ein und hänge das Foto als Beleg an.“ |
  | `notPdf` | „Das ist kein PDF. Wähle das PDF vom Ausdruck, etwa über den Link aus dem QR-Code.“ |
  | `scanned` (neu) | „Das PDF ist ein Scan ohne Text. Darin findet Spiegel keine ID. Tippe die ID unten vom Ausdruck ein.“ |
  | `noId` | „In diesem PDF steht keine ID. Ohne sie findet Spiegel die Scheibe nicht. Tippe die ID ein oder trage die Scheibe von Hand ein.“ |
  | `idConflict` | „In der Datei stehen mehrere Ausdrucke. Lade jeden Ausdruck einzeln hoch.“ |

- Mehrere Ausdrucke in einer Datei werden **erkannt**, nicht aufgeteilt (entschieden mit dem User am 27. November 2026;
  Aufteilen wäre eine eigene Oberfläche mit je eigener Wahl der Disziplin).

### Werkzeug

`pnpm --filter spiegel printout-corpus <ordner…> --out <datei.json> [--compare <alt.json>]`: liest jedes PDF der
Ordner (rekursiv, nur `.pdf`) im Prozess mit `readPrintout`, `readPrintoutValues`, `printoutReading`; je Datei unter
ihrem sha256: Seiten, Layout, `kind`, `problem`, Zahl der Schüsse, `dropped`, Ergebnisse der Prüfungen. Ausgabe auf
stdout nur Zählungen (je Layout und Problem); `--compare` zählt Übergänge (`ok → rejected:sums` …) und nennt
geänderte Dateien nur mit den ersten acht Zeichen ihres sha256. Keine Namen, IDs, Daten (ADR-029). Berichte nach
`reports/printout-corpus/` (gitignored).

## Files to change

- `packages/meyton-pdf/src/values/types.ts` — `PrintedNumber`, `PrintedSum`, `seriesList`, `pages`, `laterPageHead`;
  `SumValue` und `seriesRings` entfallen.
- `packages/meyton-pdf/src/values/read.ts` — `valuesOfPages`, `PageContent`, `parsePrintedNumber`, `parseSum` (roh),
  `parseNumberList`, Fortsetzung umbrochener Listen, alle Seiten in `readPrintoutValues`.
- `packages/meyton-pdf/src/values/notation.ts` (neu) + `notation.test.ts`.
- `packages/meyton-pdf/src/values/checks.ts` (neu) + `checks.test.ts`.
- `packages/meyton-pdf/src/values/reading.ts` — `printoutReading` über den Katalog, `dropped`, `checks`, `notation`,
  `pages`; `READER_VERSION` 3; neue Probleme.
- `packages/meyton-pdf/src/values/read.test.ts`, `reading.test.ts` — neue Fälle.
- `packages/meyton-pdf/src/__fixtures__/printoutPdf.ts` — `pages` (Folgeseiten), `seriesLineWrap`.
- `packages/meyton-pdf/src/__fixtures__/buildPdf.ts` — nur falls mehrere `rawPages` nicht schon gehen (prüfen, es gibt
  `rawPages` als Liste).
- `packages/meyton-pdf/src/header.ts` + `header.test.ts` — `fileKind`.
- `packages/meyton-pdf/src/printout.ts` + `printout.test.ts` — `textChars`.
- `packages/meyton-pdf/package.json` — Export `./header` gibt es schon; nichts Neues außer wenn `notation`/`checks`
  von außen gebraucht werden (nicht geplant).
- `apps/spiegel/src/lib/printouts/protocol.ts` — `readingSchema` um `dropped`, `checks`, `notation`, `pages`
  (optional für gespeicherte v2-Lesungen), Problem-Enum um `pages`, `notation`, `unconfirmed`; `textChars` in
  `childResultSchema`.
- `apps/spiegel/src/lib/printouts/reader-child.ts`, `reader.ts` — `textChars` durchreichen.
- `apps/spiegel/src/lib/printouts/store.ts` + `store.test.ts` — `fileKind`, `scanned`, neue Gründe.
- `apps/spiegel/src/lib/printouts/plausibility.ts` (neu) + `plausibility.test.ts`.
- `apps/spiegel/src/lib/printouts/values.ts` + `values.test.ts` — gestuft, `dropped`, `disciplineFit`.
- `apps/spiegel/src/lib/printouts/apply.ts`, `apps/spiegel/src/lib/fetch-card/card-values.ts` — Signatur mit
  `dropped`; Disziplin an `detailsFromReading` übergeben (`plannedShots`, `seriesShots`, `officialScoring`).
- `apps/spiegel/src/lib/fetch-card/actions.ts` — `empty` bei leerer Datei.
- `apps/spiegel/src/lib/fetch-card/texts.ts` + `texts.test.ts` — neue und geänderte Texte.
- `apps/spiegel/tools/printout-corpus.ts` (neu), `apps/spiegel/package.json` (Skript `printout-corpus`).
- `apps/spiegel/tools/printout-check.ts`, `tools/printout-check/compare.ts` (+ Test) — auf `PrintedSum`/`seriesList`
  umstellen (gleiche Aussage wie heute).
- Doku: `vault/meyton/meyton-printout.md` („Werte lesen“, „Lesen in Spiegel“), `vault/spiegel/spiegel-edge-cases.md`
  (SF-81 mehrseitige Ausdrucke, SF-82 Schreibweise der Summen, SF-83 Datei ist kein Ausdruck), `packages/meyton-pdf/CLAUDE.md`
  (Exporte, Regel „Nie raten“ um Deutung ergänzen), `apps/spiegel/CLAUDE.md` (Abschnitt „Ausdrucke“), `vault/conventions.md`
  §9 nur falls eine neue Lehre entsteht.

## Required Docs

- `packages/meyton-pdf/CLAUDE.md` (Regeln: nie raten, Grenzen, keine echten Ausdrucke im Paket)
- `vault/meyton/meyton-printout.md` („Werte auf dem Ausdruck, gemessen“, „Werte lesen“, „Lesen in Spiegel“)
- `apps/spiegel/CLAUDE.md` (Abschnitte „Ausdrucke“ und „Scheibe holen“)
- `vault/conventions.md` §9 (Mutation gegenprüfen, `toBeCloseTo` und `null`, Prettier im Paket) und §10 („So schreiben wir“)
- `vault/spiegel/spiegel-edge-cases.md` (SF-41 bis SF-48, SF-72, SF-76)
- `vault/decisions/adr-028.md`, `vault/decisions/adr-029.md`, `vault/decisions/adr-033.md` (Nachtrag 1c)

## Tasks

Jede Task endet mit `pnpm check` grün und einem Commit (Conventional Commits, Englisch). Prettier im Paket bzw. in der App
aufrufen, nie vom Root.

### Teil 0 — Messlatte

**T0.1 Korpus-Werkzeug.** `apps/spiegel/tools/printout-corpus.ts` wie unter „Werkzeug“, Skript in
`apps/spiegel/package.json`. Reine Teile (Zählen, Vergleich) in `apps/spiegel/tools/printout-corpus/report.ts` mit
`report.test.ts` (zwei erfundene Berichte, Übergänge gezählt, nur sha-Präfixe in der Ausgabe). Danach die Messlatte mit
dem **unveränderten** Leser:
```bash
pnpm --filter spiegel printout-corpus packages/meyton-pdf/src/__fixtures__/private/printouts --out reports/printout-corpus/own-before.json
```
Dazu lokal (nicht im Repo) entpackt nach `$TMPDIR/printout-corpus/`: `backups/uploads-spiegel-2026-11-16_0300.tar.gz`
(`printouts/`) und `backups/uploads-treffsicher-2026-11-16_0300.tar.gz`, je `--out reports/printout-corpus/<name>-before.json`.
Commit: `feat(spiegel): printout-corpus tool to compare readings across folders`.

**T0.2 Abgleich mit den Rohdaten** (Wunsch des Users am 27. November 2026: die Ergebnisse verschiedener Importe
vergleichen, alle vorhandenen Scheiben zum Testen nutzen). `printout-corpus … --truth` öffnet die lokale Dev-Datenbank
(Prod-Kopie; `assertDevDatabase`, `--force` für eine andere lokale) und sucht je Ausdruck mit ID und Druckzeit die
Scheiben der Brücke (`source` gesetzt) **aller Konten** mit derselben ScheibenID am Abend der Druckzeit (Zone der
ersten Anlage, `eveningDay`). Verglichen werden die gelesenen Werte (`values.shots`: Zehntel und Innenzehner, in
Folge) mit den Schüssen der aktuellen Revision, im Modus Probe mit den Probeschüssen (`stellung` 0), sonst mit den
Wertungsschüssen. Ergebnis je Datei `truth`: `same` (eine Scheibe gleich), `prefix` (Ausdruck = erste n Schüsse, ein
Zwischenausdruck), `differs` (genau eine Scheibe, anders), `several` (mehrere, keine gleich), `none` (keine Scheibe),
`null` (keine ID, Modus ohne Werte, Leser scheiterte). Rein in `report.ts`: `truthOf(printed, candidates, probe)`
mit Test je Ergebnis; Zählung und Vergleich nehmen `truth` mit auf (Zeilen „Rohdaten …“, Übergänge „Rohdaten: a → b“).
Ausgabe nur Zahlen. Messlatte für alle vier Quellen mit `--truth`. Commit:
`feat(spiegel): compare printout readings with bridge raw data in printout-corpus`.

### Teil A — Leser

**T1 Rohe Zahlen.** `PrintedNumber`, `PrintedSum`, `parsePrintedNumber` („97“, „99.9“, „99,9“; mehr als eine
Nachkommastelle → null), `parseSum` liefert `PrintedSum`, `parseNumberList` für „Serien:“ (ganze und Kommazahlen).
`seriesRings` → `seriesList`. Die Selbstprüfung deutet vorerst wie bisher (erste ganz = Ringe, zweite Komma = Zehntel),
damit die Schnappschüsse der eigenen Ausdrucke gleich bleiben. Tests in `read.test.ts`: jede Form aus der Tabelle oben
roh geparst. Commit: `refactor(meyton-pdf): keep printed sums raw with their notation`.

**T2 Deutung.** `notation.ts` mit `sumNotation` und `interpretSum` genau nach den Tabellen oben; `notation.test.ts`
mit jeder Zeile beider Tabellen, `mixed`, `unknown`, und „0 (469)“ unter `tenthsFirst` → `{ tenths: 0, rings: 469 }`.
Commit: `feat(meyton-pdf): interpret printed sums in both notations`.

**T3 Prüfkatalog.** `checks.ts`: `CheckId`, `CheckOutcome = "pass" | "fail" | "absent"`, `runChecks(values,
notation): { id: CheckId; part: "core" | "positions"; outcome: CheckOutcome }[]` nach der Tabelle oben, Platzhalter der
Probe eingeschlossen. `printoutReading` urteilt über den Katalog (Urteil wie oben), `reading.checks`, `reading.dropped`,
`reading.notation`, `reading.pages`. `checks.test.ts`: je Prüfung ein `pass`, ein `fail`, ein `absent` an
`PrintoutValues`-Objekten (ohne PDF). `reading.test.ts`: Kern-`fail` verwirft, nur `marks`-`fail` behält Werte ohne
Bilder, keine Bestätigung → `unconfirmed`, Auflage-Wertung mit falscher Seriensumme → `sums` (heute unbemerkt).
**Mutation:** je Prüfung den `fail`-Zweig testweise auf `pass` setzen, mindestens ein Test muss rot werden (Backup per
`cp`, nicht `git checkout`). Commit: `feat(meyton-pdf): named plausibility checks with core and positions parts`.

**T4 Umbrochene Listen.** Fortsetzung für „Serien:“ und „Zähler:“ in `readText`. Fixture: `printoutPdf` bekommt
`seriesLineWrap?: number` (Ghostscript-Umbruch nach n Werten, Folgezeile 14 pt tiefer, gleiche x-Spalte). Tests: acht
Serien mit Umbruch nach sechs → `seriesList` hat acht Werte; ein Bildnummer-Stück rechts davon im Rahmen zählt nicht;
eine Folgezeile mit Beschriftung beendet die Liste. Commit: `fix(meyton-pdf): continue wrapped head lists`.

**T5 Alle Seiten.** `PageContent`, `valuesOfPages`, `readPrintoutValues` über alle Seiten mit gemeinsamen Grenzen;
`pages`, `laterPageHead`. Fixture: `printoutPdf` bekommt `pages?: { series: TestSeries[]; pictures?: TestPicture[];
head?: boolean }[]` für Folgeseiten (Serien nummerieren weiter, `head: true` setzt Disziplin und „StandNr“ wie
Ghostscript oben auf die Seite, ohne Beschriftungen aus `LABELS`); `buildPdf` mit mehreren `rawPages`. Tests:
Probe 80 Schuss über zwei Seiten in beiden Layouts → `ok`, 80 Schüsse, 8 Serien, Bilder 1 + 8; eine Folgeseite mit
„Ergebnis:“ → `rejected` `pages`; Grenze `maxTextItems` greift über Seiten hinweg; `tooManyPages` unverändert.
Commit: `feat(meyton-pdf): read values from every page`.

**T6 Deutung einschalten.** `printoutReading` nutzt `sumNotation`/`interpretSum` statt der alten Deutung.
`READER_VERSION = "meyton-values@3"` mit Kommentar zu v3. Tests: Auflage-Wertung „294.0 (279)“ mit passenden Werten →
`ok` und `checks` `seriesSums: pass`; Auflage-Probe „0 (469)“ → `ok`, Ergebnis-Zehntel als Platzhalter `absent`, Ringe
`pass`; „0 (469)“ im Modus Wertung → `sums`. Danach `pnpm --filter @vereinsheim/meyton-pdf test`: Die Schnappschüsse
der eigenen Ausdrucke dürfen sich nur um die neuen Felder (`checks`, `dropped`, `notation`, `pages`) ändern. Vor
`vitest -u` alt gegen neu per Skript vergleichen (nur neue Felder, sonst gleich; `vault/conventions.md` §9 „Neue Felder
ändern eine Charakterisierung“). Weicht ein Wert ab: Circuit-Breaker. Commit:
`feat(meyton-pdf): check sums in tenths-first notation, reader v3`.

### Teil B — Spiegel

**T7 Protokoll.** `readingSchema` um `dropped` (Array der positions-Ids), `checks` (Array `{ id, outcome }`, höchstens
20), `notation`, `pages` (1 … `DEFAULT_LIMITS.maxPages`), alle `.optional()`; Problem-Enum um `pages`, `notation`,
`unconfirmed`. Test in `protocol`-Tests bzw. `reader.test.ts`: eine v2-Lesung ohne die Felder bleibt gültig, eine mit
unbekannter Prüfung nicht. Commit: `feat(spiegel): accept reader v3 readings from the child process`.

**T8 Plausibilität gegen die Disziplin.** `plausibility.ts` mit `recognizeTarget` und `disciplineFit` wie oben;
`plausibility.test.ts`: LP-Ringe → `lp-10m`, LG-Ringe → `lg-10m`, Ringe einer KK-50-m-Scheibe (Maße aus der
Sportordnung, im Test als Zahlen) → `"other"`, drei Ringe → `null`; `disciplineFit` je Problem und der Hinweis
`scoring`. Commit: `feat(spiegel): check a printout reading against its discipline`.

**T9 Gestufte Übernahme.** `detailsFromReading(reading, discipline)` mit `disciplineFit` zuerst, dann Lagen gestuft
(`dropped`), `checkDetails` fatal. Aufrufer `apply.ts`, `card-values.ts` geben die Disziplin der Scheibe mit
(`targetId`, `plannedShots`, `seriesShots`, `officialScoring`). Tests in `values.test.ts`: Teiler daneben → Werte ohne
Lagen, `dropped: "teiler"`; Marke trägt falschen Wert → ohne Lagen, `dropped: "marks"`; Scheibenbild anders →
`target`; Schusszahl anders → `shots`; bestehende Tests angepasst, keiner gestrichen. `apply.test.ts`: Ausdruck mit
falschem Teiler gibt der Scheibe Werte ohne Lage und Status `ok`. Mutation: `disciplineFit` auf „immer passend“ → rot.
Commit: `feat(spiegel): keep printout values when only positions fail`.

**T10 Neu lesen.** `reread.test.ts`: ein gespeicherter Ausdruck mit `meyton-values@2` wird mit v3 neu gelesen (mit
`siteId`, eigene Testanlage). Nur Test, kein Code, falls `reread.ts` die Version schon generisch vergleicht. Commit:
`test(spiegel): reread stored printouts for reader v3`.

### Teil C — Annahme der Datei

**T11 Art der Datei.** `fileKind` in `header.ts` + `header.test.ts` (je Signatur ein Fall, HEIC mit `ftypheic`, leeres
Array, PDF mit 500 Bytes Vorspann, Zufallsbytes → `other`). `textChars` in `readPrintout` (+ Test: erfundener Ausdruck
> 0, PDF nur mit Zeichnung = 0). Commit: `feat(meyton-pdf): tell images, empty files and textless PDFs apart`.

**T12 Gründe in Spiegel.** `childResultSchema.textChars`, `reader-child.ts` schreibt es; `StoreRejection` um `empty`,
`image`, `scanned`; `storePrintout` nach der Tabelle oben; `fetchCardByUpload` mit `empty`. `store.test.ts`: JPEG-Bytes
→ `image`, leere → `empty`, PDF ohne Text und ohne ID → `scanned`, mit Text ohne ID → `noId`. Commit:
`feat(spiegel): name what an uploaded file is when it is no printout`.

**T13 Texte.** `ERROR_TEXT` mit den freigegebenen Texten der Tabelle; `texts.test.ts` hält die Schreibregeln (kein
Semikolon, „…“) und jeden Code. Skriptprüfung: `tools/pruefen.ts` Abschnitt „Scheibe holen“ lädt zusätzlich eine leere
Datei und ein PNG hoch und erwartet die neuen Texte. Commit: `feat(spiegel): upload messages say what to do instead`.

### Teil D — Doku und Messung

**T14 Doku.** Vault und `CLAUDE.md`-Dateien wie unter „Files to change“; SF-81 bis SF-83 mit Befund (Zahlen aus dem
Korpus, keine Namen). `/sync-graph`. Commit: `docs: robust printout reading with plausibility checks`.

## Test steps

1. `pnpm --filter @vereinsheim/meyton-pdf test` (mit lokalem `__fixtures__/private/printouts/`: alle Schnappschüsse
   gleich bis auf die neuen Felder, mindestens 90 % mit Werten).
2. `pnpm --filter spiegel test` (gegen die Dev-Datenbank, nur eigene Testanlagen).
3. `pnpm check` (alle fünf Gates).
4. Korpus nachher und Vergleich:
   ```bash
   pnpm --filter spiegel printout-corpus packages/meyton-pdf/src/__fixtures__/private/printouts --out reports/printout-corpus/own-after.json --compare reports/printout-corpus/own-before.json
   ```
   ebenso für die entpackten Sicherungen. Erwartet: kein Übergang `ok → rejected`; die zwei mehrseitigen Probe- und der
   Auflage-Probe-Ausdruck `rejected:sums → ok`; Auflage-Wertung bleibt `ok`, jetzt mit `seriesSums: pass`.
5. Browser (Dev-Server :3002, Demo-Konto nach `seed:own --demo`): „Scheibe holen“ → PDF hochladen mit einem PNG, einer
   leeren Datei und einem eigenen Ausdruck; Meldungen wie in der Tabelle, Ausdruck öffnet das Blatt „Neue Scheibe“.
6. `pnpm --filter spiegel pruefen --start` (Abschnitt „Scheibe holen“ mit den neuen Fällen).

## Verification

- Korpus-Vergleich (Test step 4) im Validierungsbericht mit Zählungen vorher/nachher je Ordner.
- Mutationsproben aus T3 und T9 im Bericht: je Prüfung, welcher Test rot wurde.
- Was die Daten nicht hergeben, steht im Bericht als „nicht belegt“ mit dem Test, der den Pfad deckt (etwa Probe über
  drei Seiten, HEIC am echten iPhone, mehrere Ausdrucke in einer Datei an einem echten PDF).
- Keine Brücke nötig: Nichts an der Brücke ändert sich (kein neues Binary im Schützenhaus).
- Nach dem Release liest Spiegel gespeicherte Ausdrucke von selbst neu (v3, je Lauf höchstens 50). Danach in Prod per
  Abfrage durch den User: `select "valuesStatus", count(*) from "Printout" group by 1`.

## Circuit-Breaker (User holen)

- Ein Schnappschuss eines eigenen Ausdrucks ändert einen Wert, nicht nur neue Felder.
- Der Korpus zeigt einen Übergang `ok → rejected` oder `ok → ok` mit anderen Schüssen.
- Eine Prüfung lässt sich per Mutation nicht rot machen.
- Ein Text aus der Tabelle verletzt eine Schreibregel des Tests (dann neuen Wortlaut vorschlagen, nicht selbst wählen).
