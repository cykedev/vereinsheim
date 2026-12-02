import { describe, expect, it } from "vitest"

import { forbiddenIn } from "@vereinsheim/lib/wording"

import type { GoalDetail } from "./detail"
import {
  closerView,
  detailView,
  NO_STANDOUT,
  practiceView,
  readingLegend,
  readingView,
  type DetailView,
} from "./detail-text"
import type { PracticeComparison } from "./judgement"
import type { GoalRule } from "./measure"
import type { CardReading } from "./reading"

const day = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`

const rule = (extra: Partial<GoalRule> = {}): GoalRule => ({
  measure: "card",
  threshold: 350,
  scoring: "rings",
  shots: 40,
  cards: "all",
  from: "2026-09-01",
  to: null,
  ...extra,
})

const base = { cardId: "c", day: "2026-11-20", startedAtMs: 0, practiced: false }

const texts = (view: DetailView) => [
  view.big?.value ?? "",
  view.big?.caption ?? "",
  ...view.lines,
  view.rowsTitle ?? "",
  ...view.rows.flatMap((r) => [r.yes, r.no, r.spoken]),
  view.after ?? "",
]

const positions = (...list: [number, number][]) =>
  list.map(([hits, counted], i) => ({ series: i + 1, hits, counted }))

describe("detailView", () => {
  const card = (extra: Partial<Extract<GoalDetail, { measure: "card" }>> = {}): GoalDetail => ({
    measure: "card",
    shortfall: { value: 5, basis: 11 },
    missed: 11,
    counted: 66,
    soll: 85,
    positions: positions([9, 11], [9, 11], [6, 11], [5, 11]),
    standout: null,
    ...extra,
  })
  const r340 = rule({ threshold: 340 })

  it("Scheibe: was meist fehlt, wie viele darunter, je Serie gegen das Soll in den verfehlten", () => {
    const view = detailView(r340, card(), day)
    expect(view.big).toEqual({ value: "5 Ringe", caption: "fehlen einer Scheibe unter 340 meist" })
    expect(view.lines).toEqual(["11 von 66 Scheiben unter 340."])
    expect(view.rowsTitle).toBe("Für 340 braucht jede Serie 85. In den 11 Scheiben darunter:")
    expect(view.rows.map((r) => [r.label, r.yes, r.no])).toEqual([
      ["S1", "9× ≥ 85", "2× < 85"],
      ["S2", "9× ≥ 85", "2× < 85"],
      ["S3", "6× ≥ 85", "5× < 85"],
      ["S4", "5× ≥ 85", "6× < 85"],
    ])
    expect(view.rows[2]).toMatchObject({
      hits: 6,
      misses: 5,
      spoken: "Serie 3: 6 Serien ab 85, 5 darunter",
    })
    expect(view.after).toBe(NO_STANDOUT)
    expect(detailView(r340, card({ standout: 4 }), day).after).toBe(
      "Serie 4 bleibt klar öfter unter 85 als die übrigen."
    )
  })

  it("Scheibe: unter fünf verfehlten sagt die Seite, ab wann die Serien kommen", () => {
    const view = detailView(
      r340,
      card({ shortfall: { value: 2.5, basis: 2 }, missed: 2, positions: [] }),
      day
    )
    expect(view.big?.value).toBe("2 bis 3 Ringe")
    expect(view.rows).toEqual([])
    expect(view.after).toBe("Ab fünf Scheiben unter 340 steht hier, welche Serie fehlt. Bisher 2.")
  })

  it("Scheibe: alles erreicht, aus Summen ohne Serien, in Zehnteln", () => {
    const all = detailView(r340, card({ shortfall: null, missed: 0, positions: [] }), day)
    expect(all).toEqual({
      big: null,
      lines: ["Bisher hat jede Scheibe 340 erreicht."],
      rowsTitle: null,
      rows: [],
      after: null,
    })
    const sums = detailView(r340, card({ soll: null, positions: [] }), day)
    expect([sums.rowsTitle, sums.rows, sums.after]).toEqual([null, [], null])
    const decimal = detailView(
      rule({ scoring: "decimal", threshold: 365 }),
      card({ shortfall: { value: 4.25, basis: 11 }, soll: 91.25 }),
      day
    )
    expect(decimal.big?.value).toBe("4,3 Ringe")
    expect(decimal.rows[0].yes).toBe("9× ≥ 91,3")
  })

  it("Serie: was meist fehlt und wie oft jede Serie die Messlatte schafft", () => {
    const view = detailView(
      rule({ measure: "series", threshold: 87, shots: 10 }),
      {
        measure: "series",
        shortfall: { value: 2, basis: 61 },
        positions: positions([9, 23], [10, 23], [4, 23], [8, 23]),
        standout: 3,
      },
      day
    )
    expect(view.big).toEqual({ value: "2 Ringe", caption: "fehlen einer Serie unter 87 meist" })
    expect(view.rowsTitle).toBe("Wie oft jede Serie 87 schafft")
    expect(view.rows[0]).toMatchObject({
      yes: "9× ≥ 87",
      no: "14× < 87",
      spoken: "Serie 1: 9 Mal ab 87, 14 darunter",
    })
    expect(view.after).toBe("Serie 3 bleibt klar öfter unter 87 als die übrigen.")
  })

  it("Serie: jede erreicht, eine Position mit nur drei Werten", () => {
    const view = detailView(
      rule({ measure: "series", threshold: 87, shots: 10 }),
      { measure: "series", shortfall: null, positions: positions([6, 6], [3, 3]), standout: null },
      day
    )
    expect(view.big).toBeNull()
    expect(view.lines).toEqual(["Bisher hat jede Serie 87 erreicht."])
    expect(view.rows[1]).toMatchObject({ yes: "3× ≥ 87", no: "0× < 87", misses: 0 })
  })

  it("Jeder Schuss: was meist darunter liegt, längste Folge mit Tag, je Serie", () => {
    const shotRule = rule({ measure: "shot", threshold: 8, shots: null })
    const view = detailView(
      shotRule,
      {
        measure: "shot",
        misses: 4,
        longest: { run: 27, day: "2026-11-06" },
        positions: positions([153, 180], [154, 180]),
        standout: null,
      },
      day
    )
    expect(view.big).toEqual({ value: "4 Schüsse", caption: "unter 8 auf einer Scheibe meist" })
    expect(view.lines).toEqual(["Längste Folge ab 8: 27 Schüsse am 06.11."])
    expect(view.rowsTitle).toBe("Wie oft ein Schuss 8 schafft, je Serie")
    expect(view.rows[0]).toMatchObject({
      yes: "153× ≥ 8",
      no: "27× < 8",
      spoken: "Serie 1: 153 Schüsse ab 8, 27 darunter",
    })
    expect(view.after).toBe(NO_STANDOUT)
    const half = detailView(
      shotRule,
      { measure: "shot", misses: 2.5, longest: null, positions: [], standout: null },
      day
    )
    expect(half.big?.value).toBe("2 bis 3 Schüsse")
    expect(half.lines).toEqual([
      "Für die Serien und die längste Folge fehlt die Reihenfolge der Schüsse.",
    ])
    const none = detailView(
      shotRule,
      { measure: "shot", misses: 0, longest: null, positions: positions([40, 40]), standout: 1 },
      day
    )
    expect(none.big).toBeNull()
    expect(none.lines).toEqual(["Auf einer Scheibe liegt meist kein Schuss unter 8."])
    expect(none.after).toBe("In Serie 1 liegen klar öfter Schüsse unter 8 als in den übrigen.")
  })

  it("Streuung: übliche Streuung, wie viel kleiner sie werden muss, je Serie gezählt", () => {
    const spreadRule = rule({ measure: "spread", threshold: 11, shots: 10 })
    const view = detailView(
      spreadRule,
      {
        measure: "spread",
        median: 11.42,
        positions: positions([0, 5], [3, 5]),
        standout: 1,
      },
      day
    )
    expect(view.big).toEqual({ value: "11,42 mm", caption: "streut eine Serie bei dir üblich" })
    expect(view.lines).toEqual(["Für das Ziel muss sie um 0,42 mm kleiner werden."])
    expect(view.rowsTitle).toBe("Wie oft jede Serie 11 mm schafft")
    expect(view.rows[0]).toMatchObject({
      yes: "0× ≤ 11 mm",
      no: "5× > 11 mm",
      spoken: "Serie 1: 0 Mal bis 11 mm, 5 darüber",
    })
    expect(view.after).toBe("Serie 1 bleibt klar öfter über 11 mm als die übrigen.")
    expect(
      detailView(
        spreadRule,
        { measure: "spread", median: 10.5, positions: [], standout: null },
        day
      ).lines
    ).toEqual(["Das liegt 0,50 mm unter der Messlatte."])
  })

  it("Schnitt: mit Ende was die übrigen bringen müssen, ohne Ende was den Schnitt hebt", () => {
    const r = rule({ measure: "average", to: "2027-03-31" })
    const view = detailView(
      r,
      {
        measure: "average",
        mean: 346,
        needed: { value: 353.05, remaining: 21, reachable: true },
        ended: false,
      },
      day
    )
    expect(view.big).toEqual({
      value: "353,1",
      caption: "brauchen die übrigen Scheiben im Schnitt",
    })
    expect(view.lines).toEqual([
      "Bis 31.03. kommen bei deinem Tempo etwa 21 Scheiben dazu.",
      "Erreichen sie im Schnitt 353,1, steht der Schnitt bei 350.",
    ])
    expect(
      detailView(
        { ...r, to: null },
        { measure: "average", mean: 346, needed: null, ended: false },
        day
      ).lines
    ).toEqual(["Jede Scheibe über 346 hebt den Schnitt."])
    const unreachable = detailView(
      r,
      {
        measure: "average",
        mean: 330,
        needed: { value: 412, remaining: 3, reachable: false },
        ended: false,
      },
      day
    )
    expect(unreachable.big).toEqual({
      value: "412,0",
      caption: "bräuchten die übrigen Scheiben im Schnitt",
    })
    expect(unreachable.lines[1]).toBe(
      "So viel bringt keine Scheibe. Bei deinem Tempo erreicht der Schnitt 350 nicht mehr."
    )
    expect(
      detailView(r, { measure: "average", mean: 346, needed: null, ended: true }, day).lines
    ).toEqual(["Der Zeitraum ist vorbei. Neue Scheiben ändern diesen Schnitt nicht mehr."])
  })

  it("unter fünf Scheiben nur der Satz, ab wann die Seite etwas sagt", () => {
    expect(detailView(rule(), { measure: "tooFew", cards: 1 }, day)).toMatchObject({
      big: null,
      lines: ["Ab fünf Scheiben steht hier, woran es hängt. Bisher 1."],
      rows: [],
    })
  })

  it("keine Semikolons und keine drei Punkte", () => {
    const all = texts(detailView(r340, card({ standout: 2 }), day))
    expect(forbiddenIn(all)).toEqual([])
  })
})

describe("closerView", () => {
  const side = (mean: number, hits = 0, counted = 10) => ({ cards: 3, counted, hits, mean })

  it("unter fünf Abenden, Scheibe im Schnitt, Serie als Anteil", () => {
    expect(closerView(rule(), { state: "tooFew", evenings: 1 })).toEqual({
      numbers: null,
      verdict: "Ab fünf Abenden steht hier, ob du näher kommst. Bisher 1 Abend.",
    })
    expect(closerView(rule(), { state: "same", last: side(347.3), before: side(345.7) })).toEqual({
      numbers: "Die letzten drei Abende im Schnitt 347, davor 346.",
      verdict: "Kein klarer Unterschied.",
    })
    expect(
      closerView(rule({ measure: "series" }), {
        state: "closer",
        last: side(0, 5, 12),
        before: side(0, 21, 82),
      })
    ).toEqual({
      numbers: "Die letzten drei Abende 42 % der Serien, davor 26 %.",
      verdict: "Du kommst näher.",
    })
  })
})

describe("practiceView", () => {
  const comparison = (extra: Partial<PracticeComparison>): PracticeComparison => ({
    state: "same",
    practiced: { cards: 1, counted: 4, hits: 2, mean: 10.9 },
    other: { cards: 24, counted: 82, hits: 30, mean: 11.7 },
    notCounting: { excluded: 0, warmup: 0, other: 0 },
    ...extra,
  })
  const spread = rule({ measure: "spread", threshold: 11, shots: 10 })

  it("Kacheln mit Anteil, kein Urteil mit Grund, was nicht zählt", () => {
    const view = practiceView(
      spread,
      comparison({ state: "tooFew", notCounting: { excluded: 3, warmup: 0, other: 0 } })
    )
    expect(view.tiles).toEqual([
      { label: "beim Üben", value: "2 von 4", sub: "Serien bis 11,0 mm · 50 %" },
      { label: "sonst", value: "30 von 82", sub: "Serien bis 11,0 mm · 37 %" },
    ])
    expect(view.verdict).toBe("Noch kein Urteil.")
    expect(view.reason).toBe(
      "Ab fünf geübten Scheiben sagt die Seite, ob es einen Unterschied gibt. Bisher 1."
    )
    expect(view.notCounting).toBe("3 geübte Scheiben zählen nicht: 3 als „zählt nicht“ markiert.")
  })

  it("ohne Treffer auf beiden Seiten steht der Schnitt groß", () => {
    const view = practiceView(
      rule({ threshold: 360 }),
      comparison({
        practiced: { cards: 3, counted: 3, hits: 0, mean: 335 },
        other: { cards: 20, counted: 20, hits: 0, mean: 344 },
      })
    )
    expect(view.tiles?.map((t) => [t.value, t.sub])).toEqual([
      ["335", "im Schnitt · 3 Scheiben"],
      ["344", "im Schnitt · 20 Scheiben"],
    ])
  })

  it("ohne Scheibe ohne Üben steht „–“ mit Grund statt „0 von 0“", () => {
    const view = practiceView(
      spread,
      comparison({ state: "tooFew", other: { cards: 0, counted: 0, hits: 0, mean: null } })
    )
    expect(view.tiles?.[1]).toEqual({
      label: "sonst",
      value: "–",
      sub: "noch keine Scheibe ohne Üben",
    })
  })

  it("nichts geübt: der Hinweis, wie man übt", () => {
    const view = practiceView(spread, comparison({ state: "none" }))
    expect(view.tiles).toBeNull()
    expect(view.reason).toMatch(/^Noch an keiner Scheibe geübt\./)
  })

  it("geübt, aber keine zählt: kein „noch an keiner geübt“, dafür der Grund", () => {
    const view = practiceView(
      spread,
      comparison({ state: "none", notCounting: { excluded: 0, warmup: 0, other: 1 } })
    )
    expect(view.tiles).toBeNull()
    expect(view.reason).toBe("Noch keine geübte Scheibe, die für dieses Ziel zählt.")
    expect(view.notCounting).toBe("1 geübte Scheibe zählt nicht: 1 passt nicht zur Messung.")
  })
})

describe("readingView", () => {
  const card = (extra: Partial<Extract<CardReading, { measure: "card" }>>): CardReading => ({
    ...base,
    measure: "card",
    total: 336,
    margin: -4,
    soll: 85,
    series: [
      { value: 86, hit: true },
      { value: 84, hit: false },
      { value: 83, hit: false },
      { value: 83, hit: false },
    ],
    ...extra,
  })
  const r340 = rule({ threshold: 340 })

  it("Scheibe: das Ergebnis als Pille, dann jede Serie gegen das Soll", () => {
    expect(readingView(r340, card({}))).toEqual({
      total: { text: "336", hit: false },
      chips: [
        { text: "86", hit: true },
        { text: "84", hit: false },
        { text: "83", hit: false },
        { text: "83", hit: false },
      ],
      note: null,
    })
    expect(readingView(r340, card({ total: 341, margin: 1 })).total).toEqual({
      text: "341",
      hit: true,
    })
    expect(readingView(r340, card({ series: null })).chips).toBeNull()
    expect(readingLegend(r340, [card({})])).toBe(
      "Ergebnis gegen 340, dann jede Serie gegen 85. Gold heißt geschafft."
    )
    expect(readingLegend(r340, [card({ series: null })])).toBe(
      "Ergebnis gegen 340. Gold heißt geschafft."
    )
  })

  it("Serie, Jeder Schuss, Streuung und Schnitt", () => {
    const seriesRule = rule({ measure: "series", threshold: 87, shots: 10 })
    expect(
      readingView(seriesRule, {
        ...base,
        measure: "series",
        total: 350,
        values: [
          { series: 1, value: 88, hit: true },
          { series: 2, value: 86, hit: false },
        ],
        hits: 1,
        counted: 2,
      })
    ).toEqual({
      total: { text: "350", hit: null },
      chips: [
        { text: "88", hit: true },
        { text: "86", hit: false },
      ],
      note: null,
    })
    const shotRule = rule({ measure: "shot", threshold: 8, shots: null })
    const shot = readingView(shotRule, {
      ...base,
      measure: "shot",
      count: 35,
      n: 38,
      longest: 20,
      series: [
        { hits: 10, shots: 10 },
        { hits: 9, shots: 10 },
        { hits: 9, shots: 10 },
        { hits: 7, shots: 8 },
      ],
    })
    expect(shot.total).toEqual({ text: "35 von 38", hit: null })
    expect(shot.chips?.map((c) => [c.text, c.hit])).toEqual([
      ["10/10", true],
      ["9/10", false],
      ["9/10", false],
      ["7/8", false],
    ])
    const single = readingView(shotRule, {
      ...base,
      measure: "shot",
      count: 7,
      n: 8,
      longest: 5,
      series: [{ hits: 7, shots: 8 }],
    })
    expect(single).toEqual({ total: { text: "7 von 8", hit: null }, chips: null, note: null })
    const spreadRule = rule({ measure: "spread", threshold: 11, shots: 10 })
    expect(
      readingView(spreadRule, {
        ...base,
        measure: "spread",
        total: null,
        values: [
          { series: 1, value: 10.4, hit: true },
          { series: 2, value: 10.98, hit: true },
          { series: 3, value: 11.04, hit: false },
        ],
        hits: 2,
        counted: 3,
      })
    ).toEqual({
      total: { text: "–", hit: null },
      // auf eine Stelle gerundet sähen 10,98 und 11,04 wie die Messlatte aus
      chips: [
        { text: "10,4", hit: true },
        { text: "10,98", hit: true },
        { text: "11,04", hit: false },
      ],
      note: null,
    })
    const average = rule({ measure: "average" })
    expect(readingView(average, { ...base, measure: "average", total: 351, effect: "up" })).toEqual(
      { total: { text: "351", hit: true }, chips: null, note: "hebt den Schnitt" }
    )
    expect(
      readingView(average, { ...base, measure: "average", total: 340, effect: null }).note
    ).toBe("erste Scheibe")
    expect([seriesRule, shotRule, spreadRule, average].map((r) => readingLegend(r, []))).toEqual([
      "Ergebnis, dann jede Serie gegen 87. Gold heißt geschafft.",
      "Schüsse ab 8 von allen, dann je Serie. Gold heißt geschafft.",
      "Ergebnis, dann die Streuung jeder Serie in mm, Messlatte 11 mm. Gold heißt geschafft.",
      "Ergebnis gegen 350. Gold heißt geschafft.",
    ])
  })
})
