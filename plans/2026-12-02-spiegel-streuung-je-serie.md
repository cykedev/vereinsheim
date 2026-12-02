# Streuung je Serie unter der Scheibe

Stufe 1 aus dem Konzept „Ziele und Üben“ (freigegeben am 2. Dezember 2026,
https://claude.ai/artifact/FSHvQbLkaJ652qQjqPMhyH): klein, unabhängig, hilft sofort.

## Context

Wer eine Messlatte für die Streuung setzen will (heute die Übung „Enge Gruppe“, später das Ziel „Streuung je Serie“),
sieht die Streuung seiner Serien nirgends sinnvoll. Unter den kleinen Scheiben der Serien steht nur das Ergebnis. Die
Analyse hat im Reiter „Zeit und Verlauf“ die Karte „Serien im Vergleich“, sie zeigt aber R50, nicht σ. Fortschritt,
die Seite einer Scheibe („Streuung“) und die Übung rechnen mit σ (P5). Zwei Maße für „Streuung je Serie“ verwirren:
Unter der Kachel stünde 5,8, in der Tabelle 4,9.

Ziel: Unter jeder Serie steht „Streuung 5,8 mm“, dieselbe Zahl wie in der Tabelle der Analyse, dasselbe Maß wie
überall sonst. Die Vorschläge für die Messlatte (aus den eigenen Scheiben) gehören in das Formular des neuen
Zielmodells und kommen mit Stufe 2.

## Approach

- **Fachkern:** `seriesSpread` (R50 je Serie, I5) wird zu σ je Serie: `seriesSigma(shots)` in
  `packages/shot-core/src/analysis/course.ts`, je Serie der Wertungsschüsse `computeMetric(group.sigma, serie)`
  (mm, ab drei Schuss mit Lage, ohne verdächtige Platzhalter, wie die Kennzahl selbst). Keine eigene Rechnung:
  dieselbe Kennzahl, nur je Serie. `seriesSpread` fällt weg (einzige Nutzer: `TimeTab` und Tests). Katalog I5 heißt
  dann „σ je Serie“.
- **Kacheln der Serien** (`SeriesStrip`): eine Zeile mehr unter dem Ergebnis, `Streuung 5,8 mm` (eine Stelle, wie die
  Messlatte der Übung und „Streuung“ im Fortschritt). Regeln:
  - Hat keine Serie der Scheibe einen Wert (eingetragen ohne Lage, Summen, Ausdruck ohne Lagen), fehlt die Zeile ganz.
    Kein „–“ auf jeder Kachel, wo die ganze Scheibe keine Lagen hat; das sagt die Seite schon an anderer Stelle.
  - Hat mindestens eine Serie einen Wert, trägt jede Kachel die Zeile; eine ohne Wert (laufende Serie mit zwei
    Schuss) zeigt „Streuung –“ mit Grund „unter 3 Schuss mit Lage“ (`Dash`). So stehen die Zeilen aller Kacheln auf
    einer Linie ([[conventions]] §9 „Was nebeneinander steht“).
  - Der Satz für Screenreader der Kachel nennt sie mit („Serie 2: 98,4, Streuung 5,8 mm“).
  - Rechnet über dieselben Schüsse wie das Bild der Kachel (`block.indices`), also wie am Ausdruck.
- **Analyse, „Serien im Vergleich“** (`TimeTab`): Spalte „Streuung mm“ statt „R50 mm“, eine Stelle; Hinweis
  „Streuung ab drei Schuss je Serie mit Lage.“ Die Erklärung (`shot-help`, Thema `serien-im-vergleich`) sagt σ statt
  R50 (`what`, `caution`, `minimum`), der Leitfaden im Vault wird neu erzeugt.
- **Nicht betroffen:** Projektion (rechnet im Browser aus den Schüssen, die die Seite schon hat), Schema, Brücke,
  Übersichten, geteilte Seite (zeigt dieselben Kacheln, das ist gewollt).

## Files

- `packages/shot-core/src/analysis/course.ts`, `course.test.ts`, `catalog.ts`
- `packages/shot-ui/src/series/SeriesStrip.tsx`, `SeriesStrip.test.tsx`
- `packages/shot-ui/src/analysis/tabs/TimeTab.tsx`, `TimeTab.test.tsx`
- `packages/shot-help/src/topics.ts` (+ erzeugter Leitfaden `vault/spiegel/spiegel-statistics-help.md`)
- `vault/spiegel/spiegel-statistics.md` (Zeile I5), `packages/shot-ui/CLAUDE.md` (Zeile `SeriesStrip`),
  `vault/spiegel/spiegel-navigation.md` oder die Note der Seite einer Scheibe (Serien unter der Scheibe)
- `apps/spiegel/tools/pruefen.ts` (Prüfung der Kacheln)

## Required Docs

- `packages/shot-ui/CLAUDE.md` (Regeln: Zahlen nur aus dem Fachkern, „–“ mit Grund, Markup-Tests)
- `packages/shot-core/CLAUDE.md`
- `vault/conventions.md` §3, §9 („Was nebeneinander steht“, „Eigenschaftstests per Mutation gegenprüfen“)
- `vault/spiegel/spiegel-statistics.md` (Katalog I5, P5)

## Tasks

1. **Fachkern `seriesSigma`.** In `course.ts` `seriesSpread` ersetzen durch
   `seriesSigma(shots): { series: number; n: number; sigmaMm: number | null }[]`: Wertungsschüsse je Serie
   (`shot.kind === "match"`, `series !== null`), in Serienfolge, `n` = Schüsse mit Lage, `sigmaMm` =
   `computeMetric(metricByKey("group.sigma")!, serie)`. Kopfkommentar der Datei: I5 ist σ je Serie. `catalog.ts`:
   `seriesSigma: ["I5"]`. Test in `course.test.ts`: zwei Serien mit Handwerten (Punkte auf einem Kreis, σ aus der
   Formel von P5 nachgerechnet), eine Serie mit zwei Schuss → null, ein verdächtiger Platzhalter zählt nicht (wie
   `group.sigma` über die ganze Scheibe). Gegenprobe: gleiche Zahl wie `computeMetric` über die Schüsse der Serie.
2. **Kacheln.** `SeriesStrip`: `Block` bekommt `spread: { value: string } | { reason: string } | null`; aus
   `seriesSigma` über `block.indices`-Schüsse, `formatValue(sigma, 1)`. Zeile `<small data-spread>` nach `sub`:
   „Streuung 5,8 mm“ bzw. „Streuung“ mit `<Dash reason="unter 3 Schuss mit Lage" />`; ohne einen Wert in der ganzen
   Leiste kein `spread` (null). `aria-label` hängt „, Streuung 5,8 mm“ an. Bei Serien aus Summen nie.
   Markup-Tests: Wert unter jeder vollen Serie gleich `formatValue(seriesSigma(...).sigmaMm, 1)`; laufende Serie mit
   zwei Schuss zeigt „–“ mit Grund; Schüsse ohne Lage und Summen ohne Zeile; jede Kachel gleich viele Zeilen, sobald
   eine die Zeile hat; der Name der Kachel nennt die Streuung.
3. **Analyse.** `TimeTab`: `seriesSigma` statt `seriesSpread`, Kopf „Streuung mm“, Zelle `formatValue(sigmaMm, 1)`
   oder „–“, Hinweis „Versatz: Abstand des Serien-Schwerpunkts zum Schwerpunkt der Scheibe. Streuung ab drei Schuss
   je Serie mit Lage.“ Test anpassen (Spalte, Wert, „–“). `shot-help` `serien-im-vergleich`: `what` „Je Serie das
   Ergebnis, die Streuung (σ) und …“, `caution` „… und die Streuung einer einzelnen Serie schwankt stark.“,
   `minimum` „Streuung ab 3 Schuss mit Lage in der Serie, der Versatz ab 2.“; `catalog` bleibt. Leitfaden neu:
   `pnpm --filter @vereinsheim/shot-help docs`.
4. **Skriptprüfung.** In der Prüfung der Serien auf der Seite einer gemessenen Scheibe (`pickCard`): jede Kachel mit
   `data-spread`, Text beginnt mit „Streuung“, alle Kacheln einer Zeile gleich hoch (Unterkante der Zeile).
5. **Doku.** Katalog I5 („σ je Serie“, Spalte Messung), `packages/shot-ui/CLAUDE.md` (SeriesStrip: Streuung je Serie
   unter dem Ergebnis), die Vault-Note der Seite einer Scheibe (Serien), `vault/spiegel/spiegel-roadmap.md` falls dort
   I5 steht. Plan im letzten Commit löschen.

## Verification

- `pnpm check` und `node .claude/vault-lint.mjs` grün.
- Mutationsprobe: in `seriesSigma` die Grenze der Serie weglassen (alle Schüsse) → Test in `course.test.ts` und
  `SeriesStrip.test.tsx` muss rot werden.
- Im Browser (Dev-Server, eigenes Konto, eine gemessene 40er-Scheibe): vier Kacheln mit „Streuung x,x mm“, dieselben
  Zahlen in „Serien im Vergleich“; eine Scheibe von Hand ohne Lagen ohne Zeile; Telefon 390 px ohne seitliches
  Scrollen, Zeilen der Kacheln auf einer Linie, auch mit der laufenden Serie (Live-Scheibe nicht in den Dev-Daten:
  belegt durch den Markup-Test, im Bericht „nicht belegt“).
- `pruefen --start` (Abschnitt Seite einer Scheibe) grün.
