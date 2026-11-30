import { computeMetric, inScoring, metricByKey } from "@vereinsheim/shot-core/metrics"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { fortyCard } from "../analysis/testCard"
import { formatValue } from "../format"
import { initialViewState } from "../view-state"
import { CardResult, RESULT_FACTS } from "./CardResult"

const CARD = fortyCard()
/** Anfang der Zeile der Schusszahl und der Platz der Chips, als Teile eines regulären Ausdrucks */
const LINE = String.raw`<div data-result-line="true" class="@container"><div class="grid items-center gap-x-3 gap-y-1.5 @min-\[20rem\]:grid-cols-\[minmax\(0,1fr\)_auto\]"><div class="min-w-0">`
const CHIPS = String.raw`<div data-result-chips="true" class="flex items-center gap-1.5 justify-self-start @min-\[20rem\]:justify-self-end">`
const render = (props: Partial<Parameters<typeof CardResult>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(CardResult, {
      shots: CARD,
      state: initialViewState(),
      chips: createElement("span", null, "CHIPS"),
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
    expect(text(html)).toContain("CHIPS")
  })

  it("rechts neben der großen Zahl nichts; ein Hinweis unten", () => {
    const html = render({ notice: createElement("p", { role: "alert" }, "HINWEIS") })
    // die Zahl steht allein in ihrer Zeile, die Chips stehen eine Zeile tiefer
    expect(html).toMatch(
      /<div class="grid gap-1"><p data-result[^>]*>[\s\S]*?<\/p><div data-result-line/
    )
    expect(html).not.toContain("data-result-actions")
    expect(html.indexOf("HINWEIS")).toBeGreaterThan(html.indexOf("bester Teiler"))
  })

  it("die Chips rechts in der Zeile der Schusszahl, schmal darunter, nach der Breite des Bereichs", () => {
    for (const scoring of ["decimal", "rings"] as const) {
      const html = render({ state: initialViewState({ scoring }) })
      // links die Schusszahl, rechts beide Chips beisammen; ob daneben oder darunter, sagt die Container-Abfrage
      expect(html, scoring).toMatch(
        new RegExp(
          `${LINE}<p class="[^"]*">40 Schuss</p></div>${CHIPS}<span>CHIPS</span></div></div></div>`
        )
      )
      // nie nach dem Inhalt umbrechen: Sonst spränge ein Chip mit der Länge seines Worts die Zeile
      expect(html).not.toMatch(/data-result-line="true"[^>]*class="[^"]*flex-wrap/)
      expect(html).not.toMatch(/data-result-chips="true"[^>]*class="[^"]*flex-wrap/)
    }
    // ohne Wert steht links der Grund, die Chips bleiben in ihrer Zeile
    const empty = render({ shots: [] })
    expect(empty).toMatch(new RegExp(`${LINE}<p[^>]*>[^<]+</p></div>${CHIPS}`))
    // ohne Chips keine eigene Zeile
    expect(render({ chips: undefined })).not.toContain("data-result-line")
    expect(render({ chips: undefined })).not.toContain("data-result-chips")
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
    // ohne Chips: der Grund folgt dem Strich
    const plain = (shots: typeof match) => text(render({ shots, chips: undefined }))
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
    const html = text(render({ shots: rings, sums, chips: undefined }))
    expect(html).toContain("97,5 Ringe")
    expect(html).not.toContain("ohne Zehntel")
  })

  it("in Zehnteln: Schüsse nur mit Ring heißen „ohne Zehntel“, fehlen sie einem Teil, bleibt der Rat", () => {
    const match = CARD.filter((s) => s.kind === "match").slice(0, 10)
    const plain = (shots: typeof match) => text(render({ shots, chips: undefined }))
    expect(plain(match.map((s) => ({ ...s, decimalTenths: null })))).toContain("– ohne Zehntel")
    const half = match.map((s, i) => (i < 5 ? { ...s, decimalTenths: null } : s))
    expect(plain(half)).toContain("– nicht jeder Schuss mit Zehntel · auf ganze Ringe schalten")
  })
})
