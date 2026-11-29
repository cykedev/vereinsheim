import { computeMetric, inScoring, metricByKey } from "@vereinsheim/shot-core/metrics"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { fortyCard } from "../analysis/testCard"
import { formatValue } from "../format"
import { initialViewState } from "../view-state"
import { CardResult, RESULT_FACTS } from "./CardResult"

const CARD = fortyCard()
const render = (props: Partial<Parameters<typeof CardResult>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(CardResult, {
      shots: CARD,
      state: initialViewState(),
      actions: createElement("span", null, "UMSCHALTER"),
      ...props,
    })
  )
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
/** Wert nach einem `<dt>` mit diesem Text */
const valueAfter = (html: string, term: string) =>
  new RegExp(`<dt[^>]*>${term}</dt><dd[^>]*>([^<]*)</dd>`).exec(html)?.[1]
const result = (scoring: "decimal" | "rings") =>
  computeMetric(inScoring(metricByKey("result.decimal")!, scoring), CARD)!

describe("Ergebnis der Scheibe", () => {
  it("groß aus dem Fachkern, darunter die Schusszahl wie am Ausdruck, dazu der Umschalter", () => {
    const html = render()
    expect(text(html)).toContain(`${formatValue(result("decimal"), 1)} Ringe`)
    expect(html).toMatch(/<p class="[^"]*">40 Schuss<\/p>/)
    expect(text(html)).toContain("UMSCHALTER")
  })

  it("die Kreise in der Zeile der Zahl, rechts; ein Hinweis unten", () => {
    const html = render({ notice: createElement("p", { role: "alert" }, "HINWEIS") })
    expect(html).toMatch(
      /<div class="flex[^"]*justify-between[^"]*"><p data-result[\s\S]*?<\/p><div data-result-actions[^>]*><span>UMSCHALTER<\/span><\/div><\/div>/
    )
    expect(html.indexOf("HINWEIS")).toBeGreaterThan(html.indexOf("bester Teiler"))
    expect(render({ actions: undefined })).not.toContain("data-result-actions")
  })

  it("die Wertung rechts in der Zeile der Schusszahl, in jeder Wertung an derselben Stelle", () => {
    const chip = createElement("span", null, "WERTUNG")
    for (const scoring of ["decimal", "rings"] as const) {
      const html = render({ scoringChip: chip, state: initialViewState({ scoring }) })
      // eine Zeile ohne Umbruch: links die Schusszahl, rechts der Chip; der Pokal bleibt in der Zeile der Zahl
      expect(html, scoring).toMatch(
        /<div data-result-line="true" class="flex items-center justify-between gap-x-3"><div class="min-w-0"><p class="[^"]*">40 Schuss<\/p><\/div><div data-result-scoring="true" class="shrink-0"><span>WERTUNG<\/span><\/div><\/div>/
      )
      expect(html).not.toMatch(/data-result-line="true" class="[^"]*flex-wrap/)
      expect(html).toMatch(/<div data-result-actions[^>]*><span>UMSCHALTER<\/span><\/div>/)
      expect(html.indexOf("data-result-actions")).toBeLessThan(html.indexOf("data-result-scoring"))
    }
    // ohne Wert steht links der Grund, der Chip bleibt in seiner Zeile
    const empty = render({ shots: [], scoringChip: chip })
    expect(empty).toMatch(
      /<div data-result-line="true"[^>]*><div class="min-w-0"><p[^>]*>[^<]+<\/p><\/div><div data-result-scoring="true"/
    )
    // ohne Chip keine eigene Zeile
    expect(render()).not.toContain("data-result-line")
    expect(render()).not.toContain("data-result-scoring")
  })

  it("in ganzen Ringen das ganzzahlige Ergebnis", () => {
    const t = text(render({ state: initialViewState({ scoring: "rings" }) }))
    expect(t).toContain(`${formatValue(result("rings"), 0)} Ringe`)
  })

  it("Zehner, Innenzehner und bester Teiler aus dem Fachkern, in der gewählten Wertung", () => {
    for (const scoring of ["decimal", "rings"] as const) {
      const html = render({ state: initialViewState({ scoring }) })
      for (const [term, key] of RESULT_FACTS) {
        const metric = inScoring(metricByKey(key)!, scoring)
        const value = computeMetric(metric, CARD)
        expect(value, key).not.toBeNull()
        expect(valueAfter(html, term), `${scoring} ${key}`).toBe(
          formatValue(value!, metric.decimals)
        )
      }
    }
  })

  it("folgt nicht der Auswahl: eine gewählte Serie ändert das Ergebnis nicht", () => {
    expect(render({ state: initialViewState({ selection: 2 }) })).toBe(render())
  })

  it("ohne Probe nur die Wertung; ohne Wert ein Strich mit Grund, ohne Schuss keine Kennzahlen", () => {
    const match = CARD.filter((s) => s.kind === "match")
    expect(render({ shots: match })).toMatch(/<p class="[^"]*">40 Schuss<\/p>/)
    // ohne Kreise: der Grund folgt dem Strich
    const plain = (shots: typeof match) => text(render({ shots, actions: undefined }))
    const blind = match.map((s, i) => (i === 20 ? { ...s, decimalTenths: null, ring: null } : s))
    expect(plain(blind)).toContain("– nicht jeder Schuss mit Wert")
    expect(plain([])).toContain("– ab 1 Schuss")
    const tenthless = match.map((s, i) => (i === 20 ? { ...s, decimalTenths: null } : s))
    expect(plain(tenthless)).toContain(
      "– nicht jeder Schuss mit Zehntel · auf ganze Ringe schalten"
    )
    expect(render({ shots: [] })).not.toContain("Kennzahlen der Scheibe")
  })

  it("Schüsse nur mit Ring neben Serien mit Zehnteln: das Ergebnis in Zehnteln aus den Summen", () => {
    const match = CARD.filter((s) => s.kind === "match").slice(0, 10)
    const rings = match.map((s) => ({ ...s, decimalTenths: null }))
    const sums = {
      series: [{ series: 1, shots: 10, rings: 0, decimalTenths: 975 }],
      total: null,
      center: null,
    }
    const html = text(render({ shots: rings, sums, actions: undefined }))
    expect(html).toContain("97,5 Ringe")
    expect(html).not.toContain("ohne Zehntel")
  })

  it("in Zehnteln: Schüsse nur mit Ring heißen „ohne Zehntel“, fehlen sie einem Teil, bleibt der Rat", () => {
    const match = CARD.filter((s) => s.kind === "match").slice(0, 10)
    const plain = (shots: typeof match) => text(render({ shots, actions: undefined }))
    expect(plain(match.map((s) => ({ ...s, decimalTenths: null })))).toContain("– ohne Zehntel")
    const half = match.map((s, i) => (i < 5 ? { ...s, decimalTenths: null } : s))
    expect(plain(half)).toContain("– nicht jeder Schuss mit Zehntel · auf ganze Ringe schalten")
  })
})
