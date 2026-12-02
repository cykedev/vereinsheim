import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { StartPage } from "./StartPage"

describe("Rahmen von Start (Breite wie die übrigen Seiten)", () => {
  const html = renderToStaticMarkup(
    h(StartPage, {
      open: h("p", null, "OFFEN"),
      evenings: h("p", null, "ABEND"),
      goals: h("p", null, "ZIELE"),
      pattern: h("p", null, "MUSTER"),
      form: h("p", null, "FORM"),
    })
  )

  it("das Raster der Seite eines Zeitraums: links der Abend, rechts Offen und Form", () => {
    expect(html).toMatch(
      /data-start-layout="true" class="[^"]*md:grid-cols-\[minmax\(0,1\.1fr\)_minmax\(0,0\.9fr\)\]/
    )
    expect(html).toMatch(/md:grid-rows-\[auto_1fr\]/)
    expect(html).toMatch(/class="[^"]*md:col-start-2 md:row-start-1[^"]*"><p>OFFEN/)
    expect(html).toMatch(/class="[^"]*md:col-start-1 md:row-span-2 md:row-start-1[^"]*"><p>ABEND/)
    expect(html).toMatch(/class="[^"]*md:col-start-2 md:row-start-2[^"]*"><p>FORM/)
  })

  it("auf dem Telefon Offen, Abend, Ziele, Muster, Form untereinander (Reihenfolge im DOM)", () => {
    expect(html.indexOf("OFFEN")).toBeLessThan(html.indexOf("ABEND"))
    expect(html.indexOf("ABEND")).toBeLessThan(html.indexOf("ZIELE"))
    expect(html.indexOf("ZIELE")).toBeLessThan(html.indexOf("MUSTER"))
    expect(html.indexOf("MUSTER")).toBeLessThan(html.indexOf("FORM"))
  })

  it("Ziele und Muster stehen nach den Abenden in ihrer Spalte", () => {
    expect(html).toMatch(
      /class="[^"]*md:col-start-1 md:row-span-2 md:row-start-1[^"]*"><p>ABEND<\/p><p>ZIELE<\/p><p>MUSTER<\/p><\/div>/
    )
  })

  it("ohne Offen und ohne Form nur der Abend", () => {
    const bare = renderToStaticMarkup(h(StartPage, { evenings: h("p", null, "ABEND") }))
    expect(bare).not.toContain("OFFEN")
    expect(bare).toContain("ABEND")
    expect(bare).toMatch(/<p>ABEND<\/p><\/div><\/div>$/)
  })
})
