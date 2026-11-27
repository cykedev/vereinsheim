// Der Prüfkatalog eines Ausdrucks: benannte Plausibilitätsprüfungen der gelesenen Werte gegen alles, was der Ausdruck
// sonst noch druckt ([[meyton-printout]] „Werte lesen“). Jede Prüfung sagt `pass`, `fail` oder `absent` (nicht gedruckt
// oder nicht lesbar). Sie gehört zu einem Teil: `core` (Schusswerte, Serien, Summen, Zähler) oder `positions`
// (Trefferbild, Teiler). Wie aus den Ergebnissen eine Lesung wird, entscheidet `printoutReading`.
//
// Rein, ohne pdf.js.

import type { ListParts, SumNotation, SumParts } from "./notation"
import type { PrintedNumber, PrintedSum, PrintoutValues, SeriesValues } from "./types"

/** in der Folge, in der sie laufen; die erste mit `fail` im Kern ist der Grund einer Ablehnung */
export const CHECK_IDS = [
  "shots",
  "mode",
  "shotValue",
  "pages",
  "series",
  "notation",
  "seriesSums",
  "seriesList",
  "result",
  "counts",
  "innerTens",
  "marks",
  "teilerRefs",
] as const

export type CheckId = (typeof CHECK_IDS)[number]
export type CheckOutcome = "pass" | "fail" | "absent"
export type CheckPart = "core" | "positions"

export interface CheckResult {
  id: CheckId
  part: CheckPart
  outcome: CheckOutcome
}

const PART: Readonly<Record<CheckId, CheckPart>> = {
  shots: "core",
  mode: "core",
  shotValue: "core",
  pages: "core",
  series: "core",
  notation: "core",
  seriesSums: "core",
  seriesList: "core",
  result: "core",
  counts: "core",
  innerTens: "core",
  marks: "positions",
  teilerRefs: "positions",
}

/** Prüfungen, deren `pass` die Werte gegen eine zweite Angabe bestätigt */
export const CONFIRMING: ReadonlySet<CheckId> = new Set([
  "seriesSums",
  "seriesList",
  "result",
  "counts",
  "marks",
])

/** wie gedruckte Summen gedeutet werden (`notation.ts`) */
export interface SumInterpreter {
  notation: SumNotation
  sum(sum: PrintedSum | null): SumParts | "invalid" | null
  list(list: readonly PrintedNumber[] | null): ListParts | "invalid" | null
}

export const PROBE_MODES: ReadonlySet<string> = new Set(["Probe", "Vorbereitung/Probe"])
export const SCORED_MODE = "Wertung"
const MAX_VALUE = 109
const INNER_TEN_FROM = 100

/** Ring eines Werts wie bei Meyton: die ganze Zahl, höchstens 10 */
export const ringOf = (decimalTenths: number) => Math.min(10, Math.floor(decimalTenths / 10))

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
const sameList = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((value, i) => value === b[i])

/** Ringe und Zehntel der Werte, wie Meyton sie summiert */
export function totals(values: readonly number[]) {
  return { rings: sum(values.map(ringOf)), decimalTenths: sum(values) }
}

export const valuesOfSeries = (series: SeriesValues) => series.shots.map((shot) => shot.value)

/**
 * Welche gedruckten Serien die Bilder je Serie tragen: alle oder nur die mit Schüssen. Ohne Bilder je Serie leer; null,
 * wenn keine Zuordnung passt.
 */
export function picturedSeries(
  values: PrintoutValues,
  withShots: readonly SeriesValues[]
): readonly SeriesValues[] | null {
  const perSeries = values.pictures.slice(1)
  if (perSeries.length === 0) return []
  for (const candidate of [values.series, withShots]) {
    if (
      candidate.length === perSeries.length &&
      candidate.every((series, i) => perSeries[i].holes.length === series.shots.length)
    )
      return candidate
  }
  return null
}

/** im Modus Probe druckt Meyton 0 statt eines Ergebnisses: dieser Teil gilt als nicht gedruckt */
function withoutPlaceholder(parts: SumParts, probe: boolean): SumParts {
  if (!probe) return parts
  return {
    rings: parts.rings === 0 ? null : parts.rings,
    tenths: parts.tenths === 0 ? null : parts.tenths,
  }
}

/** eine gedeutete Summe gegen die Werte: `absent`, wenn kein Teil lesbar ist */
function sumOutcome(
  printed: SumParts | "invalid" | null,
  values: readonly number[],
  probe: boolean
): CheckOutcome {
  if (printed === null || printed === "invalid") return "absent"
  const parts = withoutPlaceholder(printed, probe && values.length > 0)
  if (parts.rings === null && parts.tenths === null) return "absent"
  const actual = totals(values)
  const fits =
    (parts.rings === null || parts.rings === actual.rings) &&
    (parts.tenths === null || parts.tenths === actual.decimalTenths)
  return fits ? "pass" : "fail"
}

/** mehrere Ergebnisse zu einem: ein `fail` gewinnt, sonst ein `pass`, sonst `absent` */
function combined(outcomes: readonly CheckOutcome[]): CheckOutcome {
  if (outcomes.includes("fail")) return "fail"
  return outcomes.includes("pass") ? "pass" : "absent"
}

/** alle Prüfungen in der Folge von `CHECK_IDS` */
export function runChecks(values: PrintoutValues, interpret: SumInterpreter): CheckResult[] {
  const shots = values.shots
  const all = shots.map((shot) => shot.value)
  const mode = values.mode?.trim() ?? null
  const probe = mode !== null && PROBE_MODES.has(mode)
  const withShots = values.series.filter((series) => series.shots.length > 0)

  const outcome: Record<CheckId, () => CheckOutcome> = {
    shots: () => (shots.length > 0 ? "pass" : "fail"),
    mode: () => (probe || mode === SCORED_MODE ? "pass" : "fail"),
    shotValue: () =>
      shots.every(
        (shot) =>
          Number.isInteger(shot.value) &&
          shot.value >= 0 &&
          shot.value <= MAX_VALUE &&
          (!shot.innerTen || shot.value >= INNER_TEN_FROM)
      )
        ? "pass"
        : "fail",
    pages: () => (values.laterPageHead ? "fail" : "pass"),
    series: () => {
      if (values.series.length === 0) return "absent"
      return values.series.every((series, i) => series.number === i + 1) ? "pass" : "fail"
    },
    notation: () => (interpret.notation === "mixed" ? "fail" : "pass"),
    seriesSums: () =>
      combined(
        values.series.map((series) =>
          sumOutcome(interpret.sum(series.sum), valuesOfSeries(series), probe)
        )
      ),
    seriesList: () => {
      const list = interpret.list(values.seriesList)
      if (list === null || list === "invalid") return "absent"
      const expected = (series: readonly SeriesValues[]) =>
        series.map((s) =>
          "rings" in list
            ? totals(valuesOfSeries(s)).rings
            : totals(valuesOfSeries(s)).decimalTenths
        )
      const printed = "rings" in list ? list.rings : list.tenths
      return sameList(printed, expected(values.series)) || sameList(printed, expected(withShots))
        ? "pass"
        : "fail"
    },
    result: () => sumOutcome(interpret.sum(values.result), all, probe),
    counts: () => {
      // Zähler von 10 bis 0 in 11 Feldern; eine Trainingsscheibe druckt 12, die Regel kennt sie nicht
      if (values.counts === null || values.counts.length !== 11) return "absent"
      const counted = values.counts.map((_, i) => all.filter((v) => ringOf(v) === 10 - i).length)
      return sameList(values.counts, counted) ? "pass" : "fail"
    },
    innerTens: () => {
      if (values.innerTens === null) return "absent"
      return values.innerTens === shots.filter((s) => s.innerTen).length ? "pass" : "fail"
    },
    marks: () => {
      if (values.pictures.length === 0) return "absent"
      if (values.pictures[0].holes.length !== shots.length) return "fail"
      return picturedSeries(values, withShots) === null ? "fail" : "pass"
    },
    teilerRefs: () => {
      const refs = [
        ...(values.bestTeiler ?? []),
        ...(values.widestTeiler ?? []),
        ...values.series.flatMap((series) => series.bestTeiler ?? []),
      ]
      if (refs.length === 0) return "absent"
      return refs.every(
        (ref) => Number.isInteger(ref.shot) && ref.shot >= 1 && ref.shot <= shots.length
      )
        ? "pass"
        : "fail"
    },
  }

  return CHECK_IDS.map((id) => ({ id, part: PART[id], outcome: outcome[id]() }))
}
