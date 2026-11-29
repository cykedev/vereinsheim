import { describe, expect, it } from "vitest"

import { USUAL_WINDOW_MS, type RecordCandidates } from "@vereinsheim/shot-core/analysis"
import { metricByKey } from "@vereinsheim/shot-core/metrics"

import { itemRecords, itemUsual, itemValues, type PeriodItem } from "./item"

const MEAN = metricByKey("result.decimalMean")!

/** Kandidaten einer Scheibe mit zehn Schuss, nur Ergebnis und Ø */
const candidates = (result: number): RecordCandidates => ({
  n: 10,
  result,
  tens: null,
  innerTens: null,
  perfect: null,
  tightest: null,
  bestSeries: null,
  tightestSeries: null,
  bestTeiler: null,
  longestTenRun: null,
  seriesTens: null,
  seriesInnerTens: null,
  longestNineRun: null,
  weakestShot: null,
  seriesSpan: null,
  mean: { value: result / 10, n: 10 },
})

const item = (
  id: string,
  atMs: number,
  mean: number,
  extra: Partial<PeriodItem> = {}
): PeriodItem => ({
  id,
  startedAtMs: atMs,
  kind: "training",
  probeOnly: false,
  shots: 10,
  metrics: { "result.decimalMean": { value: mean, n: 10 } },
  records: { decimal: candidates(mean * 10), rings: null },
  flags: [],
  ...extra,
})

describe("Einträge, die nicht zählen", () => {
  const items = [
    item("a", 1, 9.5),
    item("b", 2, 10.4, { excluded: true }),
    item("c", 3, 9.8, { warmup: true }),
  ]

  it("haben keinen Wert, auch nicht mit `includeWarmup`", () => {
    expect(itemValues(items, MEAN, "decimal").map((v) => v.id)).toEqual(["a"])
    expect(itemValues(items, MEAN, "decimal", { includeWarmup: true }).map((v) => v.id)).toEqual([
      "a",
      "c",
    ])
  })

  it("halten keinen Rekord, auch nicht mit `includeWarmup`", () => {
    const held = (options: { includeWarmup?: boolean }) =>
      JSON.stringify(itemRecords(items, "decimal", options))
    // „b“ wäre die beste Scheibe; ohne sie hält „a“ den Rekord, mit Einschießen „c“
    expect(held({})).not.toContain('"b"')
    expect(held({})).toContain('"a"')
    expect(held({ includeWarmup: true })).not.toContain('"b"')
    expect(held({ includeWarmup: true })).toContain('"c"')
  })
})

describe("Übliche Schusszahl aus den Einträgen", () => {
  const DAY = 86_400_000
  const NOW = 500 * DAY
  /** ein Eintrag mit `n` Schuss in Serien zu zehn */
  const of = (id: string, day: number, n: number, extra: Partial<PeriodItem> = {}) =>
    item(id, day * DAY, 9.5, {
      records: {
        decimal: { ...candidates(95), n, bestSeries: { length: 10, value: 95, series: 1 } },
        rings: null,
      },
      ...extra,
    })
  const forty = [of("a", 400, 40), of("b", 410, 40)]
  const twenty = (extra: Partial<PeriodItem> = {}) => [
    of("c", 420, 20, extra),
    of("d", 430, 20, extra),
    of("e", 440, 20, extra),
  ]

  it("die häufigste Schusszahl über alle Arten, in der Wertung der Seite", () => {
    expect(itemUsual(forty, "decimal", NOW)).toEqual({ shots: 40, series: 10 })
    const mixed = [...forty, ...twenty({ kind: "competition" })]
    expect(itemUsual(mixed, "decimal", NOW).shots).toBe(20)
    // ohne Kandidaten in der Wertung keine Stimme
    expect(itemUsual(mixed, "rings", NOW)).toEqual({ shots: null, series: null })
  })

  it("das Fenster endet heute und reicht 365 Tage zurück", () => {
    const late = [...forty, of("c", 420, 20)]
    expect(itemUsual(late, "decimal", 410 * DAY + USUAL_WINDOW_MS).shots).toBe(40)
    expect(itemUsual(late, "decimal", 411 * DAY + USUAL_WINDOW_MS).shots).toBe(20)
  })

  it("Einschießen nur mit dem Schalter, ein Eintrag, der nicht zählt, nie", () => {
    const warmup = [...forty, ...twenty({ warmup: true })]
    expect(itemUsual(warmup, "decimal", NOW).shots).toBe(40)
    expect(itemUsual(warmup, "decimal", NOW, { includeWarmup: true }).shots).toBe(20)
    const excluded = [...forty, ...twenty({ excluded: true })]
    expect(itemUsual(excluded, "decimal", NOW, { includeWarmup: true }).shots).toBe(40)
  })
})
