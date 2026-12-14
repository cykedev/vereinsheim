import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { PlayoffMatchItem } from "@/lib/playoffs/types"

import { BracketSlot } from "./BracketSlot"

const match = (winsA: number, winsB: number): PlayoffMatchItem => ({
  id: "m1",
  round: "SEMI_FINAL",
  participantA: { id: "a", firstName: "Lena", lastName: "Muster" },
  participantB: { id: "b", firstName: "Tom", lastName: "Beispiel" },
  winsA,
  winsB,
  status: "COMPLETED",
  duels: [],
  canCorrect: false,
})

describe("BracketSlot", () => {
  it("der Sieger in voller Schrift, fett, mit Pokal; Silber färbt nur Pokal und Zähler", () => {
    const html = renderToStaticMarkup(createElement(BracketSlot, { match: match(2, 1) }))
    expect(html.match(/lucide-trophy/g)).toHaveLength(1)
    expect(html).toMatch(
      /font-semibold text-foreground"><svg[^>]*lucide-trophy[^"]*text-rank-2"[^>]*aria-label="Sieg"[^]*?Lena Muster/
    )
    expect(html).toMatch(/font-medium text-muted-foreground"><span class="truncate">Tom Beispiel/)
    // der Text der Zeilen bleibt gleich (der Abgleich des Baums liest ihn Zeichen für Zeichen)
    expect(html.replace(/<[^>]+>/g, "")).toBe("Lena Muster2Tom Beispiel1")
  })

  it("ohne Sieger kein Pokal", () => {
    const html = renderToStaticMarkup(createElement(BracketSlot, { match: match(1, 1) }))
    expect(html).not.toContain("lucide-trophy")
  })
})
