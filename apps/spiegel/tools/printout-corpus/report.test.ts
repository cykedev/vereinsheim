import { describe, expect, it } from "vitest"

import {
  compareCorpora,
  labelOf,
  summarizeCorpus,
  truthOf,
  type Corpus,
  type CorpusEntry,
} from "./report"

// Erfundene Einträge: Schlüssel sind Prüfsummen ohne Bezug zu echten Dateien.
const entry = (over: Partial<CorpusEntry>): CorpusEntry => ({
  pages: 1,
  layout: "qt",
  kind: "ok",
  problem: null,
  shots: 40,
  dropped: [],
  checks: {},
  ...over,
})

const A = "a".repeat(64)
const B = "b".repeat(64)
const C = "c".repeat(64)
const D = "d".repeat(64)

describe("labelOf", () => {
  it("nennt Art und Grund", () => {
    expect(labelOf(entry({}))).toBe("ok")
    expect(labelOf(entry({ kind: "rejected", problem: "sums" }))).toBe("rejected:sums")
    expect(labelOf(entry({ kind: "failed", problem: "notPdf" }))).toBe("failed:notPdf")
    expect(labelOf(entry({ dropped: ["marks"] }))).toBe("ok-dropped:marks")
  })
})

describe("summarizeCorpus", () => {
  it("zählt je Layout und Ergebnis, sortiert", () => {
    const corpus: Corpus = {
      [A]: entry({}),
      [B]: entry({}),
      [C]: entry({ layout: "ghostscript", kind: "rejected", problem: "mode" }),
    }
    expect(summarizeCorpus(corpus)).toEqual([
      "ghostscript rejected:mode: 1",
      "qt ok: 2",
      "gesamt: 3",
    ])
  })
})

describe("compareCorpora", () => {
  it("zählt Übergänge und nennt geänderte Dateien nur mit acht Zeichen", () => {
    const before: Corpus = {
      [A]: entry({ kind: "rejected", problem: "sums" }),
      [B]: entry({}),
      [C]: entry({}),
    }
    const after: Corpus = {
      [A]: entry({ shots: 80 }),
      [B]: entry({}),
      [C]: entry({ shots: 39 }),
      [D]: entry({}),
    }
    const result = compareCorpora(before, after)
    expect(result.transitions).toEqual([
      "ok → ok (andere Schusszahl): 1",
      "rejected:sums → ok: 1",
      "unverändert: 1",
      "neu: 1",
    ])
    expect(result.changed).toEqual([
      `${A.slice(0, 8)} rejected:sums → ok`,
      `${C.slice(0, 8)} ok → ok (40 → 39 Schuss)`,
    ])
    expect(result.changed.join("\n")).not.toContain(A.slice(0, 9))
  })

  it("zählt Dateien, die fehlen", () => {
    const result = compareCorpora({ [A]: entry({}) }, {})
    expect(result.transitions).toEqual(["fehlt: 1"])
  })
})

describe("truthOf", () => {
  const shot = (decimalTenths: number, innerTen = false) => ({ decimalTenths, innerTen })
  const printed = [shot(104, true), shot(98), shot(91)]

  it("gleich, wenn eine Scheibe genau diese Werte trägt", () => {
    expect(
      truthOf(printed, [{ probe: [], scored: [shot(104, true), shot(98), shot(91)] }], false)
    ).toBe("same")
  })

  it("vergleicht im Modus Probe mit den Probeschüssen", () => {
    const card = { probe: [shot(104, true), shot(98), shot(91)], scored: [shot(100)] }
    expect(truthOf(printed, [card], true)).toBe("same")
    expect(truthOf(printed, [card], false)).toBe("other")
  })

  it("erkennt einen Zwischenausdruck als Anfang", () => {
    const card = { probe: [], scored: [shot(104, true), shot(98), shot(91), shot(87)] }
    expect(truthOf(printed, [card], false)).toBe("prefix")
  })

  it("unterscheidet Innenzehner", () => {
    const card = { probe: [], scored: [shot(104), shot(98), shot(91)] }
    expect(truthOf(printed, [card], false)).toBe("differs")
  })

  it("andere Schusszahl ist eine andere Scheibe, keine Scheibe ist keine", () => {
    const other = { probe: [], scored: [shot(90)] }
    expect(truthOf(printed, [other, other], false)).toBe("other")
    expect(
      truthOf(printed, [other, { probe: [], scored: [shot(1), shot(2), shot(3)] }], false)
    ).toBe("differs")
    expect(truthOf(printed, [], false)).toBe("none")
    expect(truthOf(printed, [{ probe: [], scored: [] }], false)).toBe("none")
  })
})

describe("Rohdaten in Zählung und Vergleich", () => {
  it("zählt den Abgleich je Ergebnis", () => {
    const corpus: Corpus = { [A]: entry({ truth: "same" }), [B]: entry({ truth: null }) }
    expect(summarizeCorpus(corpus)).toEqual([
      "qt ok: 2",
      "Rohdaten ok –: 1",
      "Rohdaten ok same: 1",
      "gesamt: 2",
    ])
  })

  it("nennt geänderte Abgleiche", () => {
    const result = compareCorpora(
      { [A]: entry({ kind: "rejected", problem: "sums", truth: "same" }) },
      { [A]: entry({ shots: 40, truth: "same" }), [B]: entry({}) }
    )
    expect(result.transitions).toEqual(["rejected:sums → ok: 1", "neu: 1"])
    const changed = compareCorpora(
      { [A]: entry({ truth: "differs" }) },
      { [A]: entry({ truth: "same" }) }
    )
    expect(changed.transitions).toEqual(["Rohdaten: differs → same: 1", "unverändert: 1"])
  })
})
