import { describe, expect, it } from "vitest"

import { bigLine, cardLine, reasonText, subLine } from "./lines"
import type { ExerciseCardResult } from "./measure"

const card = (over: Partial<ExerciseCardResult> = {}): ExerciseCardResult => ({
  cardId: "c",
  startedAtMs: 1,
  count: 0,
  n: 0,
  run: null,
  total: null,
  outOfReach: null,
  spread: null,
  seriesSpreads: [],
  reason: null,
  ...over,
})

describe("Zeilen der Übung je Art", () => {
  it("große Zahl: Soll-Schnitt als Zahl der Scheiben, sonst als Anteil", () => {
    expect(bigLine("target", { count: 1, n: 3, rate: 1 / 3 })).toEqual({
      value: "1 von 3",
      caption: "Scheiben erreicht",
    })
    expect(bigLine("group", { count: 7, n: 12, rate: 7 / 12 })).toEqual({
      value: "58 %",
      caption: "der Serien darunter, 7 von 12",
    })
    expect(bigLine("above", { count: 0, n: 0, rate: null })).toBeNull()
  })

  it("darunter: beim Soll-Schnitt der Abstand im Schnitt, sonst „sicher zwischen“", () => {
    expect(subLine("target", { low: null, high: null, gap: -4 }, "rings")).toBe(
      "im Schnitt 4 Ringe darunter"
    )
    expect(subLine("target", { low: null, high: null, gap: 1 }, "rings")).toBe(
      "im Schnitt 1 Ring darüber"
    )
    expect(subLine("target", { low: null, high: null, gap: 0.2 }, "rings")).toBe(
      "im Schnitt genau erreicht"
    )
    expect(subLine("target", { low: null, high: null, gap: -2.5 }, "decimal")).toBe(
      "im Schnitt 2,5 Ringe darunter"
    )
    expect(subLine("group", { low: 0.32, high: 0.81, gap: null }, "rings")).toBe(
      "sicher zwischen 32 % und 81 %"
    )
  })

  it("je Scheibe: erreicht, außer Reichweite, Serien mit Streuung der Scheibe", () => {
    expect(cardLine("target", card({ count: 1, n: 1, total: 372 }), "rings")).toBe("372 · erreicht")
    expect(cardLine("target", card({ n: 1, total: 364, outOfReach: 33 }), "rings")).toBe(
      "364 · außer Reichweite ab Schuss 33"
    )
    expect(cardLine("target", card({ n: 1, total: 380.5, outOfReach: 38 }), "decimal")).toBe(
      "380,5 · außer Reichweite ab Schuss 38"
    )
    expect(cardLine("group", card({ count: 3, n: 4, spread: 5.62 }), "rings")).toBe(
      "3 von 4 · Scheibe 5,6 mm"
    )
    expect(cardLine("above", card({ count: 31, n: 40, run: 11 }), "rings")).toBe(
      "31 von 40 · längste Folge 11"
    )
  })

  it("Gründe neben „–“", () => {
    expect(reasonText(card({ reason: "otherShots" }), 10)).toBe("andere Schusszahl")
    expect(reasonText(card({ reason: "noPosition" }), 10)).toBe("ohne Lage je Schuss")
    expect(reasonText(card({ reason: "noSeries" }), 5)).toBe("keine Serie mit 5 Schuss")
    expect(reasonText(card({ reason: "noShots" }), 10)).toBe("ohne Einzelschüsse")
  })
})
