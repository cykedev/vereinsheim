import { describe, expect, it } from "vitest"

import { runChecks, type CheckId, type CheckOutcome, type SumInterpreter } from "./checks"
import { interpretList, interpretSum, sumNotation } from "./notation"
import type { Picture, PrintedSum, PrintoutValues, SeriesValues, ShotValue } from "./types"

// Erfundene Werte ohne PDF: zwei Serien zu je zwei Schüssen, in sich stimmig. Jede Prüfung bekommt einen Fall je
// Ergebnis, mit genau einer Änderung an diesen Werten.

const shot = (series: number, value: number, innerTen = false): ShotValue => ({
  series,
  value,
  innerTen,
  teiler: null,
})

const ringsFirst = (rings: number, tenths: number): PrintedSum => ({
  first: { tenths: rings * 10, decimals: 0 },
  second: { tenths, decimals: 1 },
})

const series = (number: number, shots: ShotValue[], sum: PrintedSum | null): SeriesValues => ({
  number,
  sum,
  shots,
  bestTeiler: [{ value: 88.1, shot: 1 }],
  hitCircleMm: null,
  centerMm: null,
  spread: null,
})

const picture = (holes: number): Picture => ({
  frame: null,
  center: { x: 0, y: 0 },
  ringDiametersPt: [],
  holeDiameterPt: 1,
  holeShape: "circle",
  holes: Array.from({ length: holes }, (_, index) => ({ x: index, y: 0, index })),
  labels: [],
})

/** 10,4* und 9,8 (19 Ringe, 20,2), 9,1 und 10,0 (19 Ringe, 19,1); je zweimal Ring 10 und Ring 9 */
function base(): PrintoutValues {
  const one = [shot(1, 104, true), shot(1, 98)]
  const two = [shot(2, 91), shot(2, 100)]
  return {
    discipline: "LP 40",
    mode: "Wertung",
    shooter: null,
    stand: null,
    initialized: null,
    result: ringsFirst(38, 393),
    seriesList: [
      { tenths: 190, decimals: 0 },
      { tenths: 190, decimals: 0 },
    ],
    counts: [2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    innerTens: 1,
    bestTeiler: [{ value: 88.1, shot: 1 }],
    widestTeiler: [{ value: 1520, shot: 3 }],
    hitCircleMm: null,
    centerMm: null,
    spread: null,
    series: [series(1, one, ringsFirst(19, 202)), series(2, two, ringsFirst(19, 191))],
    shots: [...one, ...two],
    pictures: [picture(4), picture(2), picture(2)],
    layout: [],
    pages: 1,
    laterPageHead: false,
  }
}

const interpreter = (values: PrintoutValues): SumInterpreter => {
  const notation = sumNotation(values)
  return {
    notation,
    sum: (sum) => interpretSum(sum, notation),
    list: (list) => interpretList(list, notation),
  }
}

const outcomeOf = (values: PrintoutValues, id: CheckId): CheckOutcome =>
  runChecks(values, interpreter(values)).find((c) => c.id === id)!.outcome

type Change = (values: PrintoutValues) => void

const CASES: Record<CheckId, { fail: Change; absent: Change | null }> = {
  shots: {
    fail: (v) => {
      v.shots = []
      v.series = []
    },
    absent: null,
  },
  mode: { fail: (v) => (v.mode = "Training"), absent: null },
  shotValue: { fail: (v) => (v.shots[1] = { ...v.shots[1], value: 110 }), absent: null },
  pages: { fail: (v) => (v.laterPageHead = true), absent: null },
  series: {
    fail: (v) => (v.series[1] = { ...v.series[1], number: 3 }),
    absent: (v) => (v.series = []),
  },
  notation: {
    fail: (v) =>
      (v.series[0] = {
        ...v.series[0],
        sum: { first: { tenths: 202, decimals: 1 }, second: { tenths: 190, decimals: 0 } },
      }),
    absent: null,
  },
  seriesSums: {
    fail: (v) => (v.series[1] = { ...v.series[1], sum: ringsFirst(19, 192) }),
    absent: (v) => (v.series = v.series.map((s) => ({ ...s, sum: null }))),
  },
  seriesList: {
    fail: (v) =>
      (v.seriesList = [
        { tenths: 190, decimals: 0 },
        { tenths: 200, decimals: 0 },
      ]),
    absent: (v) => (v.seriesList = null),
  },
  result: { fail: (v) => (v.result = ringsFirst(39, 393)), absent: (v) => (v.result = null) },
  counts: {
    fail: (v) => (v.counts = [1, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    absent: (v) => (v.counts = [2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  },
  innerTens: { fail: (v) => (v.innerTens = 2), absent: (v) => (v.innerTens = null) },
  marks: {
    fail: (v) => (v.pictures[0] = picture(3)),
    absent: (v) => (v.pictures = []),
  },
  teilerRefs: {
    fail: (v) => (v.widestTeiler = [{ value: 1520, shot: 5 }]),
    absent: (v) => {
      v.bestTeiler = null
      v.widestTeiler = null
      v.series = v.series.map((s) => ({ ...s, bestTeiler: null }))
    },
  },
}

describe("runChecks", () => {
  it("stimmige Werte bestehen jede Prüfung", () => {
    const values = base()
    expect(runChecks(values, interpreter(values)).filter((c) => c.outcome !== "pass")).toEqual([])
  })

  it.each(Object.entries(CASES))("%s: fail und absent", (id, { fail, absent }) => {
    const failing = base()
    fail(failing)
    expect(outcomeOf(failing, id as CheckId)).toBe("fail")
    if (absent) {
      const missing = base()
      absent(missing)
      expect(outcomeOf(missing, id as CheckId)).toBe("absent")
    }
  })

  it("ordnet Lagen und Kern zu", () => {
    const values = base()
    const parts = Object.fromEntries(
      runChecks(values, interpreter(values)).map((c) => [c.id, c.part])
    )
    expect(parts.marks).toBe("positions")
    expect(parts.teilerRefs).toBe("positions")
    expect(Object.values(parts).filter((p) => p === "core")).toHaveLength(11)
  })

  it("Platzhalter der Probe: eine gedruckte 0 gilt als nicht gedruckt", () => {
    const probe = base()
    probe.mode = "Probe"
    probe.result = { first: { tenths: 0, decimals: 0 }, second: { tenths: 380, decimals: 0 } }
    probe.series = probe.series.map((s) => ({
      ...s,
      sum: {
        first: { tenths: s.number === 1 ? 202 : 191, decimals: 1 },
        second: { tenths: 190, decimals: 0 },
      },
    }))
    probe.seriesList = null
    expect(outcomeOf(probe, "result")).toBe("pass")
    const scored = { ...probe, mode: "Wertung" }
    expect(outcomeOf(scored, "result")).toBe("fail")
  })

  it("„0 (0.0)“ einer leeren Serie im Modus Probe passt", () => {
    const values = base()
    values.mode = "Probe"
    values.series.push(series(3, [], ringsFirst(0, 0)))
    expect(outcomeOf(values, "seriesSums")).toBe("pass")
    expect(outcomeOf(values, "series")).toBe("pass")
  })
})
