import { describe, expect, it } from "vitest"

import { practiceOf } from "./practice"

const cards = (...warmups: boolean[]) => warmups.map((warmup, i) => ({ id: `c${i + 1}`, warmup }))
const valid = new Set(["a", "b"])
const list = (map: Map<string, string | null>) => [...map.values()]

describe("practiceOf", () => {
  it("ohne Wahl und ohne Vorgabe ist nichts geübt", () => {
    expect(list(practiceOf(cards(false, false), new Map(), null, valid))).toEqual([null, null])
  })

  it("die Vorgabe des Abends gilt für alle Scheiben außer dem Einschießen", () => {
    expect(list(practiceOf(cards(true, false, false), new Map(), "a", valid))).toEqual([
      null,
      "a",
      "a",
    ])
  })

  it("eine Wahl gilt für die Scheibe und die folgenden, bis die nächste Wahl kommt", () => {
    const rows = new Map([
      ["c2", "b"],
      ["c4", null],
    ])
    expect(list(practiceOf(cards(false, false, false, false, false), rows, "a", valid))).toEqual([
      "a",
      "b",
      "b",
      null,
      null,
    ])
  })

  it("Einschießen ohne Wahl reicht nichts weiter; mit Wahl gilt die Wahl nur für diese Scheibe", () => {
    const rows = new Map([
      ["c1", "b"],
      ["c3", "b"],
    ])
    // c3 ist Einschießen mit Wahl: Die Scheibe danach erbt von c2, nicht von c3
    expect(list(practiceOf(cards(false, false, true, false), rows, null, valid))).toEqual([
      "b",
      "b",
      "b",
      "b",
    ])
    const only = new Map([["c2", "a"]])
    expect(list(practiceOf(cards(false, true, false), only, null, valid))).toEqual([
      null,
      "a",
      null,
    ])
  })

  it("ein Ziel, das nicht gilt, ist nichts geübt und reicht so weiter", () => {
    const rows = new Map([["c2", "weg"]])
    expect(list(practiceOf(cards(false, false, false), rows, "a", valid))).toEqual([
      "a",
      null,
      null,
    ])
    expect(list(practiceOf(cards(false, false), new Map(), "weg", valid))).toEqual([null, null])
  })
})
