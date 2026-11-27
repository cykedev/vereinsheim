import { describe, expect, it } from "vitest"

import { interpretList, interpretSum, sumNotation, type SumNotation } from "./notation"
import type { PrintedNumber, PrintedSum } from "./types"

const whole = (value: number): PrintedNumber => ({ tenths: value * 10, decimals: 0 })
const dec = (tenths: number): PrintedNumber => ({ tenths, decimals: 1 })
const sum = (first: PrintedNumber | null, second: PrintedNumber | null): PrintedSum => ({
  first,
  second,
})

const ALL: SumNotation[] = ["ringsFirst", "tenthsFirst", "unknown", "mixed"]

describe("sumNotation", () => {
  const of = (sums: (PrintedSum | null)[], seriesList: PrintedNumber[] | null = null) =>
    sumNotation({
      result: sums[0] ?? null,
      series: sums.slice(1).map((s) => ({ sum: s })),
      seriesList,
    })

  it("Ringe zuerst: „88 (92.7)“", () => {
    expect(of([sum(whole(88), dec(927))])).toBe("ringsFirst")
  })

  it("Zehntel zuerst: „294.0 (279)“ oder Kommazahlen in „Serien:“", () => {
    expect(of([sum(dec(2940), whole(279))])).toBe("tenthsFirst")
    expect(of([null], [dec(1000), dec(964)])).toBe("tenthsFirst")
  })

  it("Belege aus den Köpfen der Serien zählen", () => {
    expect(of([sum(whole(0), whole(469)), sum(dec(999), whole(97))])).toBe("tenthsFirst")
  })

  it("ohne eindeutigen Beleg unbekannt", () => {
    expect(of([sum(whole(0), whole(469)), sum(whole(343), null), sum(null, dec(3619))])).toBe(
      "unknown"
    )
    expect(of([null], [whole(91), whole(89)])).toBe("unknown")
  })

  it("Belege für beide: gemischt", () => {
    expect(of([sum(whole(88), dec(927)), sum(dec(999), whole(97))])).toBe("mixed")
    // die Zeile „Serien:“ entscheidet nur, wenn die Summen nichts sagen
    expect(of([sum(whole(88), dec(927))], [dec(1000)])).toBe("ringsFirst")
  })
})

describe("interpretSum", () => {
  const rings = (r: number | null, t: number | null) => ({ rings: r, tenths: t })

  it("ganz (ganz): nur mit Zehntel zuerst", () => {
    const s = sum(whole(0), whole(469))
    expect(interpretSum(s, "tenthsFirst")).toEqual(rings(469, 0))
    expect(interpretSum(sum(whole(294), whole(279)), "tenthsFirst")).toEqual(rings(279, 2940))
    for (const n of ["ringsFirst", "unknown", "mixed"] as const)
      expect(interpretSum(s, n)).toBe("invalid")
  })

  it("ganz (Komma): Ringe, Zehntel; nie bei Zehntel zuerst", () => {
    const s = sum(whole(88), dec(927))
    expect(interpretSum(s, "ringsFirst")).toEqual(rings(88, 927))
    expect(interpretSum(s, "unknown")).toEqual(rings(88, 927))
    expect(interpretSum(s, "tenthsFirst")).toBe("invalid")
  })

  it("Komma (ganz): Zehntel, Ringe; nur bei Zehntel zuerst", () => {
    const s = sum(dec(2940), whole(279))
    expect(interpretSum(s, "tenthsFirst")).toEqual(rings(279, 2940))
    expect(interpretSum(s, "ringsFirst")).toBe("invalid")
    expect(interpretSum(s, "unknown")).toBe("invalid")
  })

  it("Komma (Komma) nie", () => {
    for (const n of ALL) expect(interpretSum(sum(dec(927), dec(927)), n)).toBe("invalid")
  })

  it("eine Zahl allein: ganz sind Ringe, Komma sind Zehntel", () => {
    for (const n of ALL) {
      expect(interpretSum(sum(whole(343), null), n)).toEqual(rings(343, null))
      expect(interpretSum(sum(dec(3619), null), n)).toEqual(rings(null, 3619))
    }
  })

  it("eine Zahl in Klammern: hängt an der Schreibweise", () => {
    expect(interpretSum(sum(null, whole(97)), "tenthsFirst")).toEqual(rings(97, null))
    expect(interpretSum(sum(null, whole(97)), "ringsFirst")).toBe("invalid")
    expect(interpretSum(sum(null, dec(3619)), "ringsFirst")).toEqual(rings(null, 3619))
    expect(interpretSum(sum(null, dec(3619)), "unknown")).toEqual(rings(null, 3619))
    expect(interpretSum(sum(null, dec(3619)), "tenthsFirst")).toBe("invalid")
  })

  it("nicht gedruckt", () => {
    expect(interpretSum(null, "ringsFirst")).toBeNull()
    expect(interpretSum(sum(null, null), "ringsFirst")).toBeNull()
  })
})

describe("interpretList", () => {
  it("ganze Zahlen sind Ringe, außer bei Zehntel zuerst", () => {
    expect(interpretList([whole(91), whole(89)], "ringsFirst")).toEqual({ rings: [91, 89] })
    expect(interpretList([whole(91), whole(89)], "unknown")).toEqual({ rings: [91, 89] })
    expect(interpretList([whole(91), whole(89)], "tenthsFirst")).toBe("invalid")
  })

  it("Kommazahlen sind immer Zehntel, gemischt nicht lesbar", () => {
    expect(interpretList([dec(1000), dec(964)], "tenthsFirst")).toEqual({ tenths: [1000, 964] })
    expect(interpretList([dec(1000), dec(964)], "ringsFirst")).toEqual({ tenths: [1000, 964] })
    expect(interpretList([whole(91), dec(964)], "tenthsFirst")).toBe("invalid")
    expect(interpretList([whole(91), dec(964)], "ringsFirst")).toBe("invalid")
  })

  it("nicht gedruckt", () => {
    expect(interpretList(null, "ringsFirst")).toBeNull()
  })
})
