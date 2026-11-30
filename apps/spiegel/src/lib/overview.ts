import { patternVerdicts } from "@vereinsheim/shot-core/analysis"
import { projectedUsual, type CardMark } from "@vereinsheim/shot-core/projection"
import { cardListModel, type CardListModel } from "@vereinsheim/shot-ui/list/evenings"
import { periodStateFromRoute } from "@vereinsheim/shot-ui/nav/navigate"
import type { ListQuery, ProgressQuery } from "@vereinsheim/shot-ui/nav/routes"
import { DEFAULT_CHOICE, inRange, resolveRange } from "@vereinsheim/shot-ui/period/calendar"
import { fromProjection } from "@vereinsheim/shot-ui/period/fromProjection"
import { itemUsual, type PeriodItem } from "@vereinsheim/shot-ui/period/item"
import {
  lightPeriodModel,
  patternIds,
  periodModel,
  type PeriodModel,
} from "@vereinsheim/shot-ui/period/model"
import {
  ownPattern,
  type OwnPattern,
  type OwnPatternInput,
} from "@vereinsheim/shot-ui/period/ownPattern"
import type { PeriodState } from "@vereinsheim/shot-ui/period/state"
import { markWarmup } from "@vereinsheim/shot-ui/period/warmup"
import { startModel, type StartModel } from "@vereinsheim/shot-ui/start/model"

import type { Scoring } from "@vereinsheim/shot-core/metrics"

import type { Db } from "@/lib/db"
import {
  familyScorings,
  marksOfCards,
  ownerCards,
  patternCardsOf,
  type OverviewCard,
} from "@/lib/db/reads"
import type { PageContext } from "@/lib/page-context"
import { counting, familiesOf, listable, withFamily, type FamilyOption } from "@/lib/pages"
import { familyScoringOf } from "@/lib/scoring"

// Was Start, Liste und Fortschritt auf dem Server rechnen (ADR-031): die eigenen Scheiben mit Projektion lesen, das
// Modell aus `shot-ui` rechnen, die Lagen der gezeigten Scheiben lesen. Die Seiten und die Messung (`tools/measure.ts`)
// rufen dieselben Funktionen; an den Browser geht nur, was sie zurückgeben. Jede Familie rechnet in ihrer Wertung:
// gespeichert, sonst die häufigste ihrer Scheiben.

type Context = Pick<PageContext, "timeZone" | "nowMs" | "named">

/**
 * die eigenen Scheiben, die die Übersichten zeigen können, mit dem Einschießen des Abends in `timeZone` (`markWarmup`:
 * beim Lesen, eine gelöschte oder wartende Wertung macht keins), und die Wertung je Familie (auch für Vergleichen)
 */
export async function overviewCards(
  db: Db,
  ownerId: string,
  timeZone: string
): Promise<{ shown: OverviewCard[]; scoringOf: (family: string) => Scoring }> {
  const [cards, saved] = await Promise.all([
    ownerCards(db, { ownerId }),
    familyScorings(db, ownerId),
  ])
  const shown = markWarmup(listable(cards), {
    timeZone,
    familyOf: (card) => card.family?.slug ?? null,
  })
  const scoringOf = (family: string) =>
    familyScoringOf(
      shown.filter((card) => card.family?.slug === family).map((card) => card.scoring),
      saved[family] ?? null
    )
  return { shown, scoringOf }
}

/**
 * „Dein Muster“ über die Scheiben eines Zeitraums (`ownPattern`): Form und Lage urteilen wie das Trefferbild, über
 * dieselben Scheiben (`patternIds`) und ihre gespeicherten Lagen. Unter der Mindestzahl steht der Satz schon ohne die
 * Lagen fest, dann liest die Seite sie nicht.
 */
async function ownPatternOf(
  db: Db,
  ownerId: string,
  input: Omit<OwnPatternInput, "verdicts"> & { items: readonly PeriodItem[] }
): Promise<OwnPattern> {
  const few = ownPattern({ ...input, verdicts: patternVerdicts([]) })
  if (few.reason) return few
  const ids = patternIds({ cards: [...input.items] }, input.includeWarmup)
  return ownPattern({
    ...input,
    verdicts: patternVerdicts(await patternCardsOf(db, { ownerId, ids })),
  })
}

/** „Dein Muster“ auf Start: für welche Familie es gilt (die der Form) */
export interface StartPattern {
  family: string
  own: OwnPattern
}

/**
 * Start: der letzte Abend je Familie und die Form, jeder Block in der Wertung seiner Familie; die Lagen des Abends.
 * Dazu „Dein Muster“ der Familie der Form über die letzten 90 Tage (`pattern`, null ohne Scheiben), in ihrer Wertung
 * und auf ihre übliche Schusszahl gerechnet; Scheiben, die nicht zählen, fehlen wie im Fortschritt.
 */
export async function startPageData(
  db: Db,
  ownerId: string,
  context: Context
): Promise<{
  model: StartModel
  marks: Record<string, CardMark[]>
  families: FamilyOption[]
  pattern: StartPattern | null
}> {
  const { shown, scoringOf } = await overviewCards(db, ownerId, context.timeZone)
  const families = familiesOf(shown)
  const model = startModel({
    cards: withFamily(shown),
    timeZone: context.timeZone,
    nowMs: context.nowMs,
    named: context.named,
    scoringOf,
    family: families[0]?.value ?? "",
  })
  const ids = model.blocks.flatMap((block) => block.rows.map((row) => row.id))
  const [marks, pattern] = await Promise.all([
    marksOfCards(db, { ownerId, ids }),
    startPattern(db, ownerId, model.form?.family ?? null, { shown, scoringOf, context }),
  ])
  return { model, marks, families, pattern }
}

async function startPattern(
  db: Db,
  ownerId: string,
  family: string | null,
  {
    shown,
    scoringOf,
    context,
  }: { shown: readonly OverviewCard[]; scoringOf: (family: string) => Scoring; context: Context }
): Promise<StartPattern | null> {
  if (family === null) return null
  const cards = counting(shown).filter((card) => card.family?.slug === family)
  const scoring = scoringOf(family)
  const range = resolveRange(DEFAULT_CHOICE, { ...context, firstMs: null })
  const own = await ownPatternOf(db, ownerId, {
    items: cards.filter((card) => inRange(card.startedAtMs, range)).map(fromProjection),
    scoring,
    includeWarmup: false,
    usual: projectedUsual(cards, scoring, context.nowMs).shots,
  })
  return { family, own }
}

/**
 * Liste: die Scheiben einer Familie nach Abend mit den Filtern der Adresse, Ø und Abstand in der Wertung der Familie
 * (`model.scoring`); ohne Familie in der Adresse, oder einer ohne eigene Scheiben, die der neuesten Scheibe. `list` ist
 * null ohne Scheiben.
 */
export async function listPageData(
  db: Db,
  ownerId: string,
  query: ListQuery,
  context: Context
): Promise<{
  list: { model: CardListModel; marks: Record<string, CardMark[]>; option: FamilyOption } | null
  families: FamilyOption[]
}> {
  const { shown, scoringOf } = await overviewCards(db, ownerId, context.timeZone)
  const families = familiesOf(shown)
  const option = families.find((f) => f.value === query.family) ?? families[0]
  if (!option) return { list: null, families }
  const model = cardListModel(
    withFamily(shown),
    { ...query, family: option.value },
    {
      timeZone: context.timeZone,
      nowMs: context.nowMs,
      named: context.named,
      scoring: scoringOf(option.value),
    }
  )
  const ids = model.evenings.flatMap((evening) => evening.rows.map((row) => row.id))
  return { list: { model, marks: await marksOfCards(db, { ownerId, ids }), option }, families }
}

/**
 * Fortschritt: die Seite eines Zeitraums über die eigenen Scheiben einer Familie, in der Wertung der Familie (ein
 * `scoring` in der Adresse gilt nicht); ohne Familie in der Adresse, oder einer ohne eigene Scheiben, die der neuesten
 * Scheibe. Scheiben, die nicht zählen, fehlen ganz (`counting`). Das Modell leicht für den Browser
 * (`lightPeriodModel`), dazu die Lagen der Scheibe, die die Ablesung zeigt, und „Dein Muster“ des Zeitraums (`own`), auf
 * die übliche Schusszahl der Familie gerechnet. `progress` ist null ohne Scheiben.
 */
export async function progressPageData(
  db: Db,
  ownerId: string,
  query: ProgressQuery,
  context: Context
): Promise<{
  progress: {
    model: PeriodModel
    state: PeriodState
    marks: Record<string, CardMark[]>
    own: OwnPattern
  } | null
  families: FamilyOption[]
}> {
  const { shown, scoringOf } = await overviewCards(db, ownerId, context.timeZone)
  const families = familiesOf(shown)
  const option = families.find((f) => f.value === query.family) ?? families[0]
  if (!option) return { progress: null, families }
  const state: PeriodState = {
    ...periodStateFromRoute({ page: "progress", query, section: null }, option.value),
    family: option.value,
    scoring: scoringOf(option.value),
  }
  const items = counting(shown)
    .filter((card) => card.family?.slug === option.value)
    .map(fromProjection)
  const full = periodModel({
    items,
    state,
    nowMs: context.nowMs,
    timeZone: context.timeZone,
    named: context.named,
  })
  const model = lightPeriodModel(full)
  const readingId = model.reading?.card.id
  const [marks, own] = await Promise.all([
    readingId ? marksOfCards(db, { ownerId, ids: [readingId] }) : {},
    ownPatternOf(db, ownerId, {
      // die Scheiben des Zeitraums; die übliche Schusszahl gilt über die ganze Familie
      items: full.cards,
      scoring: state.scoring,
      includeWarmup: state.includeWarmup,
      usual: itemUsual(items, state.scoring, context.nowMs, {
        includeWarmup: state.includeWarmup,
      }).shots,
    }),
  ])
  return { progress: { model, state, marks, own }, families }
}
