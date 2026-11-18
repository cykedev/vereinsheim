import { describe, expect, it } from "vitest"

import type { RecordCandidates } from "@vereinsheim/shot-core/analysis"
import { metricByKey } from "@vereinsheim/shot-core/metrics"

import { itemRecords, itemValues, type PeriodItem } from "./item"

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
