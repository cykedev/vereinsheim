import { describe, expect, it } from "vitest"

import { EXERCISE_ERRORS } from "./texts"
import { parseExercise, storedExercise, type ExerciseInput } from "./validation"

const FAMILIES = new Set([7])
const input = (extra: Partial<ExerciseInput> = {}): ExerciseInput => ({
  name: "Neuner halten",
  kind: "above",
  familyId: 7,
  threshold: "9",
  scoring: "rings",
  seriesShots: null,
  note: "",
  ...extra,
})

describe("parseExercise", () => {
  it("nimmt eine gültige Übung „Bleib drüber“ ohne Schüsse je Serie", () => {
    expect(parseExercise(input({ seriesShots: 10 }), FAMILIES)).toEqual({
      data: {
        name: "Neuner halten",
        kind: "above",
        familyId: 7,
        threshold: 9,
        scoring: "rings",
        seriesShots: null,
        cardShots: null,
        note: null,
      },
    })
  })

  it("liest Zehntel mit Komma und setzt beim Serien-Ziel 10 Schuss als Vorgabe", () => {
    const tenths = parseExercise(input({ threshold: "9,5", scoring: "decimal" }), FAMILIES)
    expect("data" in tenths && tenths.data.threshold).toBe(9.5)
    const series = parseExercise(input({ kind: "series", threshold: "92" }), FAMILIES)
    expect("data" in series && series.data.seriesShots).toBe(10)
  })

  it("prüft die Schwelle je Schuss an den Grenzen", () => {
    expect("data" in parseExercise(input({ threshold: "10" }), FAMILIES)).toBe(true)
    expect(parseExercise(input({ threshold: "11" }), FAMILIES)).toEqual({
      fieldErrors: { threshold: [EXERCISE_ERRORS.ringsAbove] },
    })
    expect(
      "data" in parseExercise(input({ threshold: "10,9", scoring: "decimal" }), FAMILIES)
    ).toBe(true)
    expect(parseExercise(input({ threshold: "11,0", scoring: "decimal" }), FAMILIES)).toEqual({
      fieldErrors: { threshold: [EXERCISE_ERRORS.tenthsAbove] },
    })
    expect(parseExercise(input({ threshold: "9,5" }), FAMILIES)).toEqual({
      fieldErrors: { threshold: [EXERCISE_ERRORS.ringsAbove] },
    })
  })

  it("prüft die Schwelle je Serie gegen die Schüsse je Serie", () => {
    expect(
      "data" in parseExercise(input({ kind: "series", threshold: "50", seriesShots: 5 }), FAMILIES)
    ).toBe(true)
    expect(
      parseExercise(input({ kind: "series", threshold: "51", seriesShots: 5 }), FAMILIES)
    ).toEqual({ fieldErrors: { threshold: [EXERCISE_ERRORS.tooHigh(5)] } })
    expect(
      parseExercise(input({ kind: "series", threshold: "92", seriesShots: 21 }), FAMILIES)
    ).toEqual({ fieldErrors: { seriesShots: [EXERCISE_ERRORS.seriesShots] } })
  })

  it("verlangt einen Namen und kürzt Leerraum", () => {
    expect(parseExercise(input({ name: "   " }), FAMILIES)).toEqual({
      fieldErrors: { name: [EXERCISE_ERRORS.name] },
    })
    const spaced = parseExercise(input({ name: "  Neuner   halten " }), FAMILIES)
    expect("data" in spaced && spaced.data.name).toBe("Neuner halten")
  })

  it("ohne Disziplin ein Feldfehler", () => {
    expect(parseExercise(input({ familyId: null }), FAMILIES)).toEqual({
      fieldErrors: { familyId: [EXERCISE_ERRORS.family] },
    })
  })

  it("lehnt eine fremde Disziplin und kaputte Eingaben ab", () => {
    expect(parseExercise(input({ familyId: 8 }), FAMILIES)).toEqual({ invalid: true })
    expect(parseExercise({ name: "x" }, FAMILIES)).toEqual({ invalid: true })
  })
})

describe("parseExercise: Soll-Schnitt und Enge Gruppe", () => {
  it("Soll-Schnitt: Ergebnis auf die Schüsse der Scheibe, ohne Schüsse je Serie", () => {
    const ok = parseExercise(
      input({ kind: "target", threshold: "370", cardShots: 40, seriesShots: 10 }),
      FAMILIES
    )
    expect("data" in ok && ok.data).toMatchObject({
      kind: "target",
      threshold: 370,
      cardShots: 40,
      seriesShots: null,
    })
    expect(
      "data" in parseExercise(input({ kind: "target", threshold: "400", cardShots: 40 }), FAMILIES)
    ).toBe(true)
    expect(
      parseExercise(input({ kind: "target", threshold: "401", cardShots: 40 }), FAMILIES)
    ).toEqual({
      fieldErrors: { threshold: [EXERCISE_ERRORS.tooHighCard(40)] },
    })
    // in Zehnteln bis 40 × 10,9 = 436,0
    expect(
      "data" in
        parseExercise(
          input({ kind: "target", threshold: "436", cardShots: 40, scoring: "decimal" }),
          FAMILIES
        )
    ).toBe(true)
    expect(parseExercise(input({ kind: "target", threshold: "370" }), FAMILIES)).toEqual({
      fieldErrors: { cardShots: [EXERCISE_ERRORS.cardShots] },
    })
    expect(
      parseExercise(input({ kind: "target", threshold: "370,5", cardShots: 40 }), FAMILIES)
    ).toEqual({
      fieldErrors: { threshold: [EXERCISE_ERRORS.ringsTarget] },
    })
  })

  it("Enge Gruppe: Streuung in mm mit Komma, Serien ab 3 Schuss, ohne Schüsse der Scheibe", () => {
    const ok = parseExercise(
      input({ kind: "group", threshold: "5,5", seriesShots: 10, cardShots: 40 }),
      FAMILIES
    )
    expect("data" in ok && ok.data).toMatchObject({
      kind: "group",
      threshold: 5.5,
      seriesShots: 10,
      cardShots: null,
    })
    for (const bad of ["0", "50,1", "5,55", "abc"])
      expect(parseExercise(input({ kind: "group", threshold: bad }), FAMILIES)).toEqual({
        fieldErrors: { threshold: [EXERCISE_ERRORS.spread] },
      })
    expect("data" in parseExercise(input({ kind: "group", threshold: "0,1" }), FAMILIES)).toBe(true)
    expect(
      parseExercise(input({ kind: "group", threshold: "6", seriesShots: 2 }), FAMILIES)
    ).toEqual({
      fieldErrors: { seriesShots: [EXERCISE_ERRORS.groupSeriesShots] },
    })
  })
})

describe("storedExercise", () => {
  it("liest die Schwelle aus einem Decimal und lässt Schüsse je Serie nur beim Serien-Ziel", () => {
    const row = {
      name: "Serien",
      kind: "above" as const,
      familyId: 7,
      threshold: { toString: () => "9.5" },
      scoring: "decimal" as const,
      seriesShots: 10,
      cardShots: null,
      note: null,
    }
    expect(storedExercise(row)).toMatchObject({ threshold: 9.5, seriesShots: null })
    expect(storedExercise({ ...row, kind: "series", seriesShots: null })).toMatchObject({
      seriesShots: 10,
    })
    expect(storedExercise({ ...row, kind: "group", seriesShots: 5 })).toMatchObject({
      seriesShots: 5,
      cardShots: null,
    })
    expect(storedExercise({ ...row, kind: "target", cardShots: 30 })).toMatchObject({
      seriesShots: null,
      cardShots: 30,
    })
    // ohne gespeicherte Schusszahl die Vorgabe
    expect(storedExercise({ ...row, kind: "target" })).toMatchObject({ cardShots: 40 })
  })
})
