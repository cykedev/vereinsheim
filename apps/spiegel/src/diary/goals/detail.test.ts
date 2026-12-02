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

/** eine Scheibe aus vier Serien zu zehn, Ergebnis ihre Summe */
const seriesCard = (day: number, s: (number | null)[], sigma?: number[]) =>
  card(day, {
    rings: s.every((v) => v !== null) ? (s as number[]).reduce((a, b) => a + b, 0) : null,
    series: s.map((r, i) => ({
      series: i + 1,
      shots: 10,
      rings: r,
      decimal: null,
      sigmaMm: sigma?.[i] ?? 10,
    })),
  })

const hits = (d: { positions: { series: number; hits: number; counted: number }[] }) =>
  d.positions.map((p) => [p.series, p.hits, p.counted])

describe("goalDetail: Scheibe", () => {
  const r340 = rule({ threshold: 340 })

  it("unter fünf gezählten Scheiben liest die Seite noch nichts heraus", () => {
    const cards = [1, 2, 3, 4].map((day) => card(day, { rings: 340 }))
    expect(detail(rule(), cards)).toEqual({ measure: "tooFew", cards: 4 })
    expect(detail(rule(), [...cards, card(5, { rings: 345 })]).measure).toBe("card")
  })

  it("wie viel einer verfehlten Scheibe meist fehlt; je Serie nur über die verfehlten, gegen das Soll", () => {
    const cards = [
      // verfehlt: Serie 3 jedes Mal unter 85, die übrigen darüber
      ...[1, 2, 3, 4, 5, 6].map((day) => seriesCard(day, [86, 86, 80 + (day % 2), 86])),
      // erreicht: zählen für die Zeilen nicht, auch wenn Serie 3 hier unter 85 bleibt
      seriesCard(7, [90, 90, 84, 90]),
      seriesCard(8, [90, 90, 84, 90]),
    ]
    const d = detail(r340, cards)
    if (d.measure !== "card") throw new Error(d.measure)
    // fehlend: dreimal 2 (338), dreimal 1 (339) → Median 1,5
    expect(d.shortfall).toEqual({ value: 1.5, basis: 6 })
    expect([d.missed, d.counted, d.soll]).toEqual([6, 8, 85])
    expect(hits(d)).toEqual([
      [1, 6, 6],
      [2, 6, 6],
      [3, 0, 6],
      [4, 6, 6],
    ])
    expect(d.standout).toBe(3)
  })

  it("eine Serie, die nur etwas öfter fehlt, wird nicht genannt", () => {
    // Serie 3 viermal unter 85, Serie 1 dreimal: p etwa 0,02, unter 0,05, aber über 0,05 ÷ 4 Positionen
    const s3 = [80, 80, 80, 80, 85, 85]
    const s1 = [80, 85, 85, 85, 80, 80]
    const cards = s3.map((v, i) => seriesCard(i + 1, [s1[i], 85, v, 85]))
    const d = detail(r340, cards)
    if (d.measure !== "card") throw new Error(d.measure)
    expect(d.missed).toBe(6)
    expect(d.positions[2]).toEqual({ series: 3, hits: 2, counted: 6 })
    expect(d.standout).toBeNull()
  })

  it("unter fünf verfehlten Scheiben zählen die Serien schon, nur keine sticht heraus", () => {
    const cards = [
      ...[1, 2].map((day) => seriesCard(day, [86, 86, 80, 86])),
      ...[3, 4, 5, 6].map((day) => seriesCard(day, [90, 90, 90, 90])),
    ]
    const d = detail(r340, cards)
    expect(d).toMatchObject({ measure: "card", missed: 2, soll: 85, standout: null })
    expect(d.measure === "card" && hits(d)).toEqual([
      [1, 2, 2],
      [2, 2, 2],
      [3, 0, 2],
      [4, 2, 2],
    ])
    expect(d.measure === "card" && d.shortfall?.value).toBe(2)
  })

  it("alles erreicht: keine Zahl, keine Zeilen; nichts erreicht: jede Scheibe zählt für die Zeilen", () => {
    const all = [1, 2, 3, 4, 5].map((day) => seriesCard(day, [90, 90, 90, 90]))
    expect(detail(r340, all)).toMatchObject({ shortfall: null, missed: 0, positions: [] })
    const none = [1, 2, 3, 4, 5].map((day) => seriesCard(day, [84, 84, 84, 84]))
    const d = detail(r340, none)
    expect(d).toMatchObject({ missed: 5, counted: 5, shortfall: { value: 4, basis: 5 } })
    expect(d.measure === "card" && hits(d)).toEqual([
      [1, 0, 5],
      [2, 0, 5],
      [3, 0, 5],
      [4, 0, 5],
    ])
  })

  it("Scheiben aus Summen ohne Serien: kein Soll, keine Zeilen", () => {
    const cards = [1, 2, 3, 4, 5, 6].map((day) => card(day, { rings: 330 }))
    expect(detail(r340, cards)).toMatchObject({ missed: 6, soll: null, positions: [] })
  })

  it("nur Scheiben mit der üblichen Form der Serien zählen je Position", () => {
    const cards = [
      ...[1, 2, 3, 4, 5].map((day) => seriesCard(day, [84, 84, 84, 84])),
      card(9, { rings: 330, series: fourSeries([110, 110, 110]) }),
    ]
    const d = detail(r340, cards)
    expect(d).toMatchObject({ missed: 6 })
    expect(d.measure === "card" && d.positions.map((p) => p.counted)).toEqual([5, 5, 5, 5])
  })
})

describe("goalDetail: Serie und Streuung", () => {
  it("Serie: wie viel einer verfehlten Serie fehlt und wie oft jede Position die Messlatte schafft", () => {
    const cards = [1, 2, 3, 4, 5, 6].map((i) =>
      card(i, { series: fourSeries([85, 89, i < 4 ? 87 : 90, 86]) })
    )
    const d = detail(rule({ measure: "series", threshold: 88, shots: 10 }), cards)
    if (d.measure !== "series") throw new Error(d.measure)
    // fehlende Ringe: sechsmal 3, dreimal 1, sechsmal 2 → Median 2
    expect(d.shortfall).toEqual({ value: 2, basis: 15 })
    expect(hits(d)).toEqual([
      [1, 0, 6],
      [2, 6, 6],
      [3, 3, 6],
      [4, 0, 6],
    ])
    // Serie 1 und 4 bleiben gleich oft darunter: keine sticht heraus
    expect(d.standout).toBeNull()
  })

  it("Serie: eine Position, die klar öfter darunter bleibt, wird genannt", () => {
    const cards = [1, 2, 3, 4, 5, 6, 7, 8].map((i) =>
      seriesCard(i, [88 + (i % 3), 89, i === 1 ? 88 : 84, 88 + (i % 2)])
    )
    const d = detail(rule({ measure: "series", threshold: 87, shots: 10 }), cards)
    expect(d).toMatchObject({ measure: "series", standout: 3 })
  })

  it("Serie: eine Position mit nur drei Werten zählt mit, sticht aber nicht heraus", () => {
    const cards = [1, 2, 3, 4, 5, 6].map((i) => seriesCard(i, [90, 90, 90, i <= 3 ? 80 : null]))
    const d = detail(rule({ measure: "series", threshold: 87, shots: 10 }), cards)
    if (d.measure !== "series") throw new Error(d.measure)
    expect(d.positions[3]).toEqual({ series: 4, hits: 0, counted: 3 })
    expect(d.standout).toBeNull()
  })

  it("Streuung: Median σ und je Position, wie oft die Messlatte hält; eine klar breitere Serie wird genannt", () => {
    const cards = [1, 2, 3, 4, 5, 6, 7, 8].map((i) =>
      seriesCard(i, [88, 88, 88, 88], [10 + (i % 2), 10, 14 + (i % 3), 10 - (i % 2)])
    )
    const d = detail(rule({ measure: "spread", threshold: 11, shots: 10 }), cards)
    if (d.measure !== "spread") throw new Error(d.measure)
    expect(d.median).toBe(10)
    expect(hits(d)).toEqual([
      [1, 8, 8],
      [2, 8, 8],
      [3, 0, 8],
      [4, 8, 8],
    ])
    expect(d.standout).toBe(3)
  })

  it("Serie und Streuung: je Position nur Scheiben mit der üblichen Form der Serien", () => {
    const usual = [1, 2, 3, 4, 5, 6].map((i) => card(i, { series: fourSeries([85, 89, 90, 86]) }))
    // eine Scheibe mit sechs Serien zu zehn: zählt für das Ziel, nicht für die Positionen 5 und 6
    const six = card(7, { shots: 60, series: fourSeries([85, 85, 85, 85, 80, 80]) })
    const series = detail(rule({ measure: "series", threshold: 88, shots: 10 }), [...usual, six])
    if (series.measure !== "series") throw new Error(series.measure)
    expect(series.positions.map((p) => [p.series, p.counted])).toEqual([
      [1, 6],
      [2, 6],
      [3, 6],
      [4, 6],
    ])
    expect(series.shortfall?.basis).toBe(18)
    const spread = detail(rule({ measure: "spread", threshold: 11, shots: 10 }), [...usual, six])
    if (spread.measure !== "spread") throw new Error(spread.measure)
    expect(spread.positions.map((p) => p.series)).toEqual([1, 2, 3, 4])
  })
})

describe("goalDetail: Jeder Schuss und Schnitt", () => {
  const shot = (day: number, values: number[], series = [values.length]) =>
    card(day, {
      shots: values.length,
      shotValues: { rings: values.map((v) => [v * 10, 1] as [number, number]), decimal: [] },
      sequence: { rings: values.map((v) => v * 10), decimal: null },
      series: series.map((shots, i) => ({
        series: i + 1,
        shots,
        rings: null,
        decimal: null,
        sigmaMm: null,
      })),
    })
  const shotRule = rule({ measure: "shot", threshold: 8, shots: null })

  it("längste Folge mit Tag (bei Gleichstand die frühere), Schüsse darunter je Scheibe, je Serie", () => {
    const cards = [
      shot(1, [9, 9, 7, 9], [2, 2]),
      shot(2, [9, 7, 9, 9], [2, 2]),
      shot(3, [7, 7, 9, 7], [2, 2]),
      shot(4, [9, 9, 9, 7], [2, 2]),
      shot(5, [7, 9, 9, 9], [2, 2]),
    ]
    const d = detail(shotRule, cards)
    expect(d).toEqual({
      measure: "shot",
      longest: { run: 3, day: "2026-10-04" },
      misses: 1,
      positions: [
        { series: 1, hits: 6, counted: 10 },
        { series: 2, hits: 7, counted: 10 },
      ],
      cards: 5,
      standout: null,
    })
  })

  it("eine Serie mit klar mehr Schüssen darunter wird genannt; je Scheibe gezählt, nicht je Schuss", () => {
    const good = [9, 9, 9, 9, 9]
    const cards = [1, 2, 3, 4, 5, 6].map((day) =>
      shot(day, [...good, ...good, 7, 7, 9, 7, 7, ...good], [5, 5, 5, 5])
    )
    expect(detail(shotRule, cards)).toMatchObject({ standout: 3, misses: 4 })
  })

  it("eine Serie, die nur etwas öfter Schüsse darunter hat, wird nicht genannt", () => {
    // je Serie und Scheibe der Anteil ab 8; Serie 3 gegen die übrigen p etwa 0,026: unter 0,05, über 0,05 ÷ 4
    const shares = [
      [1, 0.9, 0.8, 1],
      [0.9, 1, 0.9, 1],
      [1, 0.9, 0.9, 0.9],
      [0.9, 1, 0.9, 0.9],
      [1, 1, 1, 1],
      [0.9, 0.9, 0.8, 1],
    ]
    const ofShare = (share: number) => [
      ...Array(share * 10).fill(9),
      ...Array(10 - share * 10).fill(7),
    ]
    const cards = shares.map((row, i) => shot(i + 1, row.flatMap(ofShare), [10, 10, 10, 10]))
    const d = detail(shotRule, cards)
    if (d.measure !== "shot") throw new Error(d.measure)
    expect(d.positions[2]).toEqual({ series: 3, hits: 53, counted: 60 })
    expect(d.standout).toBeNull()
  })

  it("drückt ein Ausreißer das Mittel einer Serie, liegt sie im Rang aber höher, wird sie nicht genannt", () => {
    const nine = [9, 9, 9, 9, 9, 9, 9, 9, 9, 7]
    const ten = Array(10).fill(9)
    // Serie 3 siebenmal ohne Schuss unter 8, einmal ganz darunter: im Mittel die schwächste, im Rang die beste
    const cards = [1, 2, 3, 4, 5, 6, 7, 8].map((day) =>
      shot(
        day,
        [...nine, ...nine, ...(day === 8 ? Array(10).fill(7) : ten), ...nine],
        [10, 10, 10, 10]
      )
    )
    const d = detail(shotRule, cards)
    if (d.measure !== "shot") throw new Error(d.measure)
    expect(d.positions[2]).toEqual({ series: 3, hits: 70, counted: 80 })
    expect(d.positions[0]).toEqual({ series: 1, hits: 72, counted: 80 })
    expect(d.standout).toBeNull()
  })

  it("auf einer Hälfte bleibt der Median halb; ohne Reihenfolge keine Serien und keine Folge", () => {
    const misses = [1, 1, 2, 2, 3, 3]
    const withMisses = misses.map((m, i) =>
      shot(i + 1, [...Array(10 - m).fill(9), ...Array(m).fill(7)])
    )
    expect(detail(shotRule, withMisses)).toMatchObject({ misses: 2 })
    const odd = detail(shotRule, withMisses.slice(1))
    expect(odd).toMatchObject({ misses: 2 })
    const noOrder = withMisses.slice(0, 4).map((c) => ({ ...c, sequence: null }))
    expect(detail(shotRule, noOrder)).toMatchObject({ measure: "tooFew" })
    const five = [...withMisses.slice(0, 4), withMisses[0]].map((c, i) => ({
      ...c,
      id: `no-order-${i}`,
      sequence: null,
    }))
    expect(detail(shotRule, five)).toMatchObject({
      misses: 1,
      longest: null,
      positions: [],
      standout: null,
    })
  })

  it("Schnitt: was die übrigen Scheiben bringen müssen, aus dem eigenen Tempo; ohne Ende nichts", () => {
    // vom 1. Oktober bis 4. November 5 Wochen, 5 Scheiben: eine je Woche; bis 2. Dezember 4 weitere
    const cards = [340, 345, 350, 345, 345].map((rings, i) => card(i * 7 + 1, { rings }))
    const r = rule({ measure: "average", threshold: 350, to: "2026-12-02" })
    const d = detail(r, cards, "2026-11-04")
    // (350 × 9 − 1725) ÷ 4 = 356,25
    expect(d).toEqual({
      measure: "average",
      mean: 345,
      needed: { value: 356.25, remaining: 4, reachable: true },
      ended: false,
    })
    expect(detail({ ...r, to: null }, cards, "2026-11-04")).toMatchObject({
      needed: null,
      ended: false,
    })
  })

  it("Schnitt: mehr, als eine Scheibe bringen kann, ist nicht zu erreichen; nach dem Ende nichts mehr", () => {
    const cards = [300, 305, 310, 305, 305].map((rings, i) => card(i * 7 + 1, { rings }))
    // (400 × 9 − 1525) ÷ 4 = 518,75 über 400, dem Höchstwert bei 40 Schuss
    const r = rule({ measure: "average", threshold: 400, to: "2026-12-02" })
    expect(detail(r, cards, "2026-11-04")).toMatchObject({
      needed: { value: 518.75, remaining: 4, reachable: false },
    })
    expect(
      detail(rule({ measure: "average", to: "2026-10-30" }), cards, "2026-11-04")
    ).toMatchObject({ needed: null, ended: true })
  })
})
