# Spiegel: Scheibe „zählt nicht“

Branch: `feat/card-does-not-count`. PIV: Plan → Implement → Validate → Review. Konzept mit dem User abgestimmt am
18. November 2026 (Skizze im Gespräch).

## Context (warum)

Ein Schütze will eine Scheibe aus allen Zahlen nehmen, ohne sie zu löschen: etwa ein Techniktraining, bei dem das
Ergebnis nicht zählt. Die Scheibe soll sichtbar bleiben (Liste, eigene Analyse, Tagebuch), aber in keiner Statistik,
keinem Ziel und keinem Rekord auftauchen.

Spiegel kennt das schon für das Einschießen (`warmup`, SF-05): Es wird beim Lesen gesetzt und läuft durch Liste,
Start, Fortschritt, Vergleichen, Rekorde, Ziele und die Auswertung des Tagebuchs. „Zählt nicht“ nimmt denselben Weg.
Es gibt drei Unterschiede: Der Schütze setzt es selbst, es ist in der Datenbank gespeichert, und es gibt keinen
Schalter, mit dem es doch mitzählt.

**Name:** „zählt nicht“, Knöpfe „Nicht mitzählen“ und „Wieder mitzählen“. Nicht „ignorieren“: Das heißt in Spiegel
schon, dass ein Admin eine Disziplin ausblendet und ihre Scheiben ganz verschwinden (`ignoredAt`, `SHOWN_DISCIPLINE`).

## Entscheidungen (mit dem User)

1. **Bleibt:** die Scheibe in der Liste (Werte leise, Marke „zählt nicht“, kein Abstand), ihre ganze eigene Analyse,
   der Eintrag im Tagebuch, Teilen, Export, Blättern im Kontext.
2. **Fällt weg:** Fortschritt ganz (Verlauf, Liste, Umfang, Kalender, Zahlen, Rekorde, Trefferbild), Vergleichen über
   Zeiträume und „Wettkampf und Training“, die Form auf Start, Rekorde überall, Abstand zum Schnitt davor (auch als
   eine der fünf Scheiben davor), die Ziele des Tagebuchs, die Auswertung des Tagebuchs (Einflüsse, Selbstbild) und die
   Vorgaben der Ziele.
3. **Kein Schalter „auch mitzählen“.** Die Entscheidung trifft der Schütze an der Scheibe.
4. **Start:** Ein Abend nur aus solchen Scheiben steht wie jeder Abend da (gleicher Aufbau): große Zahl „–“, darunter
   leise „Zählt nicht“, kein Satz, keine neuen Rekorde, der kleine Verlauf ohne den Abend. Zählt nur ein Teil des
   Abends nicht, rechnet der Abend über die übrigen, die Kachel der Scheibe trägt „zählt nicht“.
5. **Zwei Scheiben direkt vergleichen** geht weiter (ausdrücklich gewählt). „Mit der Scheibe davor vergleichen“ springt
   über Scheiben, die nicht zählen.
6. **Umfang und Kalender** zählen sie auch nicht. Das Einschießen zählt dort mit. Die Scheibe zählt hier aber
   ausdrücklich gar nicht.
7. **Bedienung:** Zeile „Zahlen“ im Kasten „Diese Scheibe“ (nach „Disziplin“, vor „Teilen“), Rückfrage über
   `DecisionDialog` (§10, „Kein Knopf ohne Folge“). In der Metazeile steht „zählt nicht“ nach der Art. Die geteilte
   Seite nennt es nicht.
8. Keine Änderung an der Brücke, keine neue Projektion (`PROJECTION_VERSION` bleibt), kein Grund-Feld (das Warum gehört
   ins Tagebuch), mehrere auf einmal erst mit der Auswahl („Was noch fehlt“).

## Approach

- **Speichern:** `Card.excludedAt DateTime? @db.Timestamptz(3)` (null: zählt). Keine Spalte im Index nötig, die
  Übersichten lesen die Zeilen ohnehin.
- **Lesen:** `toOverview` setzt `excluded: true` an `OverviewCard` (über `ProjectedCard.excluded?: true`, wie
  `warmup` nie in der Projektion). Damit tragen es alle Wege, die über `ownerCards`/`familyCards` lesen (Start, Liste,
  Fortschritt, Vergleichen, Tagebuch).
- **Schutz im Fachkern:** `projectedValues` lässt `excluded` immer weg, `recordsInView` gibt für `excluded` false. Damit
  rechnen `pooledMean`, `projectedRecords`, die Abstände der Liste (`deltasBefore`) und alles auf Start ohne sie, ohne
  dass jeder Aufrufer daran denken muss. Dasselbe in `shot-ui/period/item.ts` (`itemValues`; `itemRecords` über
  `recordsInView`).
- **Ganz draußen** (wo die Scheibe nicht einmal erscheint): an der Grenze der App gefiltert, nicht im Modell, mit
  `counting` aus `apps/spiegel/src/lib/pages.ts`: Fortschritt (`progressPageData`), Vergleichen über Zeiträume und Art
  (`compare.ts`, die Liste `items`), Form auf Start (`formOf` in `start/model.ts` filtert selbst, weil sie im Paket
  liegt).
- **Sichtbar, aber leise:** Liste (`ListRow.excluded`), Start (Kachel und Block), Metazeile.
- **Einschießen bleibt, wie es ist:** `markWarmup` läuft weiter über alle Scheiben. Eine Probe vor einer Wertung, die
  nicht zählt, ist trotzdem Einschießen. Zählt eine Scheibe nicht und ist zugleich Einschießen, zeigt die Liste „zählt
  nicht“ (der stärkere Grund).

## Files to change (Implement)

Vorab (Hauptsession, nicht im Autopiloten; Schema und Migrationen sind geschützt):
- `apps/spiegel/prisma/schema.prisma`, neue Migration unter `apps/spiegel/prisma/migrations/`

Implement:
- `packages/shot-core/src/analysis/projection.ts` (+ `projection.test.ts`)
- `packages/shot-ui/src/period/item.ts`, `period/fromProjection.ts` (+ neuer `period/item.test.ts`)
- `packages/shot-ui/src/period/excluded.ts` (neu: `EXCLUDED_REASON`, `EXCLUDED_WORD`)
- `packages/shot-ui/src/list/evenings.ts`, `list/EveningList.tsx`, `list/KindMark.tsx` (+ Tests)
- `packages/shot-ui/src/start/model.ts`, `start/EveningBlock.tsx` (+ Tests)
- `packages/shot-ui/src/readout/cardMeta.ts` (+ Test)
- `apps/spiegel/src/lib/db/reads.ts` (`OVERVIEW_SELECT`, `toOverview`, `PAGE_CARD_SELECT`, `PageCard`, `sharedCard`,
  `previousInFamily`) (+ `reads.test.ts`)
- `apps/spiegel/src/lib/pages.ts` (`counting`)
- `apps/spiegel/src/lib/overview.ts`, `apps/spiegel/src/lib/compare.ts` (+ Tests)
- `apps/spiegel/src/lib/results-read.ts`, `apps/spiegel/src/diary/goals/measure.ts`,
  `apps/spiegel/src/diary/analysis/queries.ts` (+ Tests)
- `apps/spiegel/src/lib/card-count-actions.ts` (neu, + Test)
- `apps/spiegel/src/lib/admin/consequences.ts` (+ `consequences.test.ts`)
- `apps/spiegel/src/components/card/CardCounts.tsx` (neu), `CardActions.tsx`, `CardScreen.tsx` (+ Tests)
- `apps/spiegel/src/lib/export/results.ts`
- `apps/spiegel/tools/pruefen.ts` (eine Prüfung)
- Doku: `vault/spiegel/spiegel-navigation.md`, `vault/spiegel/spiegel-db-schema.md`, `vault/spiegel/spiegel-diary.md`,
  `vault/spiegel/spiegel-langzeit.md`, `packages/shot-core/CLAUDE.md`, `packages/shot-ui/CLAUDE.md`

## Required Docs (vor Implementierung lesen)

- `vault/conventions.md` §2 (Kasten „Diese Scheibe“, Bestätigungen), §10 („Kein Knopf ohne Folge“, „So schreiben wir“)
- `packages/shot-core/CLAUDE.md` (Regel „Projektion gleich Live-Rechnung“: neue Filterregel auch in
  `projectedValues`/`recordsInView`, mit Testscheibe)
- `packages/shot-ui/CLAUDE.md` (Übersichten auf der Projektion, Scheiben-Liste, Start)
- `vault/spiegel/spiegel-navigation.md` Abschnitte „Art der Scheibe“, „Seite einer Scheibe“, „Teilen per Link“
- `vault/spiegel/spiegel-diary.md` (Ziele, Auswertung, Schnittstelle `results-read`)
- `apps/spiegel/CLAUDE.md`

## Tasks

### V. Vorab in der Hauptsession: Spalte und Migration (User-OK, vor `/implement`)

In `model Card` nach `sharedAt`:

```prisma
  // vom Schützen gesetzt: die Scheibe zählt in keiner Zahl (Fortschritt, Rekorde, Start, Ziele, Auswertung), bleibt
  // aber in der Liste und auf ihrer Seite; null: zählt
  excludedAt        DateTime?       @db.Timestamptz(3)
```

Migration nach [[spiegel-dev-db-init-checksum]]: SQL über `prisma migrate diff` erzeugen (erwartet:
`ALTER TABLE "Card" ADD COLUMN "excludedAt" TIMESTAMPTZ(3);`), als `apps/spiegel/prisma/migrations/<ts>_card_excluded/
migration.sql` ablegen, mit `prisma migrate deploy` auf die Dev-DB anwenden, dann `pnpm --filter spiegel db:generate`.
Commit: `feat(spiegel): column for cards that do not count`.

### 1. Fachkern: `excluded` zählt nie

`packages/shot-core/src/analysis/projection.ts`:
- `ProjectedCard` bekommt nach `warmup`:
  `/** zählt nicht (vom Schützen, `Card.excludedAt`): beim Lesen gesetzt, nie gespeichert; zählt in keinem Wert und keinem Rekord, auch nicht mit `includeWarmup` */ excluded?: true`
- `projectedValues`: vor der Prüfung auf `warmup` `if (card.excluded) return []`.
- `recordsInView(card: { kind; warmup?: boolean; excluded?: boolean }, …)`: zuerst `if (card.excluded) return false`.
- Doku-Kommentare von `pooledMean`, `projectedValues`, `projectedRecords` nennen „zählt nicht“.

`projection.test.ts`: eine Testscheibe aus den vorhandenen Fixtures mit `excluded: true`:
`projectedValues` ohne sie (auch mit `includeWarmup: true`), `projectedRecords` ohne ihre Kandidaten (eine Scheibe, die
sonst einen Rekord hält, verliert ihn an die nächstbeste), `pooledMean` über die übrigen,
`recordsInView({ kind: "training", excluded: true }, { includeWarmup: true })` ist false. Gegenprobe: die Zeile in
`projectedValues` testweise entfernen, der Test wird rot (aus einer `cp`-Sicherung zurück, [[mutation-revert-backup]]).

### 2. Zeitraum: `PeriodItem.excluded`

- `packages/shot-ui/src/period/item.ts`: `PeriodItem.excluded?: true` (Kommentar: zählt nie, auch nicht mit
  `includeWarmup`); `itemValues` lässt es weg wie in Task 1; `itemRecords` hat es über `recordsInView`.
- `period/fromProjection.ts`: `...(card.excluded ? { excluded: true as const } : {})`.
- Neu `period/excluded.ts`:
  ```ts
  // Eine Scheibe, die nicht zählt (`excluded`): der Schütze hat sie aus allen Zahlen genommen. Ein Wort und ein Grund
  // für Liste, Start und die Seite der Scheibe.

  /** der Grund am „–“, wo eine Scheibe nicht zählt */
  export const EXCLUDED_REASON = "Zählt nicht"
  /** das Wort neben der Art (Liste, Start, Metazeile) */
  export const EXCLUDED_WORD = "zählt nicht"
  ```
  Export in `packages/shot-ui/package.json` direkt nach `"./period/warmup"`:
  `"./period/excluded": "./src/period/excluded.ts",`.
- Neu `period/item.test.ts`: `itemValues` und `itemRecords` ohne den Eintrag mit `excluded`, auch mit
  `includeWarmup: true`.

### 3. Scheiben-Liste

- `list/evenings.ts`: `ListRow.excluded?: true`. Für eine Scheibe mit `excluded` gilt `delta: null` mit Grund
  `EXCLUDED_REASON` (vor `WARMUP_REASON`, also `card.excluded ? EXCLUDED_REASON : card.warmup ? WARMUP_REASON : …`), und
  `...(card.excluded ? { excluded: true as const } : {})`. Die Abstände der übrigen rechnet `deltasBefore` schon ohne
  sie (Task 1), prüfen und sonst dort `!card.excluded` ergänzen.
- `list/EveningList.tsx`: Werte leise wie beim Einschießen (`row.warmup || row.excluded` an den drei Stellen
  `text-muted-foreground`), Name der Zeile `row.excluded ? "zählt nicht" : row.warmup ? "Einschießen, zählt nicht" :
  null`, `<KindMark kind warmup excluded />`.
- `list/KindMark.tsx`: Prop `excluded?: boolean`. Mit `excluded` steht statt „Probe“/„Einschießen“ das Wort
  `EXCLUDED_WORD` (über `narrowWord`, damit die Spalte am Telefon nicht breiter wird), auch beim Training ohne Zeichen;
  `title`/Screenreader `${KIND_TEXT[kind]}, zählt nicht`.
- Tests: `evenings.test.ts` (Zeile mit `excluded`, ihr Abstand null mit Grund, der Abstand der nächsten Scheibe rechnet
  ohne sie: Fixture so bauen, dass mit ihr ein anderer Abstand herauskäme), `KindMark.test.tsx` (Wort und Name; ein
  Training mit `excluded` zeigt das Wort), ein Markup-Test in `EveningList` falls vorhanden, sonst in `KindMark`.

### 4. Start

`start/model.ts`:
- `EveningBlock` bekommt `excluded: boolean` (Kommentar: jede Scheibe der Familie an diesem Abend zählt nicht).
- `periodBasis(...)` filtert `!c.card.warmup && !c.card.excluded`.
- `cardsBefore` zählt nur `!c.excluded`.
- `formOf`: `all.filter((c) => c.family === family && !c.card.excluded)`.
- `excluded: evening.every((card) => card.excluded === true)`.
- Mittel, Band, Streifen und Rekorde brauchen nichts Eigenes: Sie rechnen über `projectedValues`/`projectedRecords`
  (Task 1). Ist der ganze Abend draußen, sind `mean` null, `verdict` null, `records` leer und `strip` ohne `tonight`.

`start/EveningBlock.tsx`: mit `block.excluded` unter der großen Zahl „–“ eine leise Zeile
`<p data-evening-excluded className="text-[14px] text-muted-foreground">{EXCLUDED_REASON}</p>` an der Stelle des
Bezugs. Die Kachel einer Scheibe trägt im Namen und in der Zeile unter der Art `EXCLUDED_WORD` (wie `"Einschießen"`,
Zeilen 194 und 205; zählt sie nicht, steht das statt „Einschießen“).

Tests: `start/model.test.ts` (Abend nur aus Scheiben mit `excluded`: Block da, `excluded` true, `mean` null, keine
Rekorde, kein `tonight` im Streifen; halber Abend: `mean` über die übrigen; die Form ohne sie),
`EveningBlock.test.tsx` (Zeile `data-evening-excluded`, kein `data-evening-sentence`), `FormStrip.test.tsx` (Streifen
ohne `tonight` zeichnet ohne Fehler und ohne `data-tonight`).

### 5. Metazeile

`readout/cardMeta.ts`: `extra.excluded?: boolean`; mit ihm folgt `EXCLUDED_WORD` direkt auf die Art. Test in
`cardMeta.test.ts`.

### 6. Lesen in der App

`apps/spiegel/src/lib/db/reads.ts`:
- `OVERVIEW_SELECT` und `PAGE_CARD_SELECT`: `excludedAt: true`.
- `toOverview`: `...(row.excludedAt ? { excluded: true as const } : {})`.
- `PageCard`: `excluded: boolean` aus `excludedAt !== null`; `sharedCard` setzt `excluded: false` (die geteilte Seite
  nennt es nicht).
- `previousInFamily`: `where` um `excludedAt: null` ergänzen (Kommentar: springt über Scheiben, die nicht zählen).

`apps/spiegel/src/lib/pages.ts`: `export const counting = <T extends { excluded?: true }>(cards: readonly T[]) =>
cards.filter((card) => !card.excluded)` mit Kommentar (Fortschritt und Vergleichen über Zeiträume zeigen Scheiben, die
nicht zählen, gar nicht).

`apps/spiegel/src/lib/overview.ts` `progressPageData`: `counting(shown).filter((card) => card.family?.slug ===
option.value)`. Die Familien (`familiesOf(shown)`) bleiben aus allen gezeigten Scheiben.

`apps/spiegel/src/lib/compare.ts`: für `type: "kind"` und `type: "periods"` `const items =
counting(cards).map(fromProjection).sort(byStart)`. `type: "cards"` und `choicesOf` bleiben bei allen Scheiben.

`apps/spiegel/src/lib/export/results.ts`: `excludedAt: true` in die Auswahl, im Export als `excludedAt` (ISO oder
null), wie `sharedAt`.

Tests: `reads.test.ts` (`excluded` aus `excludedAt`; `previousInFamily` springt darüber), `overview.test.ts`
(Fortschritt ohne die Scheibe, Liste mit ihr), `compare.test.ts` (Zeiträume ohne sie, zwei Scheiben mit ihr). Tests
gegen die Dev-DB fassen nur eigene Zeilen an (Testanlage, conventions §9).

### 7. Tagebuch

`apps/spiegel/src/lib/results-read.ts`: `GoalCard` und `FormCard` bekommen `excluded: boolean` (`card.excluded ===
true`), Kommentar wie bei `warmup`. `resultGoalDefaults` filtert `!card.warmup && !card.excluded` (beide Stellen).
`ResultCard` bleibt ohne das Feld (der Eintrag zeigt seine Scheibe wie bisher).

`apps/spiegel/src/diary/goals/measure.ts:64`: `&& !card.warmup && !card.excluded`.
`apps/spiegel/src/diary/analysis/queries.ts:126`: `formCards.filter((card) => !card.warmup && !card.excluded)`.

Tests: `measure.test.ts` (eine Scheibe mit `excluded` zählt für kein Ziel), `results-read.test.ts` (Feld gesetzt,
Vorgaben ohne sie), Auswertung über die vorhandenen Tests der Abfrage.

### 8. Rückfrage und Action

`apps/spiegel/src/lib/admin/consequences.ts`, neben `cardShare`:

```ts
/** eine Scheibe aus allen Zahlen nehmen: sie bleibt in der Liste und im Tagebuch */
export function cardExclude({ evening }: { evening: string }): Decision {
  return {
    title: "Nicht mitzählen?",
    about: `Du nimmst die Scheibe vom ${spoken(evening)} aus deinen Zahlen.`,
    check: "Das passt für Scheiben, bei denen es nicht auf das Ergebnis ankam, etwa ein Techniktraining.",
    happens: [
      "Die Scheibe fehlt im Fortschritt, beim Vergleichen von Zeiträumen und in der Form auf Start.",
      "Sie hält keinen Rekord und zählt für kein Ziel und nicht in der Auswertung des Tagebuchs.",
    ],
    notHappening: [
      "Die Scheibe bleibt in der Liste, leise und mit „zählt nicht“.",
      "Ihre Seite zeigt weiter alle Schüsse und die ganze Analyse.",
      "Der Eintrag im Tagebuch bleibt.",
    ],
    undo: "Hier auf der Seite der Scheibe jederzeit „Wieder mitzählen“.",
    confirmLabel: "Nicht mitzählen",
    destructive: false,
  }
}

/** eine Scheibe wieder in die Zahlen nehmen */
export function cardInclude({ evening }: { evening: string }): Decision {
  return {
    title: "Wieder mitzählen?",
    about: `Die Scheibe vom ${spoken(evening)} zählt gerade nicht.`,
    happens: [
      "Die Scheibe zählt wieder im Fortschritt, beim Vergleichen, für Rekorde, Ziele und die Auswertung des Tagebuchs.",
    ],
    notHappening: ["An der Scheibe selbst ändert sich nichts."],
    undo: "Hier auf der Seite der Scheibe jederzeit „Nicht mitzählen“.",
    confirmLabel: "Wieder mitzählen",
    destructive: false,
  }
}
```

`consequences.test.ts`: beide Texte wie die übrigen festhalten (Wortlaut, keine `OLD_WORDS`, kein Semikolon). Der
Wortlaut oben gilt mit der Freigabe dieses Plans als Eintrag im Textbuch; der User überträgt ihn ins Textbuch Spiegel.

Neu `apps/spiegel/src/lib/card-count-actions.ts` nach dem Muster von `card-place-actions.ts`:

```ts
"use server"
// Ob eine Scheibe in den Zahlen zählt ([[spiegel-navigation]] „Zählt nicht“): nur eigene, sichtbare Scheiben, auch für
// Admins. Danach rechnet die Seite über `router.refresh()` neu.

/** die Scheibe aus den Zahlen nehmen (`counts: false`) oder wieder hinein */
export async function setCardCounts(cardId: string, counts: boolean): Promise<ActionResult>
```

Ablauf: `shooterId()` (sonst „Das geht gerade nicht. Lade die Seite neu.“), `typeof counts === "boolean"` (sonst „Das
ließ sich nicht speichern. Bitte lade die Seite neu.“), `isCardIdInput`, dann `db.card.updateMany({ where: { id:
cardId, ownerId, ...VISIBLE_CARD }, data: { excludedAt: counts ? null : new Date() } })`. Ist `count` 0: „Diese
Scheibe gibt es nicht mehr.“ Ein Fehler: „Das ließ sich nicht speichern.“ Ein zweites „Nicht mitzählen“ setzt den
Zeitpunkt neu, das ist harmlos.

`card-count-actions.test.ts` nach `card-kind-actions.test.ts` (Testanlage, `generateSeason`): eigene Scheibe aus und
wieder an, fremde Scheibe ändert nichts, eine im Papierkorb „gibt es nicht mehr“, ohne Sitzung kein Schreiben, `counts`
kein Boolean gibt den Fehler.

### 9. Zeile „Zahlen“ auf der Seite der Scheibe

Neu `apps/spiegel/src/components/card/CardCounts.tsx` nach dem Muster von `ShareCard` (`ActionRow`, `DecisionDialog`,
`useTransition`, `router.refresh()`, Fehler als `role="alert"` an der Zeile):
- `title="Zahlen"`, `state`: zählt → „Zählt im Fortschritt, für Rekorde und Ziele.“; zählt nicht → „Zählt nicht. Die
  Scheibe bleibt in der Liste und im Tagebuch.“
- Knopf (Klassen wie `ShareCard`, `text-foreground hover:bg-surface-2`): „Nicht mitzählen“ mit Symbol `CircleSlash`
  bzw. „Wieder mitzählen“ mit `CircleCheck` (lucide); während der Aktion „Nicht mitzählen…“ / „Wieder mitzählen…“
  (U+2026). `aria-label` „Scheibe nicht mitzählen“ / „Scheibe wieder mitzählen“.
- Rückfrage `cardExclude` bzw. `cardInclude` mit `evening: when`.
- `data-card-counts`, `data-excluded={excluded || undefined}`.

`CardActions.tsx`: Prop `excluded: boolean`, `<CardCounts cardId when excluded />` zwischen `CardDiscipline` und
`ShareCard`; Doku-Kommentar ergänzen.
`CardScreen.tsx`: `card.excluded` an `CardActions` und an `cardMeta(..., { ..., excluded: card.excluded })` (nur auf
der eigenen Seite, die geteilte bekommt `false` aus `sharedCard`).
Tests: `CardActions.test.tsx` (Zeile da, Reihenfolge Disziplin → Zahlen → Teilen, Zustandstext je Fall).

### 10. Skriptprüfung

`apps/spiegel/tools/pruefen.ts`, neue Prüfung „Zählt nicht“: auf einer eigenen Scheibe „Nicht mitzählen“, die
Rückfrage bestätigen, die Metazeile nennt „zählt nicht“, die Liste zeigt die Zeile mit „zählt nicht“ und ohne Abstand,
der Fortschritt hat einen Eintrag weniger (Zahl im Kopf), dann „Wieder mitzählen“ und der alte Stand ist zurück. Am
Ende immer zurückstellen (auch im Fehlerfall, `finally`), damit die Dev-Daten unverändert bleiben.

### 11. Doku

- `vault/spiegel/spiegel-navigation.md`: neuer Abschnitt „Zählt nicht“ nach „Art und Wertung als Symbole“ (Entscheidungen
  1 bis 8 oben, Stand 18. November 2026); „Seite einer Scheibe“ nennt die Zeile „Zahlen“ im Kasten; `keywords:` um
  „zählt nicht nicht mitzählen ausnehmen techniktraining excludedAt“ ergänzen.
- `vault/spiegel/spiegel-db-schema.md`: `Card.excludedAt` und die Regel beim Lesen (`toOverview` → `excluded`,
  `counting`, `previousInFamily`).
- `vault/spiegel/spiegel-diary.md`: Ziele und Auswertung zählen Scheiben mit `excluded` nicht, der Eintrag bleibt.
- `vault/spiegel/spiegel-langzeit.md`: der Fortschritt zeigt sie nicht, auch nicht in Umfang und Kalender.
- `packages/shot-core/CLAUDE.md`: `ProjectedCard.excluded` in der Zeile `projection` und in der Regel „Projektion
  gleich Live-Rechnung“.
- `packages/shot-ui/CLAUDE.md`: `period/excluded` in der Tabelle, `KindMark` (`excluded`), Liste und Start (Satz zu
  „zählt nicht“).
- Prettier nicht auf `vault/` (conventions §9), danach `vault-lint` grün.

## Test steps

1. `pnpm check` grün (lint, format:check, test, tsc, next build).
2. `pnpm --filter spiegel pruefen --start` grün, mit der neuen Prüfung „Zählt nicht“ ([[pruefen-first-run-abort]]:
   nach dem ersten Abbruch einmal wiederholen).
3. Gegenproben aus Task 1 und 3 (Mutation, Test wird rot).

## Validate (mit dem Dev-Server, Bericht in `reports/2026-11-18-card-does-not-count.md`)

Datenlage vorher abgleichen (conventions §9): eine Scheibe mitten in einem Abend mit mehreren Scheiben, ein Abend mit
nur einer Scheibe (für Start), eine Scheibe, die einen Rekord hält.

- Seite der Scheibe: Zeile „Zahlen“, Rückfrage mit dem Text oben, Metazeile „zählt nicht“, Analyse unverändert, am
  Telefon (390 und 360 px) ohne Überbreite.
- Liste: Zeile leise mit „zählt nicht“, Abstand „–“ mit Grund, der Abstand der nächsten Scheibe hat sich geändert.
- Start: halber Abend rechnet über die übrigen, ganzer Abend „–“ mit „Zählt nicht“, kein Satz, keine Rekorde.
- Fortschritt: Zahl der Scheiben eins weniger, Rekord wandert zur nächstbesten Scheibe, Umfang ohne ihre Schüsse.
- Vergleichen: Zeiträume ohne sie, zwei Scheiben mit ihr wählbar.
- Tagebuch: Eintrag zur Scheibe unverändert, ein Ziel des Abends zählt sie nicht.
- Geteilte Seite: kein „zählt nicht“.
- Am Ende alles zurück auf „mitzählen“.

## Verification (Erfolgskriterium)

Eine Scheibe mit „Nicht mitzählen“ steht in Liste, auf ihrer Seite und im Tagebuch, und keine Zahl in Fortschritt,
Vergleichen über Zeiträume, Start (Form, Satz, Rekorde), Rekorden, Zielen und Auswertung des Tagebuchs ändert sich durch
sie. „Wieder mitzählen“ stellt alles her. Brücke, Projektion und Admin-Zahlen bleiben unverändert.

## Zurückgestellt

- Mehrere Scheiben auf einmal (braucht die Auswahl, „Was noch fehlt“ in [[spiegel-navigation]]).
- „Nicht mitzählen“ schon beim Bestätigen in „Offen“.
- Ein Filter „nur Scheiben, die nicht zählen“ in der Liste.
