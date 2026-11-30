import type { CardSums } from "@vereinsheim/shot-core/metrics"
import type { CardDetail } from "@vereinsheim/shot-core/projection"
import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { CENTER_ONLY_NOTE } from "../detail"
import { SummaryResult } from "./CardSummary"

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()

const SERIES: CardSums = {
  series: [921, 905, 934, 912].map((decimalTenths, i) => ({
    series: i + 1,
    shots: 10,
    rings: Math.floor(decimalTenths / 10) - 4,
    decimalTenths,
  })),
  total: null,
  center: null,
}
const SERIES_RINGS: CardSums = {
  series: SERIES.series.map((s) => ({ ...s, decimalTenths: null })),
  total: null,
  center: null,
}
const TOTAL: CardSums = {
  series: [],
  total: { shots: 40, rings: 362, decimalTenths: null },
  center: { xUm: 1400, yUm: -900, shots: 40 },
}
const detail = (part: Partial<CardDetail>): CardDetail => ({
  rings: null,
  tenths: null,
  positions: 0,
  times: 0,
  center: null,
  ...part,
})

const render = (
  sums: CardSums | undefined,
  d: CardDetail,
  level: "series" | "total" | "none",
  scoring: "decimal" | "rings" = "decimal",
  provenance: "entered" | "printout" | "measured" = "entered"
) =>
  renderToStaticMarkup(
    h(SummaryResult, { card: { sums, provenance }, detail: d, level, scoring, onHelp: () => {} })
  )

describe("Ergebnis einer Scheibe ohne Einzelschüsse, gebaut wie CardResult", () => {
  it("Serien-Summen: die große Zahl aus den Serien, Ø je Schuss, Grund, Kennzahlen „–“ mit Grund", () => {
    const result = render(SERIES, detail({ rings: "series", tenths: "series" }), "series")
    expect(result).toMatch(/^<div data-card-summary="series"/)
    expect(text(result)).toContain("367,2 Ringe")
    expect(text(result)).toContain("40 Schuss · Ø 9,18 je Schuss")
    expect(result).toMatch(/data-summary-reason="true"[^>]*>nur Serien-Summen</)
    expect(result).toContain('data-help="grundlage"')
    // dieselben Kennzahlen wie mit Schüssen, hier ohne Wert mit Grund
    expect(result).toContain('aria-label="Kennzahlen der Scheibe"')
    expect(result.match(/<span title="nur Summen">–/g)).toHaveLength(3)
    expect(result).not.toContain("data-center-note")
  })

  it("Serien nur in Ringen, gezeigt in Zehnteln: „–“ und der Grund nennt beides", () => {
    const result = render(SERIES_RINGS, detail({ rings: "series", tenths: null }), "series")
    expect(result).toMatch(/<p data-result[^>]*>–<\/p>/)
    expect(text(result)).toContain("nur Serien-Summen · ohne Zehntel")
  })

  it("Gesamtergebnis mit Trefferlage: Grund und der Hinweis zum Zeichen der Mitte", () => {
    const d = detail({
      rings: "total",
      tenths: null,
      center: { xUm: 1400, yUm: -900, n: 40, from: "summary" },
    })
    const result = render(TOTAL, d, "total", "rings")
    expect(text(result)).toContain("362 Ringe")
    expect(result).toMatch(/data-summary-reason="true"[^>]*>nur Gesamtergebnis · ohne Zehntel</)
    // das Zeichen davor ist Schmuck: ohne Titel, die Zeile liest nur den Satz
    const note = /<p data-center-note[^>]*>([\s\S]*?)<\/p>/.exec(result)?.[1] ?? ""
    expect(note).not.toContain("<title>")
    expect(text(note)).toBe(CENTER_ONLY_NOTE)
  })

  it("ohne Werte: „–“ mit dem Grund nach der Herkunft, ohne Schusszahl und Kennzahlen", () => {
    for (const [provenance, reason] of [
      ["printout", "wartet auf die Anlage"],
      ["entered", "ohne Werte"],
      ["measured", "noch kein Schuss"],
    ] as const) {
      const result = render(undefined, detail({}), "none", "decimal", provenance)
      expect(result).toMatch(/<p data-result[^>]*>–<\/p>/)
      expect(result).toMatch(new RegExp(`data-summary-reason="true"[^>]*>${reason}<`))
      expect(text(result)).not.toContain("Schuss ·")
      expect(result).not.toContain("Kennzahlen der Scheibe")
    }
  })

  it("vom Ausdruck ohne offenen Auftrag: „ohne Werte“ statt „wartet auf die Anlage“", () => {
    const result = renderToStaticMarkup(
      h(SummaryResult, {
        card: { sums: undefined, provenance: "printout", waiting: false },
        detail: detail({}),
        level: "none",
        scoring: "decimal",
      })
    )
    expect(result).toMatch(/data-summary-reason="true"[^>]*>ohne Werte</)
  })

  it("die Chips wie bei CardResult: ab 25rem oben rechts an der Zahl, schmaler unter der ersten Zeile", () => {
    const withChips = (
      sums: CardSums | undefined,
      d: CardDetail,
      level: "series" | "total" | "none"
    ) =>
      renderToStaticMarkup(
        h(SummaryResult, {
          card: { sums, provenance: "entered" },
          detail: d,
          level,
          scoring: "decimal",
          chips: h("span", null, "CHIPS"),
          onHelp: () => {},
        })
      )
    const cells = (html: string) =>
      /<div data-result-head="true" class="@container"><div class="[^"]*"><div class="row-start-1 min-w-0">(<p data-result[\s\S]*?<\/p>)<\/div><div class="row-start-2 min-w-0 @min-\[25rem\]:col-span-2">([\s\S]*?)<\/div><div data-result-chips="true" class="([^"]*)"><span>CHIPS<\/span><\/div><\/div><\/div>/.exec(
        html
      )
    // mit Summen: die Schusszahl als erste Zeile über die ganze Breite, der Grund darunter außerhalb des Rasters
    const series = withChips(SERIES, detail({ rings: "series", tenths: "series" }), "series")
    const head = cells(series)
    expect(head).not.toBeNull()
    expect(head?.[2]).toBe(
      '<p class="text-[13px] text-muted-foreground">40 Schuss · Ø 9,18 je Schuss</p>'
    )
    expect(head?.[3]).toContain("@min-[25rem]:self-start")
    expect(series.match(/data-result-chips/g)).toHaveLength(1)
    expect(series.indexOf("data-summary-reason")).toBeGreaterThan(
      series.indexOf("data-result-chips")
    )
    expect(series).not.toContain("data-result-actions")
    // ohne Werte: neben dem Strich die Chips, darunter der Grund als erste Zeile
    const none = withChips(undefined, detail({}), "none")
    const empty = cells(none)
    expect(empty?.[1]).toMatch(/>–<\/p>$/)
    expect(empty?.[2]).toMatch(/^<p data-summary-reason="true"[^>]*>ohne Werte/)
    expect(none.match(/data-summary-reason/g)).toHaveLength(1)
    // ohne Chips kein Raster
    expect(render(SERIES, detail({ rings: "series", tenths: "series" }), "series")).not.toContain(
      "data-result-head"
    )
  })
})
