import { describe, expect, it } from "vitest"

import type { GoalCard } from "@/lib/results-read"

import { cardValue, closer, practiceComparison } from "./judgement"
import { measureGoal, type GoalRule } from "./measure"

let n = 0
const card = (day: number, rings: number, extra: Partial<GoalCard> = {}): GoalCard => ({
  id: `c${n++}`,
  day: `2026-10-${String(day).padStart(2, "0")}`,
  startedAtMs: Date.UTC(2026, 9, day, 18) + n,
  kind: "training",
  warmup: false,
  excluded: false,
  shots: 40,
  rings,
  decimal: null,
  series: [],
  shotValues: null,
  sequence: null,
  ...extra,
})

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

const compare = (r: GoalRule, cards: GoalCard[], practiced: GoalCard[]) =>
  practiceComparison(r, measureGoal(r, cards), practiced)

describe("cardValue", () => {
  it("Serie: Mittel der Serien, Streuung: Median der σ", () => {
    const points = [88, 90, 85].map((value, i) => ({
      cardId: "a",
      day: "2026-10-01",
      startedAtMs: 0,
      series: i + 1,
      value,
      hit: null,
    }))
    expect(cardValue(rule({ measure: "series" }), points)).toBeCloseTo(87.667, 3)
    expect(cardValue(rule({ measure: "spread" }), points)).toBe(88)
  })
})

describe("closer", () => {
  it("unter fünf Abenden kein Urteil", () => {
    const cards = [1, 2, 3, 4].map((d) => card(d, 340 + d))
    expect(closer(rule(), measureGoal(rule(), cards))).toEqual({ state: "tooFew", evenings: 4 })
  })

  it("die letzten drei Abende klar höher: näher; bei der Streuung heißt höher weiter weg", () => {
    // sechs Abende davor um 340, drei Abende mit je zwei Scheiben um 352
    const before = [1, 2, 3, 4, 5, 6].map((d) => card(d, 338 + (d % 3) * 2))
    const last = [7, 8, 9].flatMap((d) => [card(d, 351), card(d, 353)])
    const c = closer(rule(), measureGoal(rule(), [...before, ...last]))
    expect(c).toMatchObject({
      state: "closer",
      last: { cards: 6, mean: 352 },
      before: { cards: 6, mean: 340 },
    })
    const spread = (day: number, sigma: number) =>
      card(day, 0, { series: [{ series: 1, shots: 10, rings: 90, decimal: null, sigmaMm: sigma }] })
    const wider = [
      ...[1, 2, 3, 4, 5, 6].map((d) => spread(d, 10 + (d % 2))),
      ...[7, 8, 9].flatMap((d) => [spread(d, 14), spread(d, 15)]),
    ]
    const r = rule({ measure: "spread", threshold: 11, shots: 10 })
    expect(closer(r, measureGoal(r, wider)).state).toBe("further")
  })

  it("ohne klaren Unterschied: kein Urteil, die Zahlen stehen trotzdem da", () => {
    const cards = [1, 2, 3, 4, 5, 6, 7, 8].map((d) => card(d, 345 + (d % 2) * 2))
    expect(closer(rule(), measureGoal(rule(), cards))).toMatchObject({
      state: "same",
      last: { cards: 3 },
      before: { cards: 5 },
    })
  })
})

describe("practiceComparison", () => {
  it("nichts geübt, zu wenig geübt", () => {
    const cards = [1, 2, 3, 4, 5, 6].map((d) => card(d, 340 + d))
    expect(compare(rule(), cards, []).state).toBe("none")
    expect(compare(rule(), cards, cards.slice(0, 4)).state).toBe("tooFew")
  })

  it("geübt klar besser, mit Anteil und Mittel je Seite", () => {
    const practiced = [1, 2, 3, 4, 5].map((d) => card(d, 352 + (d % 2)))
    const other = [6, 7, 8, 9, 10].map((d) => card(d, 340 + (d % 2)))
    const result = compare(rule(), [...practiced, ...other], practiced)
    expect(result).toMatchObject({
      state: "better",
      practiced: { cards: 5, counted: 5, hits: 5 },
      other: { cards: 5, counted: 5, hits: 0 },
    })
    expect(result.practiced.mean).toBeCloseTo(352.6, 6)
  })

  it("widerspricht das Mittel dem Rangtest, gibt es kein Urteil", () => {
    // geübt meist tiefer im Rang, aber ein hoher Wert hebt das Mittel über das der übrigen
    const practiced = [1, 2, 3, 4, 5, 6].map((d) => card(d, 330)).concat(card(7, 410))
    const other = [8, 9, 10, 11, 12, 13, 14].map((d) => card(d, 340))
    expect(compare(rule(), [...practiced, ...other], practiced).state).toBe("same")
  })

  it("welche geübten Scheiben nicht zählen, nach Grund; außerhalb des Zeitraums gar nicht", () => {
    const counted = card(2, 350)
    const excluded = card(3, 350, { excluded: true })
    const warmup = card(4, 300, { warmup: true })
    const short = card(5, 170, { shots: 20 })
    const before = card(1, 350, { day: "2026-09-30" })
    const cards = [counted, excluded, warmup, short, before]
    expect(compare(rule(), cards, cards).notCounting).toEqual({
      excluded: 1,
      warmup: 1,
      other: 1,
    })
  })
})
