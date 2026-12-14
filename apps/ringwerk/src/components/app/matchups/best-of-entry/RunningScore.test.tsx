import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { RunningScore } from "./RunningScore"

const props = {
  homeId: "h",
  awayId: "a",
  homeName: "Lena Muster",
  awayName: "Tom Beispiel",
  homeWins: 1,
  awayWins: 2,
}

describe("RunningScore", () => {
  it("solange nichts entschieden ist, kein Pokal", () => {
    const html = renderToStaticMarkup(createElement(RunningScore, { ...props, winnerId: null }))
    expect(html).not.toContain("lucide-trophy")
    expect(html).not.toContain("text-success")
  })

  it("entschieden: Pokal nur vor dem Sieger, fett und grün", () => {
    const html = renderToStaticMarkup(createElement(RunningScore, { ...props, winnerId: "a" }))
    expect(html.match(/lucide-trophy/g)).toHaveLength(1)
    expect(html).toMatch(/font-semibold text-success"><svg[^>]*aria-label="Sieg"[^]*?Tom Beispiel/)
    expect(html).toMatch(/font-medium"><span class="truncate">Lena Muster/)
  })
})
