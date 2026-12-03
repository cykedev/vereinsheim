# Spiegel: Zielliste mit Vorschau, „Ziele“ in der Seitenleiste

## Context

Die Seite `/diary/goals` zeigt je Ziel nur Titel, Disziplin mit Ende, eine Zeile Stand und rechts den Zustand. Der
Kasten „Deine Ziele“ auf Start (seit 2. Dezember 2026) zeigt dasselbe Ziel reicher: Restzeit, „zuletzt n von 10“ und
zehn Punkte. Die Liste soll mindestens so viel sagen wie Start, aus demselben Baustein. Dazu bekommen die Ziele am
Desktop einen eigenen Eintrag in der Seitenleiste.

Vom User am 3. Dezember 2026 nach der Skizze freigegeben:

- **Laufend:** Zeile wie auf Start: Titel, rechts Disziplin · Restzeit (oder „offen“), Stand mit „zuletzt …“, die zehn
  Punkte. Kein „läuft“ mehr rechts, die Punkte und die Gruppe sagen es.
- **„Hat es geklappt?“** golden oben in der Liste, für dasselbe Ziel wie auf Start (zuletzt geendet, ohne Antwort,
  höchstens 30 Tage her); dieses Ziel steht dann nicht noch einmal unter „Vorbei“.
- **Vorbei:** Endstand und Antwort (oder „vorbei“), keine Punkte; beim Schnitt der Abstand zur Messlatte.
- **Kommend:** wie heute (Disziplin · „beginnt am …“).
- **Prozessziele:** Einträge im Zeitraum, kein „geübt an n Abenden“.
- Keine Verlaufskurve je Karte.
- **Seitenleiste:** „Ziele“ als eingerückter Unterpunkt unter „Tagebuch“, wie „Vergleichen“ unter „Fortschritt“, nur
  mit Tagebuch. Am Telefon unverändert (Reiter im Tagebuch, Kasten auf Start).

Baut auf `847b4aa0` auf (Restzeit in Tagen, Wochen oder Monaten, `GOAL_TEXTS.timeLeft`), deshalb derselbe Branch,
umbenannt in `feat/spiegel-goals-list`. Keine Migration, keine neue Brücke.

## Approach

**Eine Zeile für Start und Liste.** `start-text.ts` wird zu `row-text.ts`: `goalRow(goal, timeZone)` liefert für jede
Phase ein `GoalRowModel` (Titel, Meta, Stand, `recent`, `dots`, `state`). `StartGoals` und `GoalList` zeichnen es mit
derselben Komponente `GoalRowBody` (`src/diary/components/GoalRow.tsx`). So laufen Start und Liste nicht auseinander.

**Die Frage an einer Stelle.** Die Auswahl des gefragten Ziels wird eine reine Funktion `askedGoal` in `queries.ts`,
die `startGoalBox` und `goalList` teilen.

**Ziele als eigener Bereich.** `Area` bekommt `goals`, `Route` bekommt `{ page: "goals" }` für `/diary/goals`
(Unterseiten bleiben `unknown`, die App setzt den Bereich über den Pfad wie heute beim Tagebuch). Die Seitenleiste
hängt `goals` als `sub` an `diary`, die Leisten des Telefons markieren bei `goals` das Tagebuch (`barAreaOf`).

### Modell `GoalRowModel` (`src/diary/goals/row-text.ts`)

```ts
export interface GoalRowModel {
  id: string
  title: string
  /** laufend „LG · noch 2 Monate“ / „LG · offen“, kommend „LG · beginnt am 01.01.2027“, vorbei „LG · 01.09.2026 – 30.11.2026“ */
  meta: string
  /** Stand wie bisher (`goalListStand`) */
  stand: string
  /** laufend „zuletzt 5 von 10“; laufend und vorbei beim Schnitt der Abstand zur Messlatte; sonst null */
  recent: string | null
  /** nur laufend, ab mehr als zehn gezählten Scheiben oder Serien */
  dots: boolean[] | null
  /** rechts neben dem Stand: die Antwort („Ja“, „Teilweise“, „Nein“), vorbei ohne Antwort „vorbei“; sonst null */
  state: string | null
}
```

Regeln für `meta` (Disziplin wie bisher `goal.family?.name ?? GOAL_TEXTS.noFamily`):

- `running`: `daysLeft === null` → `GOAL_TEXTS.open`, sonst `GOAL_TEXTS.timeLeft(daysLeft)`.
- `upcoming`: `GOAL_TEXTS.stateUpcoming(dateText(goal.from, timeZone))` („beginnt am …“).
- `past`: `${dateText(from)} – ${dateText(to)}`.

Regeln für `recent`/`dots`: laufend wie `recentOf` heute; vorbei nur `rule.measure === "average"` mit
`averageGap(rule, stand.mean)`, `dots: null`; kommend beide null.

Regeln für `state`: `goal.outcome` → Wort aus `OUTCOME_WORDS` (aus `labels.ts`, dort exportieren); sonst `past` →
`GOAL_TEXTS.statePast`; sonst null.

## Files

| Datei | Änderung |
| ----- | -------- |
| `apps/spiegel/src/diary/goals/start-text.ts` → `row-text.ts` | `git mv`; `StartGoalRow` → `GoalRowModel`, `startGoalRow(goal)` → `goalRow(goal, timeZone)` für alle Phasen; `askText` bleibt |
| `apps/spiegel/src/diary/goals/start-text.test.ts` → `row-text.test.ts` | `git mv`; Fälle für kommend, vorbei mit und ohne Antwort, vorbei beim Schnitt |
| `apps/spiegel/src/diary/goals/labels.ts` | `OUTCOME_WORDS` exportieren; `goalListMeta` und `goalListState` entfernen (danach ohne Aufrufer), Tests in `labels.test.ts` mit |
| `apps/spiegel/src/diary/goals/queries.ts` | `askedGoal(rows, today)` rein und exportiert; `startGoalBox` nutzt es; `goalList` liefert `ask` und lässt das gefragte Ziel aus `past` |
| `apps/spiegel/src/diary/components/GoalRow.tsx` | neu: `GoalRowBody` (Titel + Meta, Stand + `recent` + `state`, Punkte), `GoalAsk` (goldener Link „Hat es geklappt?“), beide ohne Hooks |
| `apps/spiegel/src/diary/components/StartGoals.tsx` | Zeilen und Frage über `GoalRowBody` und `GoalAsk` |
| `apps/spiegel/src/diary/components/GoalList.tsx` | Karten über `GoalRowBody`, oben `GoalAsk`; `GoalState` zieht nach `GoalRow.tsx` (die Seite eines Ziels, eine Client-Komponente, importiert es dann von dort und nicht mehr die Liste) |
| `apps/spiegel/src/app/(app)/diary/goals/page.tsx` | `ask` an `GoalList` |
| `apps/spiegel/src/parts/start.tsx` | `goalRow(goal, timeZone)` statt `startGoalRow` |
| `apps/spiegel/src/diary/components/StartGoals.test.tsx`, `goal-components.test.tsx` | Fixtures auf `GoalRowModel`, neue Erwartungen der Liste |
| `apps/spiegel/src/diary/goals/start-box.test.ts` | Test für `goalList`: `ask` und `past` ohne das gefragte Ziel |
| `packages/shot-ui/src/nav/routes.ts` | `{ page: "goals" }`, `/diary/goals` hin und zurück |
| `packages/shot-ui/src/nav/areas.ts` | `Area` mit `goals`; `areaOf` `goals` → `goals`; `areaLinks.goals` |
| `packages/shot-ui/src/layout/AppFrame.tsx` | `ITEMS.goals` (`Flag`), `sub: [item("goals")]` an `diary`; `barAreaOf("goals")` → `diary` |
| `packages/shot-ui/src/nav/routes.test.ts`, `areas.test.ts`, `layout/AppFrame.test.tsx` | Tests |
| `apps/spiegel/src/lib/diary-path.ts` (+ Test, falls vorhanden) | `isGoalsPath` |
| `apps/spiegel/src/components/shell/AppShell.tsx` | Bereich: `areaOf(route) ?? admin ?? (isGoalsPath ? "goals" : isDiaryPath ? "diary" : null)` |
| `apps/spiegel/tools/pruefen-diary.ts` | Prüfungen für Liste und Seitenleiste |
| `vault/spiegel/spiegel-diary.md`, `vault/spiegel/spiegel-navigation.md`, `packages/shot-ui/CLAUDE.md`, `apps/spiegel/CLAUDE.md` | Doku |

## Required Docs

- `vault/conventions.md` (§2 Reiter, §5 Navigation, §7 Listen und Karten, §9 Markup-Tests, §10 Tokens)
- `apps/spiegel/CLAUDE.md` (Tagebuch, Grenze `src/parts/boundary.test.ts`: Client-Komponenten des Tagebuchs importieren
  aus `queries.ts` nur Typen)
- `packages/shot-ui/CLAUDE.md` („Rahmen und Links“, `AppFrame`)
- `vault/spiegel/spiegel-diary.md` („Ziele: messen, nicht urteilen“, „Ziele auf Start“)
- `vault/spiegel/spiegel-navigation.md` (Tabelle der Bereiche, „App-Rahmen“)

## Tasks

### 1. Zeilenmodell für alle Phasen (TDD)

1. `git mv apps/spiegel/src/diary/goals/start-text.ts apps/spiegel/src/diary/goals/row-text.ts`, ebenso der Test.
2. In `row-text.test.ts` neue Fälle (vor dem Code, rot sehen):
   - laufend: unverändert wie bisher (Meta „LG · noch 3 Monate“ bei `daysLeft: 91`, Punkte ab elf gezählten),
     `state: null`; laufend mit `outcome: "yes"` → `state: "Ja"`.
   - kommend (`phase: { phase: "upcoming" }`, `from: "2027-01-01"`): Meta „LG · beginnt am 01.01.2027“, `recent`,
     `dots`, `state` null.
   - vorbei ohne Antwort, Messung „card“ mit 30 gezählten: Meta „LG · 01.09.2026 – 30.11.2026“, `dots: null`,
     `recent: null`, `state: "vorbei"`.
   - vorbei mit `outcome: "partly"`, Messung „average“: `recent` = Abstand wie `averageGap`, `state: "Teilweise"`.
3. Umsetzen wie unter „Modell“; `OUTCOME_WORDS` in `labels.ts` exportieren.
4. Aufrufer: `src/parts/start.tsx` (`goalRow(goal, timeZone)`), `StartGoals.tsx` (Typ). `StartGoals.test.tsx` mit
   `state: null` in der Fixture.
5. `pnpm --filter spiegel exec vitest run src/diary` grün.

### 2. Gemeinsame Komponente

1. `GoalRow.tsx` mit:
   - `GoalRowBody({ row }: { row: GoalRowModel })`: der Inhalt einer Zeile, wie heute in `StartGoals` (Titel
     `text-sm font-semibold group-hover:underline`, Meta `text-[12px] text-muted-foreground` rechts, Stand
     `text-[13px] tabular-nums` mit `recent` leise dahinter, Punkte `size-2 rounded-full bg-primary|bg-quiet`, Attribut
     `data-goal-dots`), dazu rechts in der Zeile des Stands `state` als leises Wort (`text-[12px] font-semibold
     text-muted-foreground`, `data-goal-row-state`), nur wenn nicht null. Kein Link: Den baut der Aufrufer.
   - `GoalAsk({ id, text })`: der goldene Link auf `/diary/goals/${id}#goal-outcome` mit „Hat es geklappt?“ und dem Satz,
     wie heute in `StartGoals` (Attribut `data-goal-ask`).
2. `StartGoals` nutzt beide; Attribute dort beibehalten (`data-start-goal`, `data-start-goal-ask` am Link,
   `data-start-goal-dots` entfällt zugunsten `data-goal-dots`: `tools/pruefen-diary.ts` und `StartGoals.test.tsx`
   danach prüfen und anpassen).
3. `StartGoals.test.tsx` grün, ohne Änderung der Texte.

### 3. Frage an einer Stelle, `goalList` mit `ask` (TDD)

1. In `start-box.test.ts` neuer Fall für `goalList(db, site.ownerId, ZONE, NOW)`: Ziele „vorbei“ (−60 bis −10, ohne
   Antwort), „älter“ (−90 bis −20, ohne Antwort), „läuft“ (−20 bis 20) → `ask.id` = „vorbei“, `past` enthält „älter“,
   nicht „vorbei“; nach `outcome: "yes"` an „vorbei“ fragt es nach „älter“, und „vorbei“ steht in `past`.
2. `askedGoal(rows: readonly GoalRow[], today: string): { id: string; title: string; to: string } | null` rein,
   exportiert, mit der Regel aus `startGoalBox` (ohne Antwort, vorbei, `to >= addDays(today, -ASK_DAYS)`, das jüngste
   Ende). `startGoalBox` nutzt sie.
3. `goalList` gibt `{ ask, running, upcoming, past }` zurück, `past` ohne `ask.id`. Die Seite gibt `ask` (mit
   `askText(ask, timeZone)`) an `GoalList`.
4. `start-box.test.ts` und `goals.test.ts` grün.

### 4. Liste über die Zeile

1. `GoalList` bekommt `ask: { id: string; text: string } | null` und zeichnet:
   - oben `GoalAsk`, wenn `ask`;
   - je Gruppe die Karten wie heute (`Link` mit `data-goal`, `rounded-2xl border bg-card p-4`), Inhalt
     `GoalRowBody` mit `goalRow(goal, timeZone)`. `GoalList` bleibt ohne `"use client"` und wird von der Seite auf dem
     Server gerendert; `GoalState` zieht nach `GoalRow.tsx`, `GoalScreen.tsx` importiert es von dort.
   - Leerzustand nur, wenn weder `ask` noch Ziele.
2. `goalListMeta` und `goalListState` entfernen, ihre Tests in `labels.test.ts` mit (die Regeln stehen jetzt in
   `row-text.test.ts`).
3. `goal-components.test.tsx`: Markup-Test der Liste mit einem laufenden Ziel (Punkte da, Meta mit Restzeit, kein
   „läuft“), einem vorbei mit Antwort (Antwort, keine Punkte) und `ask` (goldener Link oben, vor „Laufend“).

### 5. „Ziele“ in der Seitenleiste (TDD in shot-ui)

1. Tests zuerst:
   - `routes.test.ts`: `routeFromUrl("/diary/goals", "", "")` → `{ page: "goals" }`, `urlFromRoute({ page: "goals" })`
     → `/diary/goals`; `/diary/goals/abc` bleibt `unknown`.
   - `areas.test.ts`: `areaOf({ page: "goals" })` → `goals`; `areaLinks(...).goals` → `{ page: "goals" }`.
   - `AppFrame.test.tsx`: mit `diary` Seitenleiste `start, cards, diary, goals, progress, compare, scan, profile,
     admin`; untere und schmale Leiste unverändert; `render({ current: "goals", diary: true })` markiert in der
     Seitenleiste nur `goals`, in der unteren Leiste `diary`; `barAreaOf("goals", true)` → `diary`; ohne `diary` kein
     `data-area="goals"`.
2. Umsetzen in `routes.ts`, `areas.ts`, `AppFrame.tsx` (`ITEMS.goals = { label: "Ziele", short: "Ziele", Icon: Flag }`,
   in `item()`: `...(area === "diary" && { sub: [item("goals")] })`). Weitere `switch` über `route.page`, die tsc dann
   meldet, behandeln `goals` wie `diary`.
3. `isGoalsPath = (p) => p === "/diary/goals" || p.startsWith("/diary/goals/")` in `diary-path.ts`; `AppShell` setzt
   den Bereich wie unter „Files“.
4. `pnpm --filter @vereinsheim/shot-ui test` und `pnpm --filter spiegel exec vitest run src/lib src/components` grün.

### 6. Skriptprüfung

In `tools/pruefen-diary.ts`, Abschnitt `goals`, nach „Ziele: ändern auf „Serie“ zählt Serien“:

1. `/diary/goals` bei 390 px: die Karte des Ziels (`[data-goal="<id>"]`) enthält „Serie“, kein Text „läuft“; wenn die
   Karte `[data-goal-dots]` hat, genau zehn Punkte.
2. Bei 1280 × 900: auf `/diary/goals` und auf `goalPath` ist in `[data-app-sidebar]` genau `a[data-area="goals"]`
   `aria-current="page"`, `a[data-area="diary"]` nicht; der Link führt nach `/diary/goals`. Danach zurück auf 390 × 844
   (wie die Prüfung danach erwartet) und dort `[data-app-bar]` markiert `diary`.
3. Start: der Selektor `data-start-goal-dots` wird zu `data-goal-dots`, wo er vorkommt.

### 7. Doku

- `vault/spiegel/spiegel-diary.md`, Abschnitt zu `/diary/goals`: Karten aus derselben Zeile wie auf Start
  (`goalRow`, `GoalRowBody`), Frage golden oben (`askedGoal`), vorbei ohne Punkte; „Ziele auf Start“: verweist auf die
  gemeinsame Zeile. Restzeit in Tagen, Wochen oder Monaten.
- `vault/spiegel/spiegel-navigation.md`: Zeile „Tagebuch“ der Tabelle und „App-Rahmen“: „Ziele“ unter „Tagebuch“ in der
  Seitenleiste (`Flag`), Route `{ page: "goals" }`, Unterseiten über den Pfad.
- `packages/shot-ui/CLAUDE.md`: `areas` (mit `goals`), „Rahmen und Links“ (Unterpunkt Ziele, `/diary/goals` ist eine
  Route, die übrigen Unterseiten `unknown`).
- `apps/spiegel/CLAUDE.md`, Absatz „Tagebuch“: eine Zeile zu `row-text.ts`/`GoalRow.tsx`.
- `node .claude/vault-lint.mjs` grün.

## Test steps

- `pnpm --filter spiegel exec vitest run src/diary src/parts src/lib src/components`
- `pnpm --filter @vereinsheim/shot-ui test`
- `pnpm check` (Root), `node .claude/vault-lint.mjs`
- Gegenprobe für `askedGoal`: die Grenze `to >= since` testweise auf `>` ändern, der Fall „genau 30 Tage“ in
  `start-box.test.ts` muss fallen; zurück aus einer Kopie (nicht `git checkout`).
- Skriptprüfung: `seed:own --demo`, `pnpm --filter spiegel pruefen --start --nur Tagebuch`, danach `seed:own --email
  <SEED_ADMIN_EMAIL>` in einem Befehl; vorher `lsof -i :3012` prüfen.

## Verification

- Im Browser (Demo-Konto mit Demo-Zielen wie beim Start-Kasten: laufend mit mehr als zehn Scheiben, Prozessziel,
  vorbei ohne Antwort innerhalb 30 Tagen, vorbei mit Antwort, kommend): `/diary/goals` bei 390 px und 1280 px, hell und
  dunkel; Start und Liste zeigen für dasselbe Ziel dieselbe Zeile; die Frage steht auf beiden Seiten für dasselbe Ziel.
- Seitenleiste bei 1280 px: „Ziele“ eingerückt unter „Tagebuch“, markiert auf der Liste, der Seite eines Ziels, „Neues
  Ziel“ und „Ändern“; am Telefon keine Änderung der unteren Leiste.
- Ohne Tagebuch (Profil → aus): kein „Ziele“ in der Seitenleiste.
- Demo-Daten danach entfernen, Tagebuch des Demo-Kontos aus.
