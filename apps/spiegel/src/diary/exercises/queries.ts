// Was die Seiten der Übungen lesen: die Liste im Reiter „Ziele“, die Seite einer Übung, die Übung im Eintrag und das
// Formular. Gemessen werden die Scheiben der Einträge mit dieser Übung (`cardsOfEntries`); Schüsse und Serien kommen
// über die Schnittstelle des Ergebnisteils. Lesen schreibt nie. Client-Komponenten importieren hieraus nur Typen.

import type { Db } from "@/lib/db"
import {
  resultCardShots,
  resultFamilies,
  resultSeriesOfCards,
  type ResultCard,
} from "@/lib/results-read"

import { cardsOfEntries, type Family } from "../queries"
import { dayOfDate } from "../validation"
import {
  eveningVerdict,
  exerciseVerdict,
  measureEvening,
  type ExerciseEvening,
  type ExerciseRule,
} from "./measure"
import { EXERCISE_TEXTS, millimeterText, thresholdText } from "./texts"
import { storedExercise, type ExerciseData, type ExerciseKind } from "./validation"

const EXERCISE_SELECT = {
  id: true,
  name: true,
  kind: true,
  familyId: true,
  threshold: true,
  scoring: true,
  seriesShots: true,
  cardShots: true,
  note: true,
} as const

type ExerciseRow = {
  id: string
  name: string
  kind: ExerciseKind
  familyId: number
  threshold: { toString(): string }
  scoring: "rings" | "decimal"
  seriesShots: number | null
  cardShots: number | null
  note: string | null
}

const ruleOf = (data: ExerciseData): ExerciseRule => ({
  kind: data.kind,
  threshold: data.threshold,
  scoring: data.scoring,
  seriesShots: data.seriesShots,
  cardShots: data.cardShots,
})

/** die Regel als Zeile („jeder Schuss ≥ 9“, „Scheibe ≥ 370 (40 Schuss)“, „Streuung je Serie ≤ 6,0 mm (10 Schuss)“) */
export const ruleText = (data: ExerciseData) =>
  EXERCISE_TEXTS.rule(
    data.kind,
    data.kind === "group"
      ? millimeterText(data.threshold)
      : thresholdText(data.threshold, data.scoring),
    data.kind === "target" ? data.cardShots : data.seriesShots
  )

/**
 * Die Abende der Übungen: je Eintrag mit einer dieser Übungen (nicht im Papierkorb) die Messung seiner Scheiben, nach
 * Übung in zeitlicher Folge. Schüsse liest es für „Bleib drüber“, Soll-Schnitt und Enge Gruppe, Serien nur fürs
 * Serien-Ziel, je in einer Abfrage.
 */
async function eveningsOf(
  db: Db,
  userId: string,
  timeZone: string,
  exercises: readonly (ExerciseData & { id: string })[]
): Promise<Map<string, ExerciseEvening[]>> {
  const result = new Map<string, ExerciseEvening[]>(exercises.map((e) => [e.id, []]))
  if (!exercises.length) return result
  const entries = await db.diaryEntry.findMany({
    where: { userId, deletedAt: null, exerciseId: { in: exercises.map((e) => e.id) } },
    orderBy: [{ day: "asc" }, { createdAt: "asc" }],
    select: { id: true, day: true, exerciseId: true },
  })
  if (!entries.length) return result
  const byEntry = await cardsOfEntries(db, userId, timeZone)
  const kindOf = new Map(exercises.map((e) => [e.id, e.kind]))
  const idsOf = (kinds: readonly ExerciseKind[]) =>
    entries
      .filter((entry) => kinds.includes(kindOf.get(entry.exerciseId!)!))
      .flatMap((entry) => (byEntry.get(entry.id) ?? []).map((card) => card.id))
  const [shots, series] = await Promise.all([
    resultCardShots(db, { ownerId: userId, ids: idsOf(["above", "target", "group"]) }),
    resultSeriesOfCards(db, { ownerId: userId, ids: idsOf(["series"]) }),
  ])
  const ruleById = new Map(exercises.map((e) => [e.id, ruleOf(e)]))
  for (const entry of entries) {
    const cards: ResultCard[] = byEntry.get(entry.id) ?? []
    const evening = measureEvening(
      ruleById.get(entry.exerciseId!)!,
      cards.map((card) => ({
        id: card.id,
        startedAtMs: card.startedAtMs,
        warmup: card.warmup,
        excluded: card.excluded,
        shots: shots[card.id] ?? [],
        series: series[card.id] ?? null,
        printedShots: card.shots,
        totals: card.totals,
      })),
      { entryId: entry.id, day: dayOfDate(entry.day) }
    )
    result.get(entry.exerciseId!)!.push(evening)
  }
  return result
}

const toData = (row: ExerciseRow) => ({ id: row.id, ...storedExercise(row) })

export interface ExerciseSummary {
  id: string
  name: string
  kind: ExerciseKind
  rule: string
  family: Family | null
  /** Abende mit Gezähltem */
  evenings: number
  /** der jüngste Abend mit Gezähltem */
  last: { day: string; rate: number } | null
}

/** die eigenen Übungen ohne Papierkorb, nach Disziplin und Name, je mit dem jüngsten Abend */
export async function exerciseList(
  db: Db,
  userId: string,
  timeZone: string
): Promise<ExerciseSummary[]> {
  const rows = (await db.diaryExercise.findMany({
    where: { userId, deletedAt: null },
    orderBy: [{ familyId: "asc" }, { name: "asc" }],
    select: EXERCISE_SELECT,
  })) as ExerciseRow[]
  const data = rows.map(toData)
  const [evenings, families] = await Promise.all([
    eveningsOf(db, userId, timeZone, data),
    resultFamilies(db, userId),
  ])
  const familyOf = new Map(families.map((family) => [family.id, family]))
  return data.map((exercise) => {
    const counted = (evenings.get(exercise.id) ?? []).filter((e) => e.rate !== null)
    const last = counted.at(-1)
    return {
      id: exercise.id,
      name: exercise.name,
      kind: exercise.kind,
      rule: ruleText(exercise),
      family: familyOf.get(exercise.familyId) ?? null,
      evenings: counted.length,
      last: last ? { day: last.day, rate: last.rate! } : null,
    }
  })
}

export interface ExerciseView extends ExerciseSummary {
  data: ExerciseData
  /** alle Abende in zeitlicher Folge, auch ohne Gezähltes */
  all: ExerciseEvening[]
  verdict: ReturnType<typeof exerciseVerdict>
  /** gezählte Schüsse bzw. Serien über alle Abende */
  n: number
  /** die längste Folge über alle Abende, nur „Bleib drüber“ */
  bestRun: { length: number; shots: number; day: string } | null
  /** Soll-Schnitt: Mittel der Schüsse „außer Reichweite“ über alle verfehlten Scheiben; sonst null */
  outOfReach: number | null
  /** Enge Gruppe: Mittel der Streuung über alle gezählten Serien in mm; sonst null */
  spread: number | null
}

/** die Seite einer eigenen Übung, nicht im Papierkorb; sonst null */
export async function exerciseView(
  db: Db,
  userId: string,
  exerciseId: string,
  timeZone: string
): Promise<ExerciseView | null> {
  const row = (await db.diaryExercise.findFirst({
    where: { id: exerciseId, userId, deletedAt: null },
    select: EXERCISE_SELECT,
  })) as ExerciseRow | null
  if (!row) return null
  const data = toData(row)
  const [evenings, families] = await Promise.all([
    eveningsOf(db, userId, timeZone, [data]),
    resultFamilies(db, userId),
  ])
  const all = evenings.get(data.id) ?? []
  const counted = all.filter((e) => e.rate !== null)
  let bestRun: ExerciseView["bestRun"] = null
  for (const evening of counted)
    if (evening.bestRun && (!bestRun || evening.bestRun.length > bestRun.length))
      bestRun = { ...evening.bestRun, day: evening.day }
  const last = counted.at(-1)
  const cards = all.flatMap((evening) => evening.cards)
  const mean = (values: readonly number[]) =>
    values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null
  return {
    id: data.id,
    name: data.name,
    kind: data.kind,
    rule: ruleText(data),
    family: families.find((family) => family.id === data.familyId) ?? null,
    evenings: counted.length,
    last: last ? { day: last.day, rate: last.rate! } : null,
    data,
    all,
    verdict: exerciseVerdict(ruleOf(data), all),
    n: counted.reduce((sum, evening) => sum + evening.n, 0),
    bestRun,
    outOfReach: mean(cards.flatMap((card) => (card.outOfReach === null ? [] : [card.outOfReach]))),
    spread: mean(cards.flatMap((card) => card.seriesSpreads)),
  }
}

export interface EntryExerciseView {
  /** die Übungen der Disziplin des Eintrags zur Wahl */
  options: { id: string; name: string; rule: string }[]
  /** die gewählte Übung; null ohne oder wenn sie im Papierkorb liegt */
  chosen: {
    id: string
    name: string
    kind: ExerciseKind
    rule: string
    seriesShots: number | null
    scoring: "rings" | "decimal"
  } | null
  /** die Messung dieses Eintrags; null ohne Übung */
  evening: ExerciseEvening | null
  verdict: ReturnType<typeof eveningVerdict> | null
}

/** die Übung eines Eintrags mit Scheiben: Wahl, Messung des Abends und Urteil gegen die Abende davor */
export async function entryExercise(
  db: Db,
  userId: string,
  entry: { id: string; familyId: number | null; exerciseId: string | null },
  timeZone: string
): Promise<EntryExerciseView> {
  if (entry.familyId === null) return { options: [], chosen: null, evening: null, verdict: null }
  const rows = (await db.diaryExercise.findMany({
    where: { userId, deletedAt: null, familyId: entry.familyId },
    orderBy: { name: "asc" },
    select: EXERCISE_SELECT,
  })) as ExerciseRow[]
  const data = rows.map(toData)
  const options = data.map((e) => ({ id: e.id, name: e.name, rule: ruleText(e) }))
  const chosen = data.find((e) => e.id === entry.exerciseId)
  if (!chosen) return { options, chosen: null, evening: null, verdict: null }
  const all = (await eveningsOf(db, userId, timeZone, [chosen])).get(chosen.id) ?? []
  const at = all.findIndex((evening) => evening.entryId === entry.id)
  const evening = all[at] ?? null
  return {
    options,
    chosen: {
      id: chosen.id,
      name: chosen.name,
      kind: chosen.kind,
      rule: ruleText(chosen),
      seriesShots: chosen.seriesShots,
      scoring: chosen.scoring,
    },
    evening,
    verdict:
      evening && evening.rate !== null
        ? eveningVerdict(ruleOf(chosen), evening, all.slice(0, at))
        : null,
  }
}

/** eine eigene Übung zum Ändern, nicht im Papierkorb, mit der Zahl der Einträge, die sie gewählt haben; sonst null */
export async function exerciseForEdit(
  db: Db,
  userId: string,
  exerciseId: string
): Promise<(ExerciseData & { id: string; entries: number }) | null> {
  const row = (await db.diaryExercise.findFirst({
    where: { id: exerciseId, userId, deletedAt: null },
    select: EXERCISE_SELECT,
  })) as ExerciseRow | null
  if (!row) return null
  // auch Einträge im Papierkorb: auch sie verlieren die Übung beim Wechsel der Disziplin
  const entries = await db.diaryEntry.count({ where: { userId, exerciseId } })
  return { ...toData(row), entries }
}
