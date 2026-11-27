import type { PrintoutReading } from "@vereinsheim/meyton-pdf/reading"
import { LG_10M, LP_10M } from "@vereinsheim/shot-core/targets"
import { describe, expect, it } from "vitest"

import { KK_50M_MM } from "../../../test/printout"

import {
  disciplineFit,
  drawnRingDiametersMm,
  matchRings,
  recognizeTarget,
  type DisciplineFacts,
} from "./plausibility"

// Erfundene Lesungen: nur, was die Plausibilität gegen die Disziplin braucht.

/** Ringe eines Bilds in Punkt bei einem Maßstab, absteigend */
const drawn = (mm: readonly number[], ptPerMm = 1.7) => mm.map((d) => d * ptPerMm)

function reading(over: Partial<PrintoutReading> = {}): PrintoutReading {
  const shots = Array.from({ length: 40 }, (_, i) => ({
    series: Math.floor(i / 10) + 1,
    decimalTenths: 100,
    innerTen: false,
  }))
  return {
    layout: "qt",
    discipline: "LP 40 alt",
    stand: "7",
    probe: false,
    shots,
    series: [1, 2, 3, 4].map((number) => ({
      number,
      shots: 10,
      rings: 100,
      decimalTenths: 1000,
      centerMm: null,
      hitCircleMm: null,
      spread: null,
      bestTeiler: null,
    })),
    total: { rings: 400, decimalTenths: 4000 },
    centerMm: null,
    hitCircleMm: null,
    spread: null,
    bestTeiler: null,
    widestTeiler: null,
    pictures: [
      {
        centerPt: { x: 0, y: 0 },
        ringDiametersPt: drawn(drawnRingDiametersMm(LP_10M)),
        holesPt: [],
      },
    ],
    pages: 1,
    notation: "ringsFirst",
    dropped: [],
    checks: [],
    ...over,
  }
}

const LP_40: DisciplineFacts = {
  targetId: "lp-10m",
  meytonId: 19210040,
  plannedShots: null,
  seriesShots: null,
  officialScoring: "rings",
}

describe("recognizeTarget", () => {
  it("erkennt LP und LG an den Verhältnissen der Ringe, gleich welcher Maßstab", () => {
    expect(recognizeTarget(drawn(drawnRingDiametersMm(LP_10M), 0.9))).toBe("lp-10m")
    expect(recognizeTarget(drawn(drawnRingDiametersMm(LG_10M), 3.2))).toBe("lg-10m")
  })

  it("eine Scheibe, die die Bibliothek nicht kennt: other", () => {
    expect(recognizeTarget(drawn(KK_50M_MM))).toBe("other")
  })

  it("ein zusätzlicher Kreis wie eine zweite Innenzehn stört nicht, ein fehlender Ring schon", () => {
    const lp = drawnRingDiametersMm(LP_10M)
    const withSecondInnerTen = [...lp.slice(0, 10), 5.31, 5].map((mm) => mm * 1.58)
    expect(recognizeTarget(withSecondInnerTen)).toBe("lp-10m")
    expect(matchRings(withSecondInnerTen, lp)).toEqual(drawn([...lp], 1.58))
    const missing = drawn([...lp.slice(0, 5), ...lp.slice(6)], 1.58)
    expect(recognizeTarget(missing)).toBe("other")
    const tooMany = drawn([...lp, 4, 3, 2], 1.58)
    expect(matchRings(tooMany, lp)).toBeNull()
  })

  it("zu wenige Ringe: null", () => {
    expect(recognizeTarget(drawn([155.5, 139.5, 123.5]))).toBeNull()
    expect(recognizeTarget([])).toBeNull()
  })
})

describe("disciplineFit", () => {
  it("passt: kein Problem, keine Hinweise", () => {
    expect(disciplineFit(reading(), LP_40)).toEqual({ problem: null, notes: [] })
  })

  it("anderes Scheibenbild: target", () => {
    expect(disciplineFit(reading(), { ...LP_40, targetId: "lg-10m" }).problem).toBe("target")
    const kk = reading({
      pictures: [{ centerPt: { x: 0, y: 0 }, ringDiametersPt: drawn(KK_50M_MM), holesPt: [] }],
    })
    expect(disciplineFit(kk, LP_40).problem).toBe("target")
  })

  it("ohne Bild: nicht geprüft", () => {
    expect(
      disciplineFit(reading({ pictures: [] }), { ...LP_40, targetId: "lg-10m" }).problem
    ).toBeNull()
  })

  it("eigene Scheibe der Disziplin: passt nur ein Bild, das die Bibliothek nicht kennt", () => {
    expect(disciplineFit(reading(), { ...LP_40, targetId: null }).problem).toBe("target")
    const kk = reading({
      pictures: [{ centerPt: { x: 0, y: 0 }, ringDiametersPt: drawn(KK_50M_MM), holesPt: [] }],
    })
    expect(disciplineFit(kk, { ...LP_40, targetId: null }).problem).toBeNull()
  })

  it("Schusszahl und Serienlänge sind Hinweise, kein Widerspruch", () => {
    const more = disciplineFit(reading(), { ...LP_40, plannedShots: 30 })
    expect(more).toEqual({ problem: null, notes: ["shots"] })
    const fewer = disciplineFit(reading({ shots: reading().shots.slice(0, 25) }), LP_40)
    expect(fewer.notes).toEqual([])
    const uneven = reading()
    uneven.series[1] = { ...uneven.series[1], shots: 8 }
    expect(disciplineFit(uneven, LP_40).notes).toEqual(["seriesLength"])
  })

  it("im Modus Probe zählt die Schusszahl nicht", () => {
    expect(
      disciplineFit(reading({ probe: true, total: null }), { ...LP_40, plannedShots: 30 }).notes
    ).toEqual([])
  })

  it("Schreibweise gegen die Wertung der Disziplin: Hinweis scoring", () => {
    expect(disciplineFit(reading({ notation: "tenthsFirst" }), LP_40).notes).toEqual(["scoring"])
    expect(disciplineFit(reading(), { ...LP_40, officialScoring: "decimal" }).notes).toEqual([
      "scoring",
    ])
    expect(disciplineFit(reading({ notation: "unknown" }), LP_40).notes).toEqual([])
  })

  it("eine gespeicherte Lesung von v2 ohne Schreibweise: kein Hinweis", () => {
    const old = reading()
    delete (old as Partial<PrintoutReading>).notation
    expect(disciplineFit(old, LP_40)).toEqual({ problem: null, notes: [] })
  })
})
