import { describe, expect, it } from "vitest"

import type { NamedPeriod } from "./calendar"
import {
  deltasBefore,
  isProbeOnly,
  lightPeriodModel,
  patternIds,
  periodModel,
  periodReading,
  PERIOD_TILE_KEYS,
  type PeriodModel,
} from "./model"
import type { PeriodItem } from "./item"
import { recordRows } from "./records"
import { periodSentence, verdictText } from "./sentence"
import { initialPeriodState, type PeriodState } from "./state"
import { item, NOW, periodCard, projected, TZ } from "./testSeason"
import { WARMUP_REASON } from "./warmup"

const NAMED: NamedPeriod[] = [
  { id: "lm", name: "Vorbereitung", from: "2026-05-01", to: "2026-06-30" },
]
const model = (
  cards: Parameters<typeof periodCard>[] | ReturnType<typeof periodCard>[],
  state: Partial<PeriodState> = {}
) =>
  periodModel({
    items: (cards as ReturnType<typeof periodCard>[]).map(item),
    state: { ...initialPeriodState({ family: "lg-10m" }), ...state },
    nowMs: NOW,
    timeZone: TZ,
    named: NAMED,
  })

/** eine Scheibe als Einschießen markiert, wie `markWarmup` beim Lesen */
const warm = (card: ReturnType<typeof periodCard>) => ({ ...item(card), warmup: true as const })

/** wie `model`, aus fertigen Einträgen (mit Einschießen) */
const modelOf = (items: readonly PeriodItem[], state: Partial<PeriodState> = {}) =>
  periodModel({
    items,
    state: { ...initialPeriodState({ family: "lg-10m" }), ...state },
    nowMs: NOW,
    timeZone: TZ,
    named: NAMED,
  })

/** drei Scheiben im Zeitraum, eine davor, ein Wettkampf */
const THREE = [
  periodCard("a", 3, [100, 100]),
  periodCard("b", 2, [90, 92]),
  periodCard("c", 1, [95]),
  periodCard("alt", 200, [109, 109]),
]

describe("Modell der Seite: Zeitraum, Werte, Ergebnis", () => {
  it("nur die Scheiben im Zeitraum, in ihrer Folge", () => {
    const m = model(THREE)
    expect(m.range.label).toBe("Letzte 90 Tage")
    expect(m.cards.map((c) => c.id)).toEqual(["a", "b", "c"])
    expect(m.values.map((v) => v.value)).toEqual([10, 9.1, 9.5])
  })

  it("Ergebnis über alle Schüsse, nicht als Mittel der Scheiben (ADR-034)", () => {
    // je Scheibe 10,0 / 9,1 / 9,5 wären im Mittel 9,5333; über alle fünf Schüsse sind es 47,7 / 5 = 9,54
    const { summary } = model(THREE)
    expect(summary.mean).toBeCloseTo(9.54, 12)
    expect(summary.cards).toBe(3)
    expect(summary.shots).toBe(5)
  })

  it("beste Scheibe unter der häufigsten Schusszahl, bei Gleichstand die längere", () => {
    // zwei Scheiben zu 2 Schuss, eine zu 1: die beste zu 2 Schuss ist a (10,0), nicht c
    expect(model(THREE).summary.best).toMatchObject({ id: "a", shots: 2 })
    // eine kurze Scheibe mit 10,5 schlägt die längeren nicht
    const cards = [
      periodCard("kurz", 1, [105]),
      periodCard("l1", 2, [100, 98, 96]),
      periodCard("l2", 3, [99, 99, 99]),
      periodCard("k2", 4, [90]),
    ]
    expect(model(cards).summary.best).toMatchObject({ id: "l2", shots: 3 })
  })

  it("die erste Kachel ist Ø je Schuss mit demselben Mittel", () => {
    const { tiles } = model(THREE)
    expect(tiles.map((t) => t.key)).toEqual([...PERIOD_TILE_KEYS])
    expect(tiles[0].value).toBeCloseTo(9.54, 12)
    expect(tiles[0].n).toBe(3)
    expect(tiles[0].compare).toBeNull()
  })

  it("Art: nur Training oder nur Wettkampf", () => {
    const cards = [...THREE, periodCard("w", 4, [104], { kind: "competition" })]
    expect(model(cards, { kind: "competition" }).cards.map((c) => c.id)).toEqual(["w"])
    expect(model(cards, { kind: "training" }).cards.map((c) => c.id)).toEqual(["a", "b", "c"])
  })

  it("in ganzen Ringen die ganzen Ringe", () => {
    expect(model(THREE, { scoring: "rings" }).values.map((v) => v.value)).toEqual([10, 9, 9])
  })

  it("Rekorde über alle Scheiben der Familie, auch vor dem Zeitraum", () => {
    expect(model(THREE).records.bestCard[2].cardId).toBe("alt")
  })

  it("übliche Schusszahl über die Familie und alle Arten, nicht über den Zeitraum oder den Filter", () => {
    const tens = (n: number) => Array.from({ length: n }, () => 100)
    // im Zeitraum (30 Tage) zwei Trainings zu 20 Schuss, davor im selben Jahr drei Wettkämpfe zu 40
    const cards = [
      periodCard("t1", 3, tens(20)),
      periodCard("t2", 5, tens(20)),
      ...[100, 110, 120].map((ago, i) =>
        periodCard(`w${i}`, ago, tens(40), { kind: "competition" })
      ),
    ]
    expect(model(cards).cards.map((c) => c.id)).toEqual(["t2", "t1"])
    for (const kind of ["all", "training", "competition"] as const)
      expect(model(cards, { kind }).usual, kind).toEqual({ shots: 40, series: 10 })
    // älter als ein Jahr zählt nicht mehr: dann sind 20 Schuss üblich
    const old = cards.map((c) =>
      c.kind === "competition" ? { ...c, startedAtMs: c.startedAtMs - 366 * 86_400_000 } : c
    )
    expect(model(old).usual.shots).toBe(20)
    expect(model([]).usual).toEqual({ shots: null, series: null })
  })

  it("Einschießen zählt für die übliche Schusszahl nie, auch nicht mit dem Schalter (wie auf Start)", () => {
    const tens = (n: number) => Array.from({ length: n }, () => 100)
    const items = [
      item(periodCard("a", 3, tens(40))),
      warm(periodCard("w1", 4, tens(10), { probe: true })),
      warm(periodCard("w2", 5, tens(10), { probe: true })),
    ]
    expect(modelOf(items).usual.shots).toBe(40)
    expect(modelOf(items, { includeWarmup: true }).usual.shots).toBe(40)
  })
})

describe("Vergleich und Satz", () => {
  // fünf Scheiben mit 6,0 … 10,0 im Zeitraum, fünf mit 1,0 … 5,0 im Zeitraum davor
  const now = [60, 70, 80, 90, 100].map((t, i) => periodCard(`n${i}`, 10 + i, [t]))
  const before = [10, 20, 30, 40, 50].map((t, i) => periodCard(`v${i}`, 100 + i, [t]))

  it("ein schon aufgelöster Vergleichszeitraum (`compareTo`) gilt statt `state.compare`, null heißt keiner", () => {
    const previous = model([...now, ...before], { compare: { type: "previous" } })
    const range = previous.compareRange!
    const given = periodModel({
      items: [...now, ...before].map(item),
      state: { ...initialPeriodState({ family: "lg-10m" }), compare: { type: "none" } },
      compareTo: { ...range, label: "B" },
      nowMs: NOW,
      timeZone: TZ,
      named: NAMED,
    })
    expect(given.compareRange).toEqual({ ...range, label: "B" })
    expect(given.compareValues?.map((v) => v.id)).toEqual(previous.compareValues?.map((v) => v.id))
    expect(given.tiles[0].compare?.value).toBeCloseTo(previous.tiles[0].compare?.value ?? NaN, 12)
    const none = periodModel({
      items: [...now, ...before].map(item),
      state: { ...initialPeriodState({ family: "lg-10m" }), compare: { type: "previous" } },
      compareTo: null,
      nowMs: NOW,
      timeZone: TZ,
      named: NAMED,
    })
    expect(none.compareRange).toBeNull()
    expect(none.compareValues).toBeNull()
    expect(none.compareCards).toBeNull()
    expect(none.compareTrend).toBeNull()
  })

  it("Vergleich: Scheiben, Linie über die Schüsse und Abstand auch für B", () => {
    // B mit verschieden langen Scheiben: das Mittel der Werte und der Schnitt über die Schüsse gehen auseinander
    const unequal = [
      periodCard("u0", 100, [100, 100, 100, 100]),
      periodCard("u1", 101, [80]),
      periodCard("u2", 102, [90, 90]),
    ]
    const m = model([...now, ...unequal], { compare: { type: "previous" } })
    const inA = new Set(m.cards.map((c) => c.id))
    expect(m.compareCards?.map((c) => c.id).sort()).toEqual(["u0", "u1", "u2"])
    expect(m.compareCards?.some((c) => inA.has(c.id))).toBe(false)
    expect(m.compareTrend?.points).toHaveLength(m.compareValues?.length ?? -1)
    // gepoolt: an u0 über alle Schüsse (2 · 9,0 + 8,0 + 4 · 10,0) / 7, nicht das Mittel der Werte 9,0
    const last = m.compareTrend?.points.at(-1)?.mean
    expect(last).not.toBeNull()
    expect(last).toBeCloseTo((2 * 9 + 8 + 4 * 10) / 7, 9)
    // der Abstand zum Schnitt davor auch für B; u2 ist die älteste Scheibe der Familie und hat keinen
    expect(m.deltas.get("u1")).toEqual({ delta: expect.closeTo(8 - 9, 9), n: 1 })
    expect(m.deltas.has("u0")).toBe(true)
    expect(m.deltas.has("u2")).toBe(false)
    // leicht für den Browser: die Scheiben von B ohne Werte, die Linie ohne Streuung der Schusswerte
    const light = lightPeriodModel(m)
    expect(light.compareCards?.every((c) => Object.keys(c.metrics).length === 0)).toBe(true)
    expect(light.compareTrend?.points.every((p) => !("sd" in p))).toBe(true)
    expect(light.compareTrend?.points.map((p) => p.mean)).toEqual(
      m.compareTrend?.points.map((p) => p.mean)
    )
  })

  it("mit Urteil: höher, ein klarer Unterschied (dieselben Worte wie das Urteil)", () => {
    const m = model([...now, ...before], { compare: { type: "previous" } })
    expect(m.compareRange?.label).toBe("Zeitraum davor")
    expect(m.comparison?.verdict).toBe("higher")
    expect(m.comparison?.delta).toBeCloseTo(5, 12)
    expect(m.tiles[0].compare?.comparison?.verdict).toBe("higher")
    expect(periodSentence(m)).toBe(
      "Dein Ø je Schuss liegt 5,00 höher als im Zeitraum davor. Das ist ein klarer Unterschied."
    )
  })

  it("ohne Urteil: kein klarer Unterschied; gleichauf; unter fünf je Seite: zu wenige", () => {
    // 6,0 … 10,0 gegen 6,5 … 10,5: 0,50 tiefer, ohne Urteil
    const near = [65, 75, 85, 95, 105].map((t, i) => periodCard(`v${i}`, 100 + i, [t]))
    expect(periodSentence(model([...now, ...near], { compare: { type: "previous" } }))).toBe(
      "Dein Ø je Schuss liegt 0,50 tiefer als im Zeitraum davor. Ein klarer Unterschied ist das aber nicht."
    )
    const same = [60, 70, 80, 90, 100].map((t, i) => periodCard(`v${i}`, 100 + i, [t]))
    const flat = model([...now, ...same], { compare: { type: "previous" } })
    expect(flat.comparison?.verdict).toBe("unclear")
    expect(periodSentence(flat)).toBe("Dein Ø je Schuss liegt gleichauf mit dem Zeitraum davor.")
    const few = model([...now.slice(0, 4), ...before], { compare: { type: "previous" } })
    expect(few.comparison?.test).toBeNull()
    expect(periodSentence(few)).toBe(
      "Für einen Vergleich mit dem Zeitraum davor sind es zu wenige Scheiben."
    )
  })

  it("ein benannter Vergleich mit Namen", () => {
    // die Scheiben 100 bis 104 Tage vor jetzt liegen zwischen dem 18. und 22. Juni, in „Vorbereitung“
    const m = model([...now, ...before], { compare: { type: "named", id: "lm" } })
    expect(periodSentence(m)).toBe(
      "Dein Ø je Schuss liegt 5,00 höher als in „Vorbereitung“. Das ist ein klarer Unterschied."
    )
  })

  it("ohne gewählten Vergleich: still gegen den Zeitraum davor, nie die 30 Tage", () => {
    expect(periodSentence(model([...now, ...before]))).toBe(
      "Dein Ø je Schuss liegt 5,00 höher als im Zeitraum davor. Das ist ein klarer Unterschied."
    )
    // ohne Scheiben im Zeitraum davor kein Vergleich
    expect(periodSentence(model(now))).toBe(
      "Für einen Vergleich mit dem Zeitraum davor sind es zu wenige Scheiben."
    )
    expect(periodSentence(model([]))).toBeNull()
    for (const m of [model(now), model([...now, ...before])])
      expect(periodSentence(m)).not.toContain("30 Tage")
  })

  it("„Alles“: die letzten 90 Tage gegen die 90 davor, und der Satz sagt es", () => {
    expect(periodSentence(model([...now, ...before], { choice: { type: "all" } }))).toBe(
      "In den letzten 90 Tagen liegt dein Ø je Schuss 5,00 höher als in den 90 Tagen davor. Das ist ein klarer Unterschied."
    )
    expect(periodSentence(model(now, { choice: { type: "all" } }))).toBe(
      "Für einen Vergleich der letzten 90 Tage mit den 90 Tagen davor sind es zu wenige Scheiben."
    )
    const same = [60, 70, 80, 90, 100].map((t, i) => periodCard(`v${i}`, 100 + i, [t]))
    expect(periodSentence(model([...now, ...same], { choice: { type: "all" } }))).toBe(
      "In den letzten 90 Tagen liegt dein Ø je Schuss gleichauf mit den 90 Tagen davor."
    )
  })

  it("Urteil in Worten: besser oder schwächer, „deutlich“ nur mit Urteil, ohne Richtung höher oder tiefer", () => {
    const base = {
      a: { n: 5, mean: 1 },
      b: { n: 5, mean: 2 },
      delta: 1,
      basis: "cards" as const,
      test: { p: 0.01, exact: true },
    }
    expect(verdictText({ ...base, verdict: "higher", meaningful: true }, "higher")).toBe(
      "deutlich besser"
    )
    expect(verdictText({ ...base, verdict: "higher", meaningful: false }, "lower")).toBe(
      "schwächer"
    )
    expect(verdictText({ ...base, verdict: "lower", meaningful: false }, "lower")).toBe("besser")
    expect(verdictText({ ...base, verdict: "lower", meaningful: true }, "none")).toBe(
      "deutlich tiefer"
    )
    expect(verdictText({ ...base, verdict: "higher", meaningful: false }, "none")).toBe("höher")
    expect(verdictText({ ...base, verdict: "unclear", meaningful: true }, "higher")).toBe(
      "kein klarer Unterschied"
    )
    expect(
      verdictText({ ...base, test: null, verdict: "unclear", meaningful: null }, "higher")
    ).toBe("zu wenige Scheiben")
  })
})

describe("Vergleich für den Satz", () => {
  // fünf Scheiben mit 6,0 … 10,0 vor 10 bis 14 Tagen, fünf mit 1,0 … 5,0 vor 100 bis 104 Tagen
  const now = [60, 70, 80, 90, 100].map((t, i) => periodCard(`n${i}`, 10 + i, [t]))
  const before = [10, 20, 30, 40, 50].map((t, i) => periodCard(`v${i}`, 100 + i, [t]))

  it("ohne gewählten Vergleich still gegen den Zeitraum davor, ohne Vergleich im Bild", () => {
    const m = model([...now, ...before])
    expect(m.compareRange).toBeNull()
    expect(m.comparison).toBeNull()
    expect(m.form).toMatchObject({ label: "Zeitraum davor", lastDays: null })
    expect(m.form?.comparison?.verdict).toBe("higher")
    expect(m.form?.comparison?.delta).toBeCloseTo(5, 12)
    expect(m.form?.comparison?.a.n).toBe(5)
  })

  it("mit gewähltem Vergleich ist es dieser", () => {
    const m = model([...now, ...before], { compare: { type: "named", id: "lm" } })
    expect(m.form?.label).toBe("Vorbereitung")
    expect(m.form?.comparison).toEqual(m.comparison)
  })

  it("„Alles“: die letzten 90 Tage gegen die 90 davor, ältere zählen nicht", () => {
    const old = periodCard("alt", 300, [10])
    const m = model([...now, ...before, old], { choice: { type: "all" } })
    expect(m.form).toMatchObject({ label: "Zeitraum davor", lastDays: 90 })
    expect(m.form?.comparison?.b.n).toBe(5)
    expect(m.form?.comparison?.a.n).toBe(5)
    expect(m.form?.comparison?.delta).toBeCloseTo(5, 12)
  })

  it("ohne Scheiben kein Vergleich", () => {
    expect(model([]).form).toBeNull()
  })

  it("„Alles“ nach einer langen Pause: der Vergleich sagt „zu wenige“ statt nichts", () => {
    const m = model(before, { choice: { type: "all" } })
    expect(m.cards.length).toBe(5)
    expect(m.form).toMatchObject({ comparison: null, lastDays: 90 })
    expect(periodSentence(m)).toBe(
      "Für einen Vergleich der letzten 90 Tage mit den 90 Tagen davor sind es zu wenige Scheiben."
    )
  })

  it("Art und Probe-Training gelten auch für den stillen Vergleich", () => {
    // im Zeitraum Training, davor nur Wettkämpfe: mit „Training“ bleibt davor nichts
    const contests = [10, 20, 30, 40, 50].map((t, i) =>
      periodCard(`w${i}`, 100 + i, [t], { kind: "competition" })
    )
    const m = model([...now, ...contests], { kind: "training" })
    expect(m.form?.comparison).toBeNull()
    expect(model([...now, ...contests]).form?.comparison?.a.n).toBe(5)
  })
})

describe("Darstellung, Monate, Wochen, Ablesung", () => {
  const many = Array.from({ length: 60 }, (_, i) => periodCard(`k${i}`, 80 - i, [95 + (i % 5)]))

  it("ab 60 Scheiben je Monat, außer gewählt oder mit Vergleich", () => {
    expect(model(many).view).toBe("months")
    expect(model(many.slice(0, 59)).view).toBe("cards")
    expect(model(many, { view: "cards" }).view).toBe("cards")
    expect(model(many, { compare: { type: "previous" } }).view).toBe("cards")
  })

  it("Boden und Decke nach der Richtung der Kennzahl", () => {
    // zehn Scheiben im September mit verschieden weiten Gruppen: σ unterscheidet sich je Scheibe
    const rich = Array.from({ length: 10 }, (_, i) =>
      periodCard(`r${i}`, 5 + i, [95, 96, 97, 98, 99], { spreadUm: 100 * (i + 1) })
    )
    const mean = model(rich).months[0]
    expect(mean.floor).toBe(mean.p10)
    expect(mean.ceiling).toBe(mean.p90)
    // bei σ ist kleiner besser: der Boden ist das P90 (die weitesten Scheiben)
    const sigma = model(rich, { metric: "group.sigma" }).months[0]
    expect(sigma.p90).toBeGreaterThan(sigma.p10 as number)
    expect(sigma.floor).toBe(sigma.p90)
    expect(sigma.ceiling).toBe(sigma.p10)
    // beim Tempo gibt es kein besser: keine Namen, nur die Spanne
    const tempo = model(rich, { metric: "time.intervalMedian" }).months[0]
    expect(tempo.floor).toBeNull()
    expect(tempo.ceiling).toBeNull()
  })

  it("Monate mit Namen in der Zeitzone", () => {
    const { months } = model(many)
    expect(months.map((m) => m.label)).toEqual(["Juli 2026", "August 2026", "September 2026"])
    expect(months.reduce((sum, m) => sum + m.n, 0)).toBe(60)
  })

  it("Wochen ohne Lücke über den ganzen Zeitraum, leere mit 0", () => {
    // 90 Tage vor dem 30. September beginnen am 2. Juli (KW 27); der 30. September liegt in KW 40
    // a am Sonntag, 27. September (KW 39), b und c am Montag und Dienstag (KW 40)
    const { weeks } = model(THREE)
    // je Woche ihr Montag: KW 27 beginnt am 29. Juni, KW 40 am 28. September
    expect(weeks.map((w) => w.label)).toEqual([
      "29.06.",
      "06.07.",
      "13.07.",
      "20.07.",
      "27.07.",
      "03.08.",
      "10.08.",
      "17.08.",
      "24.08.",
      "31.08.",
      "07.09.",
      "14.09.",
      "21.09.",
      "28.09.",
    ])
    expect(weeks.at(-1)).toMatchObject({ shots: 3, cards: 2, days: 2 })
    expect(weeks.at(-2)).toMatchObject({ shots: 2, cards: 1, days: 1 })
    expect(weeks[0]).toMatchObject({ shots: 0, cards: 0, days: 0 })
  })

  it("Kalender (T7): Zeitraum bis heute, Trainingstage je Abend wie die Liste, Wettkampf gezählt", () => {
    // NOW ist der 30. September, 12 Uhr Ortszeit; eine Scheibe um 1:30 Uhr gehört zum Abend davor
    const late = periodCard("spät", 0, [100], {
      startedAtMs: Date.UTC(2026, 8, 28, 23, 30),
      kind: "competition",
    })
    const { calendar } = model([...THREE, late])
    expect(calendar.from).toBe("2026-07-02")
    expect(calendar.to).toBe("2026-09-30")
    expect(calendar.days).toEqual([
      { key: "2026-09-27", shots: 2, cards: 1, competition: 0 },
      { key: "2026-09-28", shots: 3, cards: 2, competition: 1 },
      { key: "2026-09-29", shots: 1, cards: 1, competition: 0 },
    ])
  })

  it("Kalender kennt alle Trainingstage der Familie in der Art, auch vor dem Zeitraum, und heute", () => {
    const match = periodCard("alt-w", 150, [100], { kind: "competition" })
    const { calendar } = model([...THREE, match])
    expect(calendar.today).toBe("2026-09-30")
    // „alt“ liegt 200 Tage zurück (14. März), außerhalb der letzten 90 Tage
    expect(calendar.days.map((d) => d.key)).toEqual(["2026-09-27", "2026-09-28", "2026-09-29"])
    expect(calendar.all).toEqual([
      { key: "2026-03-14", shots: 2, cards: 1, competition: 0 },
      { key: "2026-05-03", shots: 1, cards: 1, competition: 1 },
      ...calendar.days,
    ])
    // nur die gewählte Art, wie der Zeitraum
    const training = model([...THREE, match], { kind: "training" }).calendar
    expect(training.all.map((d) => d.key)).toEqual([
      "2026-03-14",
      "2026-09-27",
      "2026-09-28",
      "2026-09-29",
    ])
  })

  it("Kalender und Wochen je Abend: eine Scheibe vor 4 Uhr am ersten Tag bleibt sichtbar, Montag 0:30 zählt zum Sonntag", () => {
    // freier Zeitraum September; die erste Scheibe am 1. September um 1:30 Uhr Ortszeit gehört zum Abend des 31. August
    const early = periodCard("früh", 0, [100], { startedAtMs: Date.UTC(2026, 7, 31, 23, 30) })
    // Montag, 14. September, 0:30 Uhr Ortszeit: Abend des Sonntags, 13. September (KW 37, nicht KW 38)
    const monday = periodCard("montag", 0, [100, 100], {
      startedAtMs: Date.UTC(2026, 8, 13, 22, 30),
    })
    const { calendar, weeks } = model([early, monday], {
      choice: { type: "free", from: "2026-09-01", to: "2026-09-30" },
    })
    expect(calendar.from).toBe("2026-08-31")
    expect(calendar.days.map((d) => d.key)).toEqual(["2026-08-31", "2026-09-13"])
    // dieselben Wochen wie der Kalender, die Scheibe vom Montag früh in der Woche des Sonntags
    expect(weeks[0].key).toBe("2026-W36")
    expect(weeks.find((w) => w.key === "2026-W37")).toMatchObject({ shots: 2, cards: 1, days: 1 })
    expect(weeks.find((w) => w.key === "2026-W38")).toMatchObject({ shots: 0 })
    // unten gezählt ist, was oben steht
    expect(calendar.days.every((d) => d.key >= calendar.from && d.key <= calendar.to)).toBe(true)
  })

  it("Abstand zum Schnitt der bis zu fünf Scheiben davor, ohne sie selbst, auch vor dem Zeitraum", () => {
    // alt (10,9) liegt vor dem Zeitraum und zählt für a mit; b gegen alt und a, c gegen alt, a und b
    const { deltas } = model(THREE)
    expect(deltas.get("a")).toEqual({ delta: expect.closeTo(10 - 10.9, 12), n: 1 })
    expect(deltas.get("b")?.delta).toBeCloseTo(9.1 - (10.9 + 10) / 2, 12)
    expect(deltas.get("c")).toEqual({ delta: expect.closeTo(9.5 - 30 / 3, 12), n: 3 })
    expect(deltas.has("alt")).toBe(false)
    // die erste Scheibe der Familie hat keinen Schnitt davor
    expect(model(THREE.slice(0, 3)).deltas.has("a")).toBe(false)
    // höchstens fünf davor
    expect(model(many).deltas.get("k10")?.n).toBe(5)
  })

  it("die neueste Scheibe ist die des Zeitraums, nicht die von heute", () => {
    // benannter Zeitraum Mai bis Juni: die neueste Scheibe dort, nicht die von heute
    const may = [100, 101, 102, 103].map((t, i) => periodCard(`m${i}`, 120 - i, [t]))
    const today = periodCard("heute", 1, [80])
    const m = model([...may, today], { choice: { type: "named", id: "lm" } })
    expect(m.newest).toBe("m3")
    expect(m.reading?.card.id).toBe("m3")
    expect("ownAverage" in m).toBe(false)
  })

  it("Ablesung: gewählte Scheibe, sonst die neueste", () => {
    expect(model(THREE).reading).toMatchObject({ card: { id: "c" }, chosen: false })
    expect(model(THREE, { chosen: "a" }).reading).toMatchObject({ card: { id: "a" }, chosen: true })
    expect(model(THREE, { chosen: "alt" }).reading).toMatchObject({
      card: { id: "c" },
      chosen: false,
    })
    expect(model([]).reading).toBeNull()
  })
})

describe("Grenzfälle des Modells", () => {
  const probe = periodCard("p", 0.5, [100, 100, 100], { probe: true })

  it("überlappende Zeiträume: der Vergleich ohne die gemeinsamen Scheiben", () => {
    // „Letzte 12 Monate“ enthält „Vorbereitung“ ganz: ohne die gemeinsamen bleibt im Vergleich nichts
    const may = [100, 99, 98, 97, 96].map((t, i) => periodCard(`m${i}`, 120 - i, [t]))
    const m = model([...THREE, ...may], {
      choice: { type: "rolling", days: 365 },
      compare: { type: "named", id: "lm" },
    })
    expect(m.compareShared).toBe(5)
    expect(m.compareValues).toEqual([])
    expect(m.comparison).toBeNull()
    expect(periodSentence(m)).toBe(
      "Für einen Vergleich mit „Vorbereitung“ sind es zu wenige Scheiben."
    )
    // ohne Überlappung zählt nichts doppelt
    expect(model(THREE, { compare: { type: "previous" } }).compareShared).toBe(0)
  })

  it("eine neueste Scheibe: die Ablesung meint die neueste mit Wert", () => {
    // Einschießen zählt ohne den Schalter nicht: die neueste mit Wert ist c
    const m = modelOf([...THREE.map(item), warm(probe)])
    expect(m.reading?.card.id).toBe("c")
    expect(m.newest).toBe("c")
    // mit dem Schalter zählt es und ist die neueste; ein Training nur aus Probe zählt immer
    const all = modelOf([...THREE.map(item), warm(probe)], { includeWarmup: true })
    expect(all.reading?.card.id).toBe("p")
    expect(model([...THREE, probe]).reading?.card.id).toBe("p")
  })

  it("Ergebnis, Vergleich und eigener Schnitt bleiben im Ø je Schuss, auch wenn der Verlauf σ zeigt", () => {
    const cards = [
      ...THREE.map((c) => ({ ...c })),
      ...[95, 96, 97].map((t, i) => periodCard(`s${i}`, 4 + i, [t, t, t])),
    ]
    const mean = model(cards)
    const sigma = model(cards, { metric: "group.sigma" })
    expect(sigma.metric.key).toBe("group.sigma")
    expect(sigma.summary).toEqual(mean.summary)
    expect(sigma.newest).toEqual(mean.newest)
    expect(sigma.form).toEqual(mean.form)
    const now = [60, 70, 80, 90, 100].map((t, i) =>
      periodCard(`n${i}`, 10 + i, [t, t, t], { spreadUm: 100 * (i + 1) })
    )
    const before = [10, 20, 30, 40, 50].map((t, i) =>
      periodCard(`v${i}`, 100 + i, [t, t, t], { spreadUm: 100 })
    )
    const compared = { compare: { type: "previous" } as const }
    expect(model([...now, ...before], { ...compared, metric: "group.sigma" }).comparison).toEqual(
      model([...now, ...before], compared).comparison
    )
  })

  it("nur Probe: eine Regel; die Zahl der nicht gezählten Scheiben im Modell", () => {
    expect(isProbeOnly(projected(probe))).toBe(true)
    expect(isProbeOnly(projected(THREE[0]))).toBe(false)
    expect(isProbeOnly(projected(periodCard("leer", 1, [])))).toBe(false)
    // derselbe Wert im Eintrag der Seite (`fromProjection`)
    expect(item(probe).probeOnly).toBe(true)
    expect(item(THREE[0]).probeOnly).toBe(false)
    expect(item(periodCard("leer", 1, [])).probeOnly).toBe(false)
    // nicht gezählt wird nur Einschießen, ein Training nur aus Probe zählt
    const warmed = [...THREE.map(item), warm(probe)]
    expect(model([...THREE, probe]).excludedWarmup).toBe(0)
    expect(modelOf(warmed).excludedWarmup).toBe(1)
    expect(modelOf(warmed, { includeWarmup: true }).excludedWarmup).toBe(0)
  })

  it("Ablesung aus dem Modell und einer Wahl, ohne das Modell neu zu rechnen", () => {
    const m = model(THREE)
    expect(periodReading(m, "a")).toMatchObject({ card: { id: "a" }, chosen: true })
    expect(periodReading(m, null)).toMatchObject({ card: { id: "c" }, chosen: false })
    expect(periodReading(m, "weg")).toMatchObject({ card: { id: "c" }, chosen: false })
  })
})

describe("Abstand zum Schnitt der Scheiben davor", () => {
  const values = [100, 102, 98, 101, 100, 103, 99].map((v, i) => ({
    id: `c${i + 1}`,
    atMs: i,
    value: v / 10,
    n: 1,
  }))

  it("je Wert ab dem zweiten der Abstand zum Mittel der bis zu fünf davor", () => {
    const deltas = deltasBefore(values, null)
    expect(deltas.has("c1")).toBe(false)
    expect(deltas.get("c2")?.n).toBe(1)
    expect(deltas.get("c2")?.delta).toBeCloseTo(0.2, 9)
    // c6: 10,3 − Ø(10,0 · 10,2 · 9,8 · 10,1 · 10,0) = 10,3 − 10,02
    expect(deltas.get("c6")?.n).toBe(5)
    expect(deltas.get("c6")?.delta).toBeCloseTo(0.28, 9)
    // c7: nur die fünf davor (c2 bis c6), nicht c1: 9,9 − 10,08
    expect(deltas.get("c7")?.n).toBe(5)
    expect(deltas.get("c7")?.delta).toBeCloseTo(-0.18, 9)
  })

  it("mit einem Schnitt über die Schüsse zählt eine lange Scheibe davor mehr", () => {
    const mixed = [
      { id: "a", atMs: 0, value: 9, n: 10 },
      { id: "b", atMs: 1, value: 10, n: 40 },
      { id: "c", atMs: 2, value: 10, n: 40 },
    ]
    const byShots = (before: readonly { value: number; n: number }[]) =>
      before.reduce((s, v) => s + v.value * v.n, 0) / before.reduce((s, v) => s + v.n, 0)
    // vor c: 90 + 400 Ringe auf 50 Schuss = 9,8, nicht 9,5
    expect(deltasBefore(mixed, null, 5, byShots).get("c")?.delta).toBeCloseTo(0.2, 9)
    expect(deltasBefore(mixed, null).get("c")?.delta).toBeCloseTo(0.5, 9)
  })

  it("mit Ids nur für diese, gerechnet über alle davor", () => {
    const deltas = deltasBefore(values, new Set(["c3"]))
    expect([...deltas.keys()]).toEqual(["c3"])
    expect(deltas.get("c3")?.delta).toBeCloseTo(9.8 - 10.1, 9)
  })
})

describe("Grundlage des Trefferbilds", () => {
  it("die Scheiben, die das Ergebnis zählt: Einschießen nur mit dem Schalter, Training nur aus Probe immer", () => {
    const items = [
      item(periodCard("a", 3, [100, 101, 102])),
      warm(periodCard("w", 2.5, [90, 90, 90], { probe: true })),
      item(periodCard("p", 2, [100, 100, 100], { probe: true })),
      item(periodCard("b", 1, [99, 98, 97])),
    ]
    const model = (includeWarmup: boolean) =>
      periodModel({
        items,
        state: { ...initialPeriodState({ family: "lg-10m" }), includeWarmup },
        nowMs: NOW,
        timeZone: TZ,
        named: [],
      })
    expect(patternIds(model(true), true).sort()).toEqual(["a", "b", "p", "w"])
    expect(patternIds(model(false), false).sort()).toEqual(["a", "b", "p"])
  })
})

describe("Grundlage, Gründe und Herkunft der Rekorde", () => {
  const SERIES = {
    series: [1, 2, 3, 4].map((series) => ({ series, shots: 10, rings: 104, decimalTenths: 1080 })),
    total: null,
    center: null,
  }
  const items = [
    item(periodCard("a", 4, [100, 101, 99, 100])),
    item(periodCard("b", 3, [98, 99, 100, 101])),
    {
      ...item({ ...periodCard("s", 2, []), sums: SERIES }),
      provenance: "entered" as const,
    },
    item(periodCard("p", 1, [96, 97, 98], { probe: true })),
  ]
  const build = (state: Partial<PeriodState> = {}) =>
    periodModel({
      items,
      state: { ...initialPeriodState({ family: "lg-10m" }), ...state },
      nowMs: NOW,
      timeZone: TZ,
      named: NAMED,
    })

  it("Ø je Schuss zählt Summen, Streuung nicht: die Grundlage nennt nur die Scheibe ohne Lage", () => {
    const m = build()
    expect(m.basis).toBeNull()
    const sigma = m.tiles.find((t) => t.key === "group.sigma")!
    expect(sigma.basis).toEqual({
      counted: 3,
      of: 4,
      missing: [{ reason: "noPositions", count: 1 }],
    })
    expect(m.tiles[0].basis).toBeNull()
  })

  it("ein Training nur aus Probe zählt in der Grundlage mit, Einschießen nur mit dem Schalter", () => {
    const sigma = build().tiles.find((t) => t.key === "group.sigma")!
    expect(sigma.basis).toMatchObject({ counted: 3, of: 4 })
    const warmItems = items.map((c) => (c.id === "p" ? { ...c, warmup: true as const } : c))
    const sigmaOf = (state: Partial<PeriodState>) =>
      modelOf(warmItems, state).tiles.find((t) => t.key === "group.sigma")!
    expect(sigmaOf({}).basis).toMatchObject({ counted: 2, of: 3 })
    expect(sigmaOf({ includeWarmup: true }).basis).toMatchObject({ counted: 3, of: 4 })
  })

  it("je Scheibe ohne Wert der Kennzahl des Verlaufs der Grund", () => {
    expect(build({ metric: "group.sigma" }).reasons).toEqual({ s: "ohne Lage je Schuss" })
    expect(build().reasons).toEqual({})
  })

  it("die Herkunft einer Scheibe mit Rekord, nur wenn sie nicht gemessen ist", () => {
    expect(build().recordProvenance).toEqual({ s: "entered" })
  })

  it("das leichte Modell trägt keine Grundlage und keine Herkunft der Scheiben", () => {
    const light = lightPeriodModel(build())
    for (const card of light.cards) {
      expect(card).not.toHaveProperty("detail")
      expect(card).not.toHaveProperty("provenance")
    }
    expect(light.tiles.find((t) => t.key === "group.sigma")?.basis).not.toBeNull()
  })
})

describe("Einschießen", () => {
  // das Einschießen ist die schwächste Scheibe: Zählt es mit, sinkt der Ø sichtbar
  const scored = [periodCard("a", 4, [100, 101, 102]), periodCard("b", 3, [99, 100, 101])]
  // vier Schuss: allein in seiner Schusszahl, hält es die beste Scheibe zu 4 Schuss
  const training = periodCard("t", 2, [96, 97, 98, 96], { probe: true })
  const warmup = periodCard("w", 1, [80, 81, 82], { probe: true })
  const items = [...scored.map(item), item(training), warm(warmup)]
  const holders = (model: PeriodModel) =>
    new Set(recordRows(model.records, "decimal").map((r) => r.record.cardId))

  it("zählt ohne den Schalter nicht in Ø und Rekorden, ein Training nur aus Probe schon", () => {
    const m = modelOf(items)
    const all = modelOf(items, { includeWarmup: true })
    expect(m.summary.cards).toBe(3)
    expect(all.summary.cards).toBe(4)
    expect(m.summary.mean).not.toBeNull()
    expect(m.summary.mean as number).toBeGreaterThan((all.summary.mean as number) + 0.3)
    // das Training nur aus Probe zählt: ohne es wäre der Ø höher
    expect(m.summary.mean as number).toBeLessThan(modelOf(scored.map(item)).summary.mean as number)
    expect(m.values.map((v) => v.id)).toEqual(["a", "b", "t"])
    expect(all.values.map((v) => v.id)).toEqual(["a", "b", "t", "w"])
    expect(holders(m).has("w")).toBe(false)
    expect(holders(m).has("t")).toBe(true)
    expect(m.excludedWarmup).toBe(1)
    expect(all.excludedWarmup).toBe(0)
  })

  it("Liste und Ablesung nennen den Grund, das Trefferbild lässt es weg", () => {
    expect(modelOf(items).reasons).toEqual({ w: WARMUP_REASON })
    expect(modelOf(items, { includeWarmup: true }).reasons).toEqual({})
    expect(patternIds(modelOf(items), false).sort()).toEqual(["a", "b", "t"])
  })
})
