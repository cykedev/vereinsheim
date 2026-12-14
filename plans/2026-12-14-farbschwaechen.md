# Farbe nie allein: Spiegel und Ringwerk für Farbschwächen

## Context

Wer eine Rot-Grün-Schwäche (Protanopie, Deuteranopie) oder eine Blau-Gelb-Schwäche (Tritanopie) hat, soll beide Apps
ohne Verlust lesen können. Der Audit vom 14. Dezember 2026 rechnet jedes Farbpaar mit der Simulation nach Machado
(2009) als Abstand in OKLab nach (ΔE × 100). Ab 8 sind zwei Farben gut zu trennen, unter 6 fallen sie zusammen.

- **Trägt:**
  - die Ringwert-Skala, kleinster Abstand 13,5 (8 gegen 7, Deuteranopie), bei Tritanopie 15,7;
  - A gegen B beim Vergleichen (25);
  - die Punkte der Ziele (über 10).
- **Fällt zusammen:**
  - `warning` gegen `destructive` hell (1,6);
  - `success` gegen `destructive` dunkel (3,4);
  - `rank-1` gegen `rank-3` hell (2,2);
  - `info` gegen `chart-4` hell (1,1);
  - `heat-1` gegen `heat-2` (4,7).
- **Für alle Augen kaum zu unterscheiden:**
  - `rank-2` gegen `muted-foreground` hell (1,8);
  - die Tönung `bg-success/10` gegen Weiß (5).
- **13 Stellen sagen etwas nur über Farbe.** Sie stehen unten in den Tasks.

Der User hat am 14. Dezember 2026 Ansatz A freigegeben (Konzept: https://claude.ai/artifact/Kj3sw6wsvZTqeVRcGSCDmc):

- An jeder dieser Stellen kommt ein zweites Zeichen dazu, also Form, Zeichen oder Wort. Die Farben bleiben.
- Die Heatmap bekommt fünf statt sechs Stufen.
- Es gibt keinen Modus in Profil und keine anderen Paletten.
- Die PDFs von Ringwerk ändern sich mit.
- Im Protokoll steht ein Symbol je Art, die Art als Wort im Tooltip und für Screenreader.
- Die Regel „Farbe nie allein“ gilt sofort.

## Approach

- **Zweites Zeichen, das in der App schon etwas heißt:**
  - voll gegen hohl, wie in der Streuung der Einflüsse;
  - ✓ für „geschafft“ oder „klar“;
  - Pokal für Sieger, wie auf der Karte der Playoffs (`Trophy` heißt in Ringwerk Wettbewerb und Sieger, conventions §4);
  - ein Symbol je Art im Protokoll;
  - Kreis gegen Quadrat mit Buchstabe für die Seiten A und B.
- **Abweichung vom Entwurf, mit Grund (consistency-first):** Im Verlauf heißt gestrichelt schon „noch keine fünf
  Scheiben“ und hohl „nur Probe“. B wird deshalb nicht gestrichelt, sondern ein **Quadrat**, A bleibt ein Kreis. Dasselbe
  Zeichen mit Buchstabe (`SideMark`) steht in der Legende, im Kopf der Tabelle und neben den Schwerpunkten auf der
  Scheibe. Die Treffer auf der Scheibe bleiben Kreise (Kaliber). Den Buchstaben trägt der Schwerpunkt **neben** seinem
  Ring, weil in der Mitte das geviertelte Zeichen steht.
- **Abweichung vom Entwurf, mit Grund:** In der Saisonwertung gibt es kein „fehlen 2“. Die Spalte ist am Bildschirm
  (`hidden sm:table-cell`) und im PDF (45 pt) zu schmal. ✓ gegen kein ✓ trägt allein.
- **Heatmap:** Der Fachkern bleibt bei sechs Bändern (`HEAT_SHARES`). Die Umrisse brauchen die Indizes 1 und 3. Die
  Oberfläche legt die Bänder 1 und 2 auf eine Farbe, das ergibt fünf Tokens `--heat-0` bis `--heat-4`. Die Legende
  zeigt fünf Stufen statt eines Verlaufs. Sie sagt in Worten, was die Farbe gerade heißt: Häufigkeit oder Ringwert
  (unter 50 Schuss).
- **Ein Test hält die Farben:** `color-vision.ts` (Machado + OKLab, rein) prüft in `tokens.test.ts`:
  - die Ringwert-Skala, alle Paare ≥ 13 bei Protan, Deutan und Tritan;
  - `compare-a` gegen `compare-b` ≥ 20;
  - die Heatmap-Stufen nebeneinander ≥ 8.
- **Ringwerk** ändert nur die Darstellung. Es gibt keine Daten, keine Actions und keine Migration. Die PDFs werden vorher
  und nachher verglichen: Der Text bleibt gleich, nur die Zeichen kommen dazu. Ringwerk geht als eigenes Release raus.
- **Brücke:** Es braucht keine neue spiegel-bridge.

## Files

| Bereich | Dateien |
| --- | --- |
| Tokens | `packages/ui/design2.css`, `packages/ui/src/design2/color-vision.ts` (neu), `color-vision.test.ts` (neu), `tokens.test.ts` |
| Spiegel, Vergleichen | `packages/shot-ui/src/compare/ComparePicture.tsx`, `CompareTable.tsx`, `words.ts`, `period/PeriodChart.tsx` |
| Spiegel, Heatmap | `packages/shot-ui/src/period/PatternTarget.tsx`, `PatternPanel.tsx`, `patternWords.ts`, `target/ScoreLegend.tsx` (neu) |
| Spiegel, Zeit | `packages/shot-ui/src/analysis/tabs/TimeTab.tsx` |
| Spiegel, Ziele | `apps/spiegel/src/diary/components/GoalRow.tsx`, `GoalCardTable.tsx`, `diary/goals/detail-text.ts` |
| Spiegel, Einflüsse | `apps/spiegel/src/diary/components/InfluenceScatter.tsx`, `InfluenceStrip.tsx`, `FactorScreen.tsx`, `diary/analysis/texts.ts` |
| Ringwerk, Bildschirm | `components/app/matchups/schedule-view/{WinnerName.tsx (neu), ParticipantResult.tsx, ClassicLegTable.tsx, BestOfMatchupTable.tsx}`, `best-of-entry/RunningScore.tsx`, `playoffs/playoff-bracket/{BracketSlot.tsx, constants.ts}`, `auditLog/AuditLogList.tsx`, `series/SeasonStandingsTable.tsx` |
| Ringwerk, PDF | `lib/pdf/marks.tsx` (neu), `SchedulePdf.tsx`, `BestOfSchedulePdf.tsx`, `SeasonStandingsPdf.tsx` |
| Prüfung | `apps/spiegel/tools/pruefen.ts`, `pruefen-diary.ts` |
| Doku | `vault/conventions.md` (§4, §10), `vault/spiegel/spiegel-ui-design.md`, `vault/apps/ringwerk/color-semantics.md` |

## Required Docs

- `vault/conventions.md` §2, §4, §8, §9 („Was nebeneinander steht“, „Fest breite Elemente“), §10
- `packages/ui/CLAUDE.md`, `apps/spiegel/CLAUDE.md`, `apps/ringwerk/CLAUDE.md`
- `vault/spiegel/spiegel-ui-design.md` (Farben), `vault/apps/ringwerk/color-semantics.md`
- Memory: Ringwerk ist produktionskritisch (eigenes Release, verlustfrei), gate before commit

## Tasks

Jede Task ist ein Commit. Vor jedem Commit läuft `pnpm check` grün, im Worktree, nicht im Haupt-Checkout.

### 1. Farbsimulation als reine Funktion und Test der Paare (TDD, packages/ui)

- Neu `src/design2/color-vision.ts`. Sie exportiert
  `separation(a: string, b: string): { normal: number; protan: number; deutan: number; tritan: number }`:
  - ΔE × 100 in OKLab;
  - Simulation mit den Machado-Matrizen bei Schwere 1,0 in linearem RGB;
  - die Werte wie im Audit: Ringwerte 8/7 deutan 13,5, `warning`/`destructive` hell deutan 1,6.
- `color-vision.test.ts` hält genau diese zwei Werte (auf 0,1) fest.
- `tokens.test.ts`, neues `it("Farben, die etwas unterscheiden, halten auch bei Farbschwäche")`:
  - alle Paare aus `score-10…7`: min(protan, deutan, tritan) ≥ 13;
  - `compare-a`/`compare-b` ≥ 20;
  - jede Heatmap-Stufe gegen die nächste ≥ 8.
- Die Heatmap-Bedingung ist zunächst rot, Task 2 macht sie grün. Damit der Commit grün ist, kommen Task 1 und 2 in
  **einen** Commit. Die Rotphase wird vorher lokal gesehen.

### 2. Heatmap mit fünf Stufen und Legende in Worten (shot-ui)

- `design2.css`:
  - `--heat-0 #a99be6`, `--heat-1 #5b3fa8`, `--heat-2 #c63f6e`, `--heat-3 #f07a3c`, `--heat-4 #f9d65c`;
  - das alte `--heat-2` (#7a2f8e) und `--heat-5` entfallen;
  - Kommentar: fünf Stufen, weil die zwei Violetts bei Protanopie zusammenfielen.
- `tokens.test.ts`, Liste „in beiden Themes gleich“: `heat-0` bis `heat-4`.
- `PatternTarget.tsx`:
  - `HEAT_COLORS` bleibt ein Feld über die sechs Bänder:
    `["var(--heat-0)","var(--heat-1)","var(--heat-1)","var(--heat-2)","var(--heat-3)","var(--heat-4)"]`;
  - Kommentar: Band 1 und 2 eine Farbe;
  - neu `HEAT_STEPS` (die fünf Tokens);
  - `HeatLegend`: „selten“, fünf Kästchen (`h-2.5 w-4 rounded-[3px]`), „oft“.
- `patternWords.ts`:
  - `LEGEND_RINGS = "Jeder Punkt ist ein Schuss, in der Farbe seines Rings."`;
  - `LEGEND_DENSITY = "Jeder Punkt ist ein Schuss. Die Farbe sagt, wie oft dort getroffen wurde."`;
  - `LEGEND_POINTS` entfällt, wenn sonst unbenutzt (vorher `grep`).
- Neu `target/ScoreLegend.tsx`: vier Punkte `size-2.5 rounded-full` in `bg-score-10`… mit „10“, „9“, „8“, „≤ 7“, für
  Screenreader „Farben der Ringe“.
- `PatternPanel.tsx`: Bei `rings` stehen `LEGEND_RINGS` und `ScoreLegend`, bei `shots` stehen `LEGEND_DENSITY` und
  `HeatLegend`.
- `PatternPanel.test.tsx`:
  - `heat-5` → `heat-4`;
  - bei wenigen Schüssen `data-score-legend` und „Farbe seines Rings“;
  - bei vielen fünf `data-heat-step`.

### 3. Seiten A und B mit Form und Buchstabe (shot-ui, TDD in `ComparePicture.test.tsx` und `PeriodChart`-Test)

- In `ComparePicture.tsx` neu `SideMark({ side, color })`:
  - `aria-hidden`, `grid size-4 place-items-center text-[10px] font-bold font-display`;
  - A `rounded-full`, B `rounded-[3px]`;
  - Hintergrund die Farbe der Seite, Buchstabe in `var(--spiegel)` (dunkel in beiden Themes, auf beiden Farben ≥ 7 : 1).
- `SideLegend` nutzt `SideMark` statt des Punkts.
- `CompareTable` `Head` nutzt `SideMark`.
- `Center`: neben dem Ring rechts oben `<g data-compare-tag={side}>` mit Kreis (A) oder Quadrat (B), Seite `radius * 1.2`,
  Füllung die Farbe der Seite, Rand `EDGE`, Buchstabe in `var(--spiegel)`, `font-display`, `fontWeight 800`.
- `PeriodChart.tsx`:
  - Die Punkte von B (`side === "b"`) zeichnet ein `<rect>` mit derselben Fläche (Seite 7, `rx 1`), gewählt Seite 9.
  - „nur Probe“ bleibt hohl und Wettkampf bleibt der Ring, für beide Formen.
  - In `mode !== "compare"` ist alles wie heute.
- Tests:
  - `SideLegend` rendert `rounded-[3px]` und „B“;
  - `ComparePicture` rendert `data-compare-tag="a"` und `"b"`;
  - `PeriodChart` im Vergleich rendert `<rect` in `data-compare-point`.

### 4. „klar“ mit ✓ in der Vergleichstabelle, Ringfarben in der Legende von Zeit (shot-ui)

- `CompareTable.tsx`: Ein goldener Wert und die goldene Lage bekommen `Check` (lucide, `size-3`, `aria-hidden`, `inline`,
  `mr-0.5`) vor dem Wert. Die sr-only-Texte bleiben.
- `words.ts` `tableNote`: „Gold mit ✓ heißt: ein klarer Unterschied, dieser Wert ist besser. Sonst ist kein
  Unterschied belegt.“
- Tests nachziehen: `words.test.ts`, `CompareParts.test.tsx`.
- `TimeTab.tsx`, Legende „Wert je Schuss“: vier Kreise `r 2.6` bei (4,4) `score-10`, (10,4) `score-9`, (4,10)
  `score-8`, (10,10) `score-7` statt eines roten Punkts.

### 5. Ziele: hohle Punkte, ✓ in der Pille (Spiegel)

- `GoalRow.tsx`, `GoalRowBody`:
  - nicht geschafft wird `size-2 rounded-full ring-[1.5px] ring-quiet ring-inset`;
  - Kommentar: geschafft voll, sonst hohl.
- `GoalCardTable.tsx` `Pill`: Ist das Ziel geschafft, steht `<Check aria-hidden className="size-3" strokeWidth={3} />`
  vor dem Text (`inline-flex gap-0.5`).
- `detail-text.ts`: „Gold heißt geschafft.“ → „Gold mit ✓ heißt geschafft.“
- Tests nachziehen:
  - `detail-text.test.ts`;
  - `StartGoals.test.tsx` (`ring-quiet` statt `bg-quiet`, fünf Treffer);
  - `goal-components.test.tsx`: neue Zusicherung, dass eine geschaffte Pille `lucide-check` enthält.

### 6. Einflüsse: „genau in der Mitte“ als Karo mit Legende (Spiegel)

- `InfluenceScatter.tsx`:
  - `side === "none"` wird `<rect x={-4} y={-4} width={8} height={8} transform="… rotate(45)" className="fill-quiet" />`
    an der Stelle des Punkts;
  - Kommentar anpassen.
- `InfluenceStrip.tsx` `InfluenceLegend`: optionales `middle?: string` mit Karo (`size-2.5 rotate-45 rounded-[2px] bg-quiet`).
- `FactorScreen.tsx`: `middle={ANALYSIS_TEXTS.legendMiddle}`, wenn ein Punkt `side === "none"` hat.
- `texts.ts`: `legendMiddle: "genau in der Mitte"`.
- Markup-Test in der Datei, die `InfluenceScatter` schon testet (sonst neu `InfluenceScatter.test.tsx`): Ein Punkt
  `none` wird ein `rect`.

### 7. Ringwerk am Bildschirm: Sieger, Turnierbaum, Protokoll, Mindestserien

- Neu `schedule-view/WinnerName.tsx`:
  - `({ name, winner })`, bei `winner` ein `Trophy` (`size-3.5 shrink-0 text-success`, `aria-hidden`);
  - der Name dann `font-semibold`, dazu `<span className="sr-only"> (Sieg)</span>`;
  - sonst `font-medium` wie heute.
- `ParticipantResult`:
  - neues Prop `winner?: boolean`, Name über `WinnerName`;
  - `ClassicLegTable` gibt `winner={homeOutcome === "WIN" && !isVoid}` bzw. away mit;
  - `BestOfMatchupTable` nutzt `WinnerName` mit `winner === "home"`/`"away"`;
  - die Tönung bleibt.
- `RunningScore`: Ist `winnerId` gesetzt, steht vor dem Namen des Siegers ein `Trophy` (`size-3.5`, `text-success`),
  der Name ist `font-semibold`.
- `BracketSlot`:
  - der Sieger in `text-foreground font-semibold` mit `Trophy` (`size-3 shrink-0`, Farbe `style.text`) vor dem Namen;
  - der Zähler behält `style.badge`;
  - `WINNER_STYLE.text` färbt nur noch das Symbol.
- `AuditLogList`:
  - `CATEGORY_ICON` = participant `Users`, result `ClipboardCheck`, playoff `Trophy`, destructive `Trash2`, admin `Shield`;
  - `CATEGORY_LABEL` = „Teilnehmer“, „Ergebnis“, „Playoffs“, „Löschen“, „Verwaltung“;
  - Badge: `title={CATEGORY_LABEL[category]}`, Symbol `size-3`, `<span className="sr-only">{label}: </span>` vor dem
    Ereignis.
- `SeasonStandingsTable`: Ist die Mindestzahl erreicht, steht `Check` (`size-3.5`, `aria-hidden`) vor der Zahl, dazu
  sr-only „erreicht“. Nicht erreicht bleibt wie heute.
- Tests:
  - `ParticipantResult.test.tsx`: Sieger mit `lucide-trophy` und „(Sieg)“, sonst ohne;
  - neu `AuditLogList.test.tsx`: je Kategorie ihr Symbol und ihr Wort;
  - `SeasonStandingsTable.test.tsx`: erreicht mit `lucide-check`;
  - neu `playoff-bracket/BracketSlot.test.tsx`: Sieger mit `lucide-trophy` und `font-semibold`, Verlierer ohne;
  - neu `best-of-entry/RunningScore.test.tsx`: Pokal nur, wenn `winnerId` gesetzt ist, und nur vor dem Sieger.

### 8. Ringwerk-PDFs: Pokal und ✓ als Zeichnung

- Neu `lib/pdf/marks.tsx`:
  - `TrophyMark({ color, size = 8 })` und `CheckMark({ color, size = 8 })`;
  - `Svg viewBox="0 0 24 24"`, `Path` mit den Pfaden von lucide, `stroke`, `strokeWidth 2.5`, `fill="none"`;
  - Kommentar: Helvetica hat kein ✓.
- `SchedulePdf.tsx` und `BestOfSchedulePdf.tsx` `PlayerCell`: Beim Sieger steht der Name in einer Zeile
  (`flexDirection: "row", alignItems: "center", gap: 3`) mit `TrophyMark color="#166534"` davor.
- `SeasonStandingsPdf.tsx`: In der Serienzelle steht bei `qualified` eine Zeile mit `CheckMark color="#16a34a"` und
  `seriesText`.
- Die PDF-Tests bleiben grün, der Text ändert sich nicht.

### 9. Skriptprüfung

- `pruefen.ts` Z. 3060: `circle:last-child` → `:scope > :last-child`. Der Punkt von B ist jetzt ein `rect`.
- Die Legende in `[data-side-legend] > span` muss weiter den Namen enthalten. Die Prüfung vergleicht sie per `txt`,
  jetzt mit führendem Buchstaben. Die Erwartung auf `includes(name)` stellen, wo sie auf Gleichheit prüft.
- `pruefen.ts`, neue Checks:
  - Auf „Vergleichen“ zeigt die Legende zwei `SideMark`, eins davon quadratisch;
  - auf dem Trefferbild mit vielen Schüssen stehen fünf `data-heat-step`.
- `pruefen-diary.ts`: Die Liste der Ziele zeigt hohle Punkte (`ring-quiet`), wenn nicht alle geschafft sind.

### 10. Doku

- `vault/conventions.md` §4, neuer Absatz **„Farbe nie allein“**:
  - Jeder Zustand, den eine Farbe zeigt, hat ein zweites Zeichen (Wort, Zeichen, Form, Strich, Lage).
  - Die Zeichen: voll und hohl, ✓, Pokal, Symbol je Art, Kreis A und Quadrat B.
  - Gestrichelt und hohl sind im Verlauf schon vergeben.
  - Das prüft kein Gate, sondern das Review. Den Test der Paare hält `tokens.test.ts`.
- §10: Heatmap mit fünf Stufen.
- `spiegel-ui-design.md` „Farben und Schrift“:
  - die gemessenen Werte (13,5 / 15,7 / 25);
  - A Kreis, B Quadrat mit Buchstabe;
  - Heatmap fünf Stufen, Legende in Worten.
- `color-semantics.md`:
  - Pokal für Sieger, Symbol je Art im Protokoll, ✓ für Mindestserien;
  - `rank-2` ist hell fast `muted-foreground` und wird deshalb nie allein für Text-Unterschiede benutzt.
- Danach `node .claude/vault-lint.mjs` (bzw. `/sync-graph`).

## Verification

- `pnpm check` grün im Worktree, nach jeder Task.
- Gegenprobe zu Task 1: `--heat-2` testweise auf das alte #7a2f8e. Der Test fällt, danach zurück (aus einer Kopie, nicht
  per `git checkout`).
- Spiegel im Browser auf einem eigenen Port (`next dev --port 3022`), hell und dunkel, 390 px und 1280 px:
  - Start und die Liste der Ziele (hohle Punkte);
  - die Seite eines Ziels (✓-Pillen);
  - Fortschritt mit Vergleich (Quadrate);
  - Vergleichen mit zwei Zeiträumen (Legende, Buchstaben an den Schwerpunkten, ✓ in der Tabelle);
  - Lage über Zeit unter und über 50 Schuss;
  - Zeit auf einer Scheibe;
  - Einflüsse.
  - Vorher die Datenlage prüfen. Was die Daten nicht hergeben, steht im Bericht als „nicht belegt“.
- `pnpm --filter spiegel pruefen` läuft durch.
- Ringwerk im Browser:
  - Paarungsplan klassisch und Best-of, Turnierbaum, Protokoll, Saisonwertung;
  - `pnpm --filter ringwerk pruefen`.
- PDFs von Ringwerk vorher (main) und nachher (Branch) aus derselben Dev-Datenbank: Paarungsplan klassisch, Best-of,
  Saisonwertung mit Mindestserien.
  - `pdftotext` beider Fassungen muss gleich sein.
  - `pdftoppm -r 100` zeigt nur die neuen Zeichen (Pixel-Diff mit pngjs).
- Merge, Push und Releases nur mit OK des Users. Ringwerk und Spiegel gehen getrennt raus (`APPS=ringwerk`,
  `APPS=spiegel`).
