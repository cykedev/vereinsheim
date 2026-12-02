# Spiegel: Ziele als ein Modell (Stufe 2 von „Ziele und Üben“)

Konzept: „Ziele und Üben“ vom 2. Dezember 2026 (https://claude.ai/artifact/FSHvQbLkaJ652qQjqPMhyH), vom User
freigegeben („Ja, so“): nur noch Ziele, Üben an der Scheibe, ein Ziel je Scheibe, Zeitraum „offen“, die zweite Stufe
der Übungen nicht releasen, sondern in diesen Umbau mitnehmen. Stufe 1 (Streuung je Serie unter der Scheibe) liegt auf
`main`.

## Context

Übungen und Ergebnisziele messen dasselbe: eine Messlatte gegen Scheiben. Heute gibt es dafür zwei Modelle, zwei
Formulare, zwei Listen und zwei Seiten, und drei der vier Arten der Übungen gibt es als Ziel fast genauso. Diese Stufe
legt beides zusammen:

- **Ein Zielmodell mit fünf Messarten:** Scheibe, Serie, Schnitt (gibt es), Jeder Schuss und Streuung je Serie (neu).
- **Zeitraum „offen“:** ein Ziel ohne Ende, für das, was heute eine Übung ist.
- **„Geübt“ an der Scheibe:** Im Eintrag trägt jede Scheibe höchstens ein Ziel („Geübt: 360 halten“ oder „nichts
  geübt“). Eine Scheibe ohne eigene Wahl übernimmt die der Scheibe davor.
- **Übungen werden Ziele:** Eine Migration macht aus jeder Übung ein offenes Ziel mit derselben Kennung, Art und
  Messlatte; die Scheiben eines Eintrags, der eine Übung gewählt hatte, gelten als damit geübt. Nichts geht verloren.
- **Vorschläge für die Messlatte** im Formular, aus den eigenen Scheiben der letzten 180 Tage.

Nicht in dieser Stufe (Stufe 3): die Seite je Art mit eigener großer Zahl, „Beim Üben gegen sonst“ mit Urteil, „wann
das Ziel fällt“ (Soll-Schnitt, geparkt auf `feat/spiegel-soll-schnitt-seite`), die längste Folge.

## Approach

### Branch

`feat/spiegel-ziele-ein-modell`, abgezweigt von `feat/spiegel-uebungen-stufe2` und auf `main` (`71680bb7`) gesetzt.
Die neun Commits der Stufe 2 der Übungen bleiben darunter: Ihre Migration `20261203120000_diary_exercise_kinds` ist in
der Dev-Datenbank angewandt, und ihre Messung der Streuung je Serie und des Soll-Schnitts ist die Vorlage für die neuen
Messarten. Released wird die Stufe 2 nie für sich, nur mit diesem Branch. Der Worktree
`.claude/worktrees/uebungen-stufe2` und der Branch `feat/spiegel-uebungen-stufe2` werden nach dem Merge entfernt.

Umsetzung von Hand, Task für Task, ohne Marker des Autopiloten (der Plan ändert Schema, Migrationen und den Nachtrag
zu ADR-033, die der Guard sperrt). Rückfragen nur bei Produktentscheidungen, Merge, Push und Release.

### Daten für „überall“ ohne Schüsse (ADR-031)

Liste, Start und die Seite eines Ziels messen über die Projektion (`resultGoalCards`), nie über Schüsse. Die zwei neuen
Messarten brauchen dafür zwei neue Felder der Projektion, `PROJECTION_VERSION` steigt auf 9:

- `ProjectedSeries.sigmaMm: number | null` — σ (P5, `group.sigma`) je Serie, aus `seriesSigma` (Stufe 1), roh in mm;
  null aus Summen und unter drei Schuss mit Lage.
- `CardProjection.shotValues?: { rings: [tenths: number, count: number][]; decimal: [tenths: number, count: number][] }`
  — wie viele Wertungsschüsse jeden Wert haben, in Zehnteln (Ring 9 = 90), dünn besetzt und aufsteigend. Gezählt wie
  `shareAtLeast`: `selectShots(asOnPrintout(shots), { kinds: MATCH, need: valueNeed(scoring) })`. Aus Summen fehlt es.

Gerechnet wird beim Schreiben einer Revision; alte Projektionen holt `refreshStaleProjections` nach dem Start nach.
Bis dahin zählen die Scheiben als „ohne Lage“ bzw. „ohne Schusswerte“. Der Vertrag mit der Brücke ändert sich nicht:
**keine neue Brücke nötig**.

### Schema (nur anhängen)

```prisma
enum DiaryGoalMeasure {
  card
  series
  average
  // jeder Schuss ab einem Wert
  shot
  // Streuung je Serie höchstens so viele mm
  spread
}

model DiaryGoal {
  …
  // Tage in der Anzeige-Zone, beide eingeschlossen; `to` null heißt offen (ohne Ende)
  from      DateTime          @db.Date
  to        DateTime?         @db.Date
  // Messung: `measure`, `threshold` und `scoring` gesetzt oder keines (nur bei `result`); `shots` dazu außer bei `shot`
  measure   DiaryGoalMeasure?
  // in der Wertung des Ziels, Zehntel als eine Nachkommastelle; je Schuss (`shot`); bei `spread` mm
  threshold Decimal?          @db.Decimal(6, 1)
  …
  practicedEntries DiaryEntry[]
  practicedCards   DiaryCardPractice[]
}

model DiaryEntry {
  …
  // die Übung des Abends aus der Zeit vor den Zielen; nur noch gelesen von der Migration, Spalte bleibt
  exerciseId     String?
  exercise       DiaryExercise? @relation(fields: [exerciseId], references: [id], onDelete: SetNull)
  // Vorgabe des Abends: Scheiben ohne eigene Wahl und ohne Wahl davor gelten als mit diesem Ziel geübt
  practiceGoalId String?
  practiceGoal   DiaryGoal?     @relation(fields: [practiceGoalId], references: [id], onDelete: SetNull)
  practices      DiaryCardPractice[]
  …
  @@index([practiceGoalId])
}

// „Geübt“ an einer Scheibe eines Eintrags: höchstens ein Ziel je Scheibe. Kein Fremdschlüssel auf die Scheibe
// (ADR-033); gilt nur, solange die Scheibe zu diesem Eintrag gehört
model DiaryCardPractice {
  cardId    String      @id
  entryId   String
  entry     DiaryEntry  @relation(fields: [entryId], references: [id], onDelete: Cascade)
  // null: bewusst nichts geübt
  goalId    String?
  goal      DiaryGoal?  @relation(fields: [goalId], references: [id], onDelete: Cascade)
  createdAt DateTime    @default(now()) @db.Timestamptz(3)
  updatedAt DateTime    @updatedAt @db.Timestamptz(3)

  @@index([entryId])
  @@index([goalId])
}

// `DiaryExercise` bleibt als Tabelle mit dem Altbestand (Kommentar: „vor den Zielen; nur noch von der Migration
// gelesen“). Löschen erst in einem späteren Release, wenn das neue Modell läuft.
```

Zwei Migrationen, damit die neuen Werte der Aufzählung festgeschrieben sind, bevor Daten sie nutzen
(`ALTER TYPE … ADD VALUE` ist erst nach dem Commit nutzbar):

1. `20261204120000_goals_one_model` — Schema: zwei Werte für `DiaryGoalMeasure`, `DiaryGoal.to` ohne `NOT NULL`,
   `DiaryEntry.practiceGoalId` mit Index und Fremdschlüssel, Tabelle `DiaryCardPractice`. Erzeugt mit
   `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` (Lesson
   [[spiegel-dev-db-init-checksum]]: `migrate dev` will die Dev-Datenbank zurücksetzen), angewandt mit
   `migrate deploy`.
2. `20261204120100_exercises_to_goals` — Daten, von Hand geschrieben:

```sql
-- Jede Übung wird ein offenes Ergebnisziel mit derselben Kennung. Beginn: der frühere von Anlage (Tag in der
-- Anzeige-Zone von Spiegel, Europe/Berlin) und erstem Abend, der die Übung gewählt hat.
INSERT INTO "DiaryGoal" ("id", "userId", "familyId", "title", "note", "kind", "from", "to", "measure", "threshold",
  "scoring", "shots", "cards", "deletedAt", "createdAt", "updatedAt")
SELECT x."id", x."userId", x."familyId", x."name", x."note", 'result',
  LEAST((x."createdAt" AT TIME ZONE 'Europe/Berlin')::date,
        (SELECT min(e."day") FROM "DiaryEntry" e WHERE e."exerciseId" = x."id")),
  NULL,
  (CASE x."kind" WHEN 'above' THEN 'shot' WHEN 'series' THEN 'series' WHEN 'target' THEN 'card'
                 WHEN 'group' THEN 'spread' END)::"DiaryGoalMeasure",
  x."threshold", x."scoring",
  CASE x."kind" WHEN 'above' THEN NULL WHEN 'target' THEN x."cardShots" ELSE x."seriesShots" END,
  'all', x."deletedAt", x."createdAt", x."updatedAt"
FROM "DiaryExercise" x
ON CONFLICT ("id") DO NOTHING;

-- Alle Scheiben eines Eintrags mit Übung gelten als mit diesem Ziel geübt: die Übung wird die Vorgabe des Abends.
UPDATE "DiaryEntry" SET "practiceGoalId" = "exerciseId"
WHERE "exerciseId" IS NOT NULL AND "practiceGoalId" IS NULL;
```

`LEAST` übergeht NULL (Übung ohne Abend: Tag der Anlage). Eine Übung im Papierkorb wird ein Ziel im Papierkorb mit
derselben Löschzeit.

### Welche Scheibe womit geübt ist

Eine reine Funktion `practiceOf` (`src/diary/goals/practice.ts`):

```ts
/** je Scheibe des Eintrags in zeitlicher Folge das geübte Ziel; null: nichts geübt */
export function practiceOf(
  cards: readonly { id: string; warmup: boolean }[],
  rows: ReadonlyMap<string, string | null>, // eigene Wahl je Scheibe dieses Eintrags
  entryDefault: string | null, // DiaryEntry.practiceGoalId
  valid: ReadonlySet<string> // Ziele, die gelten: eigene, nicht im Papierkorb, Familie des Eintrags, gemessen
): Map<string, string | null>
```

Regel: eigene Wahl, sonst die der vorigen Scheibe, die kein Einschießen ist, sonst die Vorgabe des Abends. Einschießen
ist ohne eigene Wahl „nichts geübt“ und reicht nichts weiter. Ein Ziel, das nicht mehr gilt (Papierkorb, andere
Familie), ist „nichts geübt“ und reicht als solches weiter.

### Messen der fünf Arten

`measureGoal(rule, cards)` bleibt die eine Messung; „Beim Üben“ ist dieselbe Messung über die geübten Scheiben.

| Messart  | gezählt                                    | Treffer                         | Punkte im Verlauf               |
| -------- | ------------------------------------------ | ------------------------------- | ------------------------------- |
| `card`   | Scheiben mit `shots` Schuss                | Ergebnis ≥ Messlatte            | je Scheibe das Ergebnis         |
| `average`| ebenso                                     | –, Schnitt der Scheiben         | ebenso                          |
| `series` | Serien mit `shots` Schuss                  | Summe ≥ Messlatte               | je Serie die Summe              |
| `shot`   | Wertungsschüsse aller Scheiben (`shotValues`) | Wert ≥ Messlatte (in Zehnteln) | je Scheibe der Anteil in %      |
| `spread` | Serien mit `shots` Schuss und σ            | σ (auf 2 Stellen) ≤ Messlatte   | je Serie σ in mm                |

Bei `shot` zählen `counted`/`hits` Schüsse, `recent` die Schüsse der letzten zehn Scheiben, `best` die Scheibe mit dem
höchsten Anteil, `mean` den Anteil über alle. Bei `spread` ist `best` die engste Serie. σ wird wie unter der Scheibe
auf zwei Stellen gerundet (`metricByKey("group.sigma").decimals`), damit „9,99 mm“ neben „bis 10,0 mm“ nie verfehlt
heißt. Neue Gründe in `left`: `noPosition` (Serie ohne σ), `noShots` (Scheibe ohne Schusswerte).

### Vorschläge für die Messlatte

`thresholdSuggestions({ measure, scoring, shots }, cards)` (`src/diary/goals/suggest.ts`, rein) über die Scheiben der
Familie der letzten 180 Tage (alle Arten, ohne Einschießen und ohne „zählt nicht“):

- Werte: Ergebnisse der Scheiben (`card`, `average`), Summen der Serien (`series`), die Werte aller Schüsse aus
  `shotValues` (`shot`), σ je Serie (`spread`); bei `card`, `average`, `series`, `spread` nur mit `shots` Schuss.
- `usual` = Median, `quarter` = Quantil 0,75, `tenth` = Quantil 0,9 (`quantile` aus `shot-core/stats`); bei `spread`
  (kleiner ist besser) 0,5, 0,25 und 0,1.
- gerundet wie die Messlatte: ganze Ringe auf ganze Zahlen, Zehntel und mm auf eine Stelle.
- unter zehn Werten `null`.

Geliefert über `previewGoalAction` zusammen mit der Vorschau (`{ stand, suggestions }`); das Formular fragt bei jeder
Änderung von Disziplin, Messart, Wertung oder Schusszahl wie heute.

## Oberfläche

### Formular „Neues Ziel“ / „Ziel ändern“ (`GoalForm`)

- **Was zählt?** fünf Segmente in einer Zeile, die umbricht (`Segmented wrap`, filtert nicht, ist kein Reiter):
  Scheibe · Serie · Schnitt · Jeder Schuss · Streuung je Serie.
- Messlatte je Art: „Ab wie vielen Ringen?“ (Scheibe, Serie, Schnitt), „Ab welchem Wert je Schuss?“ (Jeder Schuss,
  1 bis 10 bzw. 0,0 bis 10,9), „Streuung höchstens“ mit „mm“ (Streuung je Serie, 1,0 bis 50,0).
- Schusszahl: „Schuss je Scheibe“ (Scheibe, Schnitt), „Schuss je Serie“ (Serie, Streuung je Serie); bei Jeder Schuss
  keine. Wertung bei Streuung je Serie nicht gezeigt (gespeichert wird die der Familie).
- Unter der Messlatte die Vorschläge als drei Chips, ein Tipp übernimmt den Wert: „Vorschlag aus 121 Serien der
  letzten 180 Tage“ · „üblich 11,5 mm“ · „bestes Viertel 10,4 mm“ · „bestes Zehntel 9,4 mm“. Unter zehn Werten:
  „Für einen Vorschlag sind es noch zu wenige Scheiben.“
- Bei Streuung je Serie leise darunter: „Wie eng deine Treffer um die Mitte ihrer Gruppe liegen, egal wo die Gruppe
  sitzt. Kleiner heißt enger. Es ist dieselbe Zahl wie die Streuung unter jeder Serie.“
- **Zeitraum:** dazu „Offen“ mit einem Feld „Seit“ (Vorgabe heute; aus einem Eintrag dessen Tag) und dem Satz „Ohne
  Ende, für etwas, das du länger übst.“
- Aus dem Blatt einer Scheibe geöffnet (`/diary/goals/new?family=<id>&entry=<entryId>&card=<cardId>`): Disziplin
  vorbelegt, Zeitraum „Offen“ seit dem Tag des Eintrags. Nach dem Anlegen ist das Ziel dieser Scheibe zugeordnet (in
  derselben Action wie das Anlegen), und es geht zurück zum Eintrag: Der Chip zeigt schon „Geübt: <neues Ziel>“, die
  Scheiben danach übernehmen es nach der üblichen Regel. „Abbrechen“ führt ebenso zurück zum Eintrag.

### Eintrag, Abschnitt Scheiben (`EntryCards`)

Jede Zeile: links die Scheibe wie heute (Link zur Scheibe), rechts daneben (nicht im Link) ein Chip in Worten, der ein
Blatt öffnet, im blauen Stil des Chips „Filter“: „Geübt: 360 halten“ (Titel des Ziels, abgeschnitten mit „…“), ohne
Ziel umrandet und leise „nichts geübt“. Die Klassen stehen dafür einmal als `SHEET_CHIP` in
`packages/shot-ui/src/controls/SwitchChip.tsx` neben `SWITCH_CHIP`; `PeriodPicker` nimmt sie von dort.
Ein Tipp öffnet ein Blatt wie die Disziplin der Scheibe (`CardDiscipline`): Überschrift „Was hast du auf dieser Scheibe
geübt?“, je Ziel ein Knopf (Titel, darunter die Messlatte: „Jeder Schuss ab 9“, „Streuung bis 10,0 mm“), „Nichts
geübt“, unten leise „Neues Ziel“. Ohne passendes Ziel: „An diesem Abend läuft kein gemessenes Ziel in dieser
Disziplin.“ Angeboten werden die gemessenen Ziele der Familie des Eintrags, deren Zeitraum den Tag des Eintrags
einschließt (offen: ab „Seit“), nicht im Papierkorb. Keine Rückfrage: Die Wahl ist eine Einstellung und jederzeit
änderbar. Der Kasten „Übung“ im Eintrag fällt weg.

### Ziel-Seite (`GoalScreen`) und Liste

- Stand, große Zahl, Kacheln, Verlauf für alle fünf Arten (Texte unten). Der Verlauf zeichnet bei Jeder Schuss den
  Anteil je Scheibe ohne Linie, bei Streuung die Linie der Messlatte und die Serien darunter in Gold (`GoalChart` färbt
  nach `hit`, die Linie ist optional).
- Neuer Kasten „Beim Üben“ nach „Stand“: „An 9 Scheiben geübt“ und die Zeile des Stands über diese Scheiben
  („5 von 9 Scheiben ab 360“). Noch keine: „Noch an keiner Scheibe geübt. Im Eintrag tippst du an einer Scheibe auf
  ‚nichts geübt‘ und wählst dieses Ziel.“ Kein Urteil (kommt in Stufe 3).
- Offen: Kopf „Luftpistole · seit 01.12.2026, offen“, Zustand „läuft · offen“, in der Liste unter „Laufend“ mit
  „seit 01.12.2026“.
- Start zeigt je Disziplin weiter ein Ziel: ein laufendes mit Ende vor einem offenen, unter gleichen das zuletzt
  angelegte. So verdrängt kein Ziel aus einer alten Übung das Saisonziel.
- Die Liste der Übungen im Reiter „Ziele“ fällt weg; die Adressen `/diary/exercises/<id>` führen auf
  `/diary/goals/<id>` (gleiche Kennung), `/diary/exercises/new` auf `/diary/goals/new`, `/diary/exercises/<id>/edit`
  auf `/diary/goals/<id>/edit`.

### Texte (zuerst ins Textbuch „Tagebuch (2b)“, dann in den Code)

| Stelle                       | Text                                                                       |
| ---------------------------- | -------------------------------------------------------------------------- |
| Messarten                    | Scheibe · Serie · Schnitt · Jeder Schuss · Streuung je Serie               |
| Messlatte Jeder Schuss       | Ab welchem Wert je Schuss?                                                 |
| Messlatte Streuung           | Streuung höchstens · mm                                                    |
| Zeitraum                     | Offen · Seit · Ohne Ende, für etwas, das du länger übst.                   |
| Vorschlag                    | Vorschlag aus {n} Serien/Scheiben/Schüssen der letzten 180 Tage · üblich {x} · bestes Viertel {x} · bestes Zehntel {x} |
| zu wenig                     | Für einen Vorschlag sind es noch zu wenige Scheiben.                       |
| Stand Jeder Schuss           | 412 von 600 Schüssen ab 9 · noch kein Schuss zählt                          |
| Stand Streuung               | 8 von 30 Serien bis 10,0 mm · noch keine Serie zählt                        |
| Start                        | Ziel jeder Schuss ab 9 · Ziel Streuung bis 10,0 mm                          |
| Gründe                       | ohne Lage · ohne Schusswerte                                               |
| Chip                         | Geübt: {Titel} · nichts geübt                                              |
| Blatt                        | Was hast du auf dieser Scheibe geübt? · Nichts geübt · Neues Ziel · An diesem Abend läuft kein gemessenes Ziel in dieser Disziplin. |
| Ziel-Seite                   | Beim Üben · An {n} Scheiben geübt · Noch an keiner Scheibe geübt. …         |
| offen                        | seit {Datum} · seit {Datum}, offen · läuft · offen                          |

## Files

- `packages/shot-core/src/analysis/projection.ts` (+ `projection.test.ts`): Version 9, `sigmaMm`, `shotValues`,
  `ProjectedShotValues`, `projectedShotsAtLeast(values, scoring, tenths): { n: number; count: number }`.
- `packages/shot-core/CLAUDE.md`: Zeile der Projektion.
- `packages/shot-ui/src/controls/SwitchChip.tsx` (`SHEET_CHIP`), `packages/shot-ui/src/period/PeriodPicker.tsx`,
  `packages/shot-ui/CLAUDE.md`.
- `apps/spiegel/prisma/schema.prisma`, `apps/spiegel/prisma/migrations/20261204120000_goals_one_model/`,
  `…/20261204120100_exercises_to_goals/`.
- `apps/spiegel/src/lib/results-read.ts` (+ Test): `GoalCard.shotValues`, Serien mit `sigmaMm`.
- `apps/spiegel/src/diary/goals/`: `measure.ts`, `validation.ts`, `stand-text.ts`, `season.ts`, `labels.ts`,
  `queries.ts`, `goals.ts`, `actions.ts`, `texts.ts`, neu `practice.ts`, `suggest.ts`, je mit Tests.
- `apps/spiegel/src/diary/entries.ts`, `actions.ts`, `queries.ts`, `export.ts`, `trash.ts`, `consequences.ts`,
  `texts.ts`, `analysis/texts.ts` (+ Tests).
- `apps/spiegel/src/diary/components/`: `GoalForm.tsx`, `GoalScreen.tsx`, `GoalChart.tsx`, `GoalList.tsx`,
  `EntryCards.tsx`, `EntryScreen.tsx`, `DiaryTrash.tsx`, neu `PracticeChip.tsx`; Tests in `goal-components.test.tsx`,
  `components.test.tsx`.
- Entfernt: `src/diary/exercises/`, `components/Exercise*.tsx`, `EntryExercise.tsx`, `DeleteExercise.tsx`,
  `exercise-components.test.tsx`; `src/parts/trash.tsx` ohne Übungen.
- `apps/spiegel/src/app/(app)/diary/goals/{page,new/page,[id]/page}.tsx`, `diary/[id]/page.tsx`,
  `diary/exercises/{new,[id],[id]/edit}/page.tsx` (nur noch Umleitungen).
- `apps/spiegel/tools/pruefen-diary.ts`.
- Doku: `vault/spiegel/spiegel-diary.md`, `vault/decisions/adr-033.md` (Nachtrag), `vault/spiegel/spiegel-db-schema.md`,
  `apps/spiegel/CLAUDE.md` (Tagebuch), `packages/shot-core/CLAUDE.md`, `vault/spiegel/spiegel-roadmap.md` (Stand),
  Lessons in `vault/conventions.md` §9, wenn welche entstehen.

## Required Docs

- `apps/spiegel/CLAUDE.md` (Tagebuch, Schichten, Migrationen nur anhängen, Projektion nur aus dem Fachkern)
- `packages/shot-core/CLAUDE.md` (Projektion gleich Live-Rechnung, Version)
- `vault/decisions/adr-031.md` (Übersichten lesen keine Schüsse), `vault/decisions/adr-033.md` (Grenze Tagebuch)
- `vault/spiegel/spiegel-diary.md` (Ziele, Übungen)
- `vault/conventions.md` §2, §3, §10 (Chips, Segmented, So schreiben wir)

## Tasks

Jeder Task endet mit `pnpm check` grün und einem Commit. Logik zuerst mit einem Test, der rot wird.

1. **Plan** (dieser Commit).
2. **Projektion 9: σ je Serie.** Test in `projection.test.ts`: eine erzeugte Scheibe mit zwei Serien zu 10 Schuss hat
   je Serie `sigmaMm` gleich `seriesSigma(asOnPrintout(shots))[i].sigmaMm`; eine Scheibe aus Summen hat `sigmaMm: null`;
   die festgeschriebene Version ist `p9-…`. Dann `projectedSeries` mit `sigmaMm` aus `seriesSigma`, Version 9 mit
   Kommentar „9: σ je Serie (`sigmaMm`) und die Werte der Schüsse (`shotValues`).“
3. **Projektion 9: Werte der Schüsse.** Test: für jede Testscheibe und jeden Sonderfall der Fixtures und die
   Schwellen 0, 85, 90, 100 in beiden Wertungen ist `projectedShotsAtLeast(p.shotValues, s, t)` gleich `count`/`n` aus
   `shareAtLeast(asOnPrintout(shots), s, t)`; ohne Wertungsschuss mit Wert `{ n: 0, count: 0 }`; Summen ohne
   `shotValues`. Dann `shotValues` in `cardProjection`, `projectedShotsAtLeast` exportiert; `shot-core/CLAUDE.md`.
4. **Lesestelle.** `resultGoalCards` liefert `shotValues` (null ohne) und die Serien mit `sigmaMm` (alte Projektion:
   `sigmaMm` fehlt → null). Test in `results-read.test.ts` mit einer frisch geschriebenen Scheibe.
5. **Schema und Migrationen.** Schema wie oben, Migration 1 per `migrate diff`, Migration 2 von Hand, beide mit
   `pnpm --filter spiegel exec prisma migrate deploy` in die Dev-Datenbank, `prisma generate`. Vorher und nachher
   zählen (Abschnitt „Verification“, Schritt 2). Code, der `to` liest, kompiliert danach nicht: `dayOfDate(row.to)`
   wird überall `row.to ? dayOfDate(row.to) : null` (nur Typen, Verhalten folgt in 6 bis 8).
6. **Messung.** `measure.ts`: `GoalMeasure` mit `shot` und `spread`, `GoalRule.to: string | null`,
   `GoalRule.shots: number | null`, `GoalStand.unit: "card" | "series" | "shot"`, `GoalPoint.count?`/`n?` (nur `shot`),
   `GoalPoint.hit: boolean | null` (null bei `shot`), `left.noPosition`/`noShots`. Tests in `measure.test.ts` mit
   Handwerten: offen zählt bis heute und darüber hinaus; `shot` 3 Scheiben mit 10/10/0 Schuss-Werten (eine aus Summen →
   `noShots`), Treffer gezählt in Zehnteln (9,0 in Zehnteln trifft 90, nicht 89), `recent` über zehn Scheiben, `best`
   höchster Anteil; `spread` Serien mit σ 9,994 (trifft „10,0“), 10,006 (verfehlt), null (`noPosition`), andere
   Schusszahl (`otherShots`), `best` kleinste.
7. **Eingaben.** `validation.ts`: `parseGoal` nimmt `measure` `shot` (ohne Schusszahl, Wert 1–10 ganze bzw. 0,0–10,9)
   und `spread` (Schusszahl je Serie 1–200, 1,0–50,0 mm, Wertung der Familie) und `period` `open` mit `from`
   (`to` null); `storedMeasure` liest beides. Fehler `GOAL_ERRORS.shotThreshold` („Bitte einen Wert je Schuss wie 9
   oder 9,5.“), `spreadThreshold` („Bitte eine Streuung in mm wie 10 oder 9,5.“). Tests in `validation.test.ts`.
8. **Sätze und Zeitraum.** `stand-text.ts` für `shot`/`spread` (Tabelle „Texte“), `startTitle(threshold, measure)`,
   `basisLine` mit den neuen Gründen; `season.ts`: `goalPhase` mit `to` null → `{ phase: "running", months: null }`
   (vor `from`: `upcoming`); `labels.ts`: „seit …“ und „läuft · offen“. Tests in `stand-text.test.ts`,
   `season.test.ts`, `labels.test.ts`.
9. **Lesen und Schreiben der Ziele.** `queries.ts`: `ruleOf`, `cardsByFamily` (offen bis heute), `goalList` (offen
   unter „Laufend“), `goalView` (`progressHref` offen bis heute), `goalPreview` (offen bis heute), `startGoals`
   (`OR: [{ to: null }, { to: { gte: today } }]`, je Familie ein Ziel mit Ende vor einem offenen, dann das neueste);
   `goals.ts`/`actions.ts` speichern `to: null`. Tests in `goals.test.ts` (Dev-Datenbank, eigene Anlage): offenes Ziel
   anlegen, in Liste und auf Start, Stand über eine Scheibe von gestern; ein später angelegtes offenes Ziel verdrängt
   ein Saisonziel auf Start nicht, ohne Saisonziel steht das offene dort.
10. **Vorschläge.** `suggest.ts` mit Test (Handwerte: zehn Serien σ 8,0 … 12,5 → üblich, Viertel, Zehntel; neun Werte
    → null; `shot` aus `shotValues` als Quantile der Schusswerte; Zehntel auf eine Stelle, Ringe ganz).
    `previewGoalAction` liefert `{ stand, suggestions }` über die letzten 180 Tage (`resultGoalCards` mit
    `fromMs = heute − 180 Tage`). Test in `actions.test.ts`.
11. **Formular.** `GoalForm` wie unter „Oberfläche“; Markup-Tests in `goal-components.test.tsx` (fünf Messarten, Feld
    „mm“ nur bei Streuung, keine Schusszahl bei Jeder Schuss, drei Chips mit Werten, Satz bei zu wenig, „Seit“ bei
    Offen); `goals/new/page.tsx` liest `family`, `entry` und `card` (nur eigener Eintrag und eine seiner Scheiben,
    sonst ignoriert). Die Zuordnung zur Scheibe folgt in Task 14.
12. **Ziel-Seite.** `GoalScreen`, `GoalChart` (`threshold` optional, Farbe nach `hit`), `GoalList` für offen und die
    neuen Arten; Markup-Tests.
13. **Geübt: Regel.** `practice.ts` mit Test: Wahl, Übernahme von der Scheibe davor, Einschießen ohne Wahl reicht
    nichts weiter, Vorgabe des Abends für die ersten Scheiben, ungültiges Ziel = nichts geübt und reicht so weiter.
14. **Geübt: Schreiben und Lesen.** `entries.ts`: `setCardPractice(db, userId, entryId, cardId, goalId | null)` in der
    serialisierbaren Transaktion der Einträge (Zeile `FOR UPDATE`): eigener Eintrag nicht im Papierkorb, Scheibe gehört
    zum Eintrag (`entryCards`), Ziel eigen, gemessen, Familie des Eintrags, Zeitraum schließt den Tag ein; `upsert` auf
    `cardId` mit `entryId`. Ändert `setEntry` die Familie, setzt es `practiceGoalId` null und löscht die
    `DiaryCardPractice` des Eintrags. `queries.ts`: `entryView` liefert je Scheibe das geübte Ziel und die Ziele zur
    Wahl; `goals/queries.ts`: `practicedCardIds(db, userId, goalId, timeZone)` über die Einträge mit
    `practiceGoalId = goalId` oder einer Zeile mit `goalId` (über `cardsOfEntries` und `practiceOf`); `goalView`
    liefert `practiced: { cards: number; stand: GoalStand }`. Action `saveCardPractice` in `actions.ts`;
    `createGoalAction` nimmt optional `{ entryId, cardId }` und ordnet das neue Ziel in derselben Transaktion zu
    (gleiche Prüfungen wie `setCardPractice`; passt die Scheibe nicht, wird das Ziel trotzdem angelegt und nichts
    zugeordnet). Tests gegen die Dev-Datenbank: Wahl gilt, fremdes Ziel und fremde Scheibe abgelehnt, Folgekarte erbt,
    Familie gewechselt → Wahlen weg, Ziel endgültig gelöscht → Zeile weg (Kaskade), Anlegen mit Scheibe ordnet zu.
15. **Geübt: Oberfläche.** `SHEET_CHIP` in `shot-ui` (und `PeriodPicker` darauf umgestellt, Markup-Test in
    `controls.test.tsx`), `PracticeChip.tsx` (Chip und Blatt), `EntryCards` mit Chip je Zeile, `EntryScreen` ohne
    `EntryExercise`; Markup-Tests (Chip nicht im Link, Text bei keinem Ziel, „Neues Ziel“ mit `family` und `entry`).
16. **Übungen entfernen.** Dateien unter „Entfernt“, `actions.ts`/`entries.ts` ohne `saveEntryExercise`/`setExercise`,
    `queries.ts` ohne `exerciseId`, Export und Papierkorb ohne Übungen (`export.test.ts`, `trash.test.ts` angepasst),
    `consequences.ts` ohne `exercise*`, Umleitungen der drei Adressen, `goals/page.tsx` ohne `ExerciseList`,
    `analysis/texts.ts` ohne Übungen. `schema.prisma`: Kommentar an `DiaryExercise` und `exerciseId`.
17. **Skriptprüfung.** `pruefen-diary.ts`: `exercises`, `targetExercise`, `groupExercise` ersetzt durch
    `openSpreadGoal` (Ziel „Streuung je Serie“, Offen, drei Vorschläge sichtbar, Tipp übernimmt den Wert, anlegen,
    Seite zeigt „Noch an keiner Scheibe geübt“) und `practiceOnCards` (Eintrag mit zwei Scheiben: Chip der ersten auf
    das Ziel, die zweite zeigt es auch, zweite auf „Nichts geübt“, nach Neuladen beides so, Ziel-Seite „An 1 Scheibe
    geübt“; „Neues Ziel“ aus dem Blatt der zweiten Scheibe führt mit vorbelegter Disziplin zurück zum Eintrag, und
    deren Chip zeigt das neue Ziel); `/diary/exercises/new`
    landet auf `/diary/goals/new`. `removeGoalsAndRoutines` ohne Übungen. Am Telefon (390 px): kein seitliches
    Scrollen auf Eintrag und Formular, Chips abgeschnitten statt umgebrochen.
18. **Doku.** `spiegel-diary.md` („Übungen“ wird „Ziele: fünf Messarten, offen, geübt an der Scheibe“),
    Nachtrag ADR-033 vom 2. Dezember 2026 („`DiaryCardPractice` hält ‚geübt‘ je Scheibe eines Eintrags, ohne
    Fremdschlüssel auf die Scheibe wie `DiaryEntryCard`; gilt nur mit dem Eintrag, den die Zeile nennt; der
    Ergebnisteil liest sie nie“), `spiegel-db-schema.md`, `apps/spiegel/CLAUDE.md` (Tagebuch: Ziele statt Übungen),
    `spiegel-roadmap.md` mit dem offenen Punkt „Altbestand der Übungen löschen: zeitnah nach dem Release von Stufe 2
    und 3, als eigener kleiner Release (Tabelle `DiaryExercise`, Spalte `DiaryEntry.exerciseId`), nachdem die Ziele aus
    den Übungen auf Prod geprüft sind“, der Kommentar an `DiaryExercise` im Schema verweist darauf;
    `node .claude/vault-lint.mjs`. Plan löschen.

## Test steps

- `pnpm check` und `node .claude/vault-lint.mjs` nach jedem Task.
- Gezielt: `pnpm --filter @vereinsheim/shot-core test -- projection`, `pnpm --filter spiegel test -- diary/goals`.
- Skriptprüfung mit den Demo-Daten in einem Befehl (vorher `lsof -i :3012` leer, danach 170 eigene Scheiben):

```bash
pnpm --filter spiegel seed:own --demo; pnpm --filter spiegel pruefen --start --nur Tagebuch; pnpm --filter spiegel seed:own --email christian@eiden.ch
```

## Verification

1. **Projektion:** vor Task 2 auf `main` `pnpm --filter spiegel projection-check dump ../../reports/2026-12-02-projection-p8.json`,
   nach Task 3 und dem Nachrechnen `projection-check compare ../../reports/2026-12-02-projection-p8.json`: alle
   bisherigen Werte gleich, nur `sigmaMm` und `shotValues` neu.
2. **Migration auf der Prod-Kopie (Dev-Datenbank):** vor `migrate deploy` zählen
   `select count(*) from "DiaryExercise"`, `… where "deletedAt" is not null`,
   `select count(*) from "DiaryEntry" where "exerciseId" is not null`. Hat die Kopie keine Übung, vor dem Deploy auf
   dem Stand vor Task 5 mit dem Demo-Konto (`seed:own --demo`) im Browser eine Übung „Bleib drüber 9“ und eine „Enge
   Gruppe 10 mm“ anlegen, die erste für einen Eintrag wählen und die zweite in den Papierkorb legen. Nach dem
   Deploy: jede Übung hat ein Ziel mit gleicher Kennung, Art nach der Tabelle, gleicher Messlatte und Löschzeit
   (`select … from "DiaryExercise" x join "DiaryGoal" g using (id)`), `to` null, `from` ≤ Tag der Anlage; jeder
   Eintrag mit `exerciseId` hat `practiceGoalId` gleich. In der App: die Ziel-Seite zeigt „Beim Üben“ mit den
   Scheiben des Eintrags.
3. **Im Browser** (Vorschau, angemeldet mit dem eigenen Dev-Konto): ein Ziel „Streuung je Serie“ mit den Vorschlägen,
   ein offenes „Jeder Schuss ab 9“, beide auf Start und in der Liste; Eintrag mit Chips je Scheibe; Screenshots bei
   1280 und 390 px.
4. **Skriptprüfung** wie unter „Test steps“, ohne neuen FAIL.
5. `/validate` und `/review`.

## Release

Entschieden: Stufe 2 und 3 gehen zusammen live (Stufe 3 bringt das Urteil je Abend zurück, das die Seite einer Übung
heute zeigt). Nach dem Merge dieser Stufe folgt deshalb gleich der Plan der Stufe 3, mit der Seite je Art und einem
Durchgang durch die Auswertung auf Verständlichkeit. Beim Release läuft die Migration einmal, auf dem VPS vorher
`vereinsheim backup`; danach rechnet der Server alle Projektionen auf Version 9 nach (wie bei Version 8). Zeitnah
danach ein kleiner Release, der den Altbestand der Übungen löscht (offener Punkt in der Roadmap).

Bedienung: Vor dem Merge gehe ich Formular, Eintrag mit Chips und Ziel-Seite mit frischem Blick am Telefon und am
Desktop durch (ein Weg, Wörter des Users, nichts doppelt) und behebe, was hakt, bevor ich berichte.
