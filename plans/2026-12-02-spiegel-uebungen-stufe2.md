# Übungen, zweite Stufe: Soll-Schnitt und Enge Gruppe (SP-2.8)

Konzept, vom User am 2. Dezember 2026 mit allen Empfehlungen freigegeben:
https://claude.ai/artifact/K6kpmwqC42K1kQtm5CoWDL

## Context (warum)

Die erste Stufe (seit 1. Dezember 2026 auf Prod) hat „Bleib drüber“ und „Serien-Ziel“. Zwei Arten fehlen fürs Training:

- **Soll-Schnitt (W5):** ein Ergebnis für die ganze Scheibe halten, etwa 370 auf 40 Schuss. Danach zeigt Spiegel je
  Scheibe, ob es erreicht ist, und sonst den Schuss, ab dem es nicht mehr zu schaffen war.
- **Enge Gruppe:** Streuung (σ, wie „Streuung“ auf der Seite einer Scheibe) je Serie unter einer Grenze in mm.

Alles Übrige bleibt wie in der ersten Stufe: eine Übung je Eintrag, gemessen über die Scheiben des Eintrags ohne
Einschießen und ohne Scheiben, die nicht zählen; Urteil nur mit Test (W7); kein Live-Blick.

## Entscheidungen

1. **Enge Gruppe je Serie** mit fester Länge (Vorgabe 10 Schuss). Daneben die Streuung der ganzen Scheibe als Bezug.
2. **Soll-Schnitt:** Das Urteil nimmt den Anteil erreichter Scheiben (W7, wie bisher). Der Schuss „außer Reichweite“ steht
   im Schnitt als Zahl ohne Urteil daneben.
3. **Kein eigenes Zehntel-Ziel.** Das Formular sagt bei „Bleib drüber“: „In Zehnteln geht auch 9,5.“
4. **Meilensteine und Erfolgsserien** nicht in dieser Stufe.
5. **Abweichung vom Konzept:** Den Schuss „außer Reichweite“ rechnet eine reine Funktion in `src/diary/exercises/measure.ts`,
   nicht der Fachkern. Eine Auswertung in `shot-core/analysis` verlangt ein Thema in `shot-help` (Katalog-Test), und W5
   erscheint in der Hilfe der Kennzahlen nirgends. Erklärt wird er in `ANALYSIS_HELP.exercise`.

Texte: Vorschlag fürs Textbuch, der User trägt sie dort ein.

## Approach

- **Schema:** `DiaryExerciseKind` bekommt `target` (Soll-Schnitt) und `group` (Enge Gruppe), `DiaryExercise` die Spalte
  `cardShots Int?` (Schüsse der Scheibe beim Soll-Schnitt). `threshold` (Decimal 6,1) trägt beim Soll-Schnitt das
  Ergebnis in der Wertung, bei der Engen Gruppe die Grenze in mm. `seriesShots` gilt für Serien-Ziel und Enge Gruppe.
- **Messung:** `measureCard` je Art.
  - `target`: zählt nur Scheiben mit `shots === cardShots` (Wertungsschüsse wie am Ausdruck), Einheit ist die Scheibe:
    `count` 1 bei erreicht, `n` 1. Das Ergebnis kommt aus den Summen (`ResultCard.totals`), der Schuss „außer
    Reichweite“ aus den Schüssen (`outOfReachAt`), ohne Einzelschüsse null.
  - `group`: je Serie mit genau `seriesShots` Wertungsschüssen und mindestens 3 mit Lage die Streuung über
    `computeMetric(metricByKey("group.sigma"), …)`; `count` = Serien mit σ ≤ Grenze. Die Streuung der Scheibe
    (`spread`) über alle Wertungsschüsse mit Lage.
- **Mindestzahlen je Seite** für das Urteil: `above` 20 Schuss, `series`, `target`, `group` je 6 Einheiten.
- **Lesen:** `eveningsOf` liest Schüsse für `above`, `target` und `group` (`resultCardShots`), Serien nur für `series`;
  `target` braucht dazu `totals` und `shots` aus `ResultCard` (schon in `cardsOfEntries`).

## Files to change

- `apps/spiegel/prisma/schema.prisma`, neue Migration `apps/spiegel/prisma/migrations/20261203120000_diary_exercise_kinds/`
- `apps/spiegel/src/diary/exercises/`: `validation.ts`, `measure.ts`, `queries.ts`, `texts.ts`, `exercises.ts`, je mit Test
- `apps/spiegel/src/diary/components/`: `ExerciseForm.tsx`, `EntryExercise.tsx`, `ExerciseScreen.tsx`,
  `exercise-components.test.tsx`
- `apps/spiegel/src/diary/analysis/texts.ts` (`ANALYSIS_HELP.exercise`)
- `apps/spiegel/src/diary/export.ts` (`cardShots`)
- `apps/spiegel/tools/pruefen-diary.ts`
- `vault/spiegel/spiegel-diary.md` (Abschnitt „Übungen“), `vault/spiegel/spiegel-statistics.md` (W5 mit Stand),
  `vault/spiegel/spiegel-roadmap.md` (SP-2.8), `apps/spiegel/CLAUDE.md` (Satz zu Übungen)

## Required Docs

- `apps/spiegel/CLAUDE.md` (Tagebuch, Migrationen, Tests gegen die Dev-Datenbank)
- `vault/spiegel/spiegel-diary.md` „Übungen“, `vault/conventions.md` §2, §9, §10
- `packages/shot-core/CLAUDE.md` (Registry, `computeMetric`, `selectShots`, Abgabefolge)
- Memory: `spiegel-dev-db-init-checksum` (Migration über `migrate diff --from-config-datasource` und `migrate deploy`)

## Tasks

**T1 · Schema und Migration.** In `schema.prisma`:

```prisma
enum DiaryExerciseKind {
  above
  series
  // ein Ergebnis für die ganze Scheibe halten (W5)
  target
  // Streuung je Serie unter einer Grenze in mm
  group
}
```

In `DiaryExercise` nach `seriesShots`: `// Schüsse der Scheibe, die zählt (nur target)` und `cardShots Int?`. Kommentar an
`threshold`: „Soll-Schnitt: Ergebnis der Scheibe in der Wertung; Enge Gruppe: Grenze der Streuung in mm“. Migration ohne
Reset: `pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` in die neue
Datei, prüfen (nur `ALTER TYPE … ADD VALUE` und `ADD COLUMN`), dann `migrate deploy` und `prisma generate`.

**T2 · Prüfung der Eingabe.** `validation.ts`: `kind` um `target` und `group`; `cardShots` (int, nullable).

- `target`: `cardShots` Pflicht, 1 bis 200 (Vorgabe aus der Disziplin im Formular), Schwelle über `parseThreshold` in
  der Wertung, höchstens `cardShots × 10` bzw. `× 10,9` (Fehler `tooHighCard(shots)`); `seriesShots` null.
- `group`: Schwelle in mm mit höchstens einer Stelle, 0,1 bis 50 (eigener Parser `parseMillimeters`, Komma oder Punkt),
  `seriesShots` Pflicht 3 bis 20 (unter 3 rechnet σ nicht), `scoring` bleibt gespeichert, zählt aber nicht; `cardShots`
  null.
- `ExerciseData` und `storedExercise` mit `cardShots`. Tests: jede Grenze beider Arten, Komma, Vorgaben, fremde
  Felder fallen weg.

**T3 · Messung.** `measure.ts`:

```ts
/**
 * Ab welchem Wertungsschuss (Nummer wie `shotNumbers`) ein Ergebnis nicht mehr zu erreichen war (W5): nach k Schuss
 * die Summe plus die Restschüsse mal Höchstwert (10,9 bzw. 10) unter dem Ziel. Null, wenn es erreicht ist, wenn es bis
 * zum letzten Schuss erreichbar blieb, oder ohne Schuss mit Wert. Ziel und Werte in Zehnteln.
 */
export function outOfReachAt(shots: readonly MetricShot[], scoring: GoalScoring, targetTenths: number, plannedShots: number): number | null
```

- Wertungsschüsse in Abgabefolge (`inShotOrder`, Art `match`), Wert über `valueTenths` aus `shot-core/analysis`
  (bei Bedarf über `./analysis` exportiert; sonst Ring × 10 bzw. `decimalTenths`). Ein Schuss ohne Wert: null zurück.
- `ExerciseCardInput` bekommt `totals: { rings: number | null; decimalTenths: number | null }` und `printedShots: number`.
- `ExerciseCardResult` bekommt `total: number | null` (Ergebnis in der Wertung), `outOfReach: number | null` und
  `spread: number | null` (σ der Scheibe in mm); `ExerciseReason` um `"otherShots"` und `"noPosition"`.
- `ExerciseEvening` bekommt `gap: number | null` (Mittel von Ergebnis minus Ziel über die gezählten Scheiben, nur
  `target`), `outOfReach: number | null` (Mittel der Schüsse „außer Reichweite“ über die verfehlten Scheiben, nur
  `target`) und `spread: number | null` (Mittel der Serien-σ, nur `group`).
- `minOf`: `above` 20, sonst 6.
- Tests nach Handwerten: Ziel 37 auf 4 Schuss in Ringen bei 9, 9, 9, 10 ergibt 37, also erreicht und `outOfReachAt`
  null. Bei 8, 8, 9, 10 liegt nach Schuss 2 die Summe 16 plus 2 × 10 bei 36 unter 37, also außer Reichweite ab Schuss 2.
  In Zehnteln Ziel 40,0 auf 4 Schuss bei 9,0, 9,0, …: nach Schuss 1 sind 9,0 + 3 × 10,9 = 41,7 noch erreichbar, nach
  Schuss 2 sind 18,0 + 2 × 10,9 = 39,8 zu wenig, also ab Schuss 2. Scheibe mit anderer Schusszahl `otherShots`; Enge Gruppe mit einer Serie aus
  Treffern in festem Abstand (σ von Hand nach P5) unter und über der Grenze, eine zu kurze Serie zählt nicht, ohne
  Lage `noPosition`. Mutationen: Höchstwert 10 statt 10,9 in Zehnteln und der Filter auf die Serienlänge müssen je einen
  Test röten.

**T4 · Lesen.** `queries.ts`: Schüsse für `above`, `target`, `group`; `totals` und `shots` aus `ResultCard` in die
Eingabe; `ExerciseView` mit `outOfReach` (Mittel über alle Abende) und `spread` (Mittel). `queries.test.ts` um einen
Soll-Schnitt und eine Enge Gruppe gegen die Dev-Datenbank (eigene Anlage, Scheiben mit Lagen über `writeEnteredCard`).

**T5 · Formular.** `ExerciseForm.tsx`: vier Arten als `Segmented` mit `wrap`, Hinweis je Art. Soll-Schnitt: Felder
„Ergebnis der Scheibe“ und „Schüsse der Scheibe“ (Vorgabe `FamilyDefaults.shots`), Wertung. Enge Gruppe: „Streuung
höchstens (mm)“ und „Schüsse je Serie“, keine Wertung. Bleib drüber: Hinweis „In Zehnteln geht auch 9,5.“

**T6 · Eintrag und Seite.** `EntryExercise.tsx`: beim Soll-Schnitt groß „1 von 3“ mit „Scheiben erreicht“ und „im Schnitt 4
Ringe darunter“ bzw. „darüber“, je Scheibe „364 · außer Reichweite ab Schuss 33“ oder „372 · erreicht“; bei der Engen
Gruppe groß der Anteil mit „der Serien darunter, 7 von 12“, je Scheibe „3 von 4 · Scheibe 5,6 mm“. Gründe neben „–“:
„andere Schusszahl“, „ohne Lage je Schuss“. `ExerciseScreen.tsx`: Zeilen „Erreicht 5 von 18“ und „Außer Reichweite im
Schnitt ab Schuss 34“ bzw. „Streuung je Serie im Schnitt 5,9 mm“. Markup-Tests für beide Arten.

**T7 · Texte, Hilfe, Export.** `texts.ts` mit allen Wörtern der neuen Arten (Regel: „Scheibe ≥ 370 (40 Schuss)“, „Streuung
je Serie ≤ 6,0 mm (10 Schuss)“). `ANALYSIS_HELP.exercise` erklärt Soll-Schnitt mit dem Schuss „außer Reichweite“ und die
Enge Gruppe mit der Streuung je Serie. `export.ts` mit `cardShots`.

**T8 · Skriptprüfung.** `pruefen-diary.ts`: im Abschnitt Übungen zusätzlich einen Soll-Schnitt anlegen (Ergebnis 1 auf
die übliche Schusszahl, damit die Demo-Scheibe ihn erreicht), im Eintrag wählen, „erreicht“ sehen, löschen.

**T9 · Doku.** `spiegel-diary.md` „Übungen“ um beide Arten, W5 in `spiegel-statistics.md` mit Stand und Ort der Rechnung,
Roadmap SP-2.8 (zweite Stufe erledigt; offen Zielwahrscheinlichkeit W6, Meilensteine R9, Erfolgsserien T8), Satz in
`apps/spiegel/CLAUDE.md`.

## Test steps

1. `pnpm --filter spiegel test` (T2 bis T8), Gate `pnpm check` nach T4 und am Ende, `node .claude/vault-lint.mjs`.
2. Mutationen aus T3 von Hand, mit Backup per `cp`.
3. Skriptprüfung: Abschnitt Tagebuch gegen den eigenen Build (`pruefen --start --nur tagebuch`), dann die ganze mit den
   eigenen Daten (`seed:own --demo`, `pruefen --start --alle`, `seed:own --email christian@eiden.ch` in einem Befehl).
4. Sichtprüfung am Telefon und am Desktop mit dem Demo-Konto; danach aufräumen.

## Verification

- Ein Soll-Schnitt zeigt im Eintrag je Scheibe erreicht oder den Schuss „außer Reichweite“, nachgerechnet von Hand an
  einer Scheibe der Dev-Datenbank.
- Eine Enge Gruppe zeigt je Scheibe die Serien unter der Grenze, die σ einer Serie stimmt mit der Seite der Scheibe
  (Reiter Präzision, je Serie) überein.
- Migration nur additiv, keine neue Projektion, keine neue Brücke. Gate grün, Vault gültig.
