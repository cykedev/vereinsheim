import { describe, expect, it } from "vitest"

import type { GoalRule, GoalStand } from "./measure"
import {
  basisLine,
  bigNumber,
  nothingCounted,
  previewLine,
  standLine,
  ruleThresholdText,
  standTiles,
  startState,
  startTitle,
  thresholdText,
} from "./stand-text"

const rule = (extra: Partial<GoalRule> = {}): GoalRule => ({
  measure: "card",
  threshold: 355,
  scoring: "rings",
  shots: 40,
  cards: "all",
  from: "2026-09-01",
  to: "2027-08-31",
  ...extra,
})

const point = (day: string, value: number, hit: boolean) => ({
  cardId: day,
  day,
  startedAtMs: 0,
  series: null,
  value,
  hit,
})

const stand = (extra: Partial<GoalStand> = {}): GoalStand => ({
  counted: 3,
  hits: 2,
  recent: { counted: 3, hits: 2 },
  best: point("2026-10-20", 362, true),
  mean: null,
  points: [
    point("2026-10-01", 350, false),
    point("2026-10-20", 362, true),
    point("2026-10-21", 356, true),
  ],
  cards: 3,
  left: { noValue: 0, otherShots: 0, noSeries: 0, noPosition: 0, noShots: 0 },
  unit: "card",
  ...extra,
})

describe("Sätze zum Stand", () => {
  it("Schwelle in der Wertung des Ziels", () => {
    expect(thresholdText(355, "rings")).toBe("355")
    expect(thresholdText(365.5, "decimal")).toBe("365,5")
  })

  it("Zeile, große Zahl und Start bei Scheiben und Serien", () => {
    expect(standLine(rule(), stand())).toBe("2 von 3 Scheiben ab 355")
    expect(
      standLine(rule({ measure: "series", threshold: 92 }), stand({ counted: 1, hits: 1 }))
    ).toBe("1 von 1 Serie ab 92")
    expect(bigNumber(rule(), stand())).toEqual({
      value: "2",
      caption: "von 3 Scheiben ab 355 Ringen",
    })
    expect(startState(rule(), stand())).toBe("2 von 3 Scheiben")
    expect(previewLine(rule(), stand())).toBe("Bisher in diesem Zeitraum: 2 von 3 Scheiben ab 355.")
  })

  it("Schnitt mit einer Stelle", () => {
    const average = rule({ measure: "average", threshold: 350 })
    const s = stand({ mean: 352.94 })
    expect(standLine(average, s)).toBe("Schnitt 352,9 über 3 Scheiben")
    expect(bigNumber(average, s)).toEqual({
      value: "352,9",
      caption: "Schnitt über 3 Scheiben · Ziel 350",
    })
    expect(startState(average, s)).toBe("bisher 352,9")
  })

  it("ohne gezählte Scheibe kein Wert, ein Satz statt einer Zahl", () => {
    const none = stand({
      counted: 0,
      hits: 0,
      best: null,
      points: [],
      recent: { counted: 0, hits: 0 },
    })
    expect(bigNumber(rule(), none)).toBeNull()
    expect(standTiles(rule(), none, (d) => d)).toBeNull()
    expect(previewLine(rule(), { ...none, cards: 0 })).toBe(
      "Bisher keine Scheibe in diesem Zeitraum."
    )
    expect(
      previewLine(rule(), {
        ...none,
        cards: 6,
        left: { noValue: 1, otherShots: 5, noSeries: 0, noPosition: 0, noShots: 0 },
      })
    ).toBe("Bisher zählt keine der 6 Scheiben: 5 mit anderer Schusszahl, 1 ohne Ergebnis.")
    expect(nothingCounted(rule(), { ...none, cards: 6 })).toBe(
      "Noch zählt keine Scheibe in diesem Zeitraum."
    )
    expect(nothingCounted(rule({ measure: "series" }), { ...none, cards: 6 })).toBe(
      "Noch zählt keine Serie in diesem Zeitraum."
    )
    expect(standLine(rule({ measure: "average" }), { ...none, cards: 0 })).toBe(
      "Noch keine Scheibe in diesem Zeitraum."
    )
    // auf Start ein Satz statt „0 von 0“
    expect(startState(rule(), { ...none, cards: 6 })).toBe("noch keine Scheibe zählt")
    expect(startState(rule({ measure: "series" }), none)).toBe("noch keine Serie zählt")
    expect(startState(rule({ measure: "average" }), { ...none, mean: null })).toBe(
      "noch keine Scheibe zählt"
    )
  })

  it("Kacheln: zuletzt, das Beste mit Tag, der Schnitt der gezählten", () => {
    expect(standTiles(rule(), stand({ counted: 8, hits: 5 }), (d) => `Tag ${d}`)).toEqual({
      recent: "2 von 3",
      best: { value: "362", day: "Tag 2026-10-20" },
      mean: "356,0",
    })
    // „zuletzt“ umfasst alles Gezählte: keine Kachel, die die große Zahl wiederholt
    expect(standTiles(rule(), stand(), (d) => `Tag ${d}`)).toEqual({
      recent: null,
      best: { value: "362", day: "Tag 2026-10-20" },
      mean: "356,0",
    })
  })

  it("Grundlage nur, wenn etwas nicht zählt", () => {
    expect(basisLine(stand())).toBeNull()
    expect(
      basisLine(
        stand({
          cards: 14,
          left: { noValue: 2, otherShots: 1, noSeries: 0, noPosition: 0, noShots: 0 },
        })
      )
    ).toBe("über 14 Scheiben · 2 ohne Ergebnis zählen nicht · 1 mit anderer Schusszahl zählt nicht")
  })
})

describe("Sätze zu jedem Schuss und zur Streuung je Serie", () => {
  const shotRule = rule({ measure: "shot", threshold: 9, shots: null })
  const shotStand = stand({
    unit: "shot",
    counted: 600,
    hits: 412,
    recent: { counted: 400, hits: 300 },
    best: { ...point("2026-10-20", 85, true), hit: null, count: 34, n: 40 },
    mean: 68.7,
  })
  const spreadRule = rule({ measure: "spread", threshold: 10, shots: 10, scoring: "decimal" })
  const spreadStand = stand({
    unit: "series",
    counted: 30,
    hits: 8,
    best: point("2026-10-20", 9.42, true),
    points: [point("2026-10-01", 11, false), point("2026-10-20", 9.42, true)],
  })

  it("Messlatte in ihrer Einheit", () => {
    expect(ruleThresholdText(shotRule)).toBe("9")
    expect(ruleThresholdText({ ...shotRule, scoring: "decimal", threshold: 9.5 })).toBe("9,5")
    expect(ruleThresholdText(spreadRule)).toBe("10,0 mm")
  })

  it("Zeile, große Zahl, Start und Titel auf Start", () => {
    expect(standLine(shotRule, shotStand)).toBe("412 von 600 Schüssen ab 9")
    expect(bigNumber(shotRule, shotStand)).toEqual({
      value: "412",
      caption: "von 600 Schüssen ab 9",
    })
    expect(startState(shotRule, shotStand)).toBe("412 von 600 Schüssen")
    expect(startTitle(shotRule)).toBe("Ziel jeder Schuss ab 9")
    expect(standLine(spreadRule, spreadStand)).toBe("8 von 30 Serien bis 10,0 mm")
    expect(bigNumber(spreadRule, spreadStand)).toEqual({
      value: "8",
      caption: "von 30 Serien bis 10,0 mm",
    })
    expect(startState(spreadRule, spreadStand)).toBe("8 von 30 Serien")
    expect(startTitle(spreadRule)).toBe("Ziel Streuung bis 10,0 mm")
    expect(startTitle(rule())).toBe("Ziel ab 355")
    expect(startTitle(rule({ measure: "average", threshold: 350 }))).toBe("Ziel Schnitt 350")
  })

  it("Kacheln: Anteil und Bestes in Prozent, Streuung in mm mit zwei Stellen", () => {
    expect(standTiles(shotRule, shotStand, (day) => day)).toEqual({
      recent: "300 von 400",
      best: { value: "85 %", day: "2026-10-20" },
      mean: "69 %",
    })
    expect(standTiles(spreadRule, spreadStand, (day) => day)).toEqual({
      recent: "2 von 3",
      best: { value: "9,42 mm", day: "2026-10-20" },
      mean: "10,21 mm",
    })
  })

  it("nichts gezählt und Gründe in den Wörtern der Messart", () => {
    const none = stand({ counted: 0, hits: 0, points: [], best: null, cards: 2 })
    expect(nothingCounted(shotRule, none)).toBe("Noch zählt kein Schuss in diesem Zeitraum.")
    expect(startState(shotRule, { ...none, unit: "shot" })).toBe("noch kein Schuss zählt")
    expect(startState(spreadRule, { ...none, unit: "series" })).toBe("noch keine Serie zählt")
    expect(
      basisLine(
        stand({
          cards: 5,
          left: { noValue: 0, otherShots: 0, noSeries: 0, noPosition: 2, noShots: 1 },
        })
      )
    ).toBe("über 5 Scheiben · 2 ohne Lage zählen nicht · 1 ohne Schusswerte zählt nicht")
  })
})
