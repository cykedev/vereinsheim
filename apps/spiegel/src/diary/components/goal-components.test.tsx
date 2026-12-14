import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import type { PracticeComparison } from "../goals/judgement"
import type { GoalPoint, GoalRule, GoalStand } from "../goals/measure"
import type { CardReading } from "../goals/reading"
import type { FamilyDefaults, GoalSummary, GoalView } from "../goals/queries"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
}))

const { GoalList } = await import("./GoalList")
const { GoalScreen } = await import("./GoalScreen")
const { GoalForm, SuggestionChips } = await import("./GoalForm")
const { DiaryHeader } = await import("./DiaryList")
const { trendByEvening } = await import("./GoalChart")

const ZONE = "Europe/Berlin"
const LP = { id: 1, slug: "lp", name: "Luftpistole" }
const rule: GoalRule = {
  measure: "card",
  threshold: 355,
  scoring: "rings",
  shots: 40,
  cards: "training",
  from: "2026-09-01",
  to: "2027-08-31",
}
const point = (day: string, value: number): GoalPoint => ({
  cardId: day,
  day,
  startedAtMs: Date.parse(`${day}T18:00:00Z`),
  series: null,
  value,
  hit: value >= 355,
})
const stand = (extra: Partial<GoalStand> = {}): GoalStand => ({
  unit: "card",
  counted: 3,
  hits: 2,
  recent: { counted: 3, hits: 2 },
  best: point("2026-10-20", 362),
  mean: null,
  points: [point("2026-10-01", 350), point("2026-10-20", 362), point("2026-10-21", 356)],
  cards: 3,
  left: { noValue: 0, otherShots: 0, noSeries: 0, noPosition: 0, noShots: 0 },
  ...extra,
})
const summary = (extra: Partial<GoalSummary> = {}): GoalSummary => ({
  id: "g1",
  title: "355 im Training regelmäßig",
  kind: "result",
  family: LP,
  from: "2026-09-01",
  to: "2027-08-31",
  phase: { phase: "running", daysLeft: 305 },
  outcome: null,
  rule,
  stand: stand(),
  entries: 0,
  ...extra,
})
const practice = (extra: Partial<PracticeComparison> = {}): PracticeComparison => ({
  state: "none",
  practiced: { cards: 0, counted: 0, hits: 0, mean: null },
  other: { cards: 3, counted: 3, hits: 2, mean: 356 },
  notCounting: { excluded: 0, warmup: 0, other: 0 },
  ...extra,
})
const reading = (
  day: string,
  extra: Partial<Extract<CardReading, { measure: "card" }>> = {}
): CardReading => ({
  cardId: day,
  day,
  startedAtMs: Date.parse(`${day}T18:00:00Z`),
  practiced: false,
  measure: "card",
  total: 350,
  margin: -5,
  soll: 88.75,
  series: [
    { value: 89, hit: true },
    { value: 87, hit: false },
    { value: 88, hit: false },
    { value: 86, hit: false },
  ],
  ...extra,
})
const view = (extra: Partial<GoalView> = {}): GoalView => ({
  ...summary(),
  note: null,
  entryList: [],
  progressHref: "/progress?family=lp",
  detail: {
    measure: "card",
    shortfall: { value: 5, basis: 6 },
    missed: 6,
    counted: 9,
    soll: 88.75,
    positions: [1, 2, 3, 4].map((series) => ({ series, hits: series, counted: 6 })),
    standout: null,
  },
  closer: { state: "tooFew", evenings: 3 },
  practice: practice(),
  recentCards: [
    reading("2026-10-21", { total: 356, margin: 1 }),
    reading("2026-10-20", { total: 362, margin: 7, practiced: true }),
    reading("2026-10-01", { total: 350, margin: -5 }),
  ],
  ...extra,
})
const page = (goal: GoalView) =>
  renderToStaticMarkup(createElement(GoalScreen, { goal, marks: {}, timeZone: ZONE }))
/** die Kästen der Seite in ihrer Folge */
const boxes = (html: string) =>
  [...html.matchAll(/data-goal-(stand|detail|practice|cards|note|entries|actions)(?=[\s>=])/g)].map(
    (m) => m[1]
  )

describe("Kopf des Tagebuchs", () => {
  it("vier Reiter, der Knopf folgt dem Reiter", () => {
    const goals = renderToStaticMarkup(createElement(DiaryHeader, { current: "goals" }))
    expect(goals).toContain(">Einträge<")
    expect(goals).toContain(">Fragen<")
    expect(goals).toContain(">Abläufe<")
    expect(goals).toMatch(/<a(?=[^>]*href="\/diary\/goals")(?=[^>]*aria-current="page")/)
    expect(goals).toContain('href="/diary/goals/new"')
    expect(goals).toContain("Neues Ziel")
    const entries = renderToStaticMarkup(createElement(DiaryHeader, { current: "entries" }))
    expect(entries).toContain('href="/diary/new"')
  })
})

describe("Liste der Ziele", () => {
  const counted = (n: number) =>
    stand({
      counted: n,
      hits: 6,
      recent: { counted: 10, hits: 6 },
      points: Array.from({ length: n }, (_, i) => ({
        ...point(`2026-10-${String(i + 1).padStart(2, "0")}`, 350),
        hit: i % 2 === 0,
      })),
    })

  it("oben die Frage, dann die Gruppen in fester Folge; die Zeile wie auf Start, die ganze Karte ist der Link", () => {
    const html = renderToStaticMarkup(
      createElement(GoalList, {
        ask: { id: "old", text: "„Saison“ ist am 30.11.2026 zu Ende gegangen." },
        groups: {
          running: [summary({ stand: counted(12) })],
          upcoming: [],
          past: [summary({ id: "g2", phase: { phase: "past" }, outcome: "partly" })],
        },
        timeZone: ZONE,
      })
    )
    expect([...html.matchAll(/data-goal-group="(\w+)"/g)].map((m) => m[1])).toEqual([
      "running",
      "past",
    ])
    expect(html).toContain('href="/diary/goals/old#goal-outcome"')
    expect(html.indexOf("Hat es geklappt?")).toBeLessThan(html.indexOf('data-goal-group="running"'))
    expect(html).toMatch(/<a(?=[^>]*href="\/diary\/goals\/g1")(?=[^>]*data-goal="g1")/)
    expect(html).toContain("Luftpistole · noch 10 Monate")
    expect(html).toContain("zuletzt 6 von 10")
    expect(html).not.toContain(">läuft<")
    // Punkte nur am laufenden Ziel, vorbei mit Antwort und dem ganzen Zeitraum
    expect(html.match(/data-goal-dots/g)).toHaveLength(1)
    expect(html).toContain("Luftpistole · 01.09.2026 – 31.08.2027")
    expect(html).toContain(">Teilweise<")
  })

  it("nur die Frage: kein Leerzustand", () => {
    const html = renderToStaticMarkup(
      createElement(GoalList, {
        ask: { id: "old", text: "„Saison“ ist am 30.11.2026 zu Ende gegangen." },
        groups: { running: [], upcoming: [], past: [] },
        timeZone: ZONE,
      })
    )
    expect(html).toContain("Hat es geklappt?")
    expect(html).not.toContain("Noch kein Ziel")
  })

  it("ohne Ziel der Leerzustand mit „Neues Ziel“", () => {
    const html = renderToStaticMarkup(
      createElement(GoalList, {
        ask: null,
        groups: { running: [], upcoming: [], past: [] },
        timeZone: ZONE,
      })
    )
    expect(html).toContain("Noch kein Ziel")
    expect(html).toContain('href="/diary/goals/new"')
  })
})

describe("Seite eines Ziels", () => {
  it("mit Messung: große Zahl, Kacheln, Verlauf, Link in den Fortschritt, keine Grundlage, wenn alles zählt", () => {
    const html = page(view())
    expect(html).toMatch(/data-goal-big[^>]*>.*>2<.*von 3 Scheiben ab 355 Ringen/)
    expect(html).toContain("data-goal-chart")
    expect(html).toContain("data-goal-trend")
    // „zuletzt“ umfasst alle drei Scheiben und wiederholte die große Zahl
    expect(html).not.toContain("zuletzt")
    // Maßstab rechts: höchster und tiefster Wert; der letzte Abend mit seinem Wert; die Achse in Tagen
    expect(html).toMatch(/<text[^>]*data-goal-scale[^>]*>362<\/text>/)
    expect(html).toMatch(/<text[^>]*data-goal-scale[^>]*>350<\/text>/)
    expect(html).toMatch(/<text[^>]*data-value[^>]*>356<\/text>/)
    expect(html).toContain(">01.10.</text>")
    expect(html).toContain('href="/progress?family=lp"')
    expect(html).not.toContain("zählen nicht")
    expect(html).toContain("läuft · noch 10 Monate")
  })

  it("die Linie beginnt am ersten Abend: Schnitt der letzten bis zu fünf Abende, je Scheibe gezählt", () => {
    const points = [
      point("2026-10-01", 340),
      point("2026-10-02", 350),
      point("2026-10-02", 356),
      point("2026-10-03", 346),
      point("2026-10-04", 352),
      point("2026-10-05", 348),
      point("2026-10-06", 360),
    ]
    expect(trendByEvening(points).map((e) => [e.day, e.mean, e.first, e.last])).toEqual([
      ["2026-10-01", 340, 0, 0],
      ["2026-10-02", 1046 / 3, 1, 2],
      ["2026-10-03", 348, 3, 3],
      ["2026-10-04", 348.8, 4, 4],
      ["2026-10-05", 2092 / 6, 5, 5],
      // ab dem sechsten Abend fällt der erste heraus
      ["2026-10-06", 2112 / 6, 6, 6],
    ])
    const html = page(view({ stand: stand({ points }) }))
    const line = html.match(/<polyline[^>]*data-goal-trend[^>]*points="([^"]+)"/)?.[1]
    expect(line?.split(" ")).toHaveLength(6)
    expect(html).toContain(
      "Die Linie zeigt den Schnitt der letzten fünf Abende, am Anfang der Abende bis dahin."
    )
  })

  it("ein Abend: statt Punkten ohne Verlauf ein Satz", () => {
    const html = page(
      view({
        stand: stand({
          counted: 2,
          hits: 1,
          recent: { counted: 2, hits: 1 },
          points: [point("2026-10-20", 362), point("2026-10-20", 350)],
        }),
      })
    )
    expect(html).not.toContain("data-goal-chart=")
    expect(html).toContain("Der Verlauf beginnt mit dem zweiten Abend.")
  })

  it("Streuung je Serie: Linie bei „10,0 mm“, Werte in mm, Gold bis zur Linie; offen „läuft · offen“", () => {
    const series = (day: string, value: number): GoalPoint => ({
      ...point(day, value),
      series: 1,
      hit: value <= 10,
    })
    const html = page(
      view({
        to: null,
        phase: { phase: "running", daysLeft: null },
        rule: {
          ...rule,
          measure: "spread",
          threshold: 10,
          scoring: "decimal",
          shots: 10,
          to: null,
        },
        stand: stand({
          unit: "series",
          counted: 2,
          hits: 1,
          recent: { counted: 2, hits: 1 },
          best: series("2026-10-01", 9.42),
          points: [series("2026-10-01", 9.42), series("2026-10-20", 11.06)],
        }),
      })
    )
    expect(html).toMatch(/data-goal-big[^>]*>.*>1<.*von 2 Serien bis 10,0 mm</)
    expect(html).toContain("Verlauf mit der Linie bei 10,0 mm")
    expect(html).toContain("9,42 mm")
    expect(html).toContain(">Streuung<")
    expect(html).toContain("läuft · offen")
  })

  it("Jeder Schuss: Anteil je Scheibe ohne Linie", () => {
    const share = (day: string, value: number): GoalPoint => ({ ...point(day, value), hit: null })
    const html = page(
      view({
        rule: { ...rule, measure: "shot", threshold: 9, shots: null },
        stand: stand({
          unit: "shot",
          counted: 80,
          hits: 52,
          recent: { counted: 80, hits: 52 },
          best: share("2026-10-20", 70),
          mean: 65,
          points: [share("2026-10-01", 60), share("2026-10-20", 70)],
        }),
      })
    )
    expect(html).toMatch(/data-goal-big[^>]*>.*>52<.*von 80 Schüssen ab 9</)
    expect(html).toContain("Verlauf: Anteil je Scheibe")
    expect(html).not.toContain("stroke-dasharray")
    expect(html).toContain(">Anteil<")
  })

  it("feste Folge der Kästen; ohne Messung keiner der Auswertung", () => {
    expect(boxes(page(view()))).toEqual([
      "stand",
      "detail",
      "practice",
      "cards",
      "note",
      "entries",
      "actions",
    ])
    const process = page(
      view({
        kind: "process",
        rule: null,
        stand: null,
        detail: null,
        closer: null,
        practice: null,
        recentCards: [],
      })
    )
    expect(boxes(process)).toEqual(["stand", "note", "entries", "actions"])
    const noFamily = page(
      view({
        family: null,
        rule: null,
        stand: null,
        detail: null,
        closer: null,
        practice: null,
        recentCards: [],
      })
    )
    expect(boxes(noFamily)).toEqual(["stand", "note", "entries", "actions"])
  })

  it("Woran es hängt: große Zahl, die verfehlten Scheiben als Tabelle mit Fußzeile, Hilfe für jede Art", () => {
    const html = page(view())
    expect(html).toMatch(
      /data-goal-detail-big[^>]*>.*>5 Ringe<.*fehlen meist, wenn eine Scheibe unter 355 bleibt</
    )
    expect(html).toContain("6 von 9 Scheiben unter 355. Für 355 braucht jede Serie 88,8.")
    const missed = html.slice(
      html.indexOf("data-goal-detail-missed"),
      html.indexOf("data-goal-practice")
    )
    // nur die verfehlte Scheibe, mit dem, was fehlt, und den Serien in ihren Spalten
    expect([...missed.matchAll(/data-goal-card="([^"]+)"/g)].map((m) => m[1])).toEqual([
      "2026-10-01",
    ])
    expect(missed).toContain(">fehlt<")
    expect(missed).toContain(">−5<")
    expect(missed).toContain(
      '<span aria-hidden="true">S4</span><span class="sr-only">Serie 4</span>'
    )
    expect(missed).toMatch(
      /bg-gold-wash[^"]*"[^>]*><svg[^>]*lucide-check[^]*?<\/svg>89<span class="sr-only"> geschafft/
    )
    // die Fußzeile zählt je Serie, wie oft sie in den verfehlten Scheiben unter dem Soll blieb
    expect(missed).toMatch(/data-goal-cards-footer.*>unter 88,8<.*>5<.*>4<.*>3<.*>2</)
    expect(missed).not.toMatch(/data-goal-cards-footer.*text-warning/)
    expect(html).toContain(
      "Am häufigsten bleibt Serie 1 unter 88,8. Bei 6 Scheiben kann das noch Zufall sein."
    )
    // Serie, Schuss und Streuung: eine Zeile, die je Serie zählt, was danebenging, keine Tabelle
    const series = page(
      view({
        detail: {
          measure: "series",
          shortfall: { value: 2, basis: 6 },
          positions: [
            { series: 1, hits: 6, counted: 6 },
            { series: 2, hits: 0, counted: 6 },
          ],
          standout: null,
        },
        rule: { ...rule, measure: "series", threshold: 88, shots: 10 },
      })
    )
    expect(series).not.toContain("data-goal-detail-missed")
    expect(series).toMatch(
      /data-goal-detail-counts[^>]*>Serien unter 88 in 6 Scheiben: .*S1<\/span><span class="sr-only">Serie 1<\/span> <span class="font-semibold text-foreground">0<\/span>.* · .*text-foreground">6<\/span><\/span>\.</
    )
    expect(series).toContain("Woran es hängt")
    expect(series).toMatch(/aria-label="[^"]*Woran es hängt/)
  })

  it("Kommst du näher? unter dem Verlauf, unter fünf Abenden der Satz, sonst Zahlen und Urteil", () => {
    const few = page(view())
    expect(few.indexOf("data-goal-closer")).toBeGreaterThan(few.indexOf("data-goal-big"))
    expect(few).toContain("Ab fünf Abenden steht hier, ob du näher kommst. Bisher 3 Abende.")
    const side = { cards: 3, counted: 3, hits: 1, mean: 352 }
    const known = page(
      view({ closer: { state: "closer", last: side, before: { ...side, mean: 346 } } })
    )
    expect(known).toContain("Die letzten drei Abende im Schnitt 352, davor 346.")
    expect(known).toContain("Du kommst näher.")
  })

  it("Beim Üben: noch nichts geübt ein Satz, sonst Kacheln, Urteil und was nicht zählt", () => {
    expect(page(view())).toContain("Noch an keiner Scheibe geübt.")
    const some = page(
      view({
        practice: practice({
          state: "tooFew",
          practiced: { cards: 1, counted: 1, hits: 1, mean: 362 },
          other: { cards: 2, counted: 2, hits: 1, mean: 353 },
          notCounting: { excluded: 3, warmup: 0, other: 0 },
        }),
      })
    )
    expect(some).toContain(">1 von 1<")
    expect(some).toContain("Noch kein Urteil.")
    expect(some).toContain("3 geübte Scheiben zählen nicht: 3 als „zählt nicht“ markiert.")
  })

  it("Die letzten Scheiben: Serien als Pillen in Gold, Ergebnis ohne Pille, nach fünf der Knopf", () => {
    const series: CardReading = {
      cardId: "s1",
      day: "2026-10-21",
      startedAtMs: 0,
      practiced: false,
      measure: "series",
      total: 351,
      values: [
        { series: 1, value: 89, hit: true },
        { series: 2, value: 86, hit: false },
      ],
      hits: 1,
      counted: 2,
    }
    const chips = page(
      view({
        rule: { ...rule, measure: "series", threshold: 88, shots: 10 },
        detail: null,
        recentCards: Array.from({ length: 6 }, (_, i) => ({ ...series, cardId: `s${i}` })),
      })
    )
    expect(chips).toMatch(
      /bg-gold-wash text-warning[^"]*"[^>]*><svg[^>]*lucide-check[^]*?<\/svg>89<span class="sr-only"> geschafft/
    )
    expect(chips).toMatch(/bg-surface-2[^"]*"[^>]*>86</)
    expect(chips).toMatch(/<span class="font-semibold">351<\/span>/)
    expect(chips).not.toContain("success")
    expect(chips).toContain("Ergebnis, dann jede Serie gegen 88. Gold mit ✓ heißt geschafft.")
    expect([...chips.matchAll(/data-goal-card=/g)]).toHaveLength(5)
    expect(chips).toContain("Alle 6 Scheiben")
  })

  it("Die letzten Scheiben: neueste zuerst, Ergebnis als Pille, Serien gegen das Soll, geübt", () => {
    const html = page(view())
    const cards = html.slice(html.indexOf("data-goal-cards"))
    expect([...cards.matchAll(/data-goal-card="([^"]+)"/g)].map((m) => m[1])).toEqual([
      "2026-10-21",
      "2026-10-20",
      "2026-10-01",
    ])
    expect(html).toMatch(
      /bg-gold-wash[^"]*"[^>]*><svg[^>]*lucide-check[^]*?<\/svg>362<span class="sr-only"> geschafft/
    )
    expect(html).toMatch(/bg-surface-2[^"]*"[^>]*>350</)
    expect(html).toContain(
      "Ergebnis gegen 355, dann jede Serie gegen 88,8. Gold mit ✓ heißt geschafft."
    )
    expect(html).not.toContain("Tempo")
    expect(cards).toMatch(/<th scope="col"[^>]*>Tag<\/th><th scope="col"[^>]*>Ergebnis<\/th><th/)
    expect(html.match(/>geübt</g)).toHaveLength(1)
    expect(html).not.toContain("Alle 3 Scheiben")
  })

  it("Grundlage, wenn Scheiben nicht zählen", () => {
    const html = page(
      view({
        stand: stand({
          cards: 5,
          left: { noValue: 2, otherShots: 0, noSeries: 0, noPosition: 0, noShots: 0 },
        }),
      })
    )
    expect(html).toContain("über 5 Scheiben · 2 ohne Ergebnis zählen nicht")
  })

  it("ohne Disziplin „Disziplin festlegen“, ohne Messung „Messung festlegen“, Prozessziel nur ein Satz", () => {
    const none = page(view({ family: null, rule: null, stand: null }))
    expect(none).toContain('data-plus-row="family"')
    expect(none).toContain("Disziplin festlegen")
    expect(none).not.toContain('data-plus-row="measure"')
    const unmeasured = page(view({ rule: null, stand: null }))
    expect(unmeasured).toContain('data-plus-row="measure"')
    const process = page(view({ kind: "process", rule: null, stand: null }))
    expect(process).toContain("Ein Prozessziel misst Spiegel nicht.")
    expect(process).not.toContain('data-plus-row="measure"')
  })

  it("vor dem Beginn ein Satz statt Zahlen", () => {
    const html = page(view({ phase: { phase: "upcoming" } }))
    expect(html).toContain("Der Zeitraum beginnt am")
    expect(html).not.toContain("data-goal-big")
  })
})

describe("Formular eines Ziels", () => {
  const families: FamilyDefaults[] = [{ family: LP, scoring: "rings", shots: 40, seriesShots: 10 }]
  const seasons = {
    current: { from: "2026-09-01", to: "2027-08-31", label: "Saison 26/27" },
    next: { from: "2027-09-01", to: "2028-08-31", label: "Saison 27/28" },
  }
  const form = (
    goal: Parameters<typeof GoalForm>[0]["goal"],
    entry: Parameters<typeof GoalForm>[0]["entry"] = null
  ) =>
    renderToStaticMarkup(
      createElement(GoalForm, {
        goalId: goal ? "g1" : null,
        goal,
        families,
        seasons,
        today: "2026-10-28",
        timeZone: ZONE,
        entry,
      })
    )
  const measured = (
    measure: NonNullable<Parameters<typeof GoalForm>[0]["goal"]>["measure"],
    to: string | null = "2027-08-31"
  ) =>
    form({
      title: "Ziel",
      kind: "result",
      familyId: 1,
      from: "2026-09-01",
      to,
      measure,
    })

  it("neu: Saison und Disziplin vorbelegt, Messung an, Wertung und Schusszahl als eine Zeile", () => {
    const html = form(null)
    expect(html).toContain("Saison 26/27")
    expect(html).toContain("01.09.2026 bis 31.08.2027")
    expect(html).toMatch(/aria-pressed="true"[^>]*>Luftpistole</)
    expect(html).toMatch(/role="switch" aria-checked="true"/)
    expect(html).toContain("in ganzen Ringen · auf 40 Schuss")
    expect(html).toContain("Ziel anlegen")
  })

  it("Prozessziel: keine Messung", () => {
    const html = form({
      title: "Beim Schuss bleiben",
      kind: "process",
      familyId: 1,
      from: "2026-09-01",
      to: "2027-08-31",
      measure: null,
    })
    expect(html).not.toContain("data-goal-measure")
    expect(html).toContain("Speichern")
  })

  it("Ergebnisziel ohne Disziplin: Messen geht erst mit einer Disziplin", () => {
    const html = form({
      title: "Quali",
      kind: "result",
      familyId: null,
      from: "2027-03-01",
      to: "2027-06-30",
      measure: null,
    })
    expect(html).toContain("Messen geht erst mit einer Disziplin.")
    expect(html).toMatch(/role="switch" aria-checked="false"[^>]*disabled/)
  })

  it("fünf Messarten; „mm“ und der Satz zur Streuung nur bei Streuung, keine Schusszahl bei Jeder Schuss", () => {
    const card = measured({
      measure: "card",
      threshold: 355,
      scoring: "rings",
      shots: 40,
      cards: "all",
    })
    for (const label of ["Scheibe", "Serie", "Schnitt", "Jeder Schuss", "Streuung je Serie"])
      expect(card).toContain(`>${label}<`)
    expect(card).not.toContain("data-goal-spread-hint")
    expect(card).toContain('value="355"')
    const spread = measured({
      measure: "spread",
      threshold: 9.5,
      scoring: "decimal",
      shots: 10,
      cards: "all",
    })
    expect(spread).toContain("Streuung höchstens")
    expect(spread).toContain("mm · je Serie zu 10 Schuss")
    expect(spread).toContain("data-goal-spread-hint")
    expect(spread).toContain('value="9,5"')
    const shot = measured({
      measure: "shot",
      threshold: 9,
      scoring: "rings",
      shots: null,
      cards: "all",
    })
    expect(shot).toContain("Ab welchem Wert je Schuss?")
    expect(shot).not.toContain("auf 40 Schuss")
    expect(shot).not.toContain("data-goal-shots")
  })

  it("offen: „Seit“ mit dem Beginn und der Satz dazu; aus einem Eintrag offen seit seinem Abend, zurück zum Eintrag", () => {
    const open = measured(
      { measure: "card", threshold: 355, scoring: "rings", shots: 40, cards: "all" },
      null
    )
    expect(open).toMatch(/aria-checked="true"[^>]*>Offen</)
    expect(open).toContain("data-goal-since")
    expect(open).toContain('value="2026-09-01"')
    expect(open).toContain("Ohne Ende, für etwas, das du länger übst.")
    const fromEntry = form(null, { id: "e1", cardId: "c1", day: "2026-10-20", familyId: 1 })
    expect(fromEntry).toContain('value="2026-10-20"')
    expect(fromEntry).toContain('href="/diary/e1"')
    expect(fromEntry).toContain(">Eintrag<")
  })

  it("Vorschläge: drei Chips mit Werten, der gewählte gedrückt; zu wenige ein Satz; ohne Antwort nichts", () => {
    const chips = (suggestions: Parameters<typeof SuggestionChips>[0]["suggestions"], value = "") =>
      renderToStaticMarkup(
        createElement(SuggestionChips, {
          suggestions,
          measure: "spread",
          scoring: "rings",
          value,
          onPick: () => {},
        })
      )
    const html = chips({ n: 121, unit: "series", usual: 11.5, quarter: 10.4, tenth: 9.4 }, "10,4")
    expect(html).toContain("Vorschlag aus 121 Serien der letzten 180 Tage")
    expect(html).toContain("üblich 11,5 mm")
    expect(html).toMatch(/aria-pressed="true"[^>]*>bestes Viertel 10,4 mm</)
    expect(html).toContain("bestes Zehntel 9,4 mm")
    expect(chips(null)).toContain("Für einen Vorschlag sind es noch zu wenige Scheiben.")
    expect(chips(undefined)).toBe("")
  })
})
