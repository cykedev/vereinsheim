# Spiegel: Kasten „Deine Ziele“ auf Start

## Context

Start zeigt heute nur unter dem letzten Abend eine Zeile zum Ziel, und nur für die Disziplin dieses Abends
(`startLines` → `startGoals`, „Ziel ab 350 · 6 von 20 Scheiben ›“). Ziele anderer Disziplinen, Ziele ohne Messung und
abgelaufene Ziele, die auf „Hat es geklappt?“ warten, sieht man auf Start nie. Der User möchte Einstiege in die offenen
Ziele mit ihrem Stand. Mit dem User am 2. Dezember 2026 nach Skizze entschieden:

- ein Kasten „Deine Ziele“ unter den Abenden, vor „Dein Muster“;
- oben „Hat es geklappt?“ für ein abgelaufenes, unbeantwortetes Ziel;
- danach höchstens drei laufende Ziele, jedes in seinen eigenen Worten, mit „zuletzt n von 10“ und zehn Punkten für die
  letzten zehn gezählten Scheiben oder Serien, keine Prozentzahl;
- Ziele ohne Messung mit der Zahl ihrer Einträge;
- „Alle Ziele“ führt in die Liste der Ziele;
- ohne Tagebuch kein Kasten;
- die Zeile zum Ziel je Block entfällt (ein Ziel steht nur an einer Stelle).

## Approach

**Grenze ([[adr-033]]):** Start gehört zum Ergebnisteil und importiert das Tagebuch nie. Wie im Profil (`profileParts`)
liefert eine Nahtstelle `src/parts/start.tsx` einen fertigen Knoten: `startParts(db, userId, timeZone)` →
`{ goals: ReactNode | null }`. Die Seite (`src/app/(app)/page.tsx`, Server) reicht ihn als Prop `goals` an
`StartScreen` (Client) durch, der ihn in einen neuen Platz `goals` von `StartPage` (`packages/shot-ui`) setzt. Ein
Server-Knoten als Prop einer Client-Komponente ist erlaubt. Die Komponente `StartGoals` hat keine Hooks und nur
`next/link`, sie rendert also auf dem Server.

**Daten:** `startGoalBox(db, userId, timeZone, nowMs)` in `src/diary/goals/queries.ts` nimmt `goalList` (misst schon
jedes Ziel) und wählt:

- `ask`: das zuletzt geendete Ziel aus `past` mit `outcome === null`, dessen Ende höchstens 30 Tage zurückliegt
  (`ASK_DAYS = 30`). Sonst null. Ältere, auch aus Treffsicher übernommene, fragen nicht ewig. Es steht immer nur eine
  Frage da.
- `running`: die ersten drei aus `running` (dort schon sortiert: mit Ende zuerst, offene danach).
- `more`: wie viele laufende darüber hinaus.

Ohne `ask` und ohne laufende liefert die Funktion null, dann fehlt der Kasten. Kommende Ziele stehen nicht auf Start.

**Texte** rein in `src/diary/goals/start-text.ts`, je Ziel eine `StartGoalRow`:

```ts
export interface StartGoalRow {
  id: string
  title: string // Titel des Ziels, wie der Schütze ihn schrieb
  meta: string // „LG · noch 3 Monate“, „LP · offen“
  stand: string // „12 von 40 Scheiben ab 355“ (standLine), Schnitt siehe unten
  recent: string | null // „zuletzt 5 von 10“ nur bei mehr als RECENT gezählten, sonst null
  dots: boolean[] | null // die letzten bis zu zehn Punkte, älteste links; null bei Schnitt, Schuss, ohne Messung
}
export function startGoalRow(goal: GoalSummary): StartGoalRow
export function askText(goal: GoalSummary, timeZone: string): string // „„Saison über 350“ ist am 30.11. zu Ende gegangen.“
```

- `meta`: Familie (`goal.family?.name ?? GOAL_TEXTS.noFamily`), dann bei offenem Ziel `GOAL_TEXTS.open`, sonst
  `GOAL_TEXTS.monthsLeft(goal.phase.months)` (wie `goalPhaseText`, ohne „läuft“: Auf Start laufen alle).
- `stand`: `goalListStand(goal)` (gemessen `standLine`, ohne Messung `GOAL_TEXTS.processEntries` bzw.
  `GOAL_TEXTS.unmeasured`). Beim Schnitt mit Wert dazu der Abstand: `averageGap(rule, mean)` → „es fehlen 3,8 bis 350“
  bzw. „1,2 über 350“ (auf die Stellen der Wertung, `meanText`, `ruleThresholdText`); genau auf der Messlatte
  „genau 350“.
- `recent` und `dots` nur bei `card`, `series`, `spread` und mehr als `RECENT` (10) gezählten Punkten:
  `zuletzt ${stand.recent.hits} von ${stand.recent.counted}`, `dots = stand.points.slice(-RECENT).map((p) => p.hit === true)`.
  Bei bis zu zehn gezählten sagt `stand` schon dasselbe, also keine Zeile und keine Punkte. Bei `shot`:
  `zuletzt ${recent.hits} von ${recent.counted} Schüssen` (die letzten zehn Scheiben), ohne Punkte (ein Punkt je Schuss
  wäre zu viel).
- `askText` mit `dateText(goal.to, timeZone)` wie in `labels.ts`.

**Oberfläche** `src/diary/components/StartGoals.tsx` (Design 2, Tokens, keine Palette):

- Karte `rounded-2xl border border-border bg-card p-4 grid gap-3`, `data-start-goals`, `aria-labelledby`;
- Kopf: `h2` „Deine Ziele“ (`text-[15px] font-semibold`) links, rechts Link „Alle Ziele“ (`/diary/goals`,
  `text-[13px] font-semibold text-primary`). Bei `more > 0` heißt er „Alle Ziele (n mehr)“;
- Frage (wenn `ask`): ganze Fläche ist der Link auf `/diary/goals/<id>#goal-outcome`, `data-start-goal-ask`,
  `rounded-xl bg-gold-wash ring-1 ring-gold-line ring-inset p-3`, Titel „Hat es geklappt?“ (`text-warning
  font-semibold`), darunter `askText` (`text-[13px] text-foreground-2`);
- je laufendes Ziel ein Link auf `/diary/goals/<id>` (`data-start-goal=<id>`), Trenner `border-t border-border pt-3`
  ab der zweiten Zeile: Zeile 1 Titel (`text-sm font-semibold`) und rechts `meta` (`text-[12px] text-muted-foreground`),
  Zeile 2 `stand` (`text-[13px] tabular-nums`) und `· recent` in `text-muted-foreground`, Zeile 3 die Punkte
  (`aria-hidden`, `size-2 rounded-full`, erreicht `bg-primary`, sonst `bg-quiet`, `gap-1`);
- alle Texte in `GOAL_TEXTS` (`startTitle: "Deine Ziele"`, `startAll`, `startAllMore(n)`, `startAsk: "Hat es geklappt?"`).

Auf der Seite eines Ziels bekommt der Kasten um `OutcomeChoice` die Kennung `id="goal-outcome"` und `scroll-mt-20`,
damit der Link dorthin springt.

**Aufräumen:** `startLines` gibt nur noch die Zeile des Eintrags; `startGoals`, `startState`, `startTitle` und ihre
Tests entfallen (sonst niemand ruft sie, geprüft mit codegraph: nur `lines.ts`).

Keine Migration, keine neue Brücke.

## Files

- `packages/shot-ui/src/layout/StartPage.tsx` (+ `StartPage.test.tsx`): Platz `goals` nach `evenings`, vor `pattern`.
- `apps/spiegel/src/diary/goals/start-text.ts` (neu) + `start-text.test.ts` (neu).
- `apps/spiegel/src/diary/goals/queries.ts`: `startGoalBox`, `startGoals` entfernen.
- `apps/spiegel/src/diary/goals/stand-text.ts` (+ Test): `startState`, `startTitle` entfernen, `averageGap` dazu.
- `apps/spiegel/src/diary/goals/texts.ts`: neue Texte.
- `apps/spiegel/src/diary/components/StartGoals.tsx` (neu), Markup-Test in `components.test.tsx`.
- `apps/spiegel/src/diary/components/GoalScreen.tsx`: `id="goal-outcome"`.
- `apps/spiegel/src/parts/start.tsx` (neu) + `start.test.ts` (neu, gegen die Dev-Datenbank wie `lines.test.ts`).
- `apps/spiegel/src/parts/lines.ts` (+ `lines.test.ts`): Zielzeile raus.
- `apps/spiegel/src/app/(app)/page.tsx`, `apps/spiegel/src/components/start/StartScreen.tsx`: `goals` durchreichen.
- `apps/spiegel/tools/pruefen-diary.ts`: Prüfung auf Start umstellen.
- `vault/spiegel/spiegel-diary.md` (Abschnitt Ziele, Punkt „Start“), `apps/spiegel/CLAUDE.md` (Satz zu Zielen im
  Tagebuch nennt `@/parts/start`).

## Required Docs

- `apps/spiegel/CLAUDE.md` (Tagebuch, Grenze, Skriptprüfung)
- `vault/conventions.md` §2, §3, §4 (Tokens), §7 (ganze Karte ist Link), §10
- `vault/spiegel/spiegel-diary.md` „Ziele“ und „Die Seite eines Ziels“
- `packages/shot-ui/CLAUDE.md`

## Tasks

1. **Texte, test-first.** `start-text.test.ts`:
   - Scheibe mit 40 gezählten, die letzten zehn 5 Treffer → `stand` „12 von 40 Scheiben ab 355“, `recent` „zuletzt 5 von 10“, `dots` mit zehn Werten in zeitlicher Folge;
   - Serie mit 8 gezählten → `recent` null, `dots` null;
   - Streuung mit 12 → Punkte nach `hit` (kleiner ist besser, `hit` kommt aus `measureGoal`);
   - Schuss → „zuletzt 312 von 400 Schüssen“, `dots` null;
   - Schnitt 346,2 bei 350 → `stand` „Schnitt 346,2 über 12 Scheiben“ plus „es fehlen 3,8 bis 350“, darüber „1,2 über 350“, Zehntel;
   - Prozessziel → „4 Einträge“;
   - `meta` offen und mit Monaten;
   - `askText`.

   Dann `start-text.ts`, `averageGap` in `stand-text.ts`, Texte in `texts.ts`. Mutationsprobe: `slice(-RECENT)` durch `slice(0, RECENT)` ersetzen, der Test der Folge muss fallen.
2. **Auswahl, test-first.** `startGoalBox` in `queries.ts`. Test in `src/parts/start.test.ts` (Dev-Datenbank, eigene Anlage wie `lines.test.ts`):
   - Tagebuch aus → `goals` null;
   - an, ohne Ziele → null;
   - vier laufende → drei in der Folge von `goalList`, `more` 1;
   - ein vor 10 Tagen geendetes unbeantwortetes → Frage;
   - eines vor 40 Tagen → keine;
   - ein beantwortetes → keine;
   - zwei unbeantwortete → das zuletzt geendete.

   Ziele über `createGoal` mit `from`/`to` relativ zu `nowMs`.
3. **Platz in `StartPage`** (`goals?: ReactNode` in der linken Spalte zwischen `evenings` und `pattern`), Markup-Test der Reihenfolge.
4. **`StartGoals`** und Markup-Test:
   - Frage oben mit Link auf `#goal-outcome`;
   - drei Zeilen als Links;
   - Punkte mit `bg-primary` und `bg-quiet` in der Zahl der `dots`;
   - „Alle Ziele (1 mehr)“;
   - keine Punkte ohne `dots`.

   `id="goal-outcome"` in `GoalScreen`.
5. **Nahtstelle und Seite:**
   - `src/parts/start.tsx` (`startParts`);
   - `page.tsx` ruft sie parallel zu den übrigen Abfragen;
   - `StartScreen` nimmt `goals` und gibt sie an `StartPage`, auch wenn `model.blocks` leer ist (dann nach `OpenBox`, vor `NoCards`);
   - `boundary.test.ts` bleibt grün.
6. **Zielzeile je Block entfernen:** `startLines` ohne Ziele, `startGoals`, `startState`, `startTitle` und ihre Tests löschen, `lines.test.ts` anpassen.
7. **Skriptprüfung** in `pruefen-diary.ts` statt „Ziele: auf Start die Zeile zum Ziel“:
   - auf Start steht `[data-start-goals]`, darin ein Link auf `goalPath` mit „Serien“ im Text;
   - unter den Abenden steht keine Zeile mit „Ziel ab“;
   - `noSideScroll` für `/` bei 390 und 360 px.
8. **Doku:** `spiegel-diary.md` Punkt „Start“ neu (Kasten, Auswahl, 30 Tage, keine Prozentzahl und warum), `apps/spiegel/CLAUDE.md`, `node .claude/vault-lint.mjs`.

## Verification

- `pnpm check` grün (lint, format, test, tsc, build), `node .claude/vault-lint.mjs` grün.
- `pnpm --filter spiegel pruefen --start` nach `seed:own --demo` (Port 3012 frei, `lsof -i :3012`), ohne Restore des
  eigenen Kontos (die Prod-Kopie erzeugt sonst doppelte Scheiben), kein neuer FAIL.
- Im Browser (Demo-Konto) bei 390 und 1440 px: Kasten unter dem Abend, vor „Dein Muster“; ab 768 px in der linken
  Spalte; Punkte lesbar in hell und dunkel; Link der Frage springt zu „Hat es geklappt?“. Was die Demo-Daten nicht
  hergeben (etwa eine offene Frage), steht im Bericht als „nicht belegt“ mit dem Test, der es deckt.
