import { printoutPdf } from "@vereinsheim/meyton-pdf/test-printout"
import { printoutReading, type PrintoutReading } from "@vereinsheim/meyton-pdf/reading"
import { readPrintoutValues } from "@vereinsheim/meyton-pdf/values"
import { LG_10M, LP_10M, type TargetId } from "@vereinsheim/shot-core/targets"
import { describe, expect, it } from "vitest"

import {
  shotsAround,
  valuedHits,
  valuedSpec,
  type ValuedPrintoutSpec,
} from "../../../test/printout"
import {
  detailsFromReading,
  drawnRingDiametersMm,
  fitsEnteredTotal,
  readingOrder,
  ringDiametersMm,
  scaleFromRings,
  scoringReading,
} from "./values"
import type { DisciplineFacts } from "./plausibility"

// Erfundene, stimmige Ausdrucke aus `valuedPrintout`, gelesen wie im Kindprozess (hier im Testprozess).

const PRODUCER = { qt: "Qt 5.12.8", ghostscript: "GPL Ghostscript 9.55.0" } as const

async function readingOf(spec: ValuedPrintoutSpec): Promise<PrintoutReading> {
  const printout = valuedSpec(spec)
  const values = await readPrintoutValues(await printoutPdf(printout))
  const result = printoutReading(values, { producer: PRODUCER[printout.layout] })
  if (result.kind !== "ok") throw new Error(`Lesung abgelehnt: ${result.problem}`)
  return result.reading
}

/** eine Disziplin nur mit Scheibenbild, ohne Schusszahl und Wertung */
const facts = (targetId: TargetId | null): DisciplineFacts => ({
  targetId,
  meytonId: null,
  plannedShots: null,
  seriesShots: null,
  officialScoring: null,
})

/** „ok“, „ohne Lagen: Grund“ oder der Grund, warum es keine Werte gibt */
const problemOf = (result: ReturnType<typeof detailsFromReading>) =>
  result.ok ? (result.dropped === null ? "ok" : `ohne Lagen: ${result.dropped}`) : result.problem

/** die Werte bleiben, nur die Lagen fehlen */
function expectValuesWithoutPositions(result: ReturnType<typeof detailsFromReading>) {
  if (!result.ok) throw new Error(result.problem)
  expect(result.details.shots).toHaveLength(40)
  expect(result.details.shots!.every((s) => s.xUm === null && s.yUm === null)).toBe(true)
  expect(result.details.shots!.every((s) => s.decimalTenths !== null)).toBe(true)
}

describe("Ringe und Maßstab", () => {
  it("liest den Maßstab aus den Ringen der Luftpistole", () => {
    const mm = ringDiametersMm(LP_10M)
    expect(mm[0]).toBe(155.5)
    expect(mm.at(-1)).toBe(5)
    expect(
      scaleFromRings(
        mm.map((d) => d * 1.8),
        mm
      )
    ).toBeCloseTo(1.8, 9)
    expect(scaleFromRings([1, 2], mm)).toBeNull()
  })
})

describe("Luftgewehr: Ring 10 und Innenzehn gleich groß", () => {
  // Lagen um die Mitte, Streuung wie beim Luftgewehr
  const lg: ValuedPrintoutSpec = { targetId: "lg-10m", shotsMm: shotsAround(40, 3, 1.5) }

  it("die gezeichneten Ringe: gleiche Durchmesser einmal", () => {
    expect(ringDiametersMm(LG_10M)).toHaveLength(11)
    expect(drawnRingDiametersMm(LG_10M)).toHaveLength(10)
    expect(drawnRingDiametersMm(LG_10M).at(-1)).toBe(0.5)
    expect(drawnRingDiametersMm(LP_10M)).toEqual(ringDiametersMm(LP_10M))
  })

  it("als ein Kreis gezeichnet: Werte mit Lagen", async () => {
    const result = detailsFromReading(await readingOf(lg), facts("lg-10m"))
    if (!result.ok) throw new Error(result.problem)
    const hits = valuedHits(lg)
    expect(result.details.shots).toHaveLength(40)
    expect(Math.abs(result.details.shots![7].xUm! - hits[7].xMm * 1000)).toBeLessThanOrEqual(10)
  })

  it("mit einem zusätzlichen Kreis für die Innenzehn: Werte mit Lagen aus den übrigen Ringen", async () => {
    const reading = await readingOf({
      ...lg,
      tamper: (printout) => {
        for (const picture of printout.pictures!)
          picture.ringsMm = [...drawnRingDiametersMm(LG_10M), 0.3]
      },
    })
    const result = detailsFromReading(reading, facts("lg-10m"))
    expect(problemOf(result)).toBe("ok")
    if (!result.ok) return
    const hits = valuedHits(lg)
    expect(Math.abs(result.details.shots![7].xUm! - hits[7].xMm * 1000)).toBeLessThanOrEqual(10)
  })
})

describe("detailsFromReading: stimmig", () => {
  it.each([
    ["qt", "Wertung", false],
    ["ghostscript", "Wertung", false],
    ["qt", "Probe", false],
    ["ghostscript", "Wertung", true],
  ] as const)(
    "%s, %s, Kreuze %s: Lagen höchstens 10 µm neben den erzeugten",
    async (layout, mode, cross) => {
      const spec: ValuedPrintoutSpec = { layout, mode, cross }
      const result = detailsFromReading(await readingOf(spec), facts("lp-10m"))
      if (!result.ok) throw new Error(result.problem)
      const hits = valuedHits(spec)
      const shots = result.details.shots!
      expect(shots).toHaveLength(40)
      shots.forEach((shot, i) => {
        expect(shot.xUm).not.toBeNull()
        expect(Math.abs(shot.xUm! - hits[i].xMm * 1000)).toBeLessThanOrEqual(10)
        expect(Math.abs(shot.yUm! - hits[i].yMm * 1000)).toBeLessThanOrEqual(10)
        expect(shot.decimalTenths).toBe(hits[i].decimalTenths)
        expect(shot.ring).toBe(hits[i].ring)
        expect(shot.innerTen).toBe(hits[i].innerTen)
        expect(shot.distanceTenthsUm).toBeNull()
        expect(shot.probe).toBe(mode === "Probe")
      })
      expect(result.stand).toBe("7")
    }
  )

  it("Wertung: Serien und Ergebnis wie gedruckt", async () => {
    const result = detailsFromReading(await readingOf({}), facts("lp-10m"))
    if (!result.ok) throw new Error(result.problem)
    const hits = valuedHits()
    const rings = hits.reduce((s, h) => s + h.ring, 0)
    const tenths = hits.reduce((s, h) => s + h.decimalTenths, 0)
    expect(result.details.total).toEqual({ shots: 40, rings, decimalTenths: tenths })
    expect(result.details.series?.map((s) => [s.series, s.shots])).toEqual([
      [1, 10],
      [2, 10],
      [3, 10],
      [4, 10],
    ])
    expect(result.details.shots?.[10].series).toBe(2)
  })

  it("Probe: ohne Serien und Ergebnis", async () => {
    const result = detailsFromReading(await readingOf({ mode: "Probe" }), facts("lp-10m"))
    if (!result.ok) throw new Error(result.problem)
    expect(result.details.series).toBeUndefined()
    expect(result.details.total).toBeUndefined()
    expect(result.details.shots?.every((s) => s.series === null && s.probe)).toBe(true)
  })

  it("Zwischenausdruck: die letzte Serie halb", async () => {
    const result = detailsFromReading(
      await readingOf({ shotsMm: shotsAround(35) }),
      facts("lp-10m")
    )
    if (!result.ok) throw new Error(result.problem)
    expect(result.details.series?.map((s) => s.shots)).toEqual([10, 10, 10, 5])
    expect(result.details.total?.shots).toBe(35)
  })

  it("nur das Bild der ganzen Scheibe: Lagen aus ihm", async () => {
    const result = detailsFromReading(await readingOf({ wholeOnly: true }), facts("lp-10m"))
    if (!result.ok) throw new Error(result.problem)
    const hits = valuedHits()
    expect(Math.abs(result.details.shots![5].xUm! - hits[5].xMm * 1000)).toBeLessThanOrEqual(10)
  })

  it("ohne Trefferbild: Werte ohne Lage, auch ohne Scheibenbild", async () => {
    const reading = await readingOf({ omit: ["pictures"] })
    for (const targetId of ["lp-10m", null] as const) {
      const result = detailsFromReading(reading, facts(targetId))
      if (!result.ok) throw new Error(result.problem)
      expect(result.details.shots?.every((s) => s.xUm === null && s.yUm === null)).toBe(true)
    }
  })
})

describe("detailsFromReading: anderes Scheibenbild, keine Werte", () => {
  it("Luftpistole gegen das Scheibenbild des Luftgewehrs, oder ohne Scheibenbild: target", async () => {
    const reading = await readingOf({})
    expect(problemOf(detailsFromReading(reading, facts("lg-10m")))).toBe("target")
    expect(problemOf(detailsFromReading(reading, facts(null)))).toBe("target")
  })
})

describe("detailsFromReading: Lagen passen nicht, Werte bleiben", () => {
  it("verzerrte Ringe im Bild einer Serie: ohne Lagen", async () => {
    const reading = await readingOf({})
    const rings = reading.pictures[2].ringDiametersPt
    rings[3] *= 1.01
    const result = detailsFromReading(reading, facts("lp-10m"))
    expect(problemOf(result)).toBe("ohne Lagen: rings")
    expectValuesWithoutPositions(result)
  })

  it("verschobenes Bild einer Serie gegen das Bild der Scheibe: ohne Lagen", async () => {
    const reading = await readingOf({
      tamper: (spec) => {
        const picture = spec.pictures![2]
        picture.holes = picture.holes.map(([x, y]) => [x + 0.1, y])
      },
    })
    const result = detailsFromReading(reading, facts("lp-10m"))
    expect(problemOf(result)).toBe("ohne Lagen: marks")
    expectValuesWithoutPositions(result)
  })

  it("nur das Bild der Scheibe, Marken zweier Schüsse vertauscht: ohne Lagen", async () => {
    const hits = valuedHits()
    // zwei Schüsse mit verschiedenem Wert, deren Marken die Zeichnung vertauscht
    const a = hits.findIndex((h) => h.decimalTenths >= 100)
    const b = hits.findIndex((h) => h.decimalTenths < 90)
    const reading = await readingOf({
      wholeOnly: true,
      omit: ["center", "circle", "best", "widest"],
      tamper: (printout) => {
        const holes = printout.pictures![0].holes
        ;[holes[a], holes[b]] = [holes[b], holes[a]]
        for (const series of printout.series!) {
          delete series.center
          delete series.circle
          delete series.best
        }
      },
    })
    const result = detailsFromReading(reading, facts("lp-10m"))
    expect(problemOf(result)).toBe("ohne Lagen: marks")
    expectValuesWithoutPositions(result)
  })

  it.each([
    ["Trefferlage gesamt", "center", (s: ValuedPrintoutSpec) => tamperLine(s, "center")],
    ["Trefferlage einer Serie", "center", (s: ValuedPrintoutSpec) => tamperSeries(s, "center")],
    ["Trefferkreis", "circle", (s: ValuedPrintoutSpec) => tamperLine(s, "circle")],
    [
      "Streuwert",
      "spread",
      (s: ValuedPrintoutSpec) => tamperLine({ ...s, layout: "ghostscript" }, "spread"),
    ],
    ["bester Teiler", "teiler", (s: ValuedPrintoutSpec) => tamperLine(s, "best")],
    ["weitester Teiler", "teiler", (s: ValuedPrintoutSpec) => tamperLine(s, "widest")],
  ] as const)("%s: ohne Lagen, %s", async (_, problem, tampered) => {
    const reading = await readingOf(tampered({}))
    const result = detailsFromReading(reading, facts("lp-10m"))
    expect(problemOf(result)).toBe(`ohne Lagen: ${problem}`)
    expectValuesWithoutPositions(result)
  })
})

/** die erste Zahl einer Zeile um 0,05 mm bzw. 3/100 mm verschoben */
function bump(line: string, by: number): string {
  return line.replace(/\d+\.\d+|\d+/, (number) => {
    const decimals = number.split(".")[1]?.length ?? 0
    return (Number(number) + by).toFixed(decimals)
  })
}

function tamperLine(
  spec: ValuedPrintoutSpec,
  key: "center" | "circle" | "spread" | "best" | "widest"
): ValuedPrintoutSpec {
  const by = key === "best" || key === "widest" ? 3 : 0.05
  return { ...spec, tamper: (printout) => (printout[key] = bump(printout[key]!, by)) }
}

function tamperSeries(spec: ValuedPrintoutSpec, key: "center"): ValuedPrintoutSpec {
  return {
    ...spec,
    tamper: (printout) => {
      const series = printout.series![1]
      series[key] = bump(series[key]!, 0.05)
    },
  }
}

describe("readingOrder", () => {
  it("nur mit Lesung (auch eine, die zur Disziplin nicht passte), der zuletzt gedruckte zuerst", () => {
    const at = (iso: string) => new Date(iso)
    const reading = {}
    const rows = [
      {
        id: "a",
        reading,
        printedAt: at("2026-10-02T17:00:00Z"),
        storedAt: at("2026-10-02T18:00:00Z"),
      },
      {
        id: "b",
        reading,
        printedAt: at("2026-10-02T17:30:00Z"),
        storedAt: at("2026-10-02T18:00:00Z"),
      },
      {
        id: "c",
        reading: null,
        printedAt: at("2026-10-02T17:40:00Z"),
        storedAt: at("2026-10-02T18:00:00Z"),
      },
      {
        id: "d",
        reading,
        printedAt: at("2026-10-02T17:30:00Z"),
        storedAt: at("2026-10-02T19:00:00Z"),
      },
      { id: "e", reading: null, printedAt: null, storedAt: at("2026-10-02T19:00:00Z") },
      { id: "f", reading, printedAt: null, storedAt: at("2026-10-02T20:00:00Z") },
    ]
    expect(readingOrder(rows).map((r) => r.id)).toEqual(["d", "b", "a", "f"])
  })
})

describe("scoringReading", () => {
  it("macht aus einem Ausdruck im Modus Probe eine Wertung mit der Summe der Schüsse als Ergebnis", async () => {
    const spec: ValuedPrintoutSpec = { layout: "qt", mode: "Probe", cross: false }
    const probe = await readingOf(spec)
    expect(probe.probe).toBe(true)
    const hits = valuedHits(spec)
    const rings = hits.reduce((sum, hit) => sum + hit.ring, 0)
    const tenths = hits.reduce((sum, hit) => sum + hit.decimalTenths, 0)
    const scored = scoringReading(probe)
    expect(scored.total).toEqual({ rings, decimalTenths: tenths })
    const result = detailsFromReading(scored, facts("lp-10m"))
    if (!result.ok) throw new Error(result.problem)
    expect(result.details.shots!.every((shot) => !shot.probe && shot.series !== null)).toBe(true)
    expect(result.details.total).toEqual({ shots: 40, rings, decimalTenths: tenths })
    expect(result.details.series!.reduce((sum, s) => sum + s.rings!, 0)).toBe(rings)
  })

  it("lässt eine Lesung der Wertung, wie sie ist", async () => {
    const reading = await readingOf({ layout: "qt", mode: "Wertung", cross: false })
    expect(scoringReading(reading)).toBe(reading)
  })
})

describe("fitsEnteredTotal", () => {
  const spec: ValuedPrintoutSpec = { layout: "qt", mode: "Wertung", cross: false }
  const sums = () => {
    const hits = valuedHits(spec)
    return {
      rings: hits.reduce((sum, hit) => sum + hit.ring, 0),
      tenths: hits.reduce((sum, hit) => sum + hit.decimalTenths, 0),
      shots: hits.length,
    }
  }

  it("passt bei gleichen Zehnteln und gleicher Schusszahl", async () => {
    const reading = await readingOf(spec)
    const { rings, tenths, shots } = sums()
    expect(
      fitsEnteredTotal(reading, {
        totalRings: rings,
        totalDecimalTenths: tenths,
        totalShots: shots,
      })
    ).toBe(true)
  })

  it("passt in Ringen, wenn keine Zehntel eingetragen sind", async () => {
    const reading = await readingOf(spec)
    const { rings, shots } = sums()
    expect(
      fitsEnteredTotal(reading, { totalRings: rings, totalDecimalTenths: null, totalShots: shots })
    ).toBe(true)
  })

  it("Ringe gleich, aber Zehntel eingetragen und verschieden: passt nicht", async () => {
    const reading = await readingOf(spec)
    const { rings, tenths, shots } = sums()
    expect(
      fitsEnteredTotal(reading, {
        totalRings: rings,
        totalDecimalTenths: tenths + 1,
        totalShots: shots,
      })
    ).toBe(false)
  })

  it("eine andere Schusszahl passt nicht", async () => {
    const reading = await readingOf(spec)
    const { rings, tenths, shots } = sums()
    expect(
      fitsEnteredTotal(reading, {
        totalRings: rings,
        totalDecimalTenths: tenths,
        totalShots: shots - 1,
      })
    ).toBe(false)
  })

  it("ein Ausdruck im Modus Probe passt mit der Summe seiner Schüsse", async () => {
    const probeSpec: ValuedPrintoutSpec = { layout: "qt", mode: "Probe", cross: false }
    const reading = await readingOf(probeSpec)
    const hits = valuedHits(probeSpec)
    expect(
      fitsEnteredTotal(reading, {
        totalRings: hits.reduce((sum, hit) => sum + hit.ring, 0),
        totalDecimalTenths: null,
        totalShots: hits.length,
      })
    ).toBe(true)
  })

  it("ohne eingetragenes Gesamtergebnis passt nichts", async () => {
    const reading = await readingOf(spec)
    expect(
      fitsEnteredTotal(reading, {
        totalRings: null,
        totalDecimalTenths: null,
        totalShots: sums().shots,
      })
    ).toBe(false)
  })
})
