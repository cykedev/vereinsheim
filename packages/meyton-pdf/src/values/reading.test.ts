import { describe, expect, it } from "vitest"

import {
  printoutPdf,
  type TestPicture,
  type TestPrintout,
  type TestSeries,
} from "../__fixtures__/printoutPdf"
import { readPrintoutValues } from "./read"
import { layoutOf, printoutReading, READER_VERSION, ringOf, type ReadingResult } from "./reading"
import type { PrintoutValues } from "./types"

// Erfundene Ausdrucke aus `printoutPdf`, in sich stimmig gebaut; je Widerspruch genau eine Zahl verfälscht.

const PRODUCER = { qt: "Qt 5.12.8", ghostscript: "GPL Ghostscript 9.55.0" } as const

const SERIES_A = ["10.5*", "9.8", "10.1", "9.4", "8.9", "10.6*", "10.2", "9.9", "8.2", "9.0"]
const SERIES_B = ["9.9", "9.6", "8.8", "10.2", "9.5", "10.0", "9.1", "9.3", "10.7*", "10.0"]
/** Lagen in mm zu den Werten oben, nur für die Zahl der Marken */
const holes = (n: number, from = 0): [number, number][] =>
  Array.from({ length: n }, (_, i) => [((i + from) % 7) - 3, ((i + from) % 5) - 2])

const tenths = (value: string) => Math.round(Number(value.replace("*", "").split(" ")[0]) * 10)
const sumText = (values: readonly string[]) => {
  const v = values.map(tenths)
  const rings = v.reduce((total, x) => total + ringOf(x), 0)
  const all = v.reduce((total, x) => total + x, 0)
  return `${rings} (${(all / 10).toFixed(1)})`
}

/** ein stimmiger Ausdruck aus Werten je Serie, mit Bildern je Serie */
function valued(
  layout: TestPrintout["layout"],
  mode: string,
  series: string[][],
  options: { pictures?: "all" | "whole" | "none"; cross?: boolean } = {}
): TestPrintout {
  const all = series.flat()
  const v = all.map(tenths)
  const counts = Array.from({ length: 11 }, (_, i) => v.filter((x) => ringOf(x) === 10 - i).length)
  const shape = options.pictures ?? "all"
  let from = 0
  const perSeries: TestPicture[] = series.map((values) => {
    const picture = { holes: holes(values.length, from), firstShot: from + 1, cross: options.cross }
    from += values.length
    return picture
  })
  const whole: TestPicture = { holes: holes(all.length), cross: options.cross }
  return {
    layout,
    stand: "7",
    mode,
    result: sumText(all),
    seriesLine: series.map((values) => sumText(values).split(" ")[0]).join(" "),
    counts: counts.join(" "),
    innerTens: String(all.filter((value) => value.includes("*")).length),
    widest: `1520 (${all.length}.)`,
    best: "88.1 (1.)",
    center: "1.09 mm links, 0.40 mm tief",
    series: series.map((values): TestSeries => ({
      sum: sumText(values),
      values,
      best: "88.1 (1.)",
    })),
    pictures: shape === "none" ? [] : shape === "whole" ? [whole] : [whole, ...perSeries],
  }
}

async function reading(spec: TestPrintout): Promise<ReadingResult> {
  return printoutReading(await readPrintoutValues(await printoutPdf(spec)), {
    producer: PRODUCER[spec.layout],
  })
}

const problemOf = (result: ReadingResult) => (result.kind === "rejected" ? result.problem : "ok")

describe("layoutOf", () => {
  it("nur nach dem Erzeuger", () => {
    expect(layoutOf({ producer: "GPL Ghostscript 9.55.0" })).toBe("ghostscript")
    expect(layoutOf({ producer: "Qt 5.12.8" })).toBe("qt")
    expect(layoutOf({ producer: "Microsoft: Print To PDF" })).toBe("unknown")
    expect(layoutOf({ producer: "GPL Ghostscriptx" })).toBe("unknown")
    expect(layoutOf({ producer: null })).toBe("unknown")
    expect(READER_VERSION).toBe("meyton-values@3")
  })
})

describe("printoutReading: stimmig", () => {
  it("Wertung im Qt-Layout mit Bildern je Serie", async () => {
    const result = await reading(valued("qt", "Wertung", [SERIES_A, SERIES_B]))
    if (result.kind !== "ok") throw new Error(`abgelehnt: ${result.problem}`)
    const r = result.reading
    expect(r.layout).toBe("qt")
    expect(r.probe).toBe(false)
    expect(r.discipline).toBe("LP 40")
    expect(r.stand).toBe("7")
    expect(r.shots).toHaveLength(20)
    expect(r.shots[0]).toEqual({ series: 1, decimalTenths: 105, innerTen: true })
    expect(r.shots[10].series).toBe(2)
    expect(r.series.map((s) => [s.number, s.shots, s.rings, s.decimalTenths])).toEqual([
      [1, 10, 92, 966],
      [2, 10, 93, 971],
    ])
    expect(r.total).toEqual({ rings: 185, decimalTenths: 1937 })
    expect(r.centerMm).toEqual({ x: -1.09, y: -0.4 })
    expect(r.pictures.map((p) => p.holesPt.length)).toEqual([20, 10, 10])
    expect(r.pictures[0].ringDiametersPt).toHaveLength(11)
    expect(r.series[0].bestTeiler).toEqual([{ value: 88.1, shot: 1 }])
  })

  it("Probe im Ghostscript-Layout mit Kreuzen: Probe, ohne Ergebnis", async () => {
    const result = await reading(valued("ghostscript", "Probe", [SERIES_A], { cross: true }))
    if (result.kind !== "ok") throw new Error(`abgelehnt: ${result.problem}`)
    expect(result.reading.layout).toBe("ghostscript")
    expect(result.reading.probe).toBe(true)
    expect(result.reading.total).toBeNull()
    expect(result.reading.pictures.map((p) => p.holesPt.length)).toEqual([10, 10])
  })

  it("„Vorbereitung/Probe“ gilt als Probe", async () => {
    const result = await reading(valued("qt", "Vorbereitung/Probe", [SERIES_B]))
    expect(result.kind === "ok" && result.reading.probe).toBe(true)
  })

  it("Zwischenausdruck: die letzte Serie halb", async () => {
    const result = await reading(valued("qt", "Wertung", [SERIES_A, SERIES_B.slice(0, 5)]))
    if (result.kind !== "ok") throw new Error(`abgelehnt: ${result.problem}`)
    expect(result.reading.series.map((s) => s.shots)).toEqual([10, 5])
    expect(result.reading.pictures.map((p) => p.holesPt.length)).toEqual([15, 10, 5])
  })

  it("leere Serie nach den Schüssen: nicht in der Lesung, kein Bild", async () => {
    const spec = valued("ghostscript", "Wertung", [SERIES_A])
    spec.series = [...spec.series!, { sum: "0 (0.0)", values: [] }]
    const result = await reading(spec)
    if (result.kind !== "ok") throw new Error(`abgelehnt: ${result.problem}`)
    expect(result.reading.series).toHaveLength(1)
    expect(result.reading.pictures).toHaveLength(2)
  })

  it("nur das Bild der ganzen Scheibe, oder gar keins", async () => {
    const whole = await reading(
      valued("qt", "Wertung", [SERIES_A, SERIES_B], { pictures: "whole" })
    )
    expect(whole.kind === "ok" && whole.reading.pictures.length).toBe(1)
    const none = await reading(valued("qt", "Wertung", [SERIES_A], { pictures: "none" }))
    expect(none.kind === "ok" && none.reading.pictures).toEqual([])
  })

  it("fehlende Zeilen prüft sie nicht", async () => {
    const spec = valued("qt", "Wertung", [SERIES_A])
    delete spec.result
    delete spec.counts
    delete spec.innerTens
    delete spec.seriesLine
    spec.series = spec.series!.map((series) => ({ values: series.values }))
    expect(problemOf(await reading(spec))).toBe("ok")
  })

  it("ein unbekanntes Layout liest sie, wenn alles stimmt", async () => {
    const values = await readPrintoutValues(await printoutPdf(valued("qt", "Wertung", [SERIES_A])))
    const result = printoutReading(values, { producer: "Meyton 9" })
    expect(result.kind === "ok" && result.reading.layout).toBe("unknown")
  })

  it("ohne Name, Nummer und ID", async () => {
    const result = await reading(valued("qt", "Wertung", [SERIES_A, SERIES_B]))
    const json = JSON.stringify(result)
    expect(json).not.toContain("Muster")
    expect(json).not.toContain("12345678")
    expect(json).not.toContain("ff914420")
    expect(json).not.toContain("2026")
  })
})

describe("printoutReading: ein Widerspruch, keine Werte", () => {
  const base = () => valued("qt", "Wertung", [SERIES_A, SERIES_B])

  it("keine Schüsse: empty", async () => {
    const spec = base()
    spec.series = []
    spec.pictures = []
    expect(await reading(spec)).toMatchObject({
      kind: "rejected",
      layout: "qt",
      problem: "empty",
      discipline: "LP 40",
    })
  })

  it.each([["Training"], ["Zehntel"]])("Modus %s: mode", async (mode) => {
    expect(problemOf(await reading({ ...base(), mode }))).toBe("mode")
  })

  it("ohne Modus: mode", async () => {
    const spec = base()
    delete spec.mode
    expect(problemOf(await reading(spec))).toBe("mode")
  })

  it("Wert über 10,9 oder Innenzehner unter 10: shotValue", async () => {
    const high = base()
    high.series![0].values = ["11.0", ...SERIES_A.slice(1)]
    expect(problemOf(await reading(high))).toBe("shotValue")
    const star = base()
    star.series![0].values = ["9.5*", ...SERIES_A.slice(1)]
    expect(problemOf(await reading(star))).toBe("shotValue")
  })

  it("Serien mit Lücke: series", () => {
    const series = (number: number) => ({
      number,
      sum: null,
      shots: [{ series: number, value: 100, innerTen: false, teiler: null }],
      bestTeiler: null,
      hitCircleMm: null,
      centerMm: null,
      spread: null,
    })
    const values: PrintoutValues = {
      discipline: "LP 40",
      mode: "Wertung",
      shooter: null,
      stand: null,
      initialized: null,
      result: null,
      seriesList: null,
      counts: null,
      innerTens: null,
      bestTeiler: null,
      widestTeiler: null,
      hitCircleMm: null,
      centerMm: null,
      spread: null,
      series: [series(1), series(3)],
      shots: [series(1), series(3)].flatMap((s) => s.shots),
      pictures: [],
      layout: [],
      pages: 1,
      laterPageHead: false,
    }
    expect(problemOf(printoutReading(values, { producer: null }))).toBe("series")
    values.series = [series(1), series(2)]
    values.shots = values.series.flatMap((s) => s.shots)
    // nichts bestätigt die zwei Werte: keine Summe, kein Zähler, kein Bild
    expect(problemOf(printoutReading(values, { producer: null }))).toBe("unconfirmed")
    values.counts = [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    expect(problemOf(printoutReading(values, { producer: null }))).toBe("ok")
    values.mode = "Probe"
    values.series = [series(1), series(3)]
    expect(problemOf(printoutReading(values, { producer: null }))).toBe("series")
  })

  it("Summe einer Serie, Zeile „Serien“, Ergebnis: sums", async () => {
    const one = base()
    one.series![1].sum = "94 (97.1)"
    expect(problemOf(await reading(one))).toBe("sums")
    const tenthsOnly = base()
    tenthsOnly.series![1].sum = "93 (97.2)"
    expect(problemOf(await reading(tenthsOnly))).toBe("sums")
    const line = base()
    line.seriesLine = "92 94"
    expect(problemOf(await reading(line))).toBe("sums")
    const result = base()
    result.result = "185 (193.8)"
    expect(problemOf(await reading(result))).toBe("sums")
  })

  it("Innenzehner: innerTens", async () => {
    expect(problemOf(await reading({ ...base(), innerTens: "4" }))).toBe("innerTens")
  })

  it("Zähler verschoben: counts; mit 12 Feldern nicht geprüft", async () => {
    const shifted = base()
    const counts = shifted.counts!.split(" ").map(Number)
    counts[0] += 1
    counts[1] -= 1
    shifted.counts = counts.join(" ")
    expect(problemOf(await reading(shifted))).toBe("counts")
    const twelve = await reading({ ...base(), counts: `${base().counts} 0` })
    expect(problemOf(twelve)).toBe("ok")
    if (twelve.kind === "ok")
      expect(twelve.reading.checks).toContainEqual({ id: "counts", outcome: "absent" })
  })

  it("nichts bestätigt die Werte: unconfirmed", async () => {
    const spec = base()
    delete spec.result
    delete spec.seriesLine
    delete spec.counts
    spec.pictures = []
    spec.series = spec.series!.map(({ sum: _sum, ...rest }) => rest)
    expect(problemOf(await reading(spec))).toBe("unconfirmed")
  })
})

describe("printoutReading: Lagen passen nicht, Werte bleiben", () => {
  const base = () => valued("qt", "Wertung", [SERIES_A, SERIES_B])

  it("Marken fehlen im Bild der Scheibe oder einer Serie: ohne Bilder", async () => {
    const whole = base()
    whole.pictures![0] = { holes: holes(19) }
    const series = base()
    series.pictures![2] = { holes: holes(9, 10), firstShot: 11 }
    for (const spec of [whole, series]) {
      const result = await reading(spec)
      expect(result.kind).toBe("ok")
      if (result.kind !== "ok") continue
      expect(result.reading.dropped).toEqual(["marks"])
      expect(result.reading.pictures).toEqual([])
      expect(result.reading.shots).toHaveLength(20)
      expect(result.reading.total).toEqual({ rings: 185, decimalTenths: 1937 })
      expect(result.reading.bestTeiler).not.toBeNull()
    }
  })

  it("Teiler mit Schussnummer außerhalb der Schüsse: ohne Teiler und Bilder", async () => {
    const widest = { ...base(), widest: "1520 (21.)" }
    const series = base()
    series.series![0].best = "88.1 (0.)"
    for (const spec of [widest, series]) {
      const result = await reading(spec)
      expect(result.kind).toBe("ok")
      if (result.kind !== "ok") continue
      expect(result.reading.dropped).toEqual(["teilerRefs"])
      expect(result.reading.pictures).toEqual([])
      expect(result.reading.bestTeiler).toBeNull()
      expect(result.reading.widestTeiler).toBeNull()
      expect(result.reading.series.every((s) => s.bestTeiler === null)).toBe(true)
    }
  })

  it("jede Prüfung steht in der Lesung, in ihrer Folge", async () => {
    const result = await reading(base())
    expect(result.kind).toBe("ok")
    if (result.kind !== "ok") return
    expect(result.reading.checks.map((c) => c.id)).toEqual([
      "shots",
      "mode",
      "shotValue",
      "pages",
      "series",
      "notation",
      "seriesSums",
      "seriesList",
      "result",
      "counts",
      "innerTens",
      "marks",
      "teilerRefs",
    ])
    expect(result.reading.checks.every((c) => c.outcome === "pass")).toBe(true)
    expect(result.reading.dropped).toEqual([])
    expect(result.reading.pages).toBe(1)
  })
})

describe("printoutReading: Ausdruck über zwei Seiten", () => {
  const EIGHT = [SERIES_A, SERIES_B, SERIES_A, SERIES_B, SERIES_A, SERIES_B, SERIES_A, SERIES_B]

  /** Probe mit 80 Schuss: sechs Serien auf Seite 1, zwei auf Seite 2, wie Meyton es druckt */
  function twoPages(layout: TestPrintout["layout"]): TestPrintout {
    const spec = valued(layout, "Vorbereitung/Probe", EIGHT)
    const series = spec.series!
    const pictures = spec.pictures!
    return {
      ...spec,
      seriesLineWrap: layout === "ghostscript" ? 6 : undefined,
      series: series.slice(0, 6),
      pictures: pictures.slice(0, 7),
      pages: [
        { series: series.slice(6), pictures: pictures.slice(7), head: layout === "ghostscript" },
      ],
    }
  }

  it.each([["qt"], ["ghostscript"]] as const)(
    "%s: alle 80 Schuss, acht Serien, neun Bilder",
    async (layout) => {
      const result = await reading(twoPages(layout))
      expect(problemOf(result)).toBe("ok")
      if (result.kind !== "ok") return
      expect(result.reading.pages).toBe(2)
      expect(result.reading.shots).toHaveLength(80)
      expect(result.reading.series.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
      expect(result.reading.pictures).toHaveLength(9)
      expect(result.reading.checks.filter((c) => c.outcome !== "pass")).toEqual([])
    }
  )

  it("nur Seite 1 gelesen hieße: Summen passen nicht", async () => {
    const spec = twoPages("qt")
    const firstOnly = { ...spec, pages: [] }
    expect(problemOf(await reading(firstOnly))).toBe("sums")
  })

  it("ein Kopf auf Seite 2 ist ein zweiter Ausdruck: pages", async () => {
    const spec = twoPages("qt")
    spec.pages![0].headLines = [["Ergebnis:", "50 (52.0)"]]
    expect(problemOf(await reading(spec))).toBe("pages")
  })

  it("die Grenze für Textstücke gilt über alle Seiten", async () => {
    const two = await printoutPdf(twoPages("qt"))
    const one = await printoutPdf({ ...twoPages("qt"), pages: [] })
    const reads = async (bytes: Uint8Array, maxTextItems: number) =>
      readPrintoutValues(bytes, { limits: { maxTextItems } }).then(
        () => true,
        () => false
      )
    // die kleinste Grenze, mit der Seite 1 allein noch gelesen wird
    let low = 1
    let high = 5000
    while (low < high) {
      const mid = Math.floor((low + high) / 2)
      if (await reads(one, mid)) high = mid
      else low = mid + 1
    }
    expect(await reads(one, low)).toBe(true)
    await expect(readPrintoutValues(two, { limits: { maxTextItems: low } })).rejects.toMatchObject({
      code: "tooMuchText",
    })
  })
})

describe("printoutReading: Auflage, Zehntel zuerst", () => {
  /** „97.1 (93)“: Zehntel, Ringe in Klammern, wie Meyton bei Auflage druckt */
  const tenthsFirst = (values: readonly string[]) => {
    const v = values.map(tenths)
    const rings = v.reduce((total, x) => total + ringOf(x), 0)
    const all = v.reduce((total, x) => total + x, 0)
    return `${(all / 10).toFixed(1)} (${rings})`
  }

  function auflage(mode: string): TestPrintout {
    const spec = valued("qt", mode, [SERIES_A, SERIES_B])
    return {
      ...spec,
      discipline: "LP Auflage 30",
      result: tenthsFirst([...SERIES_A, ...SERIES_B]),
      seriesLine: [SERIES_A, SERIES_B].map((s) => tenthsFirst(s).split(" ")[0]).join(" "),
      series: spec.series!.map((s) => ({ ...s, sum: tenthsFirst(s.values) })),
    }
  }

  const outcome = (result: ReadingResult, id: string) =>
    (result.kind === "ok" ? result.reading.checks : result.checks).find((c) => c.id === id)?.outcome

  it("Wertung „193.7 (185)“: Summen werden geprüft", async () => {
    const result = await reading(auflage("Wertung"))
    expect(problemOf(result)).toBe("ok")
    if (result.kind !== "ok") return
    expect(result.reading.notation).toBe("tenthsFirst")
    expect(outcome(result, "seriesSums")).toBe("pass")
    expect(outcome(result, "seriesList")).toBe("pass")
    expect(outcome(result, "result")).toBe("pass")
  })

  it("Wertung mit falscher Summe einer Serie: sums", async () => {
    const spec = auflage("Wertung")
    spec.series![1].sum = "97.2 (93)"
    expect(problemOf(await reading(spec))).toBe("sums")
    const rings = auflage("Wertung")
    rings.series![1].sum = "97.1 (94)"
    expect(problemOf(await reading(rings))).toBe("sums")
  })

  it("Probe „0 (185)“: die 0 ist Platzhalter, die Ringe passen", async () => {
    const spec = { ...auflage("Probe"), result: "0 (185)" }
    const result = await reading(spec)
    expect(problemOf(result)).toBe("ok")
    expect(outcome(result, "result")).toBe("pass")
  })

  it("„0 (185)“ im Modus Wertung: sums", async () => {
    expect(problemOf(await reading({ ...auflage("Wertung"), result: "0 (185)" }))).toBe("sums")
  })

  it("„0 (185)“ ohne andere Belege bleibt ungelesen, nie geraten", async () => {
    const spec = { ...auflage("Probe"), result: "0 (185)" }
    spec.series = spec.series!.map(({ sum: _sum, ...rest }) => rest)
    delete spec.seriesLine
    const result = await reading(spec)
    expect(outcome(result, "result")).toBe("absent")
  })

  it("beide Schreibweisen auf einem Ausdruck: notation", async () => {
    const spec = auflage("Wertung")
    spec.series![0].sum = sumText(SERIES_A)
    expect(problemOf(await reading(spec))).toBe("notation")
  })
})

describe("printoutReading: Ringe zuerst, „Serien:“ in Zehnteln", () => {
  it("die Zeile bestätigt die Zehntel der Serien, kein Widerspruch", async () => {
    const spec = valued("qt", "Wertung", [SERIES_A, SERIES_B])
    spec.seriesLine = [SERIES_A, SERIES_B]
      .map((values) => (values.map(tenths).reduce((a, b) => a + b, 0) / 10).toFixed(1))
      .join(" ")
    const result = await reading(spec)
    expect(problemOf(result)).toBe("ok")
    if (result.kind !== "ok") return
    expect(result.reading.notation).toBe("ringsFirst")
    expect(result.reading.checks).toContainEqual({ id: "seriesList", outcome: "pass" })
  })
})
