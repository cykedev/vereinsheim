# Übungen im Tagebuch (SP-2.8, erste Stufe) und Scheiben ohne Scheibenbild

Konzept, vom User am 1. Dezember 2026 mit allen Empfehlungen freigegeben:
https://claude.ai/artifact/S89DSF6krrrMstdzT2VYQg

## Context (warum)

**Teil A.** Scheiben einer Disziplin mit „Eigene Scheibe“ (`targetId` null) fehlen in den Übersichten. Ein neutrales
Raster lohnt heute nicht: In der Prod-Kopie gibt es keine bestätigte Disziplin mit eigener Scheibe. Die 22 Scheiben
ohne Scheibenbild sind alle Vereinsspiele, und deren Disziplinen sind ignoriert. Echt falsch ist nur „Offen“: Dort
zeichnet Spiegel eine wartende Scheibe ohne Scheibenbild still auf die Luftpistolen-Scheibe
(`TARGETS[item.targetId ?? "lp-10m"]`). Die Doku behauptet ein Raster, das es nicht gibt.

**Teil B.** Spiegel zeigt, wie ein Abend war, hilft aber nicht, gezielt an einer Sache zu arbeiten (SP-2.8). Eine
**Übung** ist eine Messlatte für einen Abend. Sie wird im Tagebuch angelegt und im Eintrag des Abends gewählt.
Spiegel misst die Scheiben dieses Eintrags dagegen und zeigt über die Wochen, ob die Übung öfter gelingt. Die erste
Stufe hat zwei Arten:

- **Bleib drüber:** Jeder Schuss erreicht mindestens die Schwelle (9 Ringe oder 9,5 in Zehnteln). Gemessen werden der
  Anteil drüber (mit Wilson, „sicher zwischen“) und die längste Folge (I10).
- **Serien-Ziel:** Jede Serie erreicht mindestens die Schwelle (92 Ringe oder 93,5 in Zehnteln). Gemessen wird, wie
  viele Serien geschafft sind (Anteil mit Wilson).

## Entscheidungen (aus dem Konzept, mit einer Vereinfachung)

1. **Es zählen die Scheiben des Eintrags** (`EntryCardView.linked` mit Scheibe und `added`), ohne Einschießen und ohne
   Scheiben, die nicht zählen. Eine Scheibe nimmt der Schütze heraus, indem er sie aus dem Eintrag löst; das gibt es
   schon (`releaseEntryCard`). Gegenüber dem Konzept entfällt damit ein neuer Schalter je Scheibe, und es gibt kein
   neues Anhaken. ADR-033 bekommt einen Nachtrag zu den Übungen.
2. **Übungen stehen im Reiter „Ziele“** als zweiter Abschnitt „Übungen“. Es gibt keinen siebten Reiter. Die Seiten
   einer Übung markieren den Reiter „Ziele“.
3. **Eine Übung je Eintrag.** Ein Eintrag hat eine Disziplin, die Übung muss dieselbe haben.
4. **Die Seite einer Scheibe bleibt ohne Übung.** Die Grenze aus ADR-033 bleibt: Der Ergebnisteil kennt das Tagebuch
   nicht.
5. **Urteil nur mit Test.** Ein Abend gegen bis zu vier Abende davor und auf der Seite der Übung die letzten drei Abende
   gegen alle davor, je als Vergleich zweier Anteile (zweiseitiger z-Test mit gepooltem Anteil, klar bei p < 0,05, jede
   Seite mit mindestens 20 gezählten Schüssen bzw. 6 Serien). Sonst „kein klarer Unterschied“, unter der Mindestzahl
   „noch zu wenige Abende“. Neuer Katalogeintrag W7.
6. **Papierkorb wie bei Zielen** (30 Tage). Ein Eintrag behält den Verweis auf eine Übung im Papierkorb, zeigt sie aber
   nicht. Nach dem endgültigen Löschen setzt der Fremdschlüssel den Verweis auf null.

Texte: neue Texte erst ins Textbuch, dann in den Code ([[conventions]] §10). Die Wortlaute unten sind der Vorschlag
für das Textbuch; der User trägt sie dort ein.

## Approach

- **Messung rein im Fachkern und im Tagebuch.** `shareAtLeast` und `longestRun` (`packages/shot-core/src/analysis/`)
  rechnen „Bleib drüber“ schon. Neu im Fachkern ist nur der Vergleich zweier Anteile (`compareShares`). Die Messung je
  Übung (`measureExercise`) liegt rein in `src/diary/exercises/measure.ts`, wie `measureGoal`.
- **Schüsse über `results-read`.** Das Tagebuch liest Scheiben nur über `src/lib/results-read.ts`. Neu ist
  `resultCardShots(db, { ownerId, ids })`: die Schüsse wie am Ausdruck je eigener, sichtbarer Scheibe, in einer
  Abfrage (neue Funktion `shotsOfCards` in `src/lib/db/reads.ts`). Serien kommen wie bei Zielen aus der Projektion
  (`resultGoalCards`, Feld `series`). Keine neue Projektion, keine neue Brücke.
- **Schema im Tagebuch:** Modell `DiaryExercise`, Enum `DiaryExerciseKind` und Spalte `DiaryEntry.exerciseId` mit
  Fremdschlüssel innerhalb des Tagebuchs (`onDelete: SetNull`). Keine Kante zu Scheiben oder Familien (Regel des
  Tagebuchs).
- **Geschützte Pfade** (ADR-023): Schema und Migration (Task B2) sowie die ADR (Task B14) laufen nicht im Autopiloten.
  Sie macht die Session von Hand, mit Diff an den User vor dem Commit. Der Rest läuft mit `/implement`.

## Files to change

Teil A:
- `apps/spiegel/src/components/open/OpenScreen.tsx` (ohne Scheibenbild keine kleine Scheibe)
- `apps/spiegel/src/components/card/CardScreen.tsx`, `apps/spiegel/src/app/(app)/cards/[id]/page.tsx`,
  `apps/spiegel/src/app/share/[shareId]/page.tsx` (Scheibenbild als Prop statt Rückfall)
- `vault/spiegel/spiegel-target-library.md` (Schritt 4), `vault/spiegel/spiegel-edge-cases.md` (SF-17),
  `vault/spiegel/spiegel-roadmap.md` (Punkt „Scheiben ohne Scheibenbild zeigen“)

Teil B:
- `packages/shot-core/src/stats.ts` (+ Test): `compareShares`
- `apps/spiegel/prisma/schema.prisma`, neue Migration `apps/spiegel/prisma/migrations/20261201120000_diary_exercises/`
- `apps/spiegel/src/lib/db/reads.ts` (+ Test): `shotsOfCards`
- `apps/spiegel/src/lib/results-read.ts`: `resultCardShots`
- neu `apps/spiegel/src/diary/exercises/`: `texts.ts`, `validation.ts`, `measure.ts`, `exercises.ts` (Schreiben),
  `actions.ts`, `queries.ts`, je mit Test
- `apps/spiegel/src/diary/entries.ts`, `apps/spiegel/src/diary/actions.ts`, `apps/spiegel/src/diary/queries.ts`
  (`EntryView.exercise`)
- neu `apps/spiegel/src/diary/components/`: `ExerciseForm.tsx`, `ExerciseList.tsx`, `ExerciseScreen.tsx`,
  `ExerciseChart.tsx`, `EntryExercise.tsx`, `DeleteExercise.tsx`; geändert `EntryScreen.tsx`
- neu `apps/spiegel/src/app/(app)/diary/exercises/{new,[id],[id]/edit}/page.tsx`; geändert
  `apps/spiegel/src/app/(app)/diary/goals/page.tsx`
- `apps/spiegel/src/diary/trash.ts`, `apps/spiegel/src/diary/components/DiaryTrash.tsx`, Löschjob neben
  `purgeExpired…` der Ziele, `apps/spiegel/src/diary/export.ts`, `apps/spiegel/src/diary/consequences.ts`,
  Hilfe des Tagebuchs (`src/diary/analysis/texts.ts`, `ANALYSIS_HELP`)
- `apps/spiegel/tools/pruefen-diary.ts`
- `vault/spiegel/spiegel-diary.md`, `vault/spiegel/spiegel-statistics.md` (W7, Zeile 22), `vault/spiegel/spiegel-vision.md`
  (Zeile 40), `vault/spiegel/spiegel-roadmap.md` (SP-2.8), `vault/decisions/adr-033.md` (Nachtrag),
  `apps/spiegel/CLAUDE.md` (Abschnitt Tagebuch)

## Required Docs

- `apps/spiegel/CLAUDE.md` (Abschnitte „Tagebuch“, „Migrationen nur anhängen“, „Tests gegen die Dev-Datenbank“)
- `vault/spiegel/spiegel-diary.md`, `vault/decisions/adr-033.md` (Nachträge 2b und 2c)
- `vault/conventions.md` §2 (Bestätigungen, Hilfe, „–“ mit Grund), §6 (ActionResult), §9 (Formulare gesteuert,
  Mocks filtern nach der Bedingung, `toBeCloseTo` und `null`), §10 (So schreiben wir)
- `vault/spiegel/spiegel-statistics.md` (Leitbild „ehrlich“, „Gleiches n“, I10, E4)
- Memory: `spiegel-dev-db-init-checksum` (Migration über `migrate diff` + `migrate deploy`)

## Tasks

### Teil A

**A1 · Offen ohne Scheibenbild.** In `OpenScreen.tsx` (`PendingCard`) entfällt `?? "lp-10m"`. Ist `item.targetId`
null, steht statt `MiniTarget` ein gleich großer Kasten mit dem leisen Text „ohne Scheibenbild“
(`text-xs text-muted-foreground`, gleiche Maße wie die kleine Scheibe, damit die Zeilen gleich hoch bleiben). „Ja,
meine“ und „Nicht meine“ bleiben, denn die Entscheidung gilt für die Nummer. Markup-Test in
`src/components/open/*.test.tsx` (neu, falls keiner da ist): mit `targetId: null` kein `svg` der Scheibe, der Text steht
da.

**A2 · Kein Rückfall auf der Seite einer Scheibe.** `CardScreen` bekommt `target: TargetImage` als Prop statt
`TARGETS[card.targetId ?? "lp-10m"]`. Die beiden Seiten (`cards/[id]/page.tsx`, `share/[shareId]/page.tsx`) prüfen
`targetId` schon vor `notFound()` und geben `TARGETS[card.targetId]` mit. Start und Fortschritt bleiben: Ihr
`targetId` ist nie null (`FamilyOption.targetId: TargetId`), der Rückfall dort fängt nur eine fehlende Familie ab.

**A3 · Doku.**
- `spiegel-target-library.md` Schritt 4: Bis zur Bestätigung warten die Scheiben (Start sagt es, Admin hat die
  Aufgabe). Eine bestätigte Disziplin mit eigener Scheibe zeigt Spiegel nicht, das neutrale Raster ist verschoben.
- SF-17: „Das neutrale Raster für eigene Scheiben ist offen“ wird zu „verschoben, bis es Bedarf gibt (1. Dezember
  2026: keine bestätigte Disziplin mit eigener Scheibe in Prod; Vereinsspiele brauchen eine eigene Wertung)“.
- Roadmap, Punkt „Scheiben ohne Scheibenbild zeigen“: derselbe Stand, dazu „Zimmerstutzen 15 m als Scheibenbild, wenn
  er regelmäßig geschossen wird“.

Commit: `fix(spiegel): no silent air-pistol target for cards without a target image`

### Teil B

**B1 · Vergleich zweier Anteile im Fachkern.** In `packages/shot-core/src/stats.ts`:

```ts
/** Zwei Anteile im Vergleich: zweiseitiger z-Test mit gepooltem Anteil; null, wenn eine Seite leer ist oder alle gleich sind */
export function compareShares(
  a: { count: number; n: number },
  b: { count: number; n: number }
): { diff: number; p: number } | null
```

`diff = a.count / a.n - b.count / b.n`, gepoolt `p0 = (a.count + b.count) / (a.n + b.n)`,
`se = sqrt(p0 (1 - p0) (1/a.n + 1/b.n))`, `p = normalTwoSided(diff / se)`. Null bei `a.n === 0`, `b.n === 0` oder
`se === 0`. Tests nach Handwerten: 40/50 gegen 25/50 → diff 0,3, p ≈ 0,0018; 10/20 gegen 10/20 → p = 1; alle getroffen
auf beiden Seiten → null. Gegenprobe: das Vorzeichen von `diff` vertauscht, der Test muss fallen.

**B2 · Schema und Migration (von Hand, geschützt).** In `schema.prisma` nach `DiaryRoutine`:

```prisma
// was eine Übung misst: jeden Schuss gegen die Schwelle („Bleib drüber“) oder jede Serie („Serien-Ziel“)
enum DiaryExerciseKind {
  above
  series
}

// eine Übung: eine Messlatte für einen Abend, gewählt im Eintrag; Spiegel misst die Scheiben des Eintrags dagegen
model DiaryExercise {
  id        String            @id @default(cuid())
  userId    String
  user      User              @relation(fields: [userId], references: [id], onDelete: Cascade)
  // `Family.id`, Pflicht: gemessen wird nur in einer Disziplin
  familyId  Int
  name      String
  kind      DiaryExerciseKind
  // in der Wertung der Übung, Zehntel als eine Nachkommastelle; je Schuss (`above`) oder je Serie (`series`)
  threshold Decimal           @db.Decimal(6, 1)
  scoring   DiaryGoalScoring
  // Schüsse einer Serie, die zählt (nur `series`)
  seriesShots Int?
  note      String?
  // Papierkorb: 30 Tage, danach endgültig gelöscht
  deletedAt DateTime?         @db.Timestamptz(3)
  createdAt DateTime          @default(now()) @db.Timestamptz(3)
  updatedAt DateTime          @updatedAt @db.Timestamptz(3)
  entries   DiaryEntry[]

  @@index([userId, familyId])
}
```

In `DiaryEntry`: `exerciseId String?` und
`exercise DiaryExercise? @relation(fields: [exerciseId], references: [id], onDelete: SetNull)`, dazu
`@@index([exerciseId])`; in `User` die Gegenseite `diaryExercises DiaryExercise[]`. Migration ohne Reset (Memory
`spiegel-dev-db-init-checksum`):

```bash
cd apps/spiegel && mkdir -p prisma/migrations/20261201120000_diary_exercises
pnpm exec prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script > prisma/migrations/20261201120000_diary_exercises/migration.sql
pnpm exec prisma migrate deploy && pnpm exec prisma generate
```

Die SQL prüfen: nur `CREATE TYPE`, `CREATE TABLE`, `ALTER TABLE "DiaryEntry" ADD COLUMN`, Indizes, Fremdschlüssel,
nichts gelöscht. Diff an den User, Commit nach OK: `feat(spiegel): diary exercises schema`.

**B3 · Schüsse für andere Teile.** In `reads.ts`:

```ts
/** die Schüsse der aktuellen Revision je eigener, sichtbarer Scheibe in Abgabefolge, in einer Abfrage; fehlende Kennungen fehlen */
export async function shotsOfCards(
  db: Db,
  query: { ownerId: string; ids: readonly string[] }
): Promise<Record<string, MetricShot[]>>
```

Ein `db.card.findMany` mit `where: { id: { in }, ownerId, ...VISIBLE_CARD }` und
`select: { id, currentRevision: { select: { shots: { orderBy: { seq: "asc" } } } } }`. Die Zeilen bildet derselbe Weg
wie in `toPageCard` auf `MetricShot` ab (die Abbildung dort als `metricShotsOf` herausziehen, nicht kopieren). In
`results-read.ts`:

```ts
/** die Schüsse eigener, sichtbarer Scheiben wie am Ausdruck (`asOnPrintout`), für die Messung einer Übung */
export async function resultCardShots(
  db: Db,
  query: { ownerId: string; ids: readonly string[] }
): Promise<Record<string, MetricShot[]>>
```

Test gegen die Dev-Datenbank (`createTestSite`, zwei Scheiben aus `test/generate.ts`, eine eines anderen Kontos, eine
im Papierkorb): nur die eigene, sichtbare kommt, die Schüsse in Abgabefolge, die Zahl der Wertungsschüsse wie
`printedShots` der Projektion.

**B4 · Texte und Prüfung der Eingabe.** `src/diary/exercises/texts.ts` (`EXERCISE_TEXTS`), Vorschlag fürs Textbuch:

- Abschnitt: „Übungen“, Leerzustand: „Eine Übung ist eine Messlatte für einen Abend. Du wählst sie im Eintrag, Spiegel
  misst die Scheiben des Eintrags dagegen.“, Knopf „Neue Übung“
- Arten: „Bleib drüber“ (Hinweis „jeder Schuss mindestens …“), „Serien-Ziel“ („jede Serie mindestens …“)
- Felder: „Was übst du?“, „Messlatte“, „Wertung“ („Ganze“, „Zehntel“), „Schüsse je Serie“, „Disziplin“, „Name“, „Notiz“
- Regel als Zeile: „jeder Schuss ≥ 9“, „jede Serie ≥ 92 (10 Schuss)“, in Zehnteln mit Komma
- Im Eintrag: Titel „Übung“, Wahl „Keine Übung“, ohne Scheiben „Spiegel misst, sobald Scheiben im Eintrag sind.“
- Urteile: „Über den Abenden davor.“, „Unter den Abenden davor.“, „Kein klarer Unterschied zu den Abenden davor.“,
  „Noch zu wenige Abende davor für einen Vergleich.“; auf der Seite: Frage „Gelingt sie öfter?“, Antworten „Ja, die
  letzten drei Abende …“, „Nein, die letzten drei Abende …“, „Kein klarer Unterschied: …“, „Noch zu wenige Abende für
  ein Urteil (n von 5).“
- „–“ mit Grund: „ohne Einzelschüsse“ (Scheibe aus Summen bei „Bleib drüber“), „keine Serie mit N Schuss“

`validation.ts` mit zod wie `goals/validation.ts`: Name 1 bis 200 Zeichen, Art, Wertung, Schwelle über
`parseThreshold` aus `goals/validation.ts` (wiederverwenden, nicht kopieren), bei `above` 0 bis 10,9, bei `series`
1 bis `seriesShots × 10,9`, `seriesShots` 1 bis 20 nur bei `series` (Vorgabe 10), Disziplin Pflicht. Feldfehler wie
`GoalFieldErrors`. Tests: gültig, jede Grenze, Komma als Dezimaltrenner, `seriesShots` bei `above` wird ignoriert.

**B5 · Messung (rein).** `src/diary/exercises/measure.ts`:

```ts
export interface ExerciseRule { kind: "above" | "series"; threshold: number; scoring: GoalScoring; seriesShots: number | null }
export interface ExerciseCardInput { id: string; day: string; startedAtMs: number; warmup: boolean; excluded: boolean;
  shots: readonly MetricShot[]; series: ProjectedSeries[] | null }
export interface ExerciseCardResult { cardId: string; count: number; n: number; run: number | null; reason: string | null }
export interface ExerciseEvening { day: string; count: number; n: number; low: number; high: number; bestRun: { length: number; shots: number } | null; cards: ExerciseCardResult[] }
export function measureEvening(rule: ExerciseRule, cards: readonly ExerciseCardInput[], day: string): ExerciseEvening | null
export function eveningVerdict(evening: ExerciseEvening, before: readonly ExerciseEvening[]): "above" | "below" | "same" | "few"
export function exerciseVerdict(evenings: readonly ExerciseEvening[]): { verdict: "better" | "worse" | "same" | "few"; recent: number | null; earlier: number | null; evenings: number }
```

- Gezählt werden Karten ohne `warmup` und ohne `excluded`.
- `above`: je Scheibe `shareAtLeast(shots, scoring, tenths)` und `longestRun(shots, scoring, tenths)` mit
  `tenths = Math.round(threshold * 10)`. Ohne Wertungsschüsse mit Wert: `n` 0 und Grund „ohne Einzelschüsse“.
- `series`: je Scheibe die Serien mit `shots === seriesShots`, geschafft, wenn der Wert in der Wertung
  (`rings`/`decimal`) gerundet wie `rounded` in `goals/measure.ts` die Schwelle erreicht. Keine passende Serie: Grund
  „keine Serie mit N Schuss“. `run` ist null.
- Der Abend fasst die Zählungen zusammen (`wilson` aus `@vereinsheim/shot-core/stats` für `low`/`high`) und hält die
  längste Folge mit der Schusszahl ihrer Scheibe. Ohne gezählte Schüsse oder Serien null.
- `eveningVerdict`: bis zu vier Abende davor zusammengefasst, mindestens zwei, sonst `few`. `compareShares`: klar bei
  `p < 0.05` und beiden Seiten mindestens 20 Schuss (`above`) bzw. 6 Serien (`series`), sonst `same`.
- `exerciseVerdict`: die letzten drei Abende gegen alle davor, ab fünf Abenden; sonst `few`.
- Tests nach Handwerten, mit Gegenproben: Schwelle 9,0 in Ringen (der Ring zählt, 8,9 Zehntel mit Ring 8 nicht);
  9,5 in Zehnteln; Einschießen und „zählt nicht“ zählen nicht (Fixture enthält beide); Serie mit 5 Schuss bei
  `seriesShots` 10 zählt nicht; `few` unter der Mindestzahl; ein klarer Unterschied mit 40/50 gegen 25/50 je Seite. Eine
  Mutation (Filter auf `warmup` entfernen) muss einen Test röten.

**B6 · Schreiben.** `src/diary/exercises/exercises.ts` wie `goals/goals.ts`: `createExercise`, `updateExercise`,
`deleteExercise` (setzt `deletedAt`), `restoreExercise`, `purgeExerciseNow`, `purgeExpiredExercises` (älter als 30
Tage, im selben Lauf wie die Ziele). Jede Funktion prüft `userId`. Ändert `updateExercise` die Disziplin, löst es die
Übung in Einträgen anderer Disziplin (`exerciseId` null) in derselben Transaktion. In `src/diary/entries.ts` neu
`setExercise(db, userId, entryId, exerciseId | null)`: Zeile des Eintrags `FOR UPDATE`, die Übung gehört dem Konto,
liegt nicht im Papierkorb und hat die Disziplin des Eintrags, sonst Fehler „Diese Übung passt nicht zur Disziplin des
Eintrags.“. `setBasics` setzt `exerciseId` auf null, wenn sich die Disziplin ändert. Tests gegen die Dev-Datenbank wie
`goals/goals.test.ts` (eigenes Konto je Datei, am Ende gelöscht), auch: fremde Übung abgelehnt, Disziplin gewechselt
löst die Übung.

**B7 · Actions.** `src/diary/exercises/actions.ts` (`"use server"`, nur direkt deklarierte async-Funktionen):
`createExerciseAction`, `updateExerciseAction`, `deleteExerciseAction`, `restoreExerciseAction`,
`purgeExerciseNowAction`; in `src/diary/actions.ts` `saveEntryExercise(entryId, exerciseId: string | null)`. Alle
prüfen Sitzung und Schalter wie die der Ziele, geben `ActionResult` zurück und rufen `revalidatePath` für
`/diary/goals`, `/diary/exercises/<id>` und den Eintrag. Tests wie `goals/actions.test.ts`.

**B8 · Lesen.** `src/diary/exercises/queries.ts`:

- `exerciseList(db, userId, timeZone)`: Übungen ohne Papierkorb, je mit Disziplin, Regel als Text, Zahl der Abende und
  dem letzten Abend (Tag, Anteil).
- `exerciseView(db, userId, exerciseId, timeZone)`: Übung, alle Abende mit Messung (Einträge mit dieser Übung, nicht im
  Papierkorb, in zeitlicher Folge), `exerciseVerdict`, beste längste Folge mit Schusszahl.
- `entryExercise(db, userId, entry, timeZone)`: für die Seite eines Eintrags die gewählte Übung, ihre Messung des
  Abends, `eveningVerdict` gegen die Einträge dieser Übung davor und die Übungen der Disziplin zur Wahl.

Gemeinsam: Die Scheiben eines Eintrags kommen über `linkData`/`entryCards` wie in `entryView`. Die Werte der Karten
über `resultGoalCards` (Familie, Zeitraum der Einträge, `warmup`, `excluded`, `series`) und `resultCardShots` nur bei
`above`. Eine Abfrage je Art, nicht je Eintrag. Client-Komponenten importieren aus `queries.ts` nur Typen (Regel des
Tagebuchs). Test gegen die Dev-Datenbank, ohne Mock: drei Einträge mit Übung, einer im Papierkorb, eine gelöste
Scheibe zählt nicht. Zwei Einträge am selben Tag mit derselben Übung sind zwei Abende (je Eintrag ein Punkt).

**B9 · Abschnitt „Übungen“ im Reiter „Ziele“.** `ExerciseList.tsx` unter `GoalList` in
`src/app/(app)/diary/goals/page.tsx`: Überschrift „Übungen“, je Übung eine Karte als Link (Name, Regel, Disziplin,
„8 Abende · zuletzt 77 % am 24.11.“), Leerzustand mit `EmptyState` und „Neue Übung“. Markup-Test in
`goal-components.test.tsx` oder neu `exercise-components.test.tsx`.

**B10 · Anlegen und Ändern.** `ExerciseForm.tsx` gesteuert (`value` + `onChange`) wie `GoalForm.tsx`; Felder aus B4,
Art als `Segmented`, Wertung als `Segmented` („Ganze“, „Zehntel“), Disziplin aus `goalFormFamilies`. Seiten
`/diary/exercises/new` (optional `?family=<slug>`) und `/diary/exercises/[id]/edit`, beide mit `requireDiary`,
`DiaryHeader current="goals"`, Raster `PAGE_SINGLE` mit `max-w-lg`. Feldfehler mit `getFieldError`, Toast nach dem
Speichern.

**B11 · Seite einer Übung.** `/diary/exercises/[id]` mit `ExerciseScreen.tsx`: Kopf (Name, Regel, Disziplin), Satz zu
„Gelingt sie öfter?“ aus `exerciseVerdict`, `ExerciseChart.tsx` (Anteil je Abend mit Wilson-Band, gebaut wie
`GoalChart.tsx` auf `ChartSlot`/`ChartSvg`, mit `ValuesTable`), Zeilen „Geübt: N Abende · M Schuss“ (bei Serien
„M Serien“), „Längste Folge: 14 auf 40 Schuss (24.11.)“ (nur `above`), Liste der Abende neueste oben, je Zeile Link auf
den Eintrag. Aktionen in `DetailActionBar`: „Bearbeiten“ (`Pencil`), „Löschen“ (`Trash2`, `DecisionDialog` mit den
Folgen aus `src/diary/consequences.ts`: Was passiert (in den Papierkorb, 30 Tage), was nicht (Einträge und Scheiben
bleiben, die Einträge zeigen die Übung nicht mehr), wie zurück (Papierkorb im Profil)), „Zurück“. Ein „?“ öffnet die
Hilfe „Übung“ (neu in `ANALYSIS_HELP`: Anteil, „sicher zwischen“, längste Folge nur bei gleicher Schusszahl, Urteil nur
mit Test).

**B12 · Die Übung im Eintrag.** `EntryExercise.tsx` in `EntryScreen.tsx` direkt nach dem Abschnitt Vorhaben, nur bei
Einträgen mit Scheiben und Disziplin:

- Wahl der Übung als `Segmented` mit „Keine Übung“ und den Übungen der Disziplin, mit Link „Neue Übung“
  (`/diary/exercises/new?family=<slug>`). Speichern über `saveEntryExercise`, Fehler als Text unter der Wahl.
- Mit Übung und Scheiben: großer Anteil („77 %“), „drüber, 92 von 120 Schuss“ bzw. „geschafft, 9 von 12 Serien“,
  „sicher zwischen 68 und 83 %“, je Scheibe eine Zeile („31 von 40 · längste Folge 11“, „–“ mit Grund), der Satz aus
  `eveningVerdict`, Link „Alle Abende dieser Übung ›“.
- Markup-Test: ohne Scheiben der Satz, mit Scheibe aus Summen „–“ mit Grund, die Zeile je Scheibe.

**B13 · Papierkorb, Export, Prüfung im Browser.** `trash.ts` zählt und listet Übungen wie Ziele (`DiaryTrashThing`),
`DiaryTrash.tsx` zeigt sie mit Zurückholen und endgültig Löschen, der Löschjob ruft `purgeExpiredExercises`.
`export.ts` exportiert `diaryExercise` und `exerciseId` der Einträge. `tools/pruefen-diary.ts`: Übung „Bleib drüber 9“
anlegen, im Eintrag eines Abends mit gemessenen Scheiben wählen, Anteil und Zeilen sehen, Seite der Übung öffnen,
löschen, im Papierkorb sehen; das Aufräumen am Ende löscht auch alle Übungen des Demo-Kontos.

**B14 · Doku (ADR von Hand, geschützt).**
- `adr-033.md`: Nachtrag „(1. Dezember 2026): Übungen (SP-2.8)“: Übung im Tagebuch, gemessen über die Scheiben des
  Eintrags, kein Anhaken je Scheibe (Lösen genügt), Grenze bleibt, Urteil nur mit Test. Diff an den User vor dem Commit.
- `spiegel-diary.md`: Abschnitt „Übungen“ (Modell, Seiten, Messung, Urteile, Papierkorb).
- `spiegel-statistics.md`: W7 „Gelingt die Übung öfter?“ (zwei Anteile, z-Test mit gepooltem Anteil, Mindestzahlen),
  Zeile 22 nach ADR-033 (Ziele und Übungen liegen im Tagebuch von Spiegel).
- `spiegel-vision.md` Zeile 40 ebenso.
- Roadmap SP-2.8: Status „erste Stufe erledigt (Bleib drüber, Serien-Ziel)“, offen: Soll-Schnitt (W5), Enge Gruppe,
  Zielwahrscheinlichkeit (W6), Meilensteine (R9), Erfolgsserien (T8).
- `apps/spiegel/CLAUDE.md`, Abschnitt Tagebuch: ein Satz zu **Übungen** (`src/diary/exercises/`, Messung über die
  Scheiben des Eintrags, `resultCardShots`).

## Test steps

1. `pnpm --filter @vereinsheim/shot-core test` (B1), `pnpm --filter spiegel test` (B3 bis B13).
2. `node .claude/vault-lint.mjs` nach A3 und B14.
3. `pnpm check` am Ende jedes Teils (A, dann B nach B8 und nach B14), nicht nach jedem Task.
4. Mutationen aus B1 und B5 einmal von Hand, mit Backup per `cp` und nicht über `git checkout`.
5. Skriptprüfung: `seed:own --demo`, dann `pnpm --filter spiegel pruefen --start --alle`, dann
   `seed:own --email christian@eiden.ch` in einem Befehl (Memory `demo-seed-restore-same-command`); vorher `lsof -i :3012`.

## Verification

- „Offen“ zeigt eine wartende Scheibe ohne Scheibenbild ohne Luftpistolen-Scheibe (Markup-Test).
- Im Browser (Demo-Konto, Telefon 390 px und Desktop, hell und dunkel): Übung anlegen, im Eintrag wählen, Anteil und
  Zeilen stimmen mit einer Rechnung von Hand an einer Scheibe überein; Seite der Übung mit Verlauf und Satz; Löschen
  fragt mit Folgen, Papierkorb holt zurück; keine seitliche Scrollbar, Felder 16 px.
- Die Grenze hält (`src/parts/boundary.test.ts` grün): Der Ergebnisteil importiert nichts aus `src/diary/`.
- Migration nur additiv; `projection-check` nicht nötig (keine neue `PROJECTION_VERSION`); keine neue Brücke.
- Gate grün, Vault gültig, Skriptprüfung grün bis auf bekannte, nicht berührte Befunde.
