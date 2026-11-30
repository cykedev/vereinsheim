import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { NamedPeriod } from "./calendar"
import { periodModel } from "./model"
import { PeriodControls, PeriodCount, PeriodHeader } from "./PeriodHeader"
import { choiceValid, namedSpan } from "./PeriodChoiceFields"
import { filterSummary, PeriodPicker } from "./PeriodPicker"
import { PeriodResult } from "./PeriodResult"
import { initialPeriodState, type PeriodState } from "./state"
import { item, NOW, periodCard, TZ } from "./testSeason"

const NAMED: NamedPeriod[] = [
  { id: "lm", name: "Vorbereitung Landesmeisterschaft", from: "2026-05-01", to: "2026-06-30" },
  { id: "muni", name: "Neue Munition", from: "2026-08-01", to: null },
]
const RANGE = { fromMs: NOW - 90 * 86_400_000, toMs: NOW + 1, label: "Letzte 90 Tage" }
const state = (partial: Partial<PeriodState> = {}) => ({
  ...initialPeriodState({ family: "lg-10m" }),
  ...partial,
})

describe("Blatt „Filter“", () => {
  const html = renderToStaticMarkup(
    h(PeriodPicker, {
      choice: { type: "rolling", days: 90 },
      compare: { type: "none" },
      range: RANGE,
      named: NAMED,
      timeZone: TZ,
      kind: "all",
      includeWarmup: false,
      onApply: () => {},
    })
  )

  it("Chip mit dem Namen, Blatt mit allen Vorgaben, benannten Zeiträumen, Frei und Vergleich", () => {
    expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*>Letzte 90 Tage/)
    for (const label of [
      "Letzte 30 Tage",
      "Letzte 90 Tage",
      "Letzte 6 Monate",
      "Letzte 12 Monate",
      "Alles",
      "Frei",
      "Vergleichen mit",
      "Zeitraum davor",
      "Übernehmen",
      "Einschießen mitzählen",
      "Probe vor einer Wertung am selben Abend. Ein Training ganz im Probe-Modus zählt immer.",
    ]) {
      expect(html, label).toContain(label)
    }
    expect([...html.matchAll(/Vorbereitung Landesmeisterschaft/g)]).toHaveLength(2)
    expect(html).toContain("01.05.2026 – 30.06.2026")
    expect(html).toContain("seit 01.08.2026")
    // auch Art und Einschießen im Blatt, als Entwurf bis „Übernehmen“; das Blatt heißt „Filter“
    expect(html).toMatch(/<legend[^>]*>Art<\/legend>/)
    expect([...html.matchAll(/<input type="radio"[^>]*name="art"/g)]).toHaveLength(3)
    for (const label of ["Alle", "Training", "Wettkampf"])
      expect(html).toContain(`<span>${label}</span>`)
    // Einschießen zählt in der Vorgabe nicht: der Schalter ist aus
    expect(html).toMatch(/<input type="checkbox"/)
    expect(html).not.toMatch(/<input type="checkbox"[^>]*checked=""/)
    expect(html).toContain(">Filter<")
    // „Frei“ beginnt mit den Tagen des Zeitraums, die Felder sind aus, solange „Frei“ nicht gewählt ist
    expect(html).toMatch(/type="date" disabled=""[^>]*value="2026-07-02"/)
  })

  it("ein benannter Zeitraum ist kein Vergleich mit sich selbst", () => {
    const named = renderToStaticMarkup(
      h(PeriodPicker, {
        choice: { type: "named", id: "lm" },
        compare: { type: "none" },
        range: RANGE,
        named: NAMED,
        timeZone: TZ,
        kind: "all",
        includeWarmup: false,
        onApply: () => {},
      })
    )
    const own = named.split("<label").find((l) => l.includes("der gewählte Zeitraum"))
    expect(own).toMatch(/<input type="radio" disabled=""[^>]*name="vergleich"/)
    expect(own).toContain("Vorbereitung Landesmeisterschaft")
    expect(named).toContain("Scheiben, die in beiden Zeiträumen liegen, zählen nur im gewählten.")
    expect(named).toMatch(/aria-expanded="false"/)
  })

  it("ohne Vergleich (Spiegel vergleicht auf eigener Seite): kein „Vergleichen mit“, der Zeitraum bleibt", () => {
    const plain = renderToStaticMarkup(
      h(PeriodPicker, {
        choice: { type: "rolling", days: 90 },
        compare: { type: "none" },
        range: RANGE,
        named: NAMED,
        timeZone: TZ,
        kind: "all",
        includeWarmup: false,
        onApply: () => {},
        withCompare: false,
      })
    )
    expect(plain).not.toContain("Vergleichen mit")
    expect(plain).not.toContain('name="vergleich"')
    expect([...plain.matchAll(/Vorbereitung Landesmeisterschaft/g)]).toHaveLength(1)
    expect(plain).toContain("Letzte 12 Monate")
    expect(plain).toMatch(/<legend[^>]*>Art<\/legend>/)
  })

  it("der Chip fasst zusammen, was von der Vorgabe abweicht", () => {
    const base = { kind: "all", compareLabel: null, includeWarmup: false } as const
    expect(filterSummary("Letzte 90 Tage", base)).toBe("Letzte 90 Tage")
    expect(filterSummary("Letzte 90 Tage", { ...base, kind: "training" })).toBe(
      "Letzte 90 Tage · Training"
    )
    expect(filterSummary("Letzte 90 Tage", { ...base, compareLabel: "Zeitraum davor" })).toBe(
      "Letzte 90 Tage · mit Zeitraum davor"
    )
    expect(
      filterSummary("Alles", { kind: "competition", compareLabel: null, includeWarmup: true })
    ).toBe("Alles · Wettkampf · mit Einschießen")
  })

  it("Frei nur mit zwei Tagen, von nicht nach bis", () => {
    expect(choiceValid({ type: "rolling", days: 30 })).toBe(true)
    expect(choiceValid({ type: "free", from: "2026-07-01", to: "2026-07-31" })).toBe(true)
    expect(choiceValid({ type: "free", from: "2026-07-01", to: "2026-07-01" })).toBe(true)
    expect(choiceValid({ type: "free", from: "2026-08-01", to: "2026-07-31" })).toBe(false)
    expect(choiceValid({ type: "free", from: "", to: "2026-07-31" })).toBe(false)
    expect(namedSpan(NAMED[1], TZ)).toBe("seit 01.08.2026")
  })
})

describe("Filter und Kopf", () => {
  const controls = (
    partial: Partial<PeriodState>,
    compareRange: typeof RANGE | null,
    families = 1
  ) =>
    renderToStaticMarkup(
      h(PeriodControls, {
        state: state(partial),
        dispatch: () => {},
        range: RANGE,
        compareRange,
        named: NAMED,
        timeZone: TZ,
        families: [
          { value: "lg-10m", label: "Luftgewehr" },
          { value: "lp-10m", label: "Luftpistole" },
        ].slice(0, families),
      })
    )

  it("ein weiterer Chip in der Zeile nach dem Chip „Filter“, wie in der Liste", () => {
    const html = renderToStaticMarkup(
      h(PeriodControls, {
        state: state({}),
        dispatch: () => {},
        range: RANGE,
        compareRange: null,
        named: NAMED,
        timeZone: TZ,
        families: [{ value: "lg-10m", label: "Luftgewehr" }],
        actions: h("span", { "data-kreis": true }),
      })
    )
    expect(html).toMatch(/data-period-controls[^>]*class="flex flex-wrap items-center gap-2"/)
    expect(html).toMatch(
      /<div data-period-actions="true" class="flex items-center gap-1\.5"><span data-kreis/
    )
    expect(html.indexOf("data-kreis")).toBeGreaterThan(html.indexOf("data-period-chip"))
    expect(controls({}, null)).not.toContain("data-period-actions")
  })

  it("eine Zeile: Familie (erst ab zwei) und der Chip; Art, Einschießen und Vergleich im Blatt", () => {
    const html = controls({}, null)
    expect(html).not.toContain('aria-label="Art"')
    expect(html).not.toContain("mit Einschießen")
    expect(controls({ includeWarmup: true, kind: "competition" }, null)).toMatch(
      /data-period-chip="true"[^>]*>Letzte 90 Tage · Wettkampf · mit Einschießen</
    )
    expect(html).not.toContain('aria-label="Familie"')
    expect(html).not.toContain("data-compare-chip")
    expect(html).toMatch(/data-period-chip="true"[^>]*>Letzte 90 Tage</)
    const two = controls({}, null, 2)
    expect(two).toContain('aria-label="Familie"')
    // die Familie vor dem Chip
    expect(two.indexOf('aria-label="Familie"')).toBeLessThan(two.indexOf("data-period-chip"))
    const compared = controls(
      { compare: { type: "previous" }, kind: "training" },
      { ...RANGE, label: "Zeitraum davor" }
    )
    expect(compared).toMatch(
      /data-period-chip="true"[^>]*>Letzte 90 Tage · Training · mit Zeitraum davor</
    )
    expect(compared).not.toContain('aria-label="Vergleich entfernen"')
  })

  it("Kopf: Titel, Metazeile, Filter, Ergebnis nur auf dem Telefon, Satz", () => {
    const html = renderToStaticMarkup(
      h(PeriodHeader, {
        title: "Letzte 90 Tage",
        meta: ["Luftgewehr", "12 Scheiben"],
        controls: h("p", null, "FILTER"),
        result: h("p", null, "ERGEBNIS"),
        sentence: "Ein Satz.",
      })
    )
    expect(html).toContain("<h1")
    expect(html).toContain(
      '<span class="whitespace-nowrap">Luftgewehr</span> · <span class="whitespace-nowrap">12 Scheiben</span>'
    )
    expect(html).toContain("FILTER")
    expect(html).toMatch(/<div class="md:hidden"><p>ERGEBNIS/)
    expect(html).toMatch(/data-sentence="true"[^>]*>Ein Satz\./)
    expect(html).not.toContain("WEG")
    expect(html).not.toContain("data-pattern-line")
    // ein Teil der Metazeile darf ein Knoten sein (die Zahl mit „?“)
    const withNode = renderToStaticMarkup(
      h(PeriodHeader, {
        title: "Alles",
        meta: ["Luftgewehr", h("span", { "data-count": true }, "14 Scheiben"), "3 Tage"],
        controls: null,
        result: null,
        sentence: null,
      })
    )
    expect(withNode).toContain(
      '<span class="whitespace-nowrap">Luftgewehr</span> · <span data-count="true">14 Scheiben</span> · <span class="whitespace-nowrap">3 Tage</span>'
    )
  })

  it("die Zahl im Kopf: nicht gezähltes Einschießen und sein „?“ brechen nur zusammen um", () => {
    const html = renderToStaticMarkup(h(PeriodCount, { cards: 135, warmup: 2, onHelp: () => {} }))
    expect(html).toMatch(
      /^<span data-period-count="true">135 Scheiben, <span data-period-warmup="true" class="whitespace-nowrap">2 Einschießen nicht gezählt<button [^>]*data-help="einschiessen"[^>]*>/
    )
    expect(html).toContain('aria-label="Erklärung: Einschießen"')
    const none = renderToStaticMarkup(h(PeriodCount, { cards: 1, warmup: 0, onHelp: () => {} }))
    expect(none).toBe('<span data-period-count="true">1 Scheibe</span>')
  })

  it("unter dem Satz ein Platz für „Dein Muster“: eine Zeile, auch ohne Satz", () => {
    const head = (sentence: string | null) =>
      renderToStaticMarkup(
        h(PeriodHeader, {
          title: "Letzte 90 Tage",
          meta: [],
          controls: null,
          result: null,
          sentence,
          pattern: h("span", null, "MUSTER"),
        })
      )
    // zwei Zeilen frei unter 768 px (leading-relaxed: 2 × 1,625 em), darüber keine Mindesthöhe
    expect(head(null)).toMatch(/data-pattern-line="true" class="min-h-\[3\.25em\] [^"]*md:min-h-0/)
    expect(head("Ein Satz.")).toMatch(
      /data-sentence="true"[^>]*>Ein Satz\.<\/p><p data-pattern-line="true" class="[^"]*md:col-start-1[^"]*"><span>MUSTER<\/span><\/p>/
    )
    expect(head(null)).toMatch(/<p data-pattern-line="true"[^>]*><span>MUSTER<\/span><\/p>/)
  })

  it("hinter dem Satz ein Weg (in Spiegel „Genauer vergleichen“)", () => {
    const html = renderToStaticMarkup(
      h(PeriodHeader, {
        title: "Letzte 90 Tage",
        meta: [],
        controls: null,
        result: null,
        sentence: "Ein Satz.",
        sentenceAction: h("a", { href: "/compare" }, "WEG"),
      })
    )
    expect(html).toMatch(/data-sentence="true"[^>]*>Ein Satz\. <a href="\/compare">WEG<\/a><\/p>/)
  })
})

describe("Ergebnis-Box", () => {
  const model = (cards: ReturnType<typeof periodCard>[], partial: Partial<PeriodState> = {}) =>
    periodModel({
      items: cards.map(item),
      state: state(partial),
      nowMs: NOW,
      timeZone: TZ,
      named: NAMED,
    })
  const render = (m: ReturnType<typeof model>) =>
    renderToStaticMarkup(
      h(PeriodResult, {
        model: m,
        timeZone: TZ,
        onHelp: () => {},
      })
    )
  const now = [60, 70, 80, 90, 100].map((t, i) => periodCard(`n${i}`, 10 + i, [t, t]))
  const before = [10, 20, 30, 40, 50].map((t, i) => periodCard(`v${i}`, 100 + i, [t, t]))

  it("Ø der Scheiben groß, Scheiben und Wertungsschüsse, beste Scheibe mit Schusszahl", () => {
    const html = render(model(now))
    expect(html).toMatch(/data-period-result="true"[^>]*>8,00<small/)
    expect(html).toContain("5 Scheiben · 10 Wertungsschüsse")
    // die beste (10,0) ist die älteste der fünf, 14 Tage vor jetzt
    expect(html).toMatch(/beste Scheibe zu 2 Schuss [\s\S]*10,00[\s\S]*am 16\.09\.2026/)
    // keine Kreise in der Box: die Wertung der Familie steht in der Zeile der Filter
    expect(html).not.toContain("data-scoring-toggle")
    expect(html).not.toContain("data-comparison")
  })

  it("mit Vergleich: Unterschied und Urteil, „?“ zum Vergleich", () => {
    const html = render(model([...now, ...before], { compare: { type: "previous" } }))
    expect(html).toMatch(/\+5,00<\/span> gegen Zeitraum davor · <span[^>]*>deutlich besser/)
    expect(html).toContain('data-help="zeitraum-vergleich"')
  })

  it("überlappende Zeiträume: die gemeinsamen Scheiben zählen nur im Zeitraum", () => {
    const html = render(
      model([...now, ...before], {
        choice: { type: "rolling", days: 365 },
        compare: { type: "named", id: "lm" },
      })
    )
    // „Vorbereitung“ (Mai, Juni) enthält v0 … v4 (100 bis 104 Tage vor jetzt): alle auch im Jahr
    expect(html).toContain("5 Scheiben liegen in beiden Zeiträumen und zählen nur hier.")
    expect(html).toContain("gegen Vorbereitung Landesmeisterschaft: zu wenige Scheiben")
  })

  it("ohne Schalter der Wertung (die Wertung des Geräts) kein leerer Platz", () => {
    const html = renderToStaticMarkup(h(PeriodResult, { model: model(now), timeZone: TZ }))
    expect(html).not.toContain("WERTUNG")
    expect(html).toMatch(/<\/p><\/div><\/div>$/)
  })

  it("ohne Scheiben ein Strich", () => {
    const html = render(model([]))
    expect(html).toMatch(/data-period-result="true"[^>]*>–</)
    expect(html).toContain("keine Scheibe mit Wert")
  })
})
