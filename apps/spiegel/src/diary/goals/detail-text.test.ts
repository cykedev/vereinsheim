import { describe, expect, it } from "vitest"

import { forbiddenIn } from "@vereinsheim/lib/wording"

import type { GoalDetail } from "./detail"
import {
  closerView,
  detailView,
  missedTable,
  NO_STANDOUT,
  practiceView,
  readingLegend,
  readingRows,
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
  view.counts?.title ?? "",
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

  it("Scheibe: was meist fehlt, wie viele darunter, das Soll je Serie, ob eine heraussticht", () => {
    const view = detailView(r340, card(), day)
    expect(view.big).toEqual({ value: "5 Ringe", caption: "fehlen einer Scheibe unter 340 meist" })
    expect(view.lines).toEqual(["11 von 66 Scheiben unter 340. Für 340 braucht jede Serie 85."])
    // die Serien stehen bei der Scheibe in der Tabelle der verfehlten, nicht als Zeile
    expect(view.counts).toBeNull()
    expect(view.after).toBe(NO_STANDOUT)
    expect(detailView(r340, card({ standout: 4 }), day).after).toBe(
      "Serie 4 bleibt klar öfter unter 85 als die übrigen."
    )
  })

  it("Scheibe: unter fünf verfehlten sagt die Seite, ab wann sie eine Serie nennt", () => {
    const view = detailView(
      r340,
      card({
        shortfall: { value: 2.5, basis: 2 },
        missed: 2,
        positions: positions([1, 2], [0, 2], [2, 2], [1, 2]),
        standout: null,
      }),
      day
    )
    expect(view.big?.value).toBe("2 bis 3 Ringe")
    expect(view.after).toBe(
      "Ab fünf Scheiben unter 340 sagt die Seite, ob eine Serie klar heraussticht. Bisher 2."
    )
  })

  it("Scheibe: alles erreicht, aus Summen ohne Serien, in Zehnteln", () => {
    const all = detailView(r340, card({ shortfall: null, missed: 0, positions: [] }), day)
    expect(all).toEqual({
      big: null,
      lines: ["Bisher hat jede Scheibe 340 erreicht."],
      counts: null,
      after: null,
    })
    const sums = detailView(r340, card({ soll: null, positions: [] }), day)
    expect([sums.lines, sums.counts, sums.after]).toEqual([
      ["11 von 66 Scheiben unter 340."],
      null,
      null,
    ])
    const decimal = detailView(
      rule({ scoring: "decimal", threshold: 365 }),
      card({ shortfall: { value: 4.25, basis: 11 }, soll: 91.25 }),
      day
    )
    expect(decimal.big?.value).toBe("4,3 Ringe")
    expect(decimal.lines[0]).toBe(
      "11 von 66 Scheiben unter 365,0. Für 365,0 braucht jede Serie 91,3."
    )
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
    expect(view.counts).toEqual({
      title: "Wie oft jede Serie 87 schafft:",
      items: [
        { label: "S1", hits: 9, of: null },
        { label: "S2", hits: 10, of: null },
        { label: "S3", hits: 4, of: null },
        { label: "S4", hits: 8, of: null },
      ],
      of: 23,
    })
    expect(view.after).toBe("Serie 3 bleibt klar öfter unter 87 als die übrigen.")
  })

  it("Serie: jede erreicht, Positionen verschieden oft gezählt tragen je ihr „von“", () => {
    const view = detailView(
      rule({ measure: "series", threshold: 87, shots: 10 }),
      { measure: "series", shortfall: null, positions: positions([6, 6], [3, 3]), standout: null },
      day
    )
    expect(view.big).toBeNull()
    expect(view.lines).toEqual(["Bisher hat jede Serie 87 erreicht."])
    expect(view.counts).toMatchObject({
      items: [
        { label: "S1", hits: 6, of: 6 },
        { label: "S2", hits: 3, of: 3 },
      ],
      of: null,
    })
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
    expect(view.counts).toMatchObject({
      title: "Wie oft ein Schuss 8 schafft, je Serie:",
      items: [
        { label: "S1", hits: 153 },
        { label: "S2", hits: 154 },
      ],
      of: 180,
    })
    expect(view.after).toBe(NO_STANDOUT)
    const half = detailView(
      shotRule,
      { measure: "shot", misses: 2.5, longest: null, positions: [], standout: null },
      day
    )
    expect(half.big?.value).toBe("2 bis 3 Schüsse")
    expect([half.counts, half.after]).toEqual([null, null])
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
    expect(view.counts).toMatchObject({
      title: "Wie oft jede Serie 11 mm schafft:",
      items: [
        { label: "S1", hits: 0 },
        { label: "S2", hits: 3 },
      ],
      of: 5,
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
      counts: null,
    })
  })

  it("keine Semikolons und keine drei Punkte", () => {
    const all = texts(detailView(r340, card({ standout: 2 }), day))
    expect(forbiddenIn(all)).toEqual([])
  })
})

describe("missedTable", () => {
  const r340 = rule({ threshold: 340 })
  const reading = (
    cardId: string,
    total: number,
    series: [number, boolean][] | null
  ): CardReading => ({
    ...base,
    cardId,
    measure: "card",
    total,
    margin: total - 340,
    soll: series ? 85 : null,
    series: series?.map(([value, hit]) => ({ value, hit })) ?? null,
  })
  const readings = [
    reading("a", 345, [
      [88, true],
      [86, true],
      [85, true],
      [86, true],
    ]),
    reading("b", 327, [
      [81, false],
      [84, false],
      [78, false],
      [84, false],
    ]),
    reading("c", 340, [
      [85, true],
      [85, true],
      [85, true],
      [85, true],
    ]),
    reading("d", 338, null),
  ]
  const detail = (extra: Partial<Extract<GoalDetail, { measure: "card" }>> = {}): GoalDetail => ({
    measure: "card",
    shortfall: { value: 7.5, basis: 2 },
    missed: 2,
    counted: 4,
    soll: 85,
    positions: positions([0, 1], [0, 1], [0, 1], [0, 1]),
    standout: null,
    ...extra,
  })

  it("nur die verfehlten, neueste zuerst, mit dem, was fehlt, und den Serien gegen das Soll", () => {
    const table = missedTable(r340, detail(), readings)
    // 340 genau erreicht ist nicht verfehlt, eine Scheibe aus Summen steht ohne Serien
    expect(
      table?.rows.map((r) => [r.id, r.total.text, r.extra, r.chips?.map((c) => c.text)])
    ).toEqual([
      ["b", "327", "−13", ["81", "84", "78", "84"]],
      ["d", "338", "−2", undefined],
    ])
    expect(table?.footer).toEqual({ label: "geschafft von 1", cells: ["0", "0", "0", "0"] })
  })

  it("verschieden oft gezählte Serien zählen in der Fußzeile je „geschafft/gezählt“", () => {
    const table = missedTable(r340, detail({ positions: positions([1, 3], [2, 2]) }), readings)
    expect(table?.footer).toEqual({ label: "geschafft", cells: ["1/3", "2/2"] })
  })

  it("ohne Serien keine Fußzeile, ohne verfehlte und bei anderen Arten keine Tabelle", () => {
    expect(missedTable(r340, detail({ positions: [], soll: null }), readings)?.footer).toBeNull()
    expect(missedTable(r340, detail({ missed: 0, shortfall: null }), readings)).toBeNull()
    expect(missedTable(r340, { measure: "tooFew", cards: 2 }, readings)).toBeNull()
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
    // sind alle Serien gleich lang, steht in der Pille nur, wie viele Schüsse sie schafft
    const even = (cardId: string, hits: number[]): Extract<CardReading, { measure: "shot" }> => ({
      ...base,
      cardId,
      measure: "shot",
      count: hits.reduce((a, b) => a + b, 0),
      n: 10 * hits.length,
      longest: 0,
      series: hits.map((h) => ({ hits: h, shots: 10 })),
    })
    const evenRows = [even("a", [10, 9]), even("b", [8, 10])]
    expect(readingRows(shotRule, evenRows).map((r) => r.chips?.map((c) => c.text))).toEqual([
      ["10", "9"],
      ["8", "10"],
    ])
    expect(readingLegend(shotRule, evenRows)).toBe(
      "Schüsse ab 8 von allen, dann je Serie von 10. Gold heißt geschafft."
    )
    // eine einzige Serie zählt nicht mit, eine kürzere Serie macht alle Pillen zu „h/s“
    const shorter: CardReading = {
      ...even("d", [7, 7]),
      series: [
        { hits: 7, shots: 8 },
        { hits: 7, shots: 10 },
      ],
    }
    const mixed = [...evenRows, even("c", [9]), shorter]
    expect(readingRows(shotRule, mixed)[0].chips?.map((c) => c.text)).toEqual(["10/10", "9/10"])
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
