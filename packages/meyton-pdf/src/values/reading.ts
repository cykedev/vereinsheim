// Die Lesung eines Ausdrucks: was Spiegel aus den Werten übernimmt, nachdem sie sich am Prüfkatalog bewährt haben
// ([[meyton-printout]] „Werte lesen“, `checks.ts`). Rein, ohne pdf.js: Der Kindprozess liest mit `readPrintoutValues`,
// die App prüft und speichert nur die Lesung. Großzügig beim Lesen, streng beim Übernehmen: Ein Widerspruch im Kern
// (Werte, Serien, Summen, Zähler) ergibt `rejected` mit festem Grund; Werte, die keine zweite Angabe bestätigt, ebenso.
// Passen nur Trefferbild oder Teiler nicht, bleiben die Werte ohne sie (`dropped`). Geraten wird nie.
//
// Die Lesung enthält keinen Namen, keine Nummer, keine ID und kein Datum (ADR-029).

import {
  CONFIRMING,
  PROBE_MODES,
  picturedSeries,
  runChecks,
  totals,
  valuesOfSeries,
  type CheckId,
  type CheckOutcome,
  type CheckResult,
  type SumInterpreter,
} from "./checks"
import { interpretList, interpretSum, sumNotation, type SumNotation } from "./notation"
import type { CenterMm, PointPt, PrintoutValues, SpreadValue, TeilerRef } from "./types"

export { CHECK_IDS, ringOf } from "./checks"
export type { CheckId, CheckOutcome } from "./checks"
export { interpretList, interpretSum, sumNotation, type SumNotation } from "./notation"

/**
 * Version des Lesers der Werte; steigt sie, liest Spiegel gespeicherte Ausdrucke neu. Sie steigt auch, wenn Spiegel
 * eine Lesung anders annimmt (v2: gleiche Ringdurchmesser des Scheibenbilds als ein Kreis, Luftgewehr; v3: alle Seiten,
 * beide Schreibweisen der Summen, Prüfkatalog mit Lagen, die einzeln wegfallen)
 */
export const READER_VERSION = "meyton-values@3"

export type PrintoutLayout = "ghostscript" | "qt" | "unknown"

/** das Layout nach dem Erzeuger im Info-Dict; ein unbekanntes liest der Leser trotzdem, die Selbstprüfung entscheidet */
export function layoutOf({ producer }: { producer: string | null }): PrintoutLayout {
  if (producer === null) return "unknown"
  if (/^GPL Ghostscript\b/.test(producer)) return "ghostscript"
  if (/^Qt \d/.test(producer)) return "qt"
  return "unknown"
}

export type ReadingProblem =
  | "empty"
  | "mode"
  | "shotValue"
  | "pages"
  | "series"
  | "notation"
  | "sums"
  | "innerTens"
  | "counts"
  | "unconfirmed"

/** der Grund einer Ablehnung je Prüfung des Kerns; die drei Summen-Prüfungen teilen sich `sums` */
const PROBLEM_OF: Readonly<Partial<Record<CheckId, ReadingProblem>>> = {
  shots: "empty",
  mode: "mode",
  shotValue: "shotValue",
  pages: "pages",
  series: "series",
  notation: "notation",
  seriesSums: "sums",
  seriesList: "sums",
  result: "sums",
  counts: "counts",
  innerTens: "innerTens",
}

/** ein Ergebnis des Prüfkatalogs, wie es die Lesung trägt */
export interface ReadingCheck {
  id: CheckId
  outcome: CheckOutcome
}

export interface ReadingShot {
  /** Nummer der gedruckten Serie */
  series: number | null
  /** Wert in Zehnteln (104 = 10,4) */
  decimalTenths: number
  innerTen: boolean
}

export interface ReadingSeries {
  number: number
  shots: number
  /** Summe in ganzen Ringen, Ring je Schuss wie bei Meyton: min(10, ⌊Wert⌋) */
  rings: number
  decimalTenths: number
  centerMm: CenterMm | null
  hitCircleMm: number | null
  spread: SpreadValue | null
  bestTeiler: TeilerRef[] | null
}

export interface ReadingPicture {
  centerPt: PointPt
  /** Durchmesser der Ringe in Punkt, absteigend */
  ringDiametersPt: number[]
  /** Mitten der Marken in Schussfolge */
  holesPt: PointPt[]
}

export interface PrintoutReading {
  layout: PrintoutLayout
  discipline: string | null
  stand: string | null
  /** Modus Probe: alle Schüsse sind Probe, keine Summen */
  probe: boolean
  shots: ReadingShot[]
  /** die Serien mit Schüssen, in Folge */
  series: ReadingSeries[]
  /** Ergebnis der Wertung; im Modus Probe null */
  total: { rings: number; decimalTenths: number } | null
  centerMm: CenterMm | null
  hitCircleMm: number | null
  spread: SpreadValue | null
  bestTeiler: TeilerRef[] | null
  widestTeiler: TeilerRef[] | null
  /** `pictures[0]` die ganze Scheibe, danach je Serie aus `series` eins; leer ohne Trefferbild */
  pictures: ReadingPicture[]
  /**
   * Ringe des Bilds der ganzen Scheibe, auch wenn die Bilder wegfielen: Sie zeigen das Scheibenbild, gegen das Spiegel
   * die Disziplin prüft. Null ohne Trefferbild
   */
  targetRingsPt: number[] | null
  /** Seiten des Ausdrucks */
  pages: number
  /** Schreibweise der Summen (`notation.ts`) */
  notation: SumNotation
  /** Prüfungen der Lagen, die nicht passten: Trefferbild und Teiler fehlen dann in der Lesung */
  dropped: CheckId[]
  /** jedes Ergebnis des Prüfkatalogs, in seiner Folge */
  checks: ReadingCheck[]
}

export type ReadingResult =
  | { kind: "ok"; reading: PrintoutReading }
  | {
      kind: "rejected"
      layout: PrintoutLayout
      problem: ReadingProblem
      discipline: string | null
      checks: ReadingCheck[]
    }

/** Summen in der Schreibweise des Ausdrucks deuten (`notation.ts`) */
function interpreterOf(values: PrintoutValues): SumInterpreter {
  const notation = sumNotation(values)
  return {
    notation,
    sum: (sum) => interpretSum(sum, notation),
    list: (list) => interpretList(list, notation),
  }
}

/**
 * Prüft die Werte eines Ausdrucks am Prüfkatalog und baut die Lesung: abgelehnt bei einem `fail` im Kern oder ohne
 * bestätigende Prüfung; sonst die Werte, ohne Trefferbild und Teiler, wenn eine Prüfung der Lagen fiel.
 */
export function printoutReading(
  values: PrintoutValues,
  meta: { producer: string | null }
): ReadingResult {
  const layout = layoutOf(meta)
  const interpret = interpreterOf(values)
  const results: CheckResult[] = runChecks(values, interpret)
  const checks = results.map(({ id, outcome }) => ({ id, outcome }))
  const reject = (problem: ReadingProblem): ReadingResult => ({
    kind: "rejected",
    layout,
    problem,
    discipline: values.discipline,
    checks,
  })

  const failed = results.find((r) => r.part === "core" && r.outcome === "fail")
  if (failed) return reject(PROBLEM_OF[failed.id] ?? "sums")
  if (!results.some((r) => CONFIRMING.has(r.id) && r.outcome === "pass"))
    return reject("unconfirmed")
  const dropped = results
    .filter((r) => r.part === "positions" && r.outcome === "fail")
    .map((r) => r.id)
  const keepPictures = dropped.length === 0
  const keepTeiler = !dropped.includes("teilerRefs")

  const shots = values.shots
  const all = shots.map((shot) => shot.value)
  const mode = values.mode?.trim() ?? null
  const probe = mode !== null && PROBE_MODES.has(mode)
  const withShots = values.series.filter((series) => series.shots.length > 0)
  const pictured = keepPictures ? (picturedSeries(values, withShots) ?? []) : []

  // die Bilder der Serien in der Folge von `series`; Serien ohne Schüsse tragen kein Bild
  const pictureOf = new Map(pictured.map((series, i) => [series, values.pictures[i + 1]]))
  const pictures =
    !keepPictures || values.pictures.length === 0
      ? []
      : [
          values.pictures[0],
          ...(pictured.length === 0 ? [] : withShots.map((series) => pictureOf.get(series)!)),
        ]

  return {
    kind: "ok",
    reading: {
      layout,
      discipline: values.discipline,
      stand: values.stand,
      probe,
      shots: shots.map((shot) => ({
        series: shot.series,
        decimalTenths: shot.value,
        innerTen: shot.innerTen,
      })),
      series: withShots.map((series) => ({
        number: series.number,
        shots: series.shots.length,
        ...totals(valuesOfSeries(series)),
        centerMm: series.centerMm,
        hitCircleMm: series.hitCircleMm,
        spread: series.spread,
        bestTeiler: keepTeiler ? series.bestTeiler : null,
      })),
      total: probe ? null : totals(all),
      centerMm: values.centerMm,
      hitCircleMm: values.hitCircleMm,
      spread: values.spread,
      bestTeiler: keepTeiler ? values.bestTeiler : null,
      widestTeiler: keepTeiler ? values.widestTeiler : null,
      pictures: pictures.map((picture) => ({
        centerPt: { x: picture.center.x, y: picture.center.y },
        ringDiametersPt: [...picture.ringDiametersPt],
        holesPt: picture.holes.map((hole) => ({ x: hole.x, y: hole.y })),
      })),
      targetRingsPt: values.pictures[0] ? [...values.pictures[0].ringDiametersPt] : null,
      pages: values.pages,
      notation: interpret.notation,
      dropped,
      checks,
    },
  }
}
