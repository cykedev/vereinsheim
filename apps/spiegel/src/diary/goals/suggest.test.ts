import { describe, expect, it } from "vitest"

import type { GoalCard } from "@/lib/results-read"

import { thresholdSuggestions } from "./suggest"

let n = 0
const card = (extra: Partial<GoalCard> = {}): GoalCard => ({
  id: `c${n++}`,
  day: "2026-10-02",
  startedAtMs: Date.UTC(2026, 9, 2, 18),
  kind: "training",
  warmup: false,
  excluded: false,
  shots: 40,
  rings: 360,
  decimal: 375.4,
  series: [],
  shotValues: null,
  sequence: null,
  ...extra,
})

/** eine Scheibe mit einer Serie zu 10 Schuss und σ in mm */
const sigmaCard = (sigmaMm: number | null, shots = 10) =>
  card({ series: [{ series: 1, shots, rings: 90, decimal: 94.1, sigmaMm }] })

describe("thresholdSuggestions", () => {
  it("Streuung: kleiner ist besser, Median, Quantil 0,25 und 0,1, auf eine Stelle", () => {
    // zehn Serien σ 8,0, 8,5 … 12,5
    const cards = Array.from({ length: 10 }, (_, i) => sigmaCard(8 + i / 2))
    const s = thresholdSuggestions({ measure: "spread", scoring: "decimal", shots: 10 }, cards)
    // Median von 8,0 … 12,5 = 10,25; 0,25 → 9,125; 0,1 → 8,45
    expect(s).toEqual({ n: 10, unit: "series", usual: 10.3, quarter: 9.1, tenth: 8.5 })
  })

  it("Streuung: Vorschläge nur in den Grenzen, die das Speichern annimmt (1 bis 50 mm)", () => {
    const tight = Array.from({ length: 10 }, () => sigmaCard(0.4))
    expect(
      thresholdSuggestions({ measure: "spread", scoring: "rings", shots: 10 }, tight)
    ).toMatchObject({
      usual: 1,
      quarter: 1,
      tenth: 1,
    })
    const wide = Array.from({ length: 10 }, () => sigmaCard(80))
    expect(
      thresholdSuggestions({ measure: "spread", scoring: "rings", shots: 10 }, wide)
    ).toMatchObject({
      usual: 50,
    })
  })

  it("unter zehn Werten kein Vorschlag; andere Schusszahl, ohne Lage, Einschießen und „zählt nicht“ zählen nicht", () => {
    const cards = [
      ...Array.from({ length: 9 }, (_, i) => sigmaCard(8 + i)),
      sigmaCard(9, 5),
      sigmaCard(null),
      { ...sigmaCard(9), warmup: true },
      { ...sigmaCard(9), excluded: true },
    ]
    expect(
      thresholdSuggestions({ measure: "spread", scoring: "rings", shots: 10 }, cards)
    ).toBeNull()
  })

  it("Scheibe: Ergebnisse mit der Schusszahl, ganze Ringe ganz, Zehntel auf eine Stelle", () => {
    const cards = [
      ...Array.from({ length: 10 }, (_, i) => card({ rings: 350 + i, decimal: 365.05 + i })),
      card({ shots: 20, rings: 190, decimal: 199 }),
    ]
    // 350 … 359: Median 354,5, 0,75 → 356,75, 0,9 → 358,1
    expect(thresholdSuggestions({ measure: "card", scoring: "rings", shots: 40 }, cards)).toEqual({
      n: 10,
      unit: "card",
      usual: 355,
      quarter: 357,
      tenth: 358,
    })
    // 365,05 … 374,05: Median 369,55 → 369,6
    expect(
      thresholdSuggestions({ measure: "average", scoring: "decimal", shots: 40 }, cards)
    ).toMatchObject({ usual: 369.6, quarter: 371.8, tenth: 373.2 })
  })

  it("Jeder Schuss: Quantile der Werte aller Schüsse in der Wertung", () => {
    // 4 Scheiben: je 2× 8, 1× 9, 1× 10 → 16 Schüsse: 8×8, 4×9, 4×10
    const cards = Array.from({ length: 4 }, () =>
      card({
        shotValues: {
          rings: [
            [80, 2],
            [90, 1],
            [100, 1],
          ],
          decimal: [
            [85, 2],
            [93, 1],
            [104, 1],
          ],
        },
      })
    )
    expect(thresholdSuggestions({ measure: "shot", scoring: "rings", shots: null }, cards)).toEqual(
      {
        n: 16,
        unit: "shot",
        usual: 9,
        quarter: 9,
        tenth: 10,
      }
    )
    expect(
      thresholdSuggestions({ measure: "shot", scoring: "decimal", shots: null }, cards)
    ).toMatchObject({ usual: 8.9, quarter: 9.6, tenth: 10.4 })
  })
})
