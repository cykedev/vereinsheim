import { describe, expect, it } from "vitest"

import type { MetricShot } from "@vereinsheim/shot-core/metrics"

import {
  eveningVerdict,
  exerciseVerdict,
  measureEvening,
  type ExerciseCardInput,
  type ExerciseEvening,
  type ExerciseRule,
} from "./measure"

const shot = (ring: number, decimalTenths: number, i: number): MetricShot => ({
  seq: i + 1,
  xUm: 0,
  yUm: 0,
  ring,
  decimalTenths,
  innerTen: false,
  firedAtMs: null,
  kind: "match",
  series: 1,
})
const shots = (values: [number, number][]) => values.map(([r, d], i) => shot(r, d, i))

const card = (id: string, extra: Partial<ExerciseCardInput> = {}): ExerciseCardInput => ({
  id,
  startedAtMs: 1_000,
  warmup: false,
  excluded: false,
  shots: [],
  series: null,
  ...extra,
})
const RINGS_9: ExerciseRule = { kind: "above", threshold: 9, scoring: "rings", seriesShots: null }
const TENTHS_95: ExerciseRule = {
  kind: "above",
  threshold: 9.5,
  scoring: "decimal",
  seriesShots: null,
}
const SERIES_92: ExerciseRule = { kind: "series", threshold: 92, scoring: "rings", seriesShots: 10 }
const AT = { entryId: "e1", day: "2026-11-24" }

// Ringe 9, 9, 8, 10, 9 mit den Zehnteln 9,0 9,5 8,9 10,0 9,1
const FIVE = shots([
  [9, 90],
  [9, 95],
  [8, 89],
  [10, 100],
  [9, 91],
])

describe("measureEvening: Bleib drüber", () => {
  it("zählt in ganzen Ringen den Ring: 8,9 mit Ring 8 nicht", () => {
    const evening = measureEvening(RINGS_9, [card("a", { shots: FIVE })], AT)
    expect(evening.cards).toEqual([
      { cardId: "a", startedAtMs: 1_000, count: 4, n: 5, run: 2, reason: null },
    ])
    expect(evening).toMatchObject({ count: 4, n: 5, rate: 0.8, bestRun: { length: 2, shots: 5 } })
    expect(evening.low).not.toBeNull()
  })

  it("zählt in Zehnteln ab 9,5", () => {
    const evening = measureEvening(TENTHS_95, [card("a", { shots: FIVE })], AT)
    expect(evening.cards[0]).toMatchObject({ count: 2, n: 5, run: 1 })
  })

  it("lässt Einschießen und Scheiben, die nicht zählen, weg und fasst den Rest zusammen", () => {
    const evening = measureEvening(
      RINGS_9,
      [
        card("warm", { shots: FIVE, warmup: true }),
        card("out", { shots: FIVE, excluded: true }),
        card("b", { shots: FIVE, startedAtMs: 3_000 }),
        card("a", { shots: FIVE.slice(0, 2), startedAtMs: 2_000 }),
      ],
      AT
    )
    expect(evening.cards.map((c) => c.cardId)).toEqual(["a", "b"])
    expect(evening).toMatchObject({
      count: 6,
      n: 7,
      bestRun: { length: 2, shots: 2 },
      uncounted: 2,
    })
  })

  it("ohne Einzelschüsse ein Grund und kein Anteil", () => {
    const evening = measureEvening(RINGS_9, [card("a")], AT)
    expect(evening.cards[0]).toMatchObject({ count: 0, n: 0, run: null, reason: "noShots" })
    expect(evening).toMatchObject({ rate: null, low: null, high: null, bestRun: null })
  })
})

describe("measureEvening: Serien-Ziel", () => {
  it("zählt nur Serien mit der Schusszahl der Übung", () => {
    const series = [
      { series: 1, shots: 10, rings: 92, decimal: 95.1 },
      { series: 2, shots: 10, rings: 91, decimal: 94.8 },
      { series: 3, shots: 5, rings: 50, decimal: 51 },
    ]
    const evening = measureEvening(SERIES_92, [card("a", { series })], AT)
    expect(evening.cards[0]).toMatchObject({ count: 1, n: 2, run: null, reason: null })
    const tenths = measureEvening(
      { ...SERIES_92, threshold: 95, scoring: "decimal" },
      [card("a", { series })],
      AT
    )
    expect(tenths.cards[0]).toMatchObject({ count: 1, n: 2 })
  })

  it("ohne passende Serie ein Grund", () => {
    const evening = measureEvening(SERIES_92, [card("a", { series: [] })], AT)
    expect(evening.cards[0]).toMatchObject({ n: 0, reason: "noSeries" })
  })
})

const evening = (count: number, n: number, day = "2026-11-01"): ExerciseEvening => ({
  entryId: day,
  day,
  count,
  n,
  rate: n ? count / n : null,
  low: null,
  high: null,
  bestRun: null,
  cards: [],
  uncounted: 0,
})

describe("eveningVerdict", () => {
  it("unter zwei Abenden davor kein Vergleich", () => {
    expect(eveningVerdict(RINGS_9, evening(40, 50), [evening(25, 50)])).toBe("few")
    expect(eveningVerdict(RINGS_9, evening(40, 50), [evening(0, 0), evening(25, 50)])).toBe("few")
  })

  it("klar über und unter den Abenden davor, sonst kein klarer Unterschied", () => {
    const before = [evening(12, 25), evening(13, 25)]
    expect(eveningVerdict(RINGS_9, evening(40, 50), before)).toBe("above")
    expect(eveningVerdict(RINGS_9, evening(10, 50), before)).toBe("below")
    expect(eveningVerdict(RINGS_9, evening(27, 50), before)).toBe("same")
  })

  it("nimmt höchstens die vier jüngsten Abende davor", () => {
    // ohne Grenze stünden 300 schwache Schüsse davor, und 30 von 50 wären „über“
    const old = Array.from({ length: 6 }, () => evening(10, 50))
    const recent = Array.from({ length: 4 }, () => evening(30, 50))
    expect(eveningVerdict(RINGS_9, evening(30, 50), [...old, ...recent])).toBe("same")
  })

  it("unter der Mindestzahl kein Urteil, auf jeder Seite", () => {
    expect(eveningVerdict(RINGS_9, evening(10, 10), [evening(5, 25), evening(5, 25)])).toBe("same")
    // der Abend reicht, die Abende davor zusammen nicht (19 Schuss)
    expect(eveningVerdict(RINGS_9, evening(40, 40), [evening(1, 10), evening(1, 9)])).toBe("same")
    // dieselben Anteile mit genug Schüssen davor urteilen
    expect(eveningVerdict(RINGS_9, evening(40, 40), [evening(2, 20), evening(2, 20)])).toBe("above")
  })

  it("beim Serien-Ziel zählen 6 Serien je Seite", () => {
    expect(eveningVerdict(SERIES_92, evening(6, 6), [evening(0, 3), evening(0, 3)])).toBe("above")
    expect(eveningVerdict(SERIES_92, evening(5, 5), [evening(0, 3), evening(0, 3)])).toBe("same")
  })
})

describe("exerciseVerdict", () => {
  it("unter fünf Abenden noch kein Urteil", () => {
    expect(exerciseVerdict(RINGS_9, [evening(1, 2), evening(1, 2), evening(1, 2)])).toEqual({
      verdict: "few",
      recent: null,
      earlier: null,
      evenings: 3,
    })
  })

  it("die letzten drei Abende gegen alle davor", () => {
    const earlier = [evening(10, 25), evening(15, 25)]
    const better = exerciseVerdict(RINGS_9, [
      ...earlier,
      evening(14, 17),
      evening(13, 17),
      evening(13, 16),
    ])
    expect(better).toMatchObject({ verdict: "better", recent: 0.8, earlier: 0.5, evenings: 5 })
    const same = exerciseVerdict(RINGS_9, [
      ...earlier,
      evening(9, 17),
      evening(9, 17),
      evening(8, 16),
    ])
    expect(same.verdict).toBe("same")
  })
})
