import { describe, expect, it } from "vitest"

import type { GoalCard } from "@/lib/results-read"

import { measureGoal, type GoalRule } from "./measure"
import { cardReadings, longestRun } from "./reading"

let n = 0
const card = (day: number, extra: Partial<GoalCard> = {}): GoalCard => ({
  id: `c${n++}`,
  day: `2026-10-${String(day).padStart(2, "0")}`,
  startedAtMs: Date.UTC(2026, 9, day, 18),
  kind: "training",
  warmup: false,
  excluded: false,
  shots: 4,
  rings: null,
  decimal: null,
  series: [],
  shotValues: null,
  sequence: null,
  ...extra,
})

/** eine Scheibe zu vier Schuss aus ganzen Ringen, mit Folge */
const ringCard = (day: number, rings: number[], extra: Partial<GoalCard> = {}) =>
  card(day, {
    rings: rings.reduce((a, b) => a + b, 0),
    sequence: { rings: rings.map((r) => r * 10), decimal: null },
    ...extra,
  })

const rule = (extra: Partial<GoalRule> = {}): GoalRule => ({
  measure: "card",
  threshold: 36,
  scoring: "rings",
  shots: 4,
  cards: "all",
  from: "2026-10-01",
  to: null,
  ...extra,
})

const readings = (r: GoalRule, cards: GoalCard[], practiced = new Set<string>()) =>
  cardReadings(r, measureGoal(r, cards), cards, practiced)

describe("longestRun", () => {
  it("zählt die längste Folge ab der Schwelle", () => {
    expect(longestRun([90, 80, 90, 90, 100, 70, 90], 90)).toBe(3)
    expect(longestRun([70, 70], 80)).toBe(0)
  })
})

describe("cardReadings", () => {
  const twoSeries = (a: number, b: number, shots = [2, 2]) => [
    { series: 1, shots: shots[0], rings: a, decimal: null, sigmaMm: null },
    { series: 2, shots: shots[1], rings: b, decimal: null, sigmaMm: null },
  ]

  it("Scheibe: Abstand und jede Serie gegen das Soll, die neueste zuerst", () => {
    const cards = [
      card(2, { rings: 36, series: twoSeries(19, 17) }),
      card(3, { rings: 34, series: twoSeries(17, 17) }),
    ]
    const [last, first] = readings(rule(), cards, new Set([cards[1].id]))
    // Soll je Serie: 36 × 2 ÷ 4 = 18
    expect(first).toMatchObject({
      measure: "card",
      total: 36,
      margin: 0,
      soll: 18,
      series: [
        { value: 19, hit: true },
        { value: 17, hit: false },
      ],
      practiced: false,
    })
    expect(last).toMatchObject({ total: 34, margin: -2, practiced: true })
  })

  it("Scheibe ohne Serien, mit ungleichen Serien oder einer Serie ohne Wert: keine Serien", () => {
    const cards = [
      card(2, { rings: 30 }),
      card(3, { rings: 30, series: twoSeries(15, 15, [3, 1]) }),
      card(4, {
        rings: 30,
        series: [twoSeries(15, 15)[0], { ...twoSeries(15, 15)[1], rings: null }],
      }),
    ]
    const list = readings(rule(), cards)
    expect(list.map((r) => r.measure === "card" && r.series)).toEqual([null, null, null])
    expect(list.map((r) => r.measure === "card" && r.soll)).toEqual([18, null, null])
  })

  it("Serie: die Serien mit Treffer, Jeder Schuss: Anteil und längste Folge", () => {
    const series = card(2, {
      series: [
        { series: 1, shots: 2, rings: 18, decimal: null, sigmaMm: null },
        { series: 2, shots: 2, rings: 17, decimal: null, sigmaMm: null },
      ],
    })
    const [one] = readings(rule({ measure: "series", threshold: 18, shots: 2 }), [
      { ...series, rings: 35 },
    ])
    expect(one).toMatchObject({ total: 35, hits: 1, counted: 2 })
    const shot = ringCard(2, [9, 7, 9, 9], {
      shotValues: {
        rings: [
          [70, 1],
          [90, 3],
        ],
        decimal: [],
      },
    })
    const [s] = readings(rule({ measure: "shot", threshold: 8, shots: null }), [shot])
    expect(s).toMatchObject({ measure: "shot", count: 3, n: 4, longest: 2, series: null })
    const [inSeries] = readings(rule({ measure: "shot", threshold: 8, shots: null }), [
      { ...shot, series: twoSeries(16, 18) },
    ])
    expect(inSeries).toMatchObject({
      series: [
        { hits: 1, shots: 2 },
        { hits: 2, shots: 2 },
      ],
    })
  })

  it("Jeder Schuss: eine Serie zu acht Schuss steht als 7/8", () => {
    const values = [9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 7, 9, 9, 9, 9, 9, 9]
    const shot = ringCard(2, values, {
      shots: 18,
      series: twoSeries(0, 0, [10, 8]),
      shotValues: {
        rings: [
          [70, 1],
          [90, 17],
        ],
        decimal: [],
      },
    })
    const [s] = readings(rule({ measure: "shot", threshold: 8, shots: null }), [shot])
    expect(s).toMatchObject({
      series: [
        { hits: 10, shots: 10 },
        { hits: 7, shots: 8 },
      ],
    })
  })

  it("Schnitt: hebt, hält und senkt gegen den Schnitt der Scheiben davor", () => {
    const cards = [30, 34, 32, 31].map((rings, i) => card(i + 2, { rings }))
    const effects = readings(rule({ measure: "average", threshold: 33 }), cards).map(
      (r) => r.measure === "average" && r.effect
    )
    // 30 erste; 34 über 30; 32 gegen 32; 31 unter 32
    expect(effects).toEqual(["down", "hold", "up", null])
  })
})
