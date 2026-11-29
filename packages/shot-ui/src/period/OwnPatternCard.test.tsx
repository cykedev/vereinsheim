import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { DEFAULT_PROGRESS } from "../nav/routes"
import type { OwnPattern } from "./ownPattern"
import { OwnPatternCard, type OwnPatternCardProps } from "./OwnPatternCard"

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()

const READY: OwnPattern = {
  sentences: [
    {
      lead: "Die Ringe hängen an der Streuung.",
      more: "Auf 40 Schuss fehlen dir im Schnitt 51 Ringe, etwa 48 durch die Streuung, 3 durch die Lage.",
    },
    { lead: "Deine Lage ist versetzt: links hoch, im Mittel 2,7 mm.", more: null },
    { lead: "Die Gruppe ist länglich, eher waagrecht.", more: null },
  ],
  headline: "Die Ringe hängen an der Streuung.",
  reason: null,
  basis: "Über 23 Scheiben mit 880 Schuss.",
}

const FEW: OwnPattern = {
  sentences: [],
  headline: "Noch zu wenige Scheiben.",
  reason: "Für dein Muster braucht es zehn Scheiben mit Lage je Schuss, im Zeitraum sind es 4.",
  basis: null,
}

const LINKS: OwnPatternCardProps["links"] = [
  { label: "Präzision", route: { page: "progress", query: DEFAULT_PROGRESS, section: "analysis" } },
  { label: "Lage", route: { page: "progress", query: DEFAULT_PROGRESS, section: "numbers" } },
]

const render = (props: Partial<OwnPatternCardProps> & { pattern: OwnPattern }) =>
  renderToStaticMarkup(h(OwnPatternCard, { onHelp: () => {}, links: LINKS, ...props }))

describe("Karte „Dein Muster“", () => {
  it("mit Muster: Titel, die Sätze in ihrer Folge, die Grundlage und die Wege zu den Belegen", () => {
    const html = render({ pattern: READY })
    expect(html).toMatch(/^<section data-own-pattern="ready" aria-label="Dein Muster"/)
    expect(html).toMatch(/<h2[^>]*>Dein Muster<\/h2>/)
    const sentences = [...html.matchAll(/<li data-own-pattern-sentence="true">(.*?)<\/li>/g)].map(
      (m) => text(m[1])
    )
    expect(sentences).toEqual([
      "Die Ringe hängen an der Streuung. Auf 40 Schuss fehlen dir im Schnitt 51 Ringe, etwa 48 durch die Streuung, 3 durch die Lage.",
      "Deine Lage ist versetzt: links hoch, im Mittel 2,7 mm.",
      "Die Gruppe ist länglich, eher waagrecht.",
    ])
    // die Antwort jedes Satzes steht fett
    expect([...html.matchAll(/<b class="[^"]*">(.*?)<\/b>/g)].map((m) => m[1])).toEqual(
      READY.sentences.map((s) => s.lead)
    )
    expect(html).toMatch(
      /<p data-own-pattern-basis="true"[^>]*>Über 23 Scheiben mit 880 Schuss\.<\/p>/
    )
    expect(html).not.toContain("data-own-pattern-reason")
    expect(
      [...html.matchAll(/<a href="([^"]+)"[^>]*data-own-pattern-link="([^"]+)"/g)].map((m) => [
        m[2],
        m[1],
      ])
    ).toEqual([
      ["Präzision", "/progress#analysis"],
      ["Lage", "/progress#numbers"],
    ])
  })

  it("unter der Mindestzahl: dieselbe Karte mit einem Satz, ohne Sätze und Grundlage", () => {
    const html = render({ pattern: FEW })
    expect(html).toMatch(/^<section data-own-pattern="few" aria-label="Dein Muster"/)
    expect(html).toMatch(/<h2[^>]*>Dein Muster<\/h2>/)
    expect(html).toMatch(
      /<p data-own-pattern-reason="true"[^>]*>Für dein Muster braucht es zehn Scheiben mit Lage je Schuss, im Zeitraum sind es 4\.<\/p>/
    )
    expect(html).not.toContain("data-own-pattern-sentence")
    expect(html).not.toContain("data-own-pattern-basis")
    // die Wege bleiben: Der Aufbau der Karte ist in beiden Zuständen gleich
    expect(html.match(/data-own-pattern-link/g)).toHaveLength(2)
  })

  it.each([
    ["mit Muster", READY],
    ["unter der Mindestzahl", FEW],
  ])("%s: ein „?“ zur Erklärung, kein Fachbegriff, kein Hinweis zum Visier", (_name, pattern) => {
    const html = render({ pattern })
    expect(html.match(/<button/g)).toHaveLength(1)
    expect(html).toMatch(
      /<button type="button" aria-label="Erklärung: Dein Muster" data-help="dein-muster"/
    )
    expect(html).not.toMatch(/σ|Visier|Klick/)
  })

  it("ohne `onHelp` kein „?“; Zusatz und Rang der Überschrift nach der Seite", () => {
    const plain = renderToStaticMarkup(h(OwnPatternCard, { pattern: READY }))
    expect(plain).not.toContain("<button")
    expect(plain).not.toContain("<a ")
    const inTab = render({ pattern: READY, level: 3, caption: "Luftgewehr · letzte 90 Tage" })
    expect(inTab).toMatch(/<h3[^>]*>Dein Muster<\/h3>/)
    expect(text(inTab)).toContain("Dein Muster Luftgewehr · letzte 90 Tage")
  })
})
