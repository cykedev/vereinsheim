import { describe, expect, it } from "vitest"

import { compareCorpora, labelOf, summarizeCorpus, type Corpus, type CorpusEntry } from "./report"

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
