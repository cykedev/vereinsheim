import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { PeriodChartBar, type PeriodChartBarProps } from "./PeriodChartBar"

const html = (props: Partial<PeriodChartBarProps> = {}) =>
  renderToStaticMarkup(
    h(PeriodChartBar, {
      metric: "result.decimalMean",
      view: "cards",
      onMetric: () => {},
      onView: () => {},
      onHelp: () => {},
      ...props,
    })
  )

describe("Bedienung über dem Verlauf", () => {
  it("passt alles, eine Zeile; sonst Kennzahl oben, darunter Darstellung links und „?“ rechts, an der Karte gemessen", () => {
    const bar = html()
    expect(bar).toMatch(/^<div class="@container min-w-0"><div data-chart-bar/)
    expect(bar).toMatch(
      /data-chart-bar="true" class="[^"]*flex-col items-start @min-\[35rem\]:flex-row @min-\[35rem\]:items-center/
    )
    // kein Umbruch, bei dem die Darstellung allein rechts landet
    expect(bar).not.toContain("flex-wrap")
    expect(bar).not.toContain("justify-between")
    // Kennzahl, dann Darstellung und „?“ in einer Gruppe; die Gruppe so breit wie die Karte, bis alles in eine Zeile passt
    expect(bar).toMatch(
      /aria-label="Kennzahl"[\s\S]*<div class="flex w-full items-center gap-2 @min-\[35rem\]:ml-auto @min-\[35rem\]:w-auto"><div role="radiogroup" aria-label="Darstellung des Verlaufs"[\s\S]*data-help="verlauf-und-form"/
    )
    expect(bar).toMatch(/<button[^>]*data-help="verlauf-und-form"[^>]*class="[^"]*\bml-auto\b/)
  })

  it("mit Hauptbild: höchstens zwei Zeilen, oben Bild und Darstellung, darunter die Kennzahl; am Telefon drei", () => {
    const bar = html({ show: "history", onShow: () => {} })
    expect(bar).toMatch(/^<div class="@container min-w-0"><div data-chart-bar="true" class="grid /)
    // Reihenfolge im Dokument (und für die Tastatur): Bild, Kennzahl, Darstellung, „?“
    expect(bar).toMatch(
      /aria-label="Hauptbild"[\s\S]*aria-label="Kennzahl"[\s\S]*aria-label="Darstellung des Verlaufs"[\s\S]*data-help="verlauf-und-form"/
    )
    // die Darstellung steht ab 26rem rechts in der ersten Zeile, darunter in der dritten
    expect(bar).toMatch(
      /<div class="[^"]*\brow-start-3\b[^"]*@min-\[26rem\]:col-start-2 @min-\[26rem\]:row-start-1"><div role="radiogroup" aria-label="Darstellung des Verlaufs"/
    )
    expect(bar).toMatch(
      /<div class="[^"]*\brow-start-2\b[^"]*"><div role="radiogroup" aria-label="Kennzahl"/
    )
    // jede Wahl steht einmal im Dokument
    expect(bar.match(/aria-label="Darstellung des Verlaufs"/g)).toHaveLength(1)
    // beim Trefferbild nur der Umschalter und sein „?“
    const target = html({ show: "target", onShow: () => {}, onPatternHelp: () => {} })
    expect(target).not.toContain("Kennzahl")
    expect(target).toContain('data-help="langzeit-trefferbild"')
  })

  it("die Kennzahl bricht nicht um, sie scrollt in sich", () => {
    expect(html()).toMatch(/aria-label="Kennzahl" class="[^"]*\boverflow-x-auto\b/)
  })

  it("mit Vergleich ohne Darstellung: Kennzahl und „?“ in einer Zeile", () => {
    const bar = html({ view: null })
    expect(bar).not.toContain("Darstellung des Verlaufs")
    expect(bar).toMatch(/data-chart-bar="true" class="flex min-w-0 gap-2 items-center"/)
    expect(bar).toContain('data-help="verlauf-und-form"')
  })
})
