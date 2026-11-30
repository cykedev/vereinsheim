import type { PeriodRecords, RecordRef } from "@vereinsheim/shot-core/analysis"
import { describe, expect, it } from "vitest"

import {
  isUsualRecord,
  othersSummary,
  RECORD_GROUPS,
  recordRows,
  splitRecords,
  usualHeading,
} from "./records"

const at = (value: number, cardId = "a"): RecordRef => ({ value, cardId, atMs: 0 })
/** jeder Rekord mindestens einmal, je Schusszahl 20 und 40, je Serie 5 und 10 */
const RECORDS: PeriodRecords = {
  bestCard: { 20: at(190), 40: at(380) },
  bestSeries: { 5: at(48), 10: at(96) },
  bestTeiler: at(12.3),
  tightestSeries: at(20.1),
  tightestCard: { 20: at(30), 40: at(36) },
  mostPerfect: { 20: at(1), 40: at(2) },
  mostTens: { 20: at(8), 40: at(15) },
  mostInnerTens: { 20: at(3), 40: at(6) },
  mostTensSeries: { 5: at(4), 10: at(7) },
  mostInnerTensSeries: { 5: at(2), 10: at(3) },
  longestTenRun: at(5),
  longestNineRun: at(18),
  bestForm: at(9.61),
  bestWeakestShot: { 20: at(8.2), 40: at(7.9) },
  smallestSeriesSpan: { 20: at(1.2), 40: at(2.4) },
}
const USUAL = { shots: 40, series: 10 }
const rows = recordRows(RECORDS, "decimal")
const prefix = (key: string) => key.split(":")[0]

describe("Gruppen der Rekorde", () => {
  it("vier Gruppen in fester Folge, mit Titel und einem Satz", () => {
    expect(RECORD_GROUPS.map((g) => `${g.title}: ${g.lead}`)).toEqual([
      "Ergebnis: Wie hoch du kommst.",
      "Präzision: Wie eng die Gruppe wird.",
      "Zehner: Wie oft du die Mitte triffst.",
      "Konstanz: Wie gleichmäßig du schießt, nicht wie hoch.",
    ])
  })

  it("jeder Rekord steht in genau einer Gruppe", () => {
    const listed = RECORD_GROUPS.flatMap((g) => g.records)
    expect(new Set(listed).size).toBe(listed.length)
    // jede Zeile, die `recordRows` baut, hat ihre Gruppe, und keine Gruppe nennt einen Rekord, den es nicht gibt
    expect(new Set(rows.map((r) => prefix(r.key)))).toEqual(new Set(listed))
    for (const row of rows) {
      const group = RECORD_GROUPS.find((g) => g.key === row.group)
      expect(group?.records, row.key).toContain(prefix(row.key))
    }
  })

  it("die Zeilen folgen den Gruppen, je Rekord nach Schusszahl", () => {
    expect(rows.map((r) => r.key)).toEqual([
      ...["R1:20", "R1:40", "R2:5", "R2:10", "R8"],
      ...["R4:20", "R4:40", "R4s", "R3"],
      ...["R6z:20", "R6z:40", "R6i:20", "R6i:40", "R6zs:5", "R6zs:10", "R6is:5", "R6is:10"],
      ...["R5:20", "R5:40", "R7"],
      ...["R7n", "R10:20", "R10:40", "R11:20", "R11:40"],
    ])
  })
})

describe("Schusszahl und kurze Bezeichnung einer Zeile", () => {
  const row = (key: string) => rows.find((r) => r.key === key)!

  it("je Scheibe, je Serie oder ohne Schusszahl", () => {
    expect(row("R1:40")).toMatchObject({ per: "card", shots: 40 })
    expect(row("R2:10")).toMatchObject({ per: "series", shots: 10 })
    for (const key of ["R3", "R4s", "R7", "R7n", "R8"])
      expect(row(key), key).toMatchObject({ per: null, shots: null })
    for (const r of rows) expect(r.per === null, r.key).toBe(!r.key.includes(":"))
  })

  it("kurz fehlt nur, was der Kopf sagt: die Schusszahl der Scheibe", () => {
    expect(
      Object.fromEntries(
        rows.filter((r) => r.shots !== 20 && r.shots !== 5).map((r) => [r.key, r.short])
      )
    ).toEqual({
      "R1:40": "Beste Scheibe",
      "R2:10": "Beste Serie zu 10 Schuss",
      R8: "Beste Form (Ø über 5 Scheiben)",
      "R4:40": "Engste Scheibe",
      R4s: "Engste Serie zu 10 Schuss",
      R3: "Bester Teiler",
      "R6z:40": "Meiste Zehner auf einer Scheibe",
      "R6i:40": "Meiste Innenzehner auf einer Scheibe",
      "R6zs:10": "Meiste Zehner in einer Serie zu 10 Schuss",
      "R6is:10": "Meiste Innenzehner in einer Serie zu 10 Schuss",
      "R5:40": "Meiste 10,9 auf einer Scheibe",
      R7: "Längste Zehnerfolge",
      R7n: "Längste Folge ohne Schuss unter 9",
      "R10:40": "Bester schwächster Schuss",
      "R11:40": "Kleinste Spanne der Serien",
    })
    // keine kurze Bezeichnung nennt die Schusszahl einer Scheibe, jede volle eines Rekords je Scheibe schon
    for (const r of rows.filter((r) => r.per === "card")) {
      expect(r.short, r.key).not.toMatch(/\d+ Schuss/)
      expect(r.label, r.key).toContain(`Scheibe zu ${r.shots} Schuss`)
    }
  })
})

describe("Oben die übliche Schusszahl, darunter die anderen", () => {
  it("oben steht ein Rekord ohne Schusszahl, je Scheibe bei der üblichen Schusszahl, je Serie bei der üblichen Länge", () => {
    expect(isUsualRecord({ per: null, shots: null }, USUAL)).toBe(true)
    expect(isUsualRecord({ per: "card", shots: 40 }, USUAL)).toBe(true)
    expect(isUsualRecord({ per: "card", shots: 20 }, USUAL)).toBe(false)
    expect(isUsualRecord({ per: "series", shots: 10 }, USUAL)).toBe(true)
    expect(isUsualRecord({ per: "series", shots: 5 }, USUAL)).toBe(false)
    // eine Scheibe zu zehn Schuss ist keine Serie zu zehn
    expect(isUsualRecord({ per: "card", shots: 10 }, USUAL)).toBe(false)
    expect(isUsualRecord({ per: "series", shots: 40 }, USUAL)).toBe(false)
    // ohne übliche Schusszahl steht kein Rekord je Schusszahl oben
    expect(isUsualRecord({ per: "card", shots: 40 }, { shots: null, series: null })).toBe(false)
  })

  it("jeder Rekord steht einmal: in seiner Gruppe oder unter den anderen", () => {
    const split = splitRecords(rows, USUAL)
    expect(split.groups.map(({ group, rows }) => [group.key, rows.map((r) => r.key)])).toEqual([
      ["result", ["R1:40", "R2:10", "R8"]],
      ["precision", ["R4:40", "R4s", "R3"]],
      ["tens", ["R6z:40", "R6i:40", "R6zs:10", "R6is:10", "R5:40", "R7"]],
      ["consistency", ["R7n", "R10:40", "R11:40"]],
    ])
    expect(split.others.map((r) => r.key)).toEqual([
      ...["R1:20", "R2:5", "R4:20"],
      ...["R6z:20", "R6i:20", "R6zs:5", "R6is:5", "R5:20"],
      ...["R10:20", "R11:20"],
    ])
    const all = [...split.groups.flatMap((g) => g.rows), ...split.others].map((r) => r.key)
    expect([...all].sort()).toEqual(rows.map((r) => r.key).sort())
  })

  it("eine Gruppe ohne Rekord oben fällt weg", () => {
    const few = recordRows({ ...RECORDS, bestTeiler: null, tightestSeries: null }, "decimal")
    const split = splitRecords(few, { shots: 60, series: 10 })
    expect(split.groups.map((g) => g.group.key)).toEqual(["result", "tens", "consistency"])
  })

  it("Kopf und Name der zugeklappten Liste", () => {
    expect(usualHeading(USUAL)).toBe("Scheiben zu 40 Schuss")
    expect(usualHeading({ shots: null, series: null })).toBeNull()
    const { others } = splitRecords(rows, USUAL)
    // Scheiben vor Serien, eine Serie beim Namen
    expect(othersSummary(others)).toBe(
      "Andere Schusszahlen (20 Schuss: 7 Rekorde, Serien zu 5 Schuss: 3 Rekorde)"
    )
    expect(othersSummary([{ per: "card", shots: 20 }])).toBe(
      "Andere Schusszahlen (20 Schuss: 1 Rekord)"
    )
    expect(othersSummary([{ per: "series", shots: 5 }])).toBe(
      "Andere Schusszahlen (Serien zu 5 Schuss: 1 Rekord)"
    )
  })
})
