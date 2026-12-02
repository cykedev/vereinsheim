# Spiegel: Ziele, Stufe 3 (die Seite eines Ziels je Art)

## Context

Stufe 2 hat die Ziele zu einem Modell gemacht: fünf Messarten, „geübt“ je Scheibe, offener Zeitraum. Die Seite eines
Ziels sagt aber nur, wie oft das Ziel erreicht ist („6 von 16“). Ob man nah dran ist, woran es hängt und ob das Üben
etwas bringt, sagt sie nicht. Der User: „jetzt sind die Auswertungen noch nicht so toll“, Usability und
Verständlichkeit „auch in der Auswertung“.

Freigegebenes Konzept (2. Dezember 2026, auf echten Dev-Zahlen): https://claude.ai/artifact/G6yM6pzhHcrpyAKj3Wb7PT.
Stufen 2 und 3 gehen zusammen nach `main` und in einen Release ([[spiegel-diary]] „Was folgt“). Dieser Branch baut auf
`feat/spiegel-ziele-ein-modell` auf. Der geparkte Branch `feat/spiegel-soll-schnitt-seite` (Übungen, vor Stufe 2) geht
hier auf: Seine Ideen („wann fällt das Ziel“, Serien gegen das Soll, „Kommst du näher?“) werden neu auf den Zielen
gebaut. Sein Code baut auf den entfernten Übungen und wird nicht übernommen.

## Approach

### Seite eines Ziels, gleiche Reihenfolge für alle Arten

1. **Stand** wie heute (oben groß der Anteil, beim Schnitt der Schnitt; Verlauf, Kacheln), neu darunter die Zeile
   **„Kommst du näher?“**.
2. **Woran es hängt** (neu): eine große Zahl je Art, darunter je Serie.
3. **Beim Üben**: geübt gegen sonst mit Urteil, und welche geübten Scheiben nicht zählen.
4. **Die letzten Scheiben** (neu): eine Zeile je gezählter Scheibe, neueste zuerst, fünf sichtbar, „Alle n Scheiben“.
5. Notiz, Ergebnis, Einträge, Dieses Ziel wie heute.

### Inhalt je Art

| Art | Woran es hängt: große Zahl | darunter | Zeile je Scheibe |
| --- | --- | --- | --- |
| Scheibe | Median von „ab Schuss k nicht mehr zu schaffen“ über verfehlte Scheiben mit Reihenfolge | Mittel jeder Serie gegen das Tempo (Ziel × Serienschüsse ÷ Schüsse) | „346 · 4 darunter · ab Schuss 37 nicht mehr zu schaffen“, darunter „bei Schuss 19 schon 8 hinter dem Tempo“ |
| Serie | Median, wie viel einer verfehlten Serie fehlt | je Serienposition „17 von 24 darunter“ | „2 von 4“ und die Serien als Chips |
| Jeder Schuss | längste Folge ab der Messlatte mit Tag (I10) | Schüsse unter der Messlatte je Scheibe, die letzten fünf | „37 von 40 · längste Folge 22“ |
| Streuung je Serie | Median σ aller gezählten Serien, Abstand zur Messlatte | je Serienposition Median σ | „3 von 4“ und σ der Serien als Chips |
| Schnitt | mit Ende in der Zukunft: was die übrigen Scheiben im Schnitt bringen müssen, Zahl der übrigen geschätzt aus dem eigenen Tempo | ohne Ende: „Jede Scheibe über 346 hebt den Schnitt.“ | „351 · hebt den Schnitt“, „hält“, „senkt“ |

Eine Serienposition nennt die Seite nur, wenn sie klar heraussticht: Mann-Whitney ihrer Werte gegen die Werte der
übrigen Positionen (bei „Serie“ `compareShares` auf die Fehlquote), p < 0,05 ÷ Zahl der Positionen (Bonferroni), je
Seite mindestens 5 Werte. Sonst „Keine Serie fällt klar heraus.“ Positionen gelten nur über Scheiben mit dem häufigsten
Serienmuster (`modalLength` aus `shot-core/stats`).

„Ab Schuss k nicht mehr zu schaffen“ (W5): der erste Schuss k, nach dem Summe + (Schüsse − k) × Höchstwert unter dem
Ziel liegt; Höchstwert 100 Zehntel (Ringe) bzw. 109 (Zehntel). „Hinter dem Tempo“: der tiefste Stand von Summe −
k × Ziel ÷ Schüsse, nur gezeigt, wenn er unter 0 liegt und vor dem letzten Schuss. Beides ganzzahlig in Zehnteln, erst
in der Anzeige gerundet (Ringe ganz, Zehntel auf eine Stelle).

### Urteile nur mit Test, immer über Scheiben

Die Einheit der Tests ist die Scheibe, auch bei Serien und Schüssen: Serien einer Scheibe hängen zusammen. Wert einer
Scheibe (`cardValue`): Scheibe und Schnitt das Ergebnis, Serie das Mittel ihrer gezählten Serien, Streuung der Median
ihrer σ (kleiner ist besser), Jeder Schuss ihr Anteil.

- **Kommst du näher?** ab 5 Abenden: Scheiben der letzten 3 Abende gegen alle davor, Mann-Whitney p < 0,05 und das
  Mittel in dieselbe Richtung (wie I2). Anzeige: bei Scheibe und Schnitt das Mittel beider Seiten („Die letzten 3 Abende
  im Schnitt 347, davor 346.“), sonst der Anteil an der Messlatte. Urteil „Du kommst näher.“, „Du entfernst dich.“,
  „Kein klarer Unterschied.“; unter 5 Abenden „Ab 5 Abenden steht hier, ob du näher kommst.“
- **Beim Üben** gegen sonst, ab je 5 Scheiben: Mann-Whitney über die Werte der Scheiben, gleiche Bedingung. Anzeige zwei
  Kacheln „beim Üben“ und „sonst“ mit „x von n“ und Prozent; hat keine Seite einen Treffer, steht das Mittel groß
  („335 im Schnitt · 3 Scheiben“). Urteile „Beim Üben klar besser.“, „Beim Üben klar schlechter.“, „Kein klarer
  Unterschied.“, „Noch kein Urteil.“ mit Grund („Ab 5 geübten Scheiben …“). Dazu, welche geübten Scheiben nicht zählen,
  nach Grund: „zählt nicht“ markiert, Einschießen, passt nicht zur Messung (Art, Schusszahl, kein Wert).

W7 im Statistik-Katalog wechselt damit vom z-Test über Schüsse und Serien auf Mann-Whitney über Scheiben (abhängige
Serien und Schüsse hätten das Urteil zu schnell „klar“ gemacht).

### Reihenfolge der Schüsse in der Projektion (Version 10)

„Ab Schuss“, das Tempo und die längste Folge brauchen die Werte in Reihenfolge. Die Projektion hält heute nur ihre
Häufigkeit (`shotValues`). ADR-031: Übersichten rechnen aus der Projektion. Deshalb bekommt `ProjectedShotValues` ein
Feld `sequence: { rings: number[] | null; decimal: number[] | null }`, die Werte der Wertungsschüsse wie am Ausdruck in
Abgabefolge (`inShotOrder`) in Zehnteln, je Wertung null, wenn ein Wertungsschuss dort keinen Wert hat (sonst stimmte
die Schussnummer nicht). Es liegt in der vorhandenen JSON-Spalte `shotValues`, **keine Migration**. `PROJECTION_VERSION`
wird 10, alle Projektionen werden wie bei 9 einmal neu gerechnet. Die Brücke ändert sich nicht.

### Hilfe

Zwei Erklärungen als Blatt (`DiaryHelp`, Texte in `ANALYSIS_HELP`): `goalReach` („ab Schuss … nicht mehr zu schaffen“
und „hinter dem Tempo“) am Kasten „Woran es hängt“ der Art Scheibe, `goalJudgement` (wie „klar“ entsteht, warum erst ab
5) an „Kommst du näher?“ und „Beim Üben“.

## Files

- `packages/shot-core/src/analysis/projection.ts` (+ `projection.test.ts`): `sequence`, Version 10.
- `apps/spiegel/src/lib/results-read.ts`: `GoalCard.sequence`.
- `apps/spiegel/src/diary/goals/reading.ts` (neu, + Test): Lesart je Scheibe.
- `apps/spiegel/src/diary/goals/detail.ts` (neu, + Test): „Woran es hängt“.
- `apps/spiegel/src/diary/goals/judgement.ts` (neu, + Test): `cardValue`, „Kommst du näher?“, „Beim Üben“.
- `apps/spiegel/src/diary/goals/queries.ts`, `practice-db.test.ts`: `GoalView` um `detail`, `closer`, `practice`,
  `recentCards`.
- `apps/spiegel/src/diary/goals/texts.ts`, `detail-text.ts` (neu, + Test): alle Sätze.
- `apps/spiegel/src/diary/components/GoalScreen.tsx`, `GoalDetail.tsx`, `GoalPractice.tsx`, `GoalCards.tsx` (neu),
  `goal-components.test.tsx`.
- `apps/spiegel/src/diary/analysis/texts.ts`: `goalReach`, `goalJudgement`.
- `apps/spiegel/tools/pruefen-diary.ts`.
- Vault: `vault/spiegel/spiegel-diary.md`, `spiegel-statistics.md` (W5, W7, I10, neu W8), `spiegel-db-schema.md`
  (Projektion 10), `spiegel-roadmap.md` (SP-2.8); `apps/spiegel/CLAUDE.md` (Abschnitt Tagebuch).

## Required Docs

- `vault/conventions.md` §2 (Hilfe, „–“ mit Grund, Leerzustände), §9 (Runden an der Hälfte, Teile einer Summe, Mocks
  filtern nach der Bedingung, Charakterisierung), §10 (So schreiben wir).
- `packages/shot-core/CLAUDE.md` (Projektion, ehrlich statt scheingenau), `apps/spiegel/CLAUDE.md` (Tagebuch, Grenze
  `src/parts/boundary.ts`).
- `vault/spiegel/spiegel-diary.md`, `vault/spiegel/spiegel-statistics.md` (W5, W7, I2, I10), [[adr-031]], [[adr-033]].

## Tasks

1. **Projektion 10.** In `projection.ts` `ProjectedShotValues.sequence` ergänzen; `projectedShotValues` baut sie aus
   `inShotOrder(asOnPrintout(card.shots))` gefiltert auf Wertungsschüsse (`kind === "match"`), je Wertung
   `valueTenths(shot, scoring)`, null sobald ein Schuss den Wert nicht hat. Kommentar der Version um „10: die Werte der
   Schüsse in Abgabefolge (`shotValues.sequence`)“ ergänzen, `PROJECTION_VERSION = 10`. Tests: Folge nach `seq` auch bei
   vertauschter Eingabe, Probe ausgelassen, ein Schuss ohne Zehntel macht `decimal` null und lässt `rings` stehen,
   Version 10. `projectedShotsAtLeast` bleibt unverändert.
2. **GoalCard.** In `resultGoalCards` `sequence: shotValues?.sequence ?? null` (Typ `ProjectedShotValues["sequence"] |
   null`, ältere Projektionen ohne Feld → null). Kommentar wie bei `shotValues`.
3. **Lesart je Scheibe** (`reading.ts`, rein): `cardReading(rule, card, points)` liefert je Art
   - `card`: `{ total, margin, fallAt: number | null, behind: { at, tenths } | null, order: boolean }`,
   - `series`/`spread`: `{ values: { series, value, hit }[], hits, counted }`,
   - `shot`: `{ count, n, longest: number | null }`,
   - `average`: `{ total, effect: "up" | "hold" | "down" | null }` gegen den Schnitt der Scheiben davor (gerundet in der
     Wertung; erste Scheibe null).
   Dazu `longestRun(sequence, tenths)` und `fallAt(sequence, goalTenths, max)`. Tests von Hand: 9, 8, 10, 9 gegen 36 auf
   4 (fällt nicht, Tempo bei Schuss 2 ein Ring dahinter), gegen 38 (fällt bei Schuss 2), tiefster Stand am letzten
   Schuss wird nicht gezeigt, ohne Reihenfolge `order: false`; Gegenprobe per Mutation (Höchstwert 100 statt 109 bei
   Zehnteln muss einen Test fallen lassen).
4. **Woran es hängt** (`detail.ts`, rein): `goalDetail(rule, stand, cards, todayDay)` liefert eine Union nach Art
   (Inhalt wie in der Tabelle oben) mit `standout: number | null` für die Serienposition und den Zahlen der Grundlage
   (`basis`: wie viele Scheiben in die große Zahl eingingen). Schnitt: Tempo = gezählte Scheiben ÷ Wochen seit `from`
   (mindestens eine Woche), übrige = gerundet Tempo × Wochen bis `to`; unter einer übrigen Scheibe oder ohne `to` nur
   die Zeile „hebt den Schnitt“. Tests mit Fixtures, in denen die falsche Quelle ein anderes Ergebnis gäbe (§9
   Charakterisierung): eine Position klar schlechter → genannt, knapp schlechter → nicht genannt; Mutation: Bonferroni
   entfernt muss einen Test fallen lassen.
5. **Urteile** (`judgement.ts`, rein): `cardValue(rule, points)`, `closer(rule, stand)` und
   `practiceComparison(rule, stand, practicedIds, practicedCards)` mit `MIN_CARDS = 5`, `MIN_EVENINGS = 5`,
   `LAST_EVENINGS = 3`, `ALPHA = 0.05`; Urteil nur bei p < ALPHA **und** gleicher Richtung im Mittel; bei Streuung ist
   kleiner besser. `notCounting: { excluded, warmup, other }` aus den geübten Scheiben im Zeitraum, die keinen Punkt
   haben. Tests: unter 5 Scheiben kein Urteil, klar besser, Richtung widerspricht dem Mittel → kein Urteil, Streuung
   umgekehrt; Mutation: Richtungsprüfung entfernt muss fallen.
6. **Seite lesen.** `goalView` ergänzt `detail`, `closer`, `practice` (statt `practiced`) und `recentCards` (alle
   gezählten Scheiben neueste zuerst mit `reading` und `practiced: boolean`). `practicedStand` entfällt, `GoalView`-Typ
   und `practice-db.test.ts` nachziehen (Erwartungen auf `practice.practiced.cards` usw.). Keine neue Abfrage:
   `familyCards` und `practicedIds` reichen.
7. **Texte** (`texts.ts`, `detail-text.ts`): `GOAL_DETAIL_TEXTS` (Kastentitel „Woran es hängt“, „Die letzten
   Scheiben“, „Alle n Scheiben“, die Sätze der Tabelle), `PRACTICE_TEXTS` erweitert (Kacheln, Urteile, Gründe),
   `CLOSER_TEXTS`. Reine Funktionen `detailLines(rule, detail)`, `readingLine(rule, reading)`, `closerLine(rule,
   closer)`, `practiceLines(rule, practice)`. Tests halten den Wortlaut der Beispiele aus dem Konzept und prüfen: keine
   Semikolons, „…“ nie als drei Punkte (über `@vereinsheim/lib/wording`).
8. **Komponenten.** `GoalDetail.tsx` (Kasten mit großer Zahl, Zeilen je Serie als Balken: gegen das Tempo um eine
   Mittellinie, Anteile und σ von links mit Linie bei der Messlatte; Farben `success`/`quiet`), `GoalPractice.tsx`
   (ersetzt den Kasten in `GoalScreen`), `GoalCards.tsx` (Zeilen, Chips der Serien, Ausklappen wie bei den Einträgen),
   „Kommst du näher?“ in `GoalStand`. `data-goal-detail`, `data-goal-closer`, `data-goal-practice`, `data-goal-cards`,
   `data-goal-card`. Markup-Tests je Art (`renderToStaticMarkup`): Reihenfolge der Kästen, „–“ mit Grund ohne
   Reihenfolge, Chips einzeilig ohne feste Breite (§9 Feld fester Breite).
9. **Hilfe.** `ANALYSIS_HELP.goalReach` und `goalJudgement`, `DiaryHelp` an den Stellen aus „Hilfe“.
10. **Skriptprüfung.** In `tools/pruefen-diary.ts` `goals()`: Reihenfolge `data-goal-stand`, `data-goal-detail`,
    `data-goal-practice`, `data-goal-cards`; auf dem Ziel „Scheibe“ der Demo-Daten eine große Zahl in
    `data-goal-detail`, fünf `data-goal-card` und nach „Alle … Scheiben“ mehr; `practiceOnCards` erwartet in
    `data-goal-practice` „Noch kein Urteil.“; `noSideScroll` der Seite bei 390 und 360 px.
11. **Vault und Doku.** `spiegel-diary`: Abschnitt „Die Seite eines Ziels“ (Reihenfolge, Inhalt je Art, Urteile),
    Stufe 3 aus „Was folgt“ streichen; `spiegel-statistics`: W5 (gezeigt), W7 (Mann-Whitney über Scheiben, je 5), I10
    (in den Zielen „Jeder Schuss“), neu W8 „Kommst du näher?“; `spiegel-db-schema`: Projektion 10;
    `spiegel-roadmap` SP-2.8; `apps/spiegel/CLAUDE.md` Tagebuch. Plan im letzten Commit löschen.

## Test steps

- `pnpm --filter @vereinsheim/shot-core test`, `pnpm --filter spiegel test` je Task; Mutationen aus Tasks 3 bis 5 mit
  Sicherung per `cp` (nicht `git checkout`).
- `pnpm --filter spiegel projection-check compare` gegen p9 auf der Dev-Kopie: alle Werte gleich, neu nur `sequence`.
  Bericht nach `../../reports/`.
- Demo-Kette in einem Befehl (vorher `lsof -i :3012`): `seed:own --demo; pruefen --start --nur tagebuch; seed:own
  --email christian@eiden.ch`; danach 170 Scheiben im Dev-Konto.
- Sichtprüfung im Browser-Pane mit dem Konto des Users (er meldet sich selbst an), 1280, 390 und 360 px: „350
  schiessen“, „mindestens 88 Ringe“, „keine 7 oder schlechter“, „max 11mm“; Zahlen gegen das Konzept halten.

## Verification

`pnpm check` (alle Tasks), `node .claude/vault-lint.mjs`, Skriptprüfung Tagebuch grün, `projection-check compare`
ohne Abweichung, Sichtprüfung belegt. Danach `/validate` und `/review`. Release-Hinweis: Projektion 10 rechnet nach dem
Deploy alle Scheiben neu, keine neue Brücke nötig. Der Rollback-Hinweis aus Stufe 2 (Variante B) gilt weiter.
