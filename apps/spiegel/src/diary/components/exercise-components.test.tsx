import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import type { ExerciseEvening } from "../exercises/measure"
import type { EntryExerciseView, ExerciseSummary, ExerciseView } from "../exercises/queries"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
}))

const { ExerciseList } = await import("./ExerciseList")
const { EntryExercise } = await import("./EntryExercise")
const { ExerciseScreen, verdictSentence } = await import("./ExerciseScreen")

const ZONE = "Europe/Berlin"
const LP = { id: 1, slug: "lp", name: "Luftpistole" }
const summary: ExerciseSummary = {
  id: "x1",
  name: "Neuner halten",
  kind: "above",
  rule: "jeder Schuss ≥ 9",
  family: LP,
  evenings: 8,
  last: { day: "2026-11-24", rate: 0.77 },
}
const evening = (over: Partial<ExerciseEvening> = {}): ExerciseEvening => ({
  entryId: "e1",
  day: "2026-11-24",
  count: 92,
  n: 120,
  rate: 92 / 120,
  low: 0.68,
  high: 0.83,
  bestRun: { length: 14, shots: 40 },
  cards: [
    { cardId: "c1", startedAtMs: 1, count: 31, n: 40, run: 11, reason: null },
    { cardId: "c2", startedAtMs: 2, count: 0, n: 0, run: null, reason: "noShots" },
  ],
  uncounted: 0,
  ...over,
})
const entryView = (over: Partial<EntryExerciseView> = {}): EntryExerciseView => ({
  options: [{ id: "x1", name: "Neuner halten", rule: "jeder Schuss ≥ 9" }],
  chosen: {
    id: "x1",
    name: "Neuner halten",
    kind: "above",
    rule: "jeder Schuss ≥ 9",
    seriesShots: null,
  },
  evening: evening(),
  verdict: "same",
  ...over,
})
const renderEntry = (view: EntryExerciseView) =>
  renderToStaticMarkup(
    createElement(EntryExercise, { entryId: "e1", familySlug: "lp", view, timeZone: ZONE })
  )

describe("Abschnitt Übungen", () => {
  it("ohne Übung der Leerzustand mit „Neue Übung“", () => {
    const html = renderToStaticMarkup(
      createElement(ExerciseList, { exercises: [], timeZone: ZONE })
    )
    expect(html).toContain("Noch keine Übung")
    expect(html).toContain('href="/diary/exercises/new"')
  })

  it("je Übung eine Karte mit Art, Regel, Disziplin und dem jüngsten Abend", () => {
    const html = renderToStaticMarkup(
      createElement(ExerciseList, { exercises: [summary], timeZone: ZONE })
    )
    expect(html).toContain('href="/diary/exercises/x1"')
    expect(html).toContain("Bleib drüber · jeder Schuss ≥ 9 · Luftpistole")
    expect(html).toContain("8 Abende · zuletzt 77 % am")
  })
})

describe("Übung im Eintrag", () => {
  it("Anteil, sicher zwischen, je Scheibe eine Zeile, ohne Einzelschüsse „–“ mit Grund", () => {
    const html = renderEntry(entryView())
    expect(html).toContain(">77 %<")
    expect(html).toContain("drüber, 92 von 120 Schuss")
    expect(html).toContain("sicher zwischen 68 % und 83 %")
    expect(html).toContain("31 von 40 · längste Folge 11")
    expect(html).toContain("ohne Einzelschüsse")
    expect(html).toContain("Kein klarer Unterschied zu den Abenden davor.")
    expect(html).toContain('href="/diary/exercises/x1"')
  })

  it("ohne Scheiben der Satz, ohne Übung der Disziplin der Weg zur neuen", () => {
    expect(
      renderEntry(entryView({ evening: evening({ cards: [], n: 0, count: 0, rate: null }) }))
    ).toContain("Spiegel misst, sobald Scheiben im Eintrag sind.")
    expect(
      renderEntry(
        entryView({ evening: evening({ cards: [], n: 0, count: 0, rate: null, uncounted: 2 }) })
      )
    ).toContain("Im Eintrag stehen nur Einschießen und Scheiben, die nicht zählen.")
    const none = renderEntry(entryView({ options: [], chosen: null, evening: null, verdict: null }))
    expect(none).toContain("Für diese Disziplin gibt es noch keine Übung.")
    expect(none).toContain('href="/diary/exercises/new?family=lp&amp;entry=e1"')
  })

  it("beim Serien-Ziel ohne längste Folge und mit dem Grund der Serien", () => {
    const html = renderEntry(
      entryView({
        chosen: {
          id: "x1",
          name: "Serien",
          kind: "series",
          rule: "jede Serie ≥ 92 (10 Schuss)",
          seriesShots: 10,
        },
        evening: evening({
          count: 3,
          n: 4,
          rate: 0.75,
          cards: [
            { cardId: "c1", startedAtMs: 1, count: 3, n: 4, run: null, reason: null },
            { cardId: "c2", startedAtMs: 2, count: 0, n: 0, run: null, reason: "noSeries" },
          ],
        }),
      })
    )
    expect(html).toContain("geschafft, 3 von 4 Serien")
    expect(html).toContain(">3 von 4<")
    expect(html).toContain("keine Serie mit 10 Schuss")
    expect(html).not.toContain("längste Folge")
  })
})

describe("Seite einer Übung", () => {
  const view = (over: Partial<ExerciseView> = {}): ExerciseView => ({
    ...summary,
    data: {
      name: "Neuner halten",
      kind: "above",
      familyId: 1,
      threshold: 9,
      scoring: "rings",
      seriesShots: null,
      note: null,
    },
    all: [evening()],
    verdict: { verdict: "few", recent: null, earlier: null, evenings: 1 },
    n: 120,
    bestRun: { length: 14, shots: 40, day: "2026-11-24" },
    ...over,
  })

  it("Satz, Zahlen und Abende; ohne fünf Abende noch kein Urteil", () => {
    const html = renderToStaticMarkup(
      createElement(ExerciseScreen, { exercise: view(), timeZone: ZONE })
    )
    expect(html).toContain("Gelingt sie öfter?")
    expect(html).toContain("Noch zu wenige Abende für ein Urteil (1 von 5).")
    expect(html).toContain("1 Abend · 120 Schuss")
    expect(html).toContain("14 auf 40 Schuss")
    expect(html).toContain('href="/diary/e1"')
    expect(html).toContain('href="/diary/exercises/x1/edit"')
  })

  it("das Urteil in Worten mit beiden Anteilen", () => {
    expect(verdictSentence({ verdict: "better", recent: 0.73, earlier: 0.66, evenings: 8 })).toBe(
      "Ja, die letzten drei Abende 73 %, die Abende davor 66 %."
    )
    expect(verdictSentence({ verdict: "same", recent: 0.7, earlier: 0.69, evenings: 6 })).toBe(
      "Kein klarer Unterschied: die letzten drei Abende 70 %, die Abende davor 69 %."
    )
  })
})
