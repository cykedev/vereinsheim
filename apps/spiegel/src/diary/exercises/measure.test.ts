import { describe, expect, it } from "vitest"

import type { MetricShot } from "@vereinsheim/shot-core/metrics"

import {
  eveningVerdict,
  exerciseVerdict,
  measureEvening,
  outOfReachAt,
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
  printedShots: 0,
  totals: { rings: null, decimalTenths: null },
  ...extra,
})
const RINGS_9: ExerciseRule = {
  kind: "above",
  threshold: 9,
  scoring: "rings",
  seriesShots: null,
  cardShots: null,
}
const TENTHS_95: ExerciseRule = {
  kind: "above",
  threshold: 9.5,
  scoring: "decimal",
  seriesShots: null,
  cardShots: null,
}
const SERIES_92: ExerciseRule = {
  kind: "series",
  threshold: 92,
  scoring: "rings",
  seriesShots: 10,
  cardShots: null,
}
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
      {
        cardId: "a",
        startedAtMs: 1_000,
        count: 4,
        n: 5,
        run: 2,
        total: null,
        outOfReach: null,
        spread: null,
        seriesSpreads: [],
        reason: null,
      },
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
  gap: null,
  outOfReach: null,
  spread: null,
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

describe("outOfReachAt: ab welchem Schuss ein Ergebnis nicht mehr geht (W5)", () => {
  const ringShots = (rings: number[]) => rings.map((r, i) => shot(r, r * 10, i))
  it("in ganzen Ringen: Ziel 37 auf 4 Schuss", () => {
    // 9 + 9 + 9 + 10 = 37: erreicht, also nie außer Reichweite
    expect(outOfReachAt(ringShots([9, 9, 9, 10]), "rings", 370, 4)).toBeNull()
    // nach Schuss 2: 16 + 2 × 10 = 36 < 37
    expect(outOfReachAt(ringShots([8, 8, 9, 10]), "rings", 370, 4)).toBe(2)
    // nach Schuss 1: 7 + 3 × 10 = 37 reicht noch, nach Schuss 2: 14 + 20 = 34 nicht
    expect(outOfReachAt(ringShots([7, 7, 10, 10]), "rings", 370, 4)).toBe(2)
  })

  it("in Zehnteln mit 10,9 als Höchstwert: Ziel 40,0 auf 4 Schuss", () => {
    // nach Schuss 1: 9,0 + 3 × 10,9 = 41,7 reicht, nach Schuss 2: 18,0 + 2 × 10,9 = 39,8 nicht
    const tenths = [90, 90, 100, 100].map((d, i) => shot(Math.floor(d / 10), d, i))
    expect(outOfReachAt(tenths, "decimal", 400, 4)).toBe(2)
  })

  it("ohne Wert eines Schusses oder ohne Wertungsschuss kein Schuss", () => {
    expect(outOfReachAt([], "rings", 370, 4)).toBeNull()
    const gap = [{ ...shot(8, 80, 0), ring: null }, shot(8, 80, 1)]
    expect(outOfReachAt(gap, "rings", 370, 4)).toBeNull()
  })
})

describe("measureEvening: Soll-Schnitt", () => {
  const TARGET_37: ExerciseRule = {
    kind: "target",
    threshold: 37,
    scoring: "rings",
    seriesShots: null,
    cardShots: 4,
  }
  const ringShots = (rings: number[]) => rings.map((r, i) => shot(r, r * 10, i))
  const target = (id: string, rings: number[], startedAtMs: number) =>
    card(id, {
      startedAtMs,
      shots: ringShots(rings),
      printedShots: rings.length,
      totals: { rings: rings.reduce((a, b) => a + b, 0), decimalTenths: null },
    })

  it("je Scheibe erreicht oder der Schuss außer Reichweite, der Abend mit Abstand im Schnitt", () => {
    const evening = measureEvening(
      TARGET_37,
      [target("a", [9, 9, 9, 10], 1_000), target("b", [8, 8, 9, 10], 2_000)],
      AT
    )
    expect(evening.cards.map((c) => [c.cardId, c.count, c.n, c.total, c.outOfReach])).toEqual([
      ["a", 1, 1, 37, null],
      ["b", 0, 1, 35, 2],
    ])
    // Abstand: (37 − 37 + 35 − 37) / 2 = −1
    expect(evening).toMatchObject({ count: 1, n: 2, gap: -1, outOfReach: 2 })
  })

  it("eine Scheibe mit anderer Schusszahl zählt nicht, ohne Ergebnis auch nicht", () => {
    const evening = measureEvening(
      TARGET_37,
      [target("a", [9, 9, 9, 10, 10], 1_000), card("b", { printedShots: 4 })],
      AT
    )
    expect(evening.cards.map((c) => c.reason)).toEqual(["otherShots", "noTotal"])
    expect(evening).toMatchObject({ n: 0, rate: null, gap: null })
  })
})

describe("measureEvening: Enge Gruppe", () => {
  // vier Treffer im Quadrat um die Mitte mit Abstand a: Σr² = 4a², σ = √(4a² / 6) / c4(7), c4(7) = 0,9594
  // a = 5 mm: σ = 4,0825 / 0,9594 = 4,255 mm, gezeigt 4,3; a = 10 mm: 8,51 mm
  const square = (a: number, series: number, from: number): MetricShot[] =>
    [
      [a, 0],
      [-a, 0],
      [0, a],
      [0, -a],
    ].map(([x, y], i) => ({ ...shot(9, 90, from + i), xUm: x, yUm: y, series }))
  const GROUP = (threshold: number): ExerciseRule => ({
    kind: "group",
    threshold,
    scoring: "rings",
    seriesShots: 4,
    cardShots: null,
  })
  const shotsOfCard = [
    ...square(5_000, 1, 0),
    ...square(10_000, 2, 4),
    // eine zu kurze Serie zählt nicht, auch wenn ihre Streuung rechnet (3 Schuss)
    ...square(5_000, 3, 8).slice(0, 3),
  ]

  it("zählt Serien mit der Länge der Übung, die Streuung gerundet wie gezeigt", () => {
    const evening = measureEvening(GROUP(4.3), [card("a", { shots: shotsOfCard })], AT)
    expect(evening.cards[0]).toMatchObject({ count: 1, n: 2, reason: null })
    expect(evening.cards[0].seriesSpreads[0]).toBeCloseTo(4.255, 2)
    expect(evening.cards[0].seriesSpreads[1]).toBeCloseTo(8.511, 2)
    expect(evening.spread).toBeCloseTo((4.255 + 8.511) / 2, 2)
    expect(evening.cards[0].spread).not.toBeNull()
    // 4,255 gezeigt 4,3: über einer Grenze von 4,2
    expect(measureEvening(GROUP(4.2), [card("a", { shots: shotsOfCard })], AT).count).toBe(0)
  })

  it("ohne Lage je Schuss ein Grund", () => {
    const noPlace = square(5_000, 1, 0).map((s) => ({ ...s, xUm: null, yUm: null }))
    const evening = measureEvening(GROUP(6), [card("a", { shots: noPlace })], AT)
    expect(evening.cards[0]).toMatchObject({ n: 0, reason: "noPosition" })
  })
})

describe("outOfReachAt: Abgabefolge, Probe und Schusszahl", () => {
  it("folgt der Abgabefolge, nicht der Folge der Liste", () => {
    // in Abgabefolge 8, 8, 9, 10 (außer Reichweite ab Schuss 2), in der Liste vertauscht
    const shuffled = [
      { ...shot(9, 90, 2) },
      { ...shot(8, 80, 0) },
      { ...shot(10, 100, 3) },
      { ...shot(8, 80, 1) },
    ]
    expect(outOfReachAt(shuffled, "rings", 370, 4)).toBe(2)
  })

  it("lässt Probe aus", () => {
    const withProbe = [
      { ...shot(5, 50, 0), kind: "probe" as const },
      ...[9, 9, 9, 10].map((r, i) => shot(r, r * 10, i + 1)),
    ]
    expect(outOfReachAt(withProbe, "rings", 370, 4)).toBeNull()
  })

  it("mehr Wertungsschüsse als geplant: kein Schuss", () => {
    const five = [5, 5, 5, 5, 5].map((r, i) => shot(r, r * 10, i))
    expect(outOfReachAt(five, "rings", 370, 4)).toBe(1)
    // erreichbar bis Schuss 4, dann ein fünfter Schuss über die Planung hinaus
    const over = [9, 9, 9, 9, 10].map((r, i) => shot(r, r * 10, i))
    expect(outOfReachAt(over, "rings", 360, 4)).toBeNull()
  })
})

describe("measureEvening: Soll-Schnitt in Zehnteln", () => {
  const TARGET_40: ExerciseRule = {
    kind: "target",
    threshold: 40,
    scoring: "decimal",
    seriesShots: null,
    cardShots: 4,
  }
  const tenthsShots = [90, 90, 100, 118].map((d, i) => shot(Math.floor(d / 10), d, i))
  it("das Ergebnis aus den Zehnteln, an der Grenze erreicht", () => {
    const missed = measureEvening(
      TARGET_40,
      [
        card("a", {
          shots: tenthsShots,
          printedShots: 4,
          totals: { rings: 38, decimalTenths: 398 },
        }),
      ],
      AT
    )
    // 39,8 < 40,0; nach Schuss 2: 18,0 + 2 × 10,9 = 39,8 < 40,0
    expect(missed.cards[0]).toMatchObject({ count: 0, n: 1, total: 39.8, outOfReach: 2 })
    const reached = measureEvening(
      TARGET_40,
      [
        card("a", {
          shots: tenthsShots,
          printedShots: 4,
          totals: { rings: 38, decimalTenths: 400 },
        }),
      ],
      AT
    )
    expect(reached.cards[0]).toMatchObject({ count: 1, n: 1, total: 40, outOfReach: null })
  })

  it("ohne Ergebnis ein eigener Grund", () => {
    const evening = measureEvening(TARGET_40, [card("a", { printedShots: 4 })], AT)
    expect(evening.cards[0]).toMatchObject({ n: 0, reason: "noTotal" })
  })
})
