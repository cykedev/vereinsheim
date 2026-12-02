import { describe, expect, it } from "vitest"

import type { GoalCard } from "@/lib/results-read"

import { goalDetail } from "./detail"
import { measureGoal, type GoalRule } from "./measure"
import { cardReadings } from "./reading"

let n = 0
const card = (day: number, extra: Partial<GoalCard> = {}): GoalCard => ({
  id: `c${n++}`,
  day: `2026-10-${String(day).padStart(2, "0")}`,
  startedAtMs: Date.UTC(2026, 9, day, 18),
  kind: "training",
  warmup: false,
  excluded: false,
  shots: 40,
  rings: null,
  decimal: null,
  series: [],
  shotValues: null,
  sequence: null,
  ...extra,
})

/** vier Serien zu zehn Schuss in ganzen Ringen, mit σ je Serie */
const fourSeries = (rings: number[], sigma: number[] = [10, 10, 10, 10]) =>
  rings.map((r, i) => ({ series: i + 1, shots: 10, rings: r, decimal: null, sigmaMm: sigma[i] }))

const rule = (extra: Partial<GoalRule> = {}): GoalRule => ({
  measure: "card",
  threshold: 350,
  scoring: "rings",
  shots: 40,
  cards: "all",
  from: "2026-10-01",
  to: null,
  ...extra,
})

const detail = (r: GoalRule, cards: GoalCard[], today = "2026-10-31") => {
  const stand = measureGoal(r, cards)
  return goalDetail(r, stand, cards, cardReadings(r, stand, cards, new Set()), today)
}

/** `count` Scheiben, Serie 3 je nach `gap` schwächer als die übrigen; die übrigen streuen um 88 */
const tempoCards = (gap: number, count = 8) =>
  Array.from({ length: count }, (_, i) => i).map((i) => {
    const s = [88 + (i % 3) - 1, 88 - (i % 2), 88 - gap + (i % 2), 88 + (i % 2)]
    return card((i % 28) + 1, { rings: s.reduce((a, b) => a + b, 0), series: fourSeries(s) })
  })

describe("goalDetail: Scheibe", () => {
  it("Median von „ab Schuss“ über die verfehlten Scheiben mit Folge", () => {
    // 40 Schuss, je Schuss 8: nach k Schuss 8k + (40 − k) × 10 < 350 ab k = 26
    const seq = (value: number) => ({ rings: Array(40).fill(value), decimal: null })
    const cards = [
      card(1, { rings: 320, sequence: seq(80) }),
      card(2, { rings: 360, sequence: seq(90) }),
      card(3, { rings: 345 }),
    ]
    const d = detail(rule(), cards)
    expect(d).toMatchObject({ measure: "card", fall: { shot: 26, basis: 1 } })
  })

  it("das Tempo je Serie ist ein Viertel des Ziels; eine klar schwächere Serie wird genannt", () => {
    const d = detail(rule(), tempoCards(6))
    if (d.measure !== "card") throw new Error(d.measure)
    expect(d.tempo?.soll).toBe(87.5)
    expect(d.tempo?.positions.map((p) => p.series)).toEqual([1, 2, 3, 4])
    expect(d.tempo?.standout).toBe(3)
  })

  it("eine knapp schwächere Serie wird nicht genannt, auch wenn sie allein unter 0,05 läge", () => {
    // 16 gegen 48 Werte, p etwa 0,03: unter 0,05, aber über 0,05 ÷ 4 Positionen
    const d = detail(rule(), tempoCards(1, 16))
    expect(d.measure === "card" && d.tempo?.standout).toBeNull()
  })

  it("nur Scheiben mit der üblichen Form der Serien zählen je Position", () => {
    const cards = [...tempoCards(0), card(20, { rings: 350, series: fourSeries([80, 90, 90]) })]
    const d = detail(rule(), cards)
    expect(d.measure === "card" && d.tempo?.positions.map((p) => p.counted)).toEqual([8, 8, 8, 8])
  })
})

describe("goalDetail: Serie und Streuung", () => {
  it("Serie: wie viel einer verfehlten Serie fehlt und wie oft jede Position darunter bleibt", () => {
    const cards = [1, 2, 3, 4, 5, 6].map((i) =>
      card(i, { series: fourSeries([85, 89, i < 4 ? 87 : 90, 86]) })
    )
    const d = detail(rule({ measure: "series", threshold: 88, shots: 10 }), cards)
    if (d.measure !== "series") throw new Error(d.measure)
    // fehlende Ringe: sechsmal 3, dreimal 1, sechsmal 2 → Median 2
    expect(d.shortfall).toEqual({ value: 2, basis: 15 })
    expect(d.positions.map((p) => [p.series, p.value, p.counted])).toEqual([
      [1, 6, 6],
      [2, 0, 6],
      [3, 3, 6],
      [4, 6, 6],
    ])
    // Serie 1 und 4 bleiben gleich oft darunter: keine sticht heraus
    expect(d.standout).toBeNull()
  })

  it("Streuung: Median σ und je Position, eine klar breitere Serie wird genannt", () => {
    const cards = [1, 2, 3, 4, 5, 6, 7, 8].map((i) =>
      card(i, {
        series: fourSeries([88, 88, 88, 88], [10 + (i % 2), 10, 14 + (i % 3), 10 - (i % 2)]),
      })
    )
    const d = detail(rule({ measure: "spread", threshold: 11, shots: 10 }), cards)
    if (d.measure !== "spread") throw new Error(d.measure)
    expect(d.median).toBe(10)
    expect(d.positions.map((p) => p.value)).toEqual([10.5, 10, 15, 9.5])
    expect(d.standout).toBe(3)
  })
})

describe("goalDetail: Jeder Schuss und Schnitt", () => {
  it("längste Folge mit Tag (bei Gleichstand die frühere), Schüsse darunter je Scheibe", () => {
    const shot = (day: number, values: number[]) =>
      card(day, {
        shots: values.length,
        shotValues: { rings: values.map((v) => [v * 10, 1] as [number, number]), decimal: [] },
        sequence: { rings: values.map((v) => v * 10), decimal: null },
      })
    const cards = [shot(1, [9, 9, 7, 9]), shot(2, [9, 7, 9, 9]), shot(3, [7, 7, 9, 7])]
    const d = detail(rule({ measure: "shot", threshold: 8, shots: null }), cards)
    expect(d).toEqual({
      measure: "shot",
      longest: { run: 2, day: "2026-10-01" },
      misses: 1,
      recent: [
        { day: "2026-10-03", misses: 3 },
        { day: "2026-10-02", misses: 1 },
        { day: "2026-10-01", misses: 1 },
      ],
    })
  })

  it("Schnitt: was die übrigen Scheiben bringen müssen, aus dem eigenen Tempo; ohne Ende nichts", () => {
    // vom 1. bis 28. Oktober 4 Wochen, 4 Scheiben: eine je Woche; bis 25. November 4 weitere
    const cards = [340, 345, 350, 345].map((rings, i) => card(i * 7 + 1, { rings }))
    const r = rule({ measure: "average", threshold: 350, to: "2026-11-25" })
    const d = detail(r, cards, "2026-10-28")
    // (350 × 8 − 1380) ÷ 4 = 355
    expect(d).toEqual({ measure: "average", mean: 345, needed: { value: 355, remaining: 4 } })
    expect(detail({ ...r, to: null }, cards, "2026-10-28")).toMatchObject({ needed: null })
  })
})
