# Spiegel: „Dein Muster“ auf Start und im Fortschritt (Teil A)

Teil A des Konzepts „Woran arbeiten“ (29. November 2026, vom User freigegeben mit den Empfehlungen). Teil B, C und D
stehen in [`2026-11-29-spiegel-rekorde-wertung.md`](2026-11-29-spiegel-rekorde-wertung.md). Beide Teile berühren
verschiedene Dateien und können nebeneinander laufen (`/coordinate`, ADR-035).

## Context

Start und Fortschritt sagen, ob ein Abend oder Zeitraum besser war, aber nicht, woran es liegt. Spiegel rechnet die
Antwort schon: Lage und Form über viele Scheiben (`periodPattern`), den Ringverlust je Scheibe (`ringLossSplit`). Beides
steht nur hinter „Trefferbild“, im Reiter „Lage“ und seit der Durchsicht im Kopf der einzelnen Scheibe. Neu ist eine
Karte „Dein Muster“ mit höchstens drei Sätzen in fester Reihenfolge:

1. Ringverlust: „Die Ringe hängen an der Streuung. Auf 40 Schuss fehlen dir im Schnitt 51 Ringe, etwa 48 durch die
   Streuung, 3 durch die Lage.“
2. Lage: „Deine Lage ist versetzt: links hoch, im Mittel 2,7 mm.“ (`positionWords`, wie im Trefferbild)
3. Form: „Die Gruppe ist länglich, eher waagrecht.“ (`shapeWords`)

Sie steht auf Start (letzte 90 Tage) und im Fortschritt als neuer erster Reiter „Überblick“ der Analyse, dazu eine Zeile
im Kopf des Fortschritts.

## Entscheidungen (mit dem User am Konzept getroffen oder hier festgelegt)

- **Reihenfolge und Zahl:** Ringverlust, Lage, Form, höchstens drei Sätze. Keine Hinweise zum Visier, keine
  Fachbegriffe (`JARGON` der Skriptprüfung gilt für Karte und Kopfzeile).
- **Ab wann:** zehn gezählte Scheiben mit Ringverlust im Zeitraum (ohne `excluded`, Einschießen nur mit
  `includeWarmup`). Darunter dieselbe Karte mit einem Satz: „Für dein Muster braucht es zehn Scheiben mit Lage je Schuss,
  im Zeitraum sind es N.“
- **Keine neuen Tests:** Lage und Form urteilen wie das Trefferbild (`positionOverTime().verdict`, `periodShape`). Der
  Lage-Satz steht nur bei `verdict === "offset"`, der Form-Satz nur bei „länglich“. Der Ringverlust ist eine Summe ohne
  eigenes Urteil. Den Lage-Anteil nennt er nur bei belegtem Versatz und wenn er gerundet über null liegt
  (`shownRingLoss`), sonst: „… Sie gehen auf die Streuung, ein Versatz ist nicht belegt.“ Der Lage-Anteil je Scheibe
  misst gegen ihre eigene Mitte. Das bleibt so und steht in der Hilfe.
- **Übliche Schusszahl:** dieselbe wie bei den Rekorden, damit „Auf 40 Schuss fehlen dir …“ und „Scheiben zu 40
  Schuss“ nie auseinanderlaufen: `usualShots` aus dem Fachkern (Teil B, Task B1: häufigste Schusszahl der Disziplin in
  den 365 Tagen vor heute). B1 läuft deshalb vor Task 6 hier; laufen die Teile nebeneinander, übernimmt die
  koordinierende Session B1 zuerst.
- **Ringverlust in der Projektion** (ADR-031): `CardProjection.ringLoss`, `PROJECTION_VERSION` 7 → 8. Alle
  Projektionen rechnen beim nächsten Start im Hintergrund neu (`refreshStaleProjections`, Stapel 200). Bis dahin zählt
  das Muster nur die schon gerechneten Scheiben.
- **Muster kommt vom Server:** Start und Fortschritt bekommen die fertige Zusammenfassung als Prop. Nichts lädt nach,
  nichts springt. Die Action `periodPatternAction` bleibt für das Bild und die Reiter Präzision und Lage.
- **Zeitraum:** Start zeigt fest die letzten 90 Tage. Der Link der Karte führt in den Fortschritt wie heute `FormLine`
  (gemerkter Zeitraum), mit `show: "target"`.
- **Vorgabe-Reiter:** Die Analyse des Fortschritts öffnet mit „Überblick“. `recordsRoute` von Start zielt deshalb auf
  den Reiter „Ergebnis“ (`#result`).

## Approach und Dateien

| Datei | Änderung |
| --- | --- |
| `packages/shot-core/src/analysis/projection.ts` | `cardProjection(input, target: TargetImage \| null = null)`; Feld `ringLoss?: { n: number; position: [number, number]; spread: [number, number] } \| null` (Zehntel und ganze Ringe als ganze Zahlen, nur mit `ringLossSplit().total`); `PROJECTION_VERSION = 8`; neu `pooledRingLoss(entries, scoring)` neben `pooledMean` (Export `./projection`) |
| `packages/shot-core/src/analysis/pattern.ts` | neu `patternVerdicts(cards)`: Form und Lage wie `periodPattern`, das sie mitbenutzt |
| `apps/spiegel/prisma/schema.prisma` und Migration | `CardProjection.ringLoss Json?` (über `/migrate`) |
| `apps/spiegel/src/lib/db/cards.ts`, `entered.ts` | `saveProjection(…, targetId)`; die sechs Aufrufer (`cards.ts:528`, `:597`, `:748`, `:1054`, `entered.ts:221`, `:257`) geben das Scheibenbild der Disziplin mit, `refreshProjections` liest `Discipline.targetId` dazu |
| `apps/spiegel/src/lib/db/reads.ts` | `OVERVIEW_SELECT.projection` und `toOverview` um `ringLoss` |
| `packages/shot-ui/src/period/item.ts`, `fromProjection.ts` | `PeriodItem.ringLoss?` |
| `packages/shot-ui/src/period/ownPattern.ts` (neu) | `ownPattern({ items, verdicts, scoring, includeWarmup })` → `{ sentences, headline, reason }`; rein, nicht am `PeriodModel` (`season.test.ts` bleibt unverändert als Gegenprobe) |
| `packages/shot-ui/src/period/OwnPatternCard.tsx` (neu) | Karte „Dein Muster“ mit „?“ (`HelpButton`, Thema `dein-muster`), Sätzen, Grundlage, Links zu Präzision und Lage |
| `packages/shot-ui/src/period/patternWords.ts`, `analysis/ringLoss.ts` | `shapeSentence` exportieren; `shownRingLoss` nimmt `Pick<RingLossSplit, "positionLoss" \| "spreadLoss">` |
| `packages/shot-ui/src/layout/sections.ts`, `period/PeriodAnalysis.tsx`, `nav/routes.ts`, `start/model.ts` | `PeriodTab` mit `"overview"`, `PERIOD_TABS` beginnt mit „Überblick“, `ProgressRoute.tab`, `recordsRoute` auf `#result` |
| `packages/shot-ui/src/period/PeriodHeader.tsx`, `layout/StartPage.tsx` | je ein Platz `pattern` (Kopfzeile bzw. Karte nach den Abenden) |
| `packages/shot-help/src/topics.ts` | Thema `dein-muster` (alle Felder; sagt, dass der Lage-Anteil je Scheibe gegen ihre eigene Mitte misst) |
| `apps/spiegel/src/lib/overview.ts`, `components/start/StartScreen.tsx`, `components/progress/ProgressScreen.tsx` | `startPageData` und `progressPageData` rechnen `patternVerdicts` über `patternCardsOf` und geben `ownPattern` weiter |
| `apps/spiegel/tools/pruefen.ts` | Abschnitt „Fortschritt“ auf `#result`, neuer Abschnitt „Dein Muster“ |

## Tasks

1. **Ringverlust in der Projektion.** `projection.ts`: Parameter, Feld, Version 8. Test in `projection.test.ts`:
   Handwerte an einer symmetrischen Scheibe, `null` ohne volle Lage und ohne Scheibenbild, `position + spread` gleich
   `ringLossSplit().total`; die Pins `version` und `output` neu setzen. Gegenprobe: die Bedingung `total` entfernen,
   ein Test muss fallen.
2. **`pooledRingLoss`.** Test: zwei Scheiben mit 40 und 30 Schuss von Hand, Gleichstand der üblichen Schusszahl, leere
   Menge `null`.
3. **`patternVerdicts`.** Test: gleich `periodPattern(cards).shape` und `.overTime` für die Saison aus
   `period/testSeason.ts`.
4. **Datenbank.** `/migrate` für `ringLoss`; `saveProjection` und Aufrufer; `OVERVIEW_SELECT`, `toOverview`. Tests
   `cards.test.ts`, `cards-refresh.test.ts` (eine Projektion mit alter Version wird neu gerechnet und trägt `ringLoss`).
5. **`PeriodItem`.** `item.ts`, `fromProjection.ts` mit Test.
6. **`ownPattern`.** Tests: Reihenfolge der Sätze, Schwelle bei 9 und 10 Scheiben, Lage nicht belegt, Lage kostet
   nichts, ganze Ringe und Zehntel, Einschießen. Gegenprobe: Schwelle und Bedingung `verdict === "offset"` je einmal
   herausnehmen.
7. **Hilfe.** Thema `dein-muster` in `shot-help`, danach `pnpm --filter @vereinsheim/shot-help docs`.
8. **`OwnPatternCard`.** Markup-Test: beide Zustände, kein „σ“, kein „Visier“, ein „?“.
9. **Reiter „Überblick“.** `sections.ts`, `PeriodAnalysis.tsx`, `routes.ts`, `start/model.ts:207`. Tests
   `sections.test.ts`, `routes.test.ts`, `start/model.test.ts`, `PeriodAnalysis.test.tsx`.
10. **Kopf und Start.** `PeriodHeader` und `StartPage` mit Platz `pattern`; Tests dazu.
11. **App.** `overview.ts`, `StartScreen`, `ProgressScreen`; `StartScreen.test.tsx`; `pnpm --filter spiegel measure`
    vor und nach der Änderung (Start und Fortschritt „Alles“).
12. **Skriptprüfung.** `pruefen.ts`: „Fortschritt“ mit `#result`; neuer Abschnitt „Dein Muster“ (Karte auf Start,
    „Ansehen“ im Kopf öffnet den Überblick, Kopf gleich hoch mit und ohne Muster, kein seitliches Scrollen bei 390 px).
13. **Doku.** `vault/spiegel/spiegel-langzeit.md`, `spiegel-navigation.md`, `spiegel-db-schema.md`, `spiegel-metrics.md`,
    `vault/decisions/adr-031.md` (Feld und Version), die `CLAUDE.md` von `shot-core`, `shot-ui`, `apps/spiegel`; danach
    `/sync-graph`.

Jede Task ein Commit, vor jedem `pnpm check`.

## Required Docs

- `packages/shot-core/CLAUDE.md`, `packages/shot-ui/CLAUDE.md` (Regeln zu Projektion, Alltagsworten, „Zahl und Bezug“)
- `apps/spiegel/CLAUDE.md` (Abschnitte Projektion, Skriptprüfung, seed:own)
- `vault/decisions/adr-031.md`, `vault/spiegel/spiegel-langzeit.md`, `vault/spiegel/spiegel-db-schema.md`
- `vault/conventions.md` §9 (Prisma `select`, Tests gegen die Dev-Datenbank, Charakterisierung)

## Verification

- `pnpm check` grün; `pnpm --filter spiegel pruefen --start` ohne FAIL (mit `seed:own --demo` und der Rückgabe in einem
  Befehl).
- **Auf einer Kopie der Produktionsdaten** (Wunsch des Users vom 29. November 2026):
  1. Der User spielt einen frischen Dump ein: `./scripts/vereinsheim dev-restore spiegel`.
  2. Vor der Migration `pnpm --filter spiegel projection-check dump reports/projection-v7.json` (die Datei enthält
     Werte echter Schützen und bleibt in `reports/`, gitignored), dann `prisma migrate deploy` und
     `pnpm --filter spiegel projection-check compare reports/projection-v7.json` (rechnet die veralteten nach): Außer
     `ringLoss` und der Version ändert sich kein Wert.
  3. Der User meldet sich im Browser an. Geprüft wird an seinem Konto: die drei Sätze auf Start und im Fortschritt für
     90 Tage, 12 Monate und „Alles“; der Ringverlust gegen die Summe der Kacheln „Ringverlust“ von fünf Scheiben des
     Zeitraums; Lage und Form gegen das Trefferbild; ein Zeitraum unter zehn Scheiben.
  4. Sinnprüfung mit dem User: Sagen die Sätze etwas, womit er trainieren kann?
- Was die Daten nicht hergeben, steht im Bericht als „nicht belegt“.

## Risiken

- Die Neuberechnung in Produktion läuft im Hintergrund über alle Scheiben. Speicher wie bei Version 7 angenommen, im
  Container nicht gemessen: nach dem Release `vereinsheim status` und Logs ansehen.
- Fortschritt „Alles“ liest die Lagen aller Scheiben bei jedem Aufruf (gemessen wird in Task 11). Über 100 ms mehr:
  Kopfzeile und Überblick nur bis zwölf Monate rechnen, darüber der Satz mit Grund.
- Ringwerk ist nicht betroffen (hängt nicht an `shot-core` und `shot-ui`).
