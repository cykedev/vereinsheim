# Spiegel: Schüsse herausnehmen (SF-12)

## Context

Am 1. Dezember 2026 hat jemand anderes zwei Schüsse auf eine Scheibe des Users abgegeben (reines Probe-Training,
42 Schüsse, Schuss 41 und 42 nach 15 Minuten Pause). Ein Probe-Training zählt wie ein Training (SF-05), die zwei
Schüsse stehen also in Ergebnis, Ø, Serie 5, Ende der Scheibe und Fortschritt. Eine reparierte Revision hält nicht:
Jeder Stand der Brücke und jedes Neulesen aus den Rohdaten (`rereadOutdatedKeys`) bringt die Schüsse zurück.

Das Konzept ist freigegeben (2. Dezember 2026, alle vier Empfehlungen angenommen):
https://claude.ai/artifact/Dbrd9d7xUZypDkUhUtPiPS. Es gilt als Textbuch dieses Features.

- Neue Zeile „Schüsse“ im Kasten „Diese Scheibe“, nach „Disziplin“ und vor „Mitzählen“.
- Blatt mit allen Schüssen in Abgabefolge (Nummer, Uhrzeit, Wert, Haken), lange Pausen als Trenner, kleine Scheibe mit
  roter Umrandung der gewählten Schüsse. Mindestens ein Schuss bleibt.
- Rückfrage mit Folgen (`DecisionDialog`), danach Toast; Wieder aufnehmen im selben Blatt (Haken entfernen).
- Danach im Kopf der Seite leise „ohne 2 herausgenommene Schüsse“, die Zeile nennt die Zeit der Schüsse.
- Nur eigene Scheiben mit gemessenen Schüssen von der Anlage (`origin: raw`), Probe und Wertung. Kein Zeichen in Liste
  und Start, die geteilte Seite zeigt die Scheibe ohne die Schüsse und ohne Hinweis. Nummern im Blatt wie auf der Seite
  vor dem Herausnehmen.

Fertig ist es, wenn die Scheibe auf Prod nach dem Release ohne die zwei Schüsse rechnet und kein neuer Stand und kein
Neulesen sie zurückbringt.

## Approach

**Daten.** `Card.excludedShots String[] @default([])`: die Fingerabdrücke (`shotFingerprint`: Zeit mit ms und Lage) der
herausgenommenen Schüsse. Die Rohdaten bleiben, wie sie sind ([[adr-031]]). Das Herausnehmen und Wiederaufnehmen schreibt
je eine neue Revision (Grund `excluded`), die vorige bleibt. Die herausgenommenen Schüsse liegen damit in einer früheren
Revision; das Blatt liest sie dort über den Index `[cardId, fingerprint]`.

**Eine Regel an einer Stelle.** `writeRevision` lässt die herausgenommenen Schüsse jeder Eingabe weg, bevor es
Prüfsumme, `shotChange`, Merkmale und Projektion rechnet. So gilt das für Brücke, Neulesen, `seed:own` und alle
späteren Wege. Fehlte ein Schuss, rechnet es Beginn und Ende aus den übrigen nach (Verschiebung gegen die Zeiten der
ganzen Eingabe, damit der Ausgleich der Uhr des Adapters bleibt) und danach die Merkmale der Scheibe mit
`recomputeDisciplineCard` (Vollständigkeit, `ueber-soll`, `unvollstaendig`, Projektion).

**Schreiben.** `writeShotExclusion` in `cards.ts` unter derselben Sperre wie `writeRevision` (Advisory-Lock Quelle +
ScheibenID, dann `FOR UPDATE` der Zeile): bekannte Schüsse = aktuelle Revision ∪ bisher herausgenommene (jüngste Zeile
je Fingerabdruck); neue Menge prüfen (nur bekannte Fingerabdrücke, mindestens ein Schuss bleibt); bei gleicher Menge
nichts; sonst `excludedShots` setzen, neue Revision mit den übrigen Schüssen, Beginn und Ende verschoben, Merkmale
nachgerechnet.

**Oberfläche.** Server Action `setExcludedShots`, Abfrage `cardShotChoices` (nur Besitzer, nur `raw`), Zeile
`CardShotsOut` mit Blatt und Rückfrage, Texte in `src/lib/excluded-shots/texts.ts` und `consequences.ts`, `cardMeta`
mit `shotsOut`, `MiniTarget` mit `marked`.

## Files

| Datei | Änderung |
|---|---|
| `apps/spiegel/prisma/schema.prisma` | `Card.excludedShots String[] @default([])` mit Kommentar |
| `apps/spiegel/prisma/migrations/<ts>_card_excluded_shots/migration.sql` | neue Migration (Weg aus [[spiegel-dev-db-init-checksum]]: `migrate diff` → `migrate deploy`) |
| `apps/spiegel/src/lib/excluded-shots/rules.ts` (neu) | rein: `withoutExcluded`, `shiftedSpan`, `shotChoices` |
| `apps/spiegel/src/lib/excluded-shots/rules.test.ts` (neu) | Tests der Regeln |
| `apps/spiegel/src/lib/db/cards.ts` | `EXISTING_SELECT.excludedShots`, Filter in `writeRevision`, `writeShotExclusion` |
| `apps/spiegel/src/lib/db/excluded-shots.test.ts` (neu) | Tests gegen die Dev-Datenbank |
| `apps/spiegel/src/lib/excluded-shots/queries.ts` (neu) | `cardShotChoices(db, { cardId, ownerId })` |
| `apps/spiegel/src/lib/excluded-shots/actions.ts` (neu) | `"use server"`: `setExcludedShots(cardId, fingerprints)` |
| `apps/spiegel/src/lib/excluded-shots/texts.ts` (neu) | Zustände, Blatt, Hinweise, Toasts |
| `apps/spiegel/src/lib/admin/consequences.ts` (+ Test) | `cardShotsOut(...)` |
| `apps/spiegel/src/lib/db/reads.ts` | `PageCard.shotsOut` (Zahl, nur eigene Seite) |
| `packages/shot-ui/src/readout/cardMeta.ts` (+ Test) | `extra.shotsOut` |
| `packages/shot-ui/src/target/MiniTarget.tsx` (+ Test) | `marked?: (shot, index) => boolean`: rote Umrandung |
| `apps/spiegel/src/components/card/CardShotsOut.tsx` (neu) | Zeile, Blatt, Rückfrage |
| `apps/spiegel/src/components/card/CardActions.tsx` (+ Test) | Zeile einhängen |
| `apps/spiegel/src/components/card/CardScreen.tsx` | `own.shotChoices` durchreichen, `shotsOut` an `cardMeta` |
| `apps/spiegel/src/app/(app)/cards/[id]/page.tsx` | `cardShotChoices` laden |
| `apps/spiegel/tools/pruefen.ts` | Prüfung „Schüsse herausnehmen“ |
| `apps/spiegel/CLAUDE.md`, `vault/spiegel/spiegel-edge-cases.md` (SF-12), `vault/spiegel/spiegel-navigation.md`, `vault/spiegel/spiegel-db-schema.md`, `vault/spiegel/spiegel-data-model.md` | Doku |

## Required Docs

- `apps/spiegel/CLAUDE.md` (Regeln „Schichten“, „Revisionen sind Korrekturen der Wertung“, „Jeder Block eine Scheibe“,
  „Kein Knopf ohne Folge“, „Tests gegen die Dev-Datenbank“, Skriptprüfung)
- `vault/conventions.md` §2 (Detail-Aktionen, Bestätigungen, Toasts), §10 (So schreiben wir), §9 (Mutationsprobe,
  Mocks filtern, Tests nur eigene Zeilen)
- `vault/spiegel/spiegel-edge-cases.md` (Leitregeln, SF-12, SF-21, SF-22, SF-71)
- `vault/decisions/adr-031.md` (Rohdaten, Revisionen, Projektion)
- das Konzept (Artifact oben) für Wortlaut und Aufbau

## Tasks

### 1. Schema und Migration
- In `model Card` nach `excludedAt`:
  ```prisma
  // Fingerabdrücke (`shotFingerprint`) der Schüsse, die der Schütze herausgenommen hat (SF-12): Jeder Stand und jedes
  // Neulesen lässt sie weg (`writeRevision`); die Rohdaten bleiben
  excludedShots     String[]        @default([])
  ```
- Migration: `pnpm --filter spiegel exec prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script` in
  `prisma/migrations/<UTC-ts>_card_excluded_shots/migration.sql` (erwartet: `ALTER TABLE "Card" ADD COLUMN "excludedShots" TEXT[] DEFAULT ARRAY[]::TEXT[];`),
  dann `prisma migrate deploy` und `prisma generate`.

### 2. Reine Regeln (`src/lib/excluded-shots/rules.ts`)
- `withoutExcluded(shots, excluded)`: `{ kept, out }` nach `shotFingerprint`.
- `shiftedSpan({ startedAtMs, endedAtMs }, base, kept)`: Beginn += min(kept) − min(base), Ende += max(kept) − max(base)
  über `firedAtMs` ohne null; ohne Zeiten unverändert.
- `shotChoices(current, out)`: alle Schüsse (`ShotInput`) → `ShotChoice { fingerprint, number, firedAtMs, decimalTenths,
  ring, xUm, yUm, out, pauseBeforeMs }`. Wie die Seite: `asOnPrintout` (Probe neben Wertung fällt weg, nur Probe als
  Wertung), Nummern über `shotNumbers`, Folge `inShotOrder`, Pause über `intervalsInOrder` gegen `pauseThresholdOf` der
  gezeigten Schüsse (`pauseBeforeMs` nur über der Schwelle, sonst null). Der Fingerabdruck reist als Feld am
  `MetricShot` mit.
- Tests: Filter, Verschiebung (Ende früher, Beginn später, ohne Zeiten), Nummern über current ∪ out (herausgenommene
  behalten ihre Nummer), Probe neben Wertung fehlt, Pause vor Schuss 41 bei 15 Minuten, keine Pause im Takt.

### 3. `writeRevision` filtert
- `EXISTING_SELECT` um `excludedShots: true`.
- In `writeRevision` nach `findCard`: `const { kept, out } = withoutExcluded(input.shots, existing?.excludedShots ?? [])`;
  bei `out.length` die Karte mit `shiftedSpan(input.card, input.shots, kept)` und `kept` als Schüsse an `cardFeatures`
  und `writeCard`; danach (Ergebnis nicht `stale`) `recomputeDisciplineCard(tx, cardId)`.
- Die ganze Eingabe bleibt Grundlage der Verschiebung; `assertUniqueShots` prüft weiter die ganze Eingabe.

### 4. `writeShotExclusion`
- Signatur: `writeShotExclusion(db, { cardId, ownerId, out: readonly string[] }): Promise<ExclusionResult>` mit
  `ExclusionResult = { kind: "saved"; out: number; back: number } | { kind: "unchanged" } | { kind: "missing" } |
  { kind: "notMeasured" } | { kind: "unknownShot" } | { kind: "noneLeft" }`.
- In einer Transaktion: Zeile lesen (`id`, `ownerId` + `VISIBLE_CARD`, `origin`, `sourceId`, `scheibenId`,
  `excludedShots`, `currentRevision`, `startedAt`, `endedAt`, Disziplin `targetId`), fehlt sie oder gehört sie anderen
  → `missing`; nicht `raw` oder ohne Quelle → `notMeasured`; Advisory-Lock (Quelle, ScheibenID), `FOR UPDATE`.
- `current` = Schüsse der aktuellen Revision, `earlier` = jüngste Zeile je Fingerabdruck aus `excludedShots` (über
  `shot.findMany({ where: { cardId, fingerprint: { in } }, orderBy: { id: "desc" } })`), `known` = current ∪ earlier.
- Prüfen: jeder Fingerabdruck in `out` ∈ known, sonst `unknownShot`; `kept` = known ohne out, leer → `noneLeft`; gleiche
  Menge wie gespeichert → `unchanged`.
- Schreiben: `excludedShots = out` (sortiert), `startedAt`/`endedAt` über `shiftedSpan(card, current, kept)`, neue
  Revision `number + 1`, Grund `excluded`, `rawSnapshotId` der aktuellen, `contentHash(kept)`, Projektion, dann
  `recomputeDisciplineCard`. `assertUniqueShots(kept)` (eine wieder aufgenommene Zeile mit belegter Nummer → `unknownShot`).

### 5. Tests gegen die Dev-Datenbank (`src/lib/db/excluded-shots.test.ts`)
Je Datei eigene Anlage (`createTestSite`), Scheiben über `writeRevision` mit `generate.ts`-Schüssen:
1. Probe-Training 42 Schuss, die letzten 2 heraus → `saved`, Revision 2 mit 40 Schüssen, Revision 1 unverändert,
   `endedAt` = Zeit von Schuss 40 (mit Ausgleich), Projektion `printedShots` 40, `excludedShots` 2.
2. Danach derselbe Stand der Brücke (alle 42, höhere Folgenummer) → `unchanged`, keine Revision 3, 40 Schüsse.
3. Ein neuer eigener Schuss (43 im Stand) → 41 Schüsse, die 2 bleiben draußen.
4. Wieder aufnehmen (`out: []`) → `saved` mit `back: 2`, Revision mit allen Schüssen, `endedAt` zurück.
5. `noneLeft`, `unknownShot`, fremdes Konto → `missing`, eingetragene Scheibe → `notMeasured`, gleiche Menge →
   `unchanged`.
6. Wettkampf mit 41 Wertungsschüssen (`ueber-soll`), der überzählige heraus → Merkmal weg, `complete` neu gerechnet.
7. Einlesen über `ingestBatch` (ein Stand der Brücke mit allen Schüssen, `nowMs` nahe der Beobachtung) lässt die 2
   draußen; Neulesen (`rereadOutdatedKeys`) geht über denselben `writeRevision` und prüft die Kopie in der Verifikation.
- Mutationsprobe: Filter in `writeRevision` testweise entfernen → Test 2 und 7 rot (Backup per `cp`, nicht `git checkout`).

### 6. Lesen und Action
- `cardShotChoices(db, { cardId, ownerId })` in `queries.ts`: nur `VISIBLE_CARD`, Besitzer, `origin: raw` mit Quelle;
  sonst null. Liefert `ShotChoice[]` aus `shotChoices(current, earlier)`.
- `PageCard.shotsOut`: Länge von `excludedShots` (in `PAGE_CARD_SELECT`, `toPageCard`); die geteilte Seite gibt ihn nicht
  an `cardMeta`.
- `setExcludedShots(cardId, fingerprints)` (`"use server"`): `shooterId`, `isCardIdInput`, Array aus höchstens 500 Texten
  zu je höchstens 64 Zeichen, sonst Fehler; `writeShotExclusion`; Ergebnis → `ActionResult` mit Texten aus `texts.ts`
  (`missing` „Diese Scheibe gibt es nicht mehr.“, `noneLeft` Text aus dem Konzept, `unknownShot` „Die Scheibe hat sich
  gerade geändert. Lade die Seite neu.“). Nie werfen.

### 7. Texte und Rückfrage
- `texts.ts`: `SHOTS_ROW` (Titel „Schüsse“), `shotsState(total)` „Alle 42 Schüsse zählen.“, `shotsOutState(n, times)`
  „2 Schüsse von 20:58 Uhr herausgenommen. Sie zählen nirgends.“ (Zeitspanne „von 20:12 bis 20:58 Uhr“), Knopf
  „Herausnehmen“ / „Ändern“ (aria „Schüsse herausnehmen“ / „Herausgenommene Schüsse ändern“), Blatt-Text, Pause
  „15 Minuten Pause“, `NONE_LEFT`, Hinweis oben `shotsOutWord(n)` „ohne 2 herausgenommene Schüsse“ (1: „ohne 1
  herausgenommenen Schuss“), Toasts.
- `consequences.ts`: `cardShotsOut({ evening, total, out: { number, time }[], back: { number, time }[] })` mit drei Formen
  (nur heraus, nur zurück, beides) im Wortlaut des Konzepts. Tests halten den Wortlaut, `OLD_WORDS` gilt.

### 8. Bausteine
- `cardMeta` `extra.shotsOut?: number` → nach `EXCLUDED_WORD` das Wort aus einer Funktion in `shot-ui` (Wortlaut wie
  `shotsOutWord`; die App reicht keinen Text, das Paket hält ihn). Test.
- `MiniTarget` `marked?: (shot, index) => boolean`: zusätzlicher Kreis `stroke="var(--destructive)"`, Radius Kaliber +
  0,9 mm, nicht gefüllt. Markup-Test.
- `CardShotsOut` (Client): `ActionRow` mit Zustand, Knopf öffnet `Sheet`; im Blatt `MiniTarget` (alle Schüsse mit Lage,
  gewählte markiert), Liste als `<label>` mit Checkbox je Schuss (44 px, Nummer, Uhrzeit, Wert über `formatShotValue`,
  durchgestrichen wenn gewählt), Trenner bei `pauseBeforeMs`, Fuß mit „n gewählt“ und „Weiter“ (gesperrt ohne Änderung
  oder wenn alle gewählt, dann `NONE_LEFT`). „Weiter“ schließt das Blatt und öffnet `DecisionDialog`; bestätigen → Action
  in `startTransition`, Toast, `router.refresh()`; Fehler als Text in der Zeile. Zustand „…“ vor `startTransition` setzen
  (conventions §9).
- `CardActions`: Zeile nach `CardDiscipline`, nur mit `shotChoices`. Markup-Test (Zeile da / fehlt bei null).
- `CardScreen` + `page.tsx`: `own.shotChoices` laden und reichen, `shotsOut` an `cardMeta` nur mit `own`.

### 9. Skriptprüfung
- In `tools/pruefen.ts` Abschnitt „Schüsse herausnehmen“ an der Scheibe aus `pickCard`: Zeile öffnen, letzten Schuss
  wählen, „Weiter“, bestätigen; Kopf zeigt „ohne 1 herausgenommenen Schuss“, Schusszahl eins weniger; „Ändern“, Haken
  weg, bestätigen; Zahl wieder wie vorher, Hinweis weg. Kein seitliches Scrollen am Telefon im Blatt.

### 10. Doku
- SF-12 in `spiegel-edge-cases.md`: Fall erweitert auf fremde Schüsse auf der eigenen Scheibe (am Ende oder als
  Querschuss), Absicherung „Schüsse herausnehmen“, Prüfen: Tests + Skriptprüfung; Anlass 1. Dezember 2026 ohne Namen.
- `spiegel-navigation.md` „Diese Scheibe“ um die Zeile, `spiegel-db-schema.md` um `Card.excludedShots`,
  `spiegel-data-model.md` (Schüsse herausnehmen als Revision), `apps/spiegel/CLAUDE.md` Regel „Schüsse herausnehmen“;
  Keywords ergänzen; `/sync-graph`.

## Verification

- `pnpm check` grün (lint, format, test, tsc, build).
- Mutationsprobe aus Task 5.
- Lokale Prod-Kopie: Dev-Server, als christian@eiden.ch (User meldet sich an) die Scheibe `cmx52grio000501k44j8c2jf5`
  öffnen, Schuss 41 und 42 herausnehmen; Kopf 40 Schuss, Serien 4 × 10, Ende 20:43 Uhr, Liste und Fortschritt ohne die
  zwei; Revision 2 in der DB, Revision 1 unverändert; danach wieder aufnehmen und erneut herausnehmen.
- Neulesen auf der Kopie: die Stände der ScheibenID auf eine ältere `adapterVersion` setzen, `rereadOutdatedKeys` mit `sourceId` laufen lassen; die Scheibe bleibt bei 40 Schüssen.
- `pnpm --filter spiegel pruefen --start` mit Demo-Daten (vorher `lsof :3012`, `seed:own --demo`, danach
  `seed:own --email …` in einem Befehl).
- Bildschirmprüfung am Telefon (390, 360 px) und Desktop, hell und dunkel; Blatt, Rückfrage, Zustand danach.
- Brücke: kein Update nötig.

## Rollout

Merge ff-only nach `main` und Release nur mit OK des Users. Auf `main` liegt schon 60ee5424 (andere Aufgabe), das Release
nimmt ihn mit. Vor dem Deploy ein Backup der Prod-Datenbank. Danach nimmt der User Schuss 41 und 42 selbst im Browser
heraus; Prüfung auf der Live-Seite.
