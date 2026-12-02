import { describe, expect, it } from "vitest"

import type { GoalCard } from "@/lib/results-read"

import { measureGoal, type GoalRule } from "./measure"
import { behindTempo, cardReadings, fallAt, longestRun, MAX_TENTHS } from "./reading"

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

describe("fallAt", () => {
  it("9, 8, 10, 9 gegen 36 fällt nicht, gegen 38 nach Schuss 2", () => {
    expect(fallAt([90, 80, 100, 90], 360, 100)).toBeNull()
    // nach 2 Schuss 17 + 2 × 10 = 37 < 38
    expect(fallAt([90, 80, 100, 90], 380, 100)).toBe(2)
  })

  it("mit 10,9 als Höchstwert fällt dieselbe Folge später", () => {
    // Zehntel: nach 2 Schuss 17,0 + 2 × 10,9 = 38,8 ≥ 38; nach 3 Schuss 27,0 + 10,9 = 37,9 < 38
    expect(fallAt([90, 80, 100, 90], 380, MAX_TENTHS.decimal)).toBe(3)
  })
})

describe("behindTempo", () => {
  it("9, 8, 10, 9 gegen 36: bei Schuss 2 einen Ring hinter dem Tempo", () => {
    expect(behindTempo([90, 80, 100, 90], 360)).toEqual({ at: 2, tenths: 10 })
  })

  it("nie dahinter oder am tiefsten erst am Ende: nichts", () => {
    expect(behindTempo([100, 90, 90, 90], 360)).toBeNull()
    expect(behindTempo([90, 90, 90, 80], 360)).toBeNull()
  })

  it("rechnet Bruchteile des Tempos genau", () => {
    // Ziel 35 auf 4: Tempo 8,75; nach Schuss 1 mit 8 genau 0,75 dahinter
    expect(behindTempo([80, 100, 90, 90], 350)).toEqual({ at: 1, tenths: 7.5 })
  })
})

describe("longestRun", () => {
  it("zählt die längste Folge ab der Schwelle", () => {
    expect(longestRun([90, 80, 90, 90, 100, 70, 90], 90)).toBe(3)
    expect(longestRun([70, 70], 80)).toBe(0)
  })
})

describe("cardReadings", () => {
  it("Scheibe: Abstand, ab wann nicht mehr zu schaffen und hinter dem Tempo, die neueste zuerst", () => {
    const cards = [ringCard(2, [9, 8, 10, 9]), ringCard(3, [8, 7, 10, 9])]
    const [last, first] = readings(rule(), cards, new Set([cards[1].id]))
    expect(first).toMatchObject({
      measure: "card",
      total: 36,
      margin: 0,
      fallAt: null,
      order: true,
    })
    expect(last).toMatchObject({ total: 34, margin: -2, fallAt: 2, practiced: true })
    expect(first.practiced).toBe(false)
  })

  it("ohne Folge oder mit anderer Länge: keine Angaben aus der Folge", () => {
    const cards = [card(2, { rings: 30 }), ringCard(3, [8, 8, 8], { shots: 4 })]
    const list = readings(rule(), cards)
    expect(list.map((r) => r.measure === "card" && r.order)).toEqual([false, false])
    expect(list.map((r) => r.measure === "card" && r.fallAt)).toEqual([null, null])
  })

  it("Serie: die Serien mit Treffer, Jeder Schuss: Anteil und längste Folge", () => {
    const series = card(2, {
      series: [
        { series: 1, shots: 2, rings: 18, decimal: null, sigmaMm: null },
        { series: 2, shots: 2, rings: 17, decimal: null, sigmaMm: null },
      ],
    })
    const [one] = readings(rule({ measure: "series", threshold: 18, shots: 2 }), [series])
    expect(one).toMatchObject({ hits: 1, counted: 2 })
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
    expect(s).toMatchObject({ measure: "shot", count: 3, n: 4, longest: 2 })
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
