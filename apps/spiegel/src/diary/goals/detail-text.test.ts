import { describe, expect, it } from "vitest"

import { forbiddenIn } from "@vereinsheim/lib/wording"

import type { GoalDetail } from "./detail"
import { closerView, detailView, practiceView, readingView, type DetailView } from "./detail-text"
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
  ...view.rows.map((r) => `${r.label} ${r.text}`),
  view.after ?? "",
  view.note ?? "",
]

describe("detailView", () => {
  it("Scheibe: ab Schuss, Tempo je Serie, keine Serie fällt heraus", () => {
    const detail: GoalDetail = {
      measure: "card",
      fall: { shot: 37, basis: 3 },
      tempo: {
        soll: 87.5,
        positions: [86.6, 87.3, 85.7, 86.5].map((value, i) => ({
          series: i + 1,
          value,
          counted: 16,
        })),
        standout: null,
      },
    }
    const view = detailView(rule(), detail, day)
    expect(view.big).toEqual({ value: "Schuss 37", caption: "ab da meist nicht mehr zu schaffen" })
    expect(view.lines).toEqual(["Danach hätten auch lauter Zehnen nicht mehr gereicht."])
    expect(view.rowsTitle).toBe("Jede Serie gegen 87,5, das Tempo für 350")
    expect(view.rows.map((r) => r.text)).toEqual([
      "86,6 · 0,9 darunter",
      "87,3 · 0,2 darunter",
      "85,7 · 1,8 darunter",
      "86,5 · 1,0 darunter",
    ])
    expect(view.after).toBe("Jede Serie liegt unter dem Tempo. Keine Serie fällt klar heraus.")
    expect(view.note).toBe("„Schuss 37“ aus 3 verfehlten Scheiben mit Reihenfolge der Schüsse")
  })

  it("Serie: was meist fehlt und wie oft jede Serie darunter bleibt", () => {
    const view = detailView(
      rule({ measure: "series", threshold: 88, shots: 10 }),
      {
        measure: "series",
        shortfall: { value: 3, basis: 68 },
        positions: [
          { series: 1, value: 17, counted: 24 },
          { series: 3, value: 19, counted: 23 },
        ],
        standout: 3,
      },
      day
    )
    expect(view.big).toEqual({ value: "3 Ringe", caption: "fehlen einer Serie unter 88 meist" })
    expect(view.rowsTitle).toBe("Wie oft jede Serie 88 schafft")
    expect(view.rows.map((r) => r.text)).toEqual(["7 ab 88 · 17 darunter", "4 ab 88 · 19 darunter"])
    expect(view.rows[0].bar).toEqual({ type: "split", value: 7 / 24 })
    expect(view.after).toBe("Serie 3 bleibt klar öfter darunter als die übrigen.")
  })

  it("Jeder Schuss: längste Folge mit Tag, meist darunter, je Scheibe", () => {
    const view = detailView(
      rule({ measure: "shot", threshold: 8, shots: null }),
      {
        measure: "shot",
        longest: { run: 27, day: "2026-11-06" },
        misses: 8,
        recent: [{ day: "2026-11-25", misses: 15 }],
      },
      day
    )
    expect(view.big).toEqual({ value: "27", caption: "Schüsse am Stück ab 8, deine längste Folge" })
    expect(view.lines).toEqual([
      "Geschafft am 06.11.",
      "Auf einer Scheibe sind meist 8 Schüsse unter 8.",
    ])
    expect(view.rows[0]).toMatchObject({ label: "25.11.", text: "15" })
    const half = detailView(
      rule({ measure: "shot", threshold: 8, shots: null }),
      { measure: "shot", longest: null, misses: 2.5, recent: [] },
      day
    )
    expect(half.lines).toEqual(["Auf einer Scheibe sind meist 2 bis 3 Schüsse unter 8."])
  })

  it("Streuung: übliche Streuung, wie viel kleiner sie werden muss", () => {
    const view = detailView(
      rule({ measure: "spread", threshold: 11, shots: 10 }),
      {
        measure: "spread",
        median: 11.68,
        positions: [{ series: 1, value: 10.99, counted: 22 }],
        standout: null,
      },
      day
    )
    expect(view.big).toEqual({ value: "11,68 mm", caption: "streut eine Serie bei dir üblich" })
    expect(view.lines).toEqual([
      "Für das Ziel muss die übliche Streuung um 0,68 mm kleiner werden.",
    ])
    expect(view.rows[0]).toMatchObject({ text: "10,99 mm", ok: true })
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

  it("hinter dem Tempo in Zehnteln: unter 0,05 kein „0,0 hinter dem Tempo“", () => {
    const decimal = rule({ scoring: "decimal", threshold: 365.5 })
    const r1 = readingView(decimal, {
      ...base,
      measure: "card",
      total: 366,
      margin: 0.5,
      fallAt: null,
      behind: { at: 12, tenths: 0.375 },
      order: true,
    })
    expect(r1.extra).toBeNull()
  })

  it("keine Semikolons und keine drei Punkte", () => {
    const all = texts(
      detailView(rule(), { measure: "card", fall: { shot: 1, basis: 1 }, tempo: null }, day)
    )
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
    total: 346,
    margin: -4,
    fallAt: 37,
    behind: { at: 19, tenths: 82 },
    order: true,
    ...extra,
  })

  it("verfehlt: Abstand, ab Schuss, hinter dem Tempo", () => {
    expect(readingView(rule(), card({}))).toEqual({
      value: "346",
      parts: [
        { text: "4 darunter", hit: false },
        { text: "ab Schuss 37 nicht mehr zu schaffen", hit: false },
      ],
      extra: "bei Schuss 19 schon 8 hinter dem Tempo",
      chips: null,
    })
  })

  it("erreicht, ohne Reihenfolge, Schnitt und Serien", () => {
    expect(
      readingView(rule(), card({ total: 351, margin: 1, fallAt: null, behind: null })).parts
    ).toEqual([{ text: "erreicht, 1 drüber", hit: true }])
    expect(
      readingView(
        rule(),
        card({ total: 345, margin: -5, fallAt: null, behind: null, order: false })
      ).extra
    ).toBe("Reihenfolge der Schüsse fehlt, deshalb kein „ab Schuss“")
    expect(
      readingView(rule({ measure: "average" }), {
        ...base,
        measure: "average",
        total: 351,
        effect: "up",
      }).parts
    ).toEqual([{ text: "hebt den Schnitt", hit: true }])
    expect(
      readingView(rule({ measure: "spread", threshold: 11 }), {
        ...base,
        measure: "spread",
        values: [{ series: 1, value: 10.4, hit: true }],
        hits: 1,
        counted: 1,
      }).chips
    ).toEqual([{ text: "10,40", hit: true }])
  })
})
