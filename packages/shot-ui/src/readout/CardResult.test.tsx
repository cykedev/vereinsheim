import { computeMetric, inScoring, metricByKey } from "@vereinsheim/shot-core/metrics"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { fortyCard } from "../analysis/testCard"
import { formatValue } from "../format"
import { initialViewState } from "../view-state"
import { CardResult, RESULT_FACTS } from "./CardResult"

const CARD = fortyCard()
/** die Klassen eines Elements mit diesem Daten-Attribut */
const classOf = (html: string, attribute: string) =>
  new RegExp(`${attribute}="true" class="([^"]*)"`).exec(html)?.[1] ?? ""
/** die Felder im Raster des Kopfs: Zahl, erste Zeile, Chips, je mit ihren Klassen und ihrem Inhalt */
const headOf = (html: string) =>
  /<div data-result-head="true" class="@container"><div class="([^"]*)"><div class="([^"]*)">([\s\S]*?)<\/div><div class="([^"]*)">([\s\S]*?)<\/div><div data-result-chips="true" class="([^"]*)">([\s\S]*?)<\/div><\/div><\/div>/.exec(
    html
  )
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

  it("ein Hinweis unten, nach den Kennzahlen", () => {
    const html = render({ notice: createElement("p", { role: "alert" }, "HINWEIS") })
    expect(html).not.toContain("data-result-actions")
    expect(html.indexOf("HINWEIS")).toBeGreaterThan(html.indexOf("bester Teiler"))
  })

  it("die Chips ab 25rem oben rechts in der Zeile der Zahl, schmaler zusammen unter der Schusszahl", () => {
    for (const scoring of ["decimal", "rings"] as const) {
      const head = headOf(render({ state: initialViewState({ scoring }) }))
      expect(head, scoring).not.toBeNull()
      const [, grid, numberCell, number, lineCell, line, chipsCell, chips] = head ?? []
      // ein Raster: eine Spalte, ab 25rem zwei; die Zahl links oben, darunter die Schusszahl über die ganze Breite
      expect(grid).toBe("grid gap-x-3 gap-y-1 @min-[25rem]:grid-cols-[minmax(0,1fr)_auto]")
      expect(numberCell).toBe("row-start-1 min-w-0")
      expect(number).toMatch(/^<p data-result/)
      expect(lineCell).toBe("row-start-2 min-w-0 @min-[25rem]:col-span-2")
      expect(line).toMatch(/^<p class="[^"]*">40 Schuss<\/p>$/)
      // die Chips schmal in eigener Zeile unter der Schusszahl, links; breit in der Zeile der Zahl, rechts, oben
      for (const token of [
        "row-start-3",
        "justify-self-start",
        "@min-[25rem]:row-start-1",
        "@min-[25rem]:col-start-2",
        "@min-[25rem]:self-start",
        "@min-[25rem]:justify-self-end",
      ])
        expect(chipsCell.split(" "), token).toContain(token)
      expect(chips).toBe("<span>CHIPS</span>")
      // nie nach dem Inhalt umbrechen: Sonst spränge ein Chip mit der Länge seines Worts die Zeile
      expect(chipsCell).not.toContain("flex-wrap")
    }
    // ohne Wert: links oben der Strich, darunter der Grund, die Chips an derselben Stelle
    const empty = headOf(render({ shots: [] }))
    expect(empty?.[3]).toMatch(/^<p data-result[^>]*>–<\/p>$/)
    expect(empty?.[5]).toMatch(/^<p[^>]*>– [^<]+<\/p>$|^<p[^>]*>[^<]+<\/p>$/)
    expect(classOf(render({ shots: [] }), "data-result-chips")).toContain("@min-[25rem]:self-start")
    // ohne Chips kein Raster
    expect(render({ chips: undefined })).not.toContain("data-result-head")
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
