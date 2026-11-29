# Spiegel: Rekorde, Wertung, Trend-Kachel, Vergleichen (Teile B, C, D)

Teile B, C und D des Konzepts „Woran arbeiten“ (29. November 2026, vom User freigegeben mit den Empfehlungen). Teil A
steht in [`2026-11-29-spiegel-dein-muster.md`](2026-11-29-spiegel-dein-muster.md). Die vier Abschnitte hier berühren
verschiedene Dateien; gemeinsam sind nur `apps/spiegel/tools/pruefen.ts` und die Notizen. `PROJECTION_VERSION` bleibt.

## Context

- **B:** Die Rekorde stehen in der Reihenfolge des Katalogs, Scheiben zu 20 Schuss vor Scheiben zu 40. Der User:
  „ihnen fehlt eine sinnvolle Reihenfolge und Bedeutung“, Rekorde mit weniger Schüssen als üblich sind weniger wichtig.
- **C:** Der Kreis mit der „1“ (`ScoringToggle`) auf Start und an der Scheibe ist für Neue nicht zu verstehen. Liste
  und Fortschritt nutzen schon einen Chip in Worten (`ScoringChip`). Das macht die Entscheidung vom 13. Oktober 2026
  (weiche Kreise für die Wertung) bewusst wieder auf; der Pokal (`KindToggle`) bleibt ein Kreis.
- **D1:** Die Kachel „Trend“ zeigt „−0,16 Ringe · je Schuss alle 10 Schuss“. Das versteht man nicht auf einen Blick.
- **D2:** Auf „Vergleichen“ stehen bei zwei Zeiträumen alle Zahlen doppelt, in der Tabelle und in den Kacheln.

## Entscheidungen

**B Rekorde**
- Vier Gruppen in `packages/shot-ui/src/period/records.ts` (`RECORD_GROUPS`, Wortlaut gehört in den Baustein):
  - Ergebnis, „Wie hoch du kommst.“: R1, R2, R8
  - Präzision, „Wie eng die Gruppe wird.“: R4, R4s, R3
  - Zehner, „Wie oft du die Mitte triffst.“: R6z, R6i, R6zs, R6is, R5, R7
  - Konstanz, „Wie gleichmäßig du schießt, nicht wie hoch.“: R7n, R10, R11
- **Übliche Schusszahl** rechnet der Fachkern: `usualShots(entries, sinceMs)` in
  `packages/shot-core/src/analysis/records.ts` über `RecordCandidates.n` der Scheiben, die für Rekorde zählen, in den
  365 Tagen vor heute; ohne Scheibe im Fenster über alle. Bei Gleichstand die größere. Für R2, R6zs und R6is
  entsprechend die übliche Serienlänge (`bestSeries.length`). Der Filter „Art“ gilt dafür nicht.
- Oben stehen die Rekorde der üblichen Schusszahl und die ohne Schusszahl (R3, R4s, R7, R7n, R8). Im Kopf der Karte
  steht „Scheiben zu 40 Schuss“, die Zeilen heißen kurz („Beste Scheibe: 394 Ringe“). Alle anderen liegen zugeklappt
  unter „Andere Schusszahlen (20 Schuss: 6 Rekorde)“ mit ihrer vollen Bezeichnung; offen, wenn darin ein neuer liegt.
- „neu“ trägt ein Rekord aus dem gewählten Zeitraum: ein Punkt im Token `gold` und das Wort in `foreground-2` (Gold
  ist ein Zeichen, kein Text). Die eigene Liste „aus dem Zeitraum“ (`data-records-new`) entfällt.
- Start zeigt neue Rekorde der üblichen Schusszahl und die ohne. Liegen neue nur bei anderer Schusszahl, steht nur der
  Link „N neue Rekorde im Fortschritt ›“.

**C Wertung**
- `ScoringChip` bekommt `official` und `title`, sein Name sagt Zustand, Wirkung und „amtlich“ wie bisher der Kreis
  („Wertung: ganze Ringe, auf Zehntel umstellen“). Sichtbar: „⇄ Ganze Ringe“, „⇄ Zehntel“.
- `CardResult` und `SummaryResult`: eigener Platz `scoring` rechts in der Zeile der Schusszahl. Der Pokal bleibt rechts
  in der Zeile der großen Zahl. Der Chip wechselt beim Umstellen nie die Zeile.
- `EveningBlock`: Container-Abfrage am Block. Schmal steht der Chip immer in einer eigenen Zeile links unter der Zahl,
  breit rechts daneben.
- `ScoringToggle` wird gelöscht. Die geteilte Seite hat weiter keinen Umschalter.

**D1 Trend**
- Kachel: Wert „kein Trend“, „fallend“ oder „steigend“, ohne Einheit. Angabe: „je Zehnerserie −1,6 Ringe · kann Zufall
  sein“ bzw. „· klar“. Die Zahl je Zehnerserie lässt sich an den Serien nachprüfen.
- Satz: „Kein klarer Trend über die Scheibe (je Zehnerserie −1,6 Ringe).“ und „Über die Scheibe klar fallend: Eine
  Zehnerserie verliert im Schnitt 1,6 Ringe.“ (steigend: „gewinnt“). Der Satz zur Ermüdung bleibt.
- Der Reiter „Zeit und Verlauf“ (`TimeTab`) behält seine Angaben, er ist die Werkzeug-Ebene.

**D2 Vergleichen**
- Bei Vergleichen über Gruppen (zwei Zeiträume, Wettkampf und Training) klappt jede Zeile der Tabelle auf Tipp auf:
  „über 7 von 13 Scheiben · Abstand +0,19 · zu wenige Scheiben“, dazu das „?“ der Kennzahl. Bei zwei Scheiben nicht.
- Markup: je Zeile ein `button` mit `aria-expanded` und `aria-controls`, darunter das Feld mit `id`; kein `details`.
- Die Kacheln (`PeriodTiles`) entfallen auf dieser Seite. Die Sprungleiste heißt „Bild · Zahlen · Verlauf“, der
  Abschnitt der Tabelle `numbers`, `comparison` entfällt.
- Das ändert das freigegebene Konzept in `vault/spiegel/spiegel-vergleichen.md` (Kacheln mit dem Wert von B).

**Wortlaut:** Die neuen Texte stehen in diesem Plan. Mit der Freigabe des Plans gelten sie; den Nachtrag ins Textbuch
Spiegel macht der User oder nennt den Ort.

## Tasks

**B**
1. `shot-core/src/analysis/records.ts`: `usualShots`, Eintrag in `catalog.ts`. Test: Handwerte, Fenster von 365 Tagen,
   Gleichstand, Rückfall ohne Scheibe im Fenster.
2. `shot-ui/src/period/item.ts` `itemUsual`, `shot-core/src/analysis/projection.ts` `projectedUsual` (Filter wie
   `recordsInView`). Tests dort.
3. `period/records.ts`: `RECORD_GROUPS`, `RecordRow` mit `group`, `shots`, `short`. Test: jeder Schlüssel in genau
   einer Gruppe; `words.test.tsx:152` anpassen.
4. `period/model.ts`: `PeriodModel.usual`. `model.test.ts`; `season.test.ts` neu festhalten (alte Zeilen gegen neue
   halten: nur das neue Feld).
5. `period/PeriodInsights.tsx` `RecordsCard`: vier `section[data-record-group]`, `li[data-record-new]`,
   `details[data-other-records]`. Markup-Test in `PeriodTiles.test.tsx`: jeder Rekord einmal, außerhalb ohne `button`,
   Reihenfolge der Gruppen.
6. `start/model.ts`, `start/EveningBlock.tsx` (Link auch ohne Liste). `start/model.test.ts`, `EveningBlock.test.tsx`.
7. `pruefen.ts` Z. 1981 und 1993 auf `[data-record][data-record-new]`; `shot-help` Thema „rekorde“, dann
   `pnpm --filter @vereinsheim/shot-help docs`.

**C**
1. `controls/ScoringChip.tsx`: `official`, `title`, Name. `controls.test.tsx`: die Fälle des Kreises übertragen.
2. `readout/CardResult.tsx`, `CardSummary.tsx`: Platz `scoring` (`data-result-scoring`). `CardResult.test.tsx`.
3. `start/EveningBlock.tsx` mit Container-Abfrage. `EveningBlock.test.tsx`.
4. `apps/spiegel/src/components/card/CardScreen.tsx`, `start/StartScreen.tsx` umstellen (`label` bleibt „Wertung“).
   `CardScreen.test.tsx`: die geteilte Seite ohne Chip.
5. `ScoringToggle.tsx`, sein Export in `packages/shot-ui/package.json` und seine Tests löschen.
6. `pruefen.ts`: Der Chip steht nach dem Tipp an derselben Stelle (Start und Scheibe, 390 und 1440 px).

**D1**
1. `analysis/overview.ts` Kachel „Trend“. `overview.test.ts`.
2. `analysis/observations.ts` Trend-Sätze. `observations.test.ts`, `overview.test.ts` (Wortlaut).
3. `shot-help/src/topics.ts` `verlauf-und-trend` (`what`, `read`), Tests, `docs`.

**D2**
1. `compare/model.ts`: `CompareRow.basis` je Seite über `periodBasis`. Modell-Test.
2. `compare/words.ts`: `rowDetail` (`basisLine`, „Abstand“, `verdictText`). Wortlaut-Test.
3. `compare/CompareTable.tsx`: aufklappbare Zeilen, `defaultOpen` für den Markup-Test. `CompareParts.test.tsx`.
4. `layout/sections.ts` `COMPARE_SECTIONS`; `SectionNav.test.tsx`.
5. `apps/spiegel/src/components/compare/CompareScreen.tsx`: Kacheln weg, `last` an `history`.
6. `pruefen.ts` Z. 2616–2645 und 2756–2779: Sprungleiste, Tipp klappt auf, Enter und Leertaste auch.

**Doku (je Abschnitt im selben Commit wie seine letzte Task):** `packages/shot-ui/CLAUDE.md`,
`apps/spiegel/CLAUDE.md`, `vault/spiegel/spiegel-langzeit.md`, `spiegel-navigation.md`, `spiegel-ui-design.md`,
`spiegel-vergleichen.md`; danach `/sync-graph`. Die Bilder der README neu (`pnpm --filter spiegel readme-bilder`).

Jede Task ein Commit, vor jedem `pnpm check`.

## Required Docs

- `packages/shot-ui/CLAUDE.md` (Einstellungen neben einer Zahl, Alltagsworte, „Zahl und Bezug zusammen“)
- `vault/conventions.md` §2, §9 (Höhe beim Wählen, Charakterisierung), §10
- `vault/spiegel/spiegel-langzeit.md` (Rekorde), `vault/spiegel/spiegel-vergleichen.md`
- `apps/spiegel/CLAUDE.md` (Skriptprüfung, seed:own)

## Verification

- `pnpm check` grün; `pnpm --filter spiegel pruefen --start` ohne FAIL.
- Im Browser bei 390 und 1280 px, hell und dunkel: Rekorde mit allen vier Gruppen, „Andere Schusszahlen“ auf und zu,
  ein Zeitraum ohne neuen Rekord; der Chip auf Start und an der Scheibe in beiden Wertungen; die Trend-Kachel an einer
  Scheibe mit klarem und ohne klaren Trend; Vergleichen in allen drei Arten.
- **Auf einer Kopie der Produktionsdaten** (Wunsch des Users vom 29. November 2026, nach
  `./scripts/vereinsheim dev-restore spiegel` durch den User, er meldet sich selbst an): Stimmt die übliche Schusszahl
  je Disziplin an seinem Konto? Stehen die Rekorde, die er für wichtig hält, oben? Lesen sich die Gruppen sinnvoll?
- Was die Daten nicht hergeben, steht im Bericht als „nicht belegt“.

## Risiken

- B ändert Schnappschüsse (`season.test.ts`) und Wortlaut-Tests; vor `vitest -u` alt gegen neu halten.
- C ändert die Höhe des Kopfes von `EveningBlock` am Telefon um eine Zeile; die Skriptprüfung misst dort Lagen.
- D2 nimmt das „?“ je Kennzahl aus den Kacheln; es steht dann im aufgeklappten Feld.
