import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { RecordedDuelsList } from "./RecordedDuelsList"

const side = (participantId: string, rings: number, teiler: number, ringteiler: number) => ({
  participantId,
  rings,
  teiler,
  correctedTeiler: teiler,
  ringteiler,
  duelNumber: 1,
  isTiebreak: false,
})

// Auflage in Zehnteln: 109 − Ringe + Teiler; die Seite mit weniger Ringen gewinnt hier über den Ringteiler
const series = [side("a", 96.8, 117.6, 129.8), side("b", 92.1, 112.2, 129.1)]

const render = (scoringType: "WHOLE" | "DECIMAL") =>
  renderToStaticMarkup(
    h(RecordedDuelsList, {
      homeId: "a",
      awayId: "b",
      series,
      duelNumbers: [1],
      stechschussNumbers: [],
      scoringMode: "RINGTEILER",
      scoringType,
      groupTiebreaker1: null,
      groupTiebreaker2: null,
    })
  )

const text = (html: string) => html.replace(/<[^>]+>/g, "")

describe("RecordedDuelsList", () => {
  it("zeigt je Seite Ringe in Zehnteln, Teiler und den Ringteiler, der das Duell entscheidet", () => {
    const html = render("DECIMAL")
    expect(text(html)).toContain("96,8 R · 117,6 T · RT 129,8")
    expect(text(html)).toContain("92,1 R · 112,2 T · RT 129,1")
    expect(html).toContain("◂")
  })

  it("bricht nur zwischen den Werten um, der Punkt bleibt am Ende der Zeile", () => {
    const html = render("DECIMAL")
    expect(html.match(/class="whitespace-nowrap"/g)).toHaveLength(6)
    expect(html).toContain('<span class="whitespace-nowrap">92,1 R ·</span>')
    expect(html).toContain('<span class="whitespace-nowrap">112,2 T ·</span>')
    expect(html).toContain('<span class="whitespace-nowrap">RT 129,1</span>')
    expect(html).not.toContain("overflow-hidden")
  })

  it("ganze Ringe bleiben ganz", () => {
    expect(text(render("WHOLE"))).toContain("97 R · 117,6 T · RT 129,8")
  })
})
