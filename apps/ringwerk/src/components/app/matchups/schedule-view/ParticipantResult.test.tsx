import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ParticipantResult, StatusBadge } from "./ParticipantResult"

const participant = {
  id: "p1",
  firstName: "Erika",
  lastName: "Ahorn",
  withdrawn: false,
  scoringType: null,
  teilerFaktor: null,
}
const result = {
  participantId: "p1",
  rings: 88,
  teiler: 98.2,
  correctedTeiler: 98.2,
  ringteiler: 110.2,
  duelNumber: null,
  isTiebreak: false,
}

describe("ParticipantResult", () => {
  it("der Sieger mit Pokal und fett, ohne Text in der Zeile; sonst ohne", () => {
    const won = renderToStaticMarkup(
      h(ParticipantResult, { participant, result, scoringType: "WHOLE", winner: true })
    )
    expect(won).toMatch(
      /font-semibold"><svg[^>]*lucide-trophy[^>]*aria-label="Sieg"[^]*?Ahorn, Erika/
    )
    const plain = renderToStaticMarkup(
      h(ParticipantResult, { participant, result, scoringType: "WHOLE" })
    )
    expect(plain).not.toContain("lucide-trophy")
    expect(won.replace(/<[^>]+>/g, "")).toBe(plain.replace(/<[^>]+>/g, ""))
  })

  it("Ergebniszeile bricht nur zwischen den Werten um, der Punkt bleibt am Ende der Zeile", () => {
    const html = renderToStaticMarkup(
      h(ParticipantResult, { participant, result, scoringType: "WHOLE" })
    )
    const text = html.replace(/<[^>]+>/g, "")
    expect(text).toContain("88 R · 98,2 T · RT 110,2")
    expect(html.match(/class="whitespace-nowrap"/g)).toHaveLength(3)
    expect(html).toContain('<span class="whitespace-nowrap">88 R ·</span>')
    expect(html).toContain('<span class="whitespace-nowrap">98,2 T ·</span>')
    expect(html).toContain('<span class="whitespace-nowrap">RT 110,2</span>')
  })

  it("Zehntel in der Ergebniszeile", () => {
    const html = renderToStaticMarkup(
      h(ParticipantResult, {
        participant,
        result: { ...result, rings: 102.6, teiler: 183.2, ringteiler: 189.6 },
        scoringType: "DECIMAL",
      })
    )
    expect(html.replace(/<[^>]+>/g, "")).toContain("102,6 R · 183,2 T · RT 189,6")
  })
})

describe("StatusBadge — Paarung ohne Ergebnis", () => {
  it("die Uhr nennt den Grund als Tooltip und für Screenreader", () => {
    const html = renderToStaticMarkup(h(StatusBadge, { status: "PENDING" }))
    expect(html).toContain('title="noch kein Ergebnis"')
    expect(html).toContain('<span class="sr-only">noch kein Ergebnis</span>')
  })
})
