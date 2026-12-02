import { describe, expect, it } from "vitest"

import { card } from "../__fixtures__/period"
import {
  CASCADE,
  CENTER_TOTAL,
  EMPTY,
  SERIES_TENTHS,
  SHOTS_RINGS,
  SUMS,
  TOTAL_RINGS,
} from "../__fixtures__/sums"
import {
  FLAG_OVER_TARGET,
  FLAG_SUSPICIOUS,
  METRICS,
  asOnPrintout,
  computeMetric,
  inScoring,
  inShotOrder,
  metricByKey,
  type MetricShot,
} from "../metrics"
import { cardValues, trainingVolume, type PeriodCard } from "./period"
import {
  cardMarks,
  cardProjection,
  markShots,
  pooledCenter,
  pooledMean,
  pooledRingLoss,
  projectCard,
  projectedRecords,
  projectedShotsAtLeast,
  projectedUsual,
  projectedValues,
  projectedVolume,
  projectionVersion,
  recordsInView,
  type ProjectedCard,
  type ProjectedRingLoss,
} from "./projection"
import { seriesCurve, seriesSigma } from "./course"
import { shareAtLeast } from "./result"
import { ringLossSplit } from "./position"
import { FLAG_COUNTED_AS_MATCH, periodRecords, USUAL_WINDOW_MS } from "./records"
import { scoreFromCoordinates } from "../scoring"
import { LP_10M } from "../targets"

const DAY = 86_400_000

/** FNV-1a über 32 Bit: ein Fingerabdruck der Ausgabe, ohne Node-Typen im Paket */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  return (hash >>> 0).toString(16).padStart(8, "0")
}

/** Mulberry32: klein, schnell, deterministisch */
function random(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

function gaussian(rand: () => number): number {
  const u = Math.max(rand(), 1e-12)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand())
}

/**
 * erfundene Scheiben wie die eines aktiven Schützen: Luftpistole, Probe vor 20 bis 60 Wertungsschüssen, Lage und
 * Streuung schwanken je Scheibe, gelegentlich eine Pause; Werte aus der Lage über den Fachkern
 */
const generated: PeriodCard[] = Array.from({ length: 30 }, (_, n) => {
  const rand = random(1_000 + n)
  const sigma = Math.abs(3_600 + 900 * gaussian(rand))
  const mx = 800 * gaussian(rand)
  const my = 800 * gaussian(rand)
  const probe = 3 + Math.floor(rand() * 10)
  const match = 20 + 10 * Math.floor(rand() * 5)
  let at = n * DAY
  const shots: MetricShot[] = Array.from({ length: probe + match }, (_, i) => {
    const xUm = Math.round((mx + sigma * gaussian(rand)) / 10) * 10
    const yUm = Math.round((my + sigma * gaussian(rand)) / 10) * 10
    const score = scoreFromCoordinates(LP_10M, xUm, yUm)
    const isProbe = i < probe
    at += 35_000 + Math.round(30_000 * rand()) + (rand() < 0.04 ? 180_000 : 0)
    return {
      seq: i + 1,
      xUm,
      yUm,
      decimalTenths: score.decimalTenths,
      ring: score.ring,
      innerTen: score.innerTen,
      firedAtMs: at,
      kind: isProbe ? "probe" : "match",
      series: isProbe ? null : Math.ceil((i - probe + 1) / 10),
    }
  })
  return { id: `gen-${n}`, startedAtMs: n * DAY, kind: "training", complete: true, shots }
})

/** Sonderfälle: nur Probe, verdächtig, unvollständig, Wettkampf, ausgeschlossen, als Wertung gezählt */
const special: PeriodCard[] = [
  card("probe", 100, [101, 99, 104, 97, 100, 102, 98, 103, 96, 100], { probe: true }),
  card("counted", 101, [101, 102, 103, 99, 98, 100, 104, 97, 100, 101], {
    probe: true,
    flags: [FLAG_COUNTED_AS_MATCH],
  }),
  card(
    "suspicious",
    102,
    Array.from({ length: 20 }, (_, i) => 100 + (i % 7)),
    {
      shot: (i) => (i === 4 ? { flags: [FLAG_SUSPICIOUS] } : {}),
    }
  ),
  card("partial", 103, [100, 104, 99], { complete: false }),
  card(
    "match",
    104,
    Array.from({ length: 40 }, (_, i) => 95 + (i % 14)),
    { kind: "competition" }
  ),
  card(
    "excluded",
    105,
    Array.from({ length: 20 }, () => 109),
    { flags: ["ausgenommen"] }
  ),
  // mit Wertung und dem Merkmal: Das Merkmal wird nicht ausgewertet, die Scheibe zählt immer (wie „counted“)
  card(
    "counted-match",
    106,
    Array.from({ length: 20 }, () => 108),
    {
      flags: [FLAG_COUNTED_AS_MATCH],
    }
  ),
]
const CARDS = [...generated, ...special]

const PROJECTED: ProjectedCard[] = CARDS.map(projectCard)
/** dieselben Scheiben, „probe“ als Einschießen markiert (beim Lesen, wie `markWarmup`) */
const WITH_WARMUP: ProjectedCard[] = PROJECTED.map((c) =>
  c.id === "probe" ? { ...c, warmup: true } : c
)
const WITHOUT_WARMUP = CARDS.filter((c) => c.id !== "probe")

describe("Projektion je Scheibe (ADR-031)", () => {
  it("die Testmenge ist reich genug: erzeugte Scheiben und jeder Sonderfall", () => {
    expect(generated.length).toBeGreaterThanOrEqual(20)
    expect(CARDS.reduce((sum, c) => sum + c.shots.length, 0)).toBeGreaterThan(900)
  })

  it.each(["decimal", "rings"] as const)(
    "jede Kennzahl der Ebene Scheibe aus der Projektion wie aus den Schüssen (%s)",
    (scoring) => {
      const cardMetrics = METRICS.filter((m) => m.scopes.includes("card"))
      expect(cardMetrics.length).toBeGreaterThan(10)
      // die Projektion rechnet nur Probe wie Wertung; Einschießen fällt nur ohne `includeWarmup` weg
      const all = { includeProbeOnly: true }
      for (const metric of cardMetrics) {
        expect(projectedValues(PROJECTED, metric, scoring), metric.key).toEqual(
          cardValues(CARDS, metric, scoring, all)
        )
        expect(projectedValues(WITH_WARMUP, metric, scoring), metric.key).toEqual(
          cardValues(WITHOUT_WARMUP, metric, scoring, all)
        )
        expect(
          projectedValues(WITH_WARMUP, metric, scoring, { includeWarmup: true }),
          metric.key
        ).toEqual(cardValues(CARDS, metric, scoring, all))
      }
      const mean = metricByKey("result.decimalMean")!
      expect(projectedValues(WITH_WARMUP, mean, scoring).map((v) => v.id)).not.toContain("probe")
      expect(projectedValues(PROJECTED, mean, scoring).map((v) => v.id)).toContain("probe")
    }
  )

  it.each(["decimal", "rings"] as const)(
    "Rekorde aus der Projektion wie aus den Schüssen (%s)",
    (scoring) => {
      for (const kind of [undefined, "training", "competition"] as const) {
        const all = { kind, includeProbeOnly: true }
        const label = String(kind)
        expect(projectedRecords(PROJECTED, scoring, { kind }), label).toEqual(
          periodRecords(CARDS, scoring, all)
        )
        expect(projectedRecords(WITH_WARMUP, scoring, { kind }), label).toEqual(
          periodRecords(WITHOUT_WARMUP, scoring, all)
        )
        expect(
          projectedRecords(WITH_WARMUP, scoring, { kind, includeWarmup: true }),
          label
        ).toEqual(periodRecords(CARDS, scoring, all))
      }
    }
  )

  it("das Merkmal „als Wertung gezählt“ ändert nichts an den Rekorden", () => {
    // dieselben Rekorde wie ohne das Merkmal; dass eine Scheibe mit ihm einen Rekord hält, zeigt `records.test.ts`
    const plain = CARDS.map((c) => (c.id === "counted-match" ? { ...c, flags: [] } : c))
    for (const scoring of ["decimal", "rings"] as const) {
      const records = projectedRecords(PROJECTED, scoring)
      expect(records).toEqual(projectedRecords(plain.map(projectCard), scoring))
      expect(periodRecords(CARDS, scoring)).toEqual(periodRecords(plain, scoring))
    }
  })

  it("ein Wettkampf nur aus Probe zählt für Rekorde wie ein Training nur aus Probe, als Einschießen nur mit dem Schalter", () => {
    // zehn Zehner: hielte jeden Rekord der Ergebnisse, wenn er zählte
    const probeMatch = card(
      "probe-match",
      107,
      Array.from({ length: 10 }, () => 109),
      {
        probe: true,
        kind: "competition",
      }
    )
    const cards = [...CARDS, probeMatch]
    const projected = cards.map(projectCard)
    const warmup = projected.map((c) =>
      c.id === "probe-match" ? { ...c, warmup: true as const } : c
    )
    const holders = (records: ReturnType<typeof projectedRecords>) =>
      Object.values(records.bestCard).map((ref) => ref.cardId)
    for (const kind of [undefined, "competition"] as const) {
      const counted = projectedRecords(projected, "decimal", { kind })
      expect(holders(counted)).toContain("probe-match")
      expect(counted).toEqual(periodRecords(cards, "decimal", { kind, includeProbeOnly: true }))
      expect(holders(projectedRecords(warmup, "decimal", { kind }))).not.toContain("probe-match")
      expect(holders(projectedRecords(warmup, "decimal", { kind, includeWarmup: true }))).toContain(
        "probe-match"
      )
    }
    const view = { kind: "competition" as const, warmup: true }
    expect(recordsInView({ kind: "competition" }, { kind: "competition" })).toBe(true)
    expect(recordsInView(view, { kind: "competition" })).toBe(false)
    expect(recordsInView(view, { kind: "competition", includeWarmup: true })).toBe(true)
    expect(recordsInView(view, { kind: "training", includeWarmup: true })).toBe(false)
  })

  it("eine Scheibe, die nicht zählt, fehlt in Werten, Rekorden und Ø, auch mit `includeWarmup`", () => {
    // zehn Zehner: hielte jeden Rekord der Ergebnisse, wenn sie zählte
    const best = card(
      "best",
      108,
      Array.from({ length: 10 }, () => 109)
    )
    const cards = [...CARDS, best]
    const projected = cards.map(projectCard)
    const excluded = projected.map((c) => (c.id === "best" ? { ...c, excluded: true as const } : c))
    const holders = (records: ReturnType<typeof projectedRecords>) =>
      Object.values(records.bestCard).map((ref) => ref.cardId)
    const mean = metricByKey("result.decimalMean")!
    for (const scoring of ["decimal", "rings"] as const) {
      expect(holders(projectedRecords(projected, scoring))).toContain("best")
      for (const includeWarmup of [false, true]) {
        const ids = projectedValues(excluded, mean, scoring, { includeWarmup }).map((v) => v.id)
        expect(ids).not.toContain("best")
        expect(ids.length).toBeGreaterThan(0)
        const records = projectedRecords(excluded, scoring, { includeWarmup })
        expect(holders(records)).not.toContain("best")
        expect(records).toEqual(
          projectedRecords(CARDS.map(projectCard), scoring, { includeWarmup })
        )
      }
      expect(pooledMean(excluded, scoring)).toBe(pooledMean(CARDS.map(projectCard), scoring))
    }
    expect(recordsInView({ kind: "training", excluded: true }, {})).toBe(false)
    expect(recordsInView({ kind: "training", excluded: true }, { includeWarmup: true })).toBe(false)
    expect(recordsInView({ kind: "training", excluded: false }, {})).toBe(true)
  })

  it("die Version ändert sich mit jeder Kennzahl-Version", () => {
    const base = projectionVersion(METRICS)
    expect(base).toMatch(/^p\d+-[0-9a-f]{8}$/)
    expect(projectionVersion(METRICS)).toBe(base)
    const bumped = METRICS.map((m, i) => (i === 0 ? { ...m, version: m.version + 1 } : m))
    expect(projectionVersion(bumped)).not.toBe(base)
    expect(cardProjection(CARDS[0]).version).toBe(base)
  })

  it("unabhängig von der Folge, in der die Schüsse kommen (Abgabefolge zählt)", () => {
    for (const c of CARDS) {
      const shuffled = [...c.shots].reverse()
      for (let i = 0; i < shuffled.length; i += 3) shuffled.push(...shuffled.splice(i, 1))
      expect(cardProjection({ ...c, shots: shuffled }, LP_10M), c.id).toEqual(
        cardProjection(c, LP_10M)
      )
    }
  })

  it("Version und Ausgabe hängen zusammen: Ändert sich die Ausgabe, muss die Version steigen", () => {
    // die Lagen gehören dazu: Sie werden mit derselben Version gespeichert; mit Scheibenbild, damit der Ringverlust
    // im Fingerabdruck steckt
    const json = JSON.stringify(
      CARDS.map((c) => ({
        ...cardProjection(c, LP_10M),
        version: undefined,
        marks: cardMarks(c.shots),
      }))
    )
    const output = `${json.length}-${fnv1a(json)}`
    // Wird dieser Test rot, rechnet die Projektion anders als die gespeicherten: PROJECTION_VERSION (oder die
    // `version` der geänderten Kennzahl) erhöhen, damit `refreshProjections` sie neu rechnet, dann beide Werte setzen.
    expect({ version: projectionVersion(), output }).toEqual({
      version: "p10-2c317885",
      output: "119459-ae4fecc4",
    })
  })

  it("Umfang und Merkmale der Projektion", () => {
    const probe = cardProjection(special[0])
    expect(probe).toMatchObject({ probeOnly: true, suspicious: false, printedShots: 10 })
    expect(cardProjection(special[2]).suspicious).toBe(true)
  })
})

describe("Ringverlust in der Projektion", () => {
  const at = (seq: number, xUm: number, yUm: number): MetricShot => {
    const score = scoreFromCoordinates(LP_10M, xUm, yUm)
    return {
      seq,
      xUm,
      yUm,
      decimalTenths: score.decimalTenths,
      ring: score.ring,
      innerTen: score.innerTen,
      firedAtMs: seq * 50_000,
      kind: "match",
      series: 1,
    }
  }
  // um die Mitte symmetrisch: zwei Treffer 3,3 mm daneben (10,5), zwei 9,3 mm (9,8), zusammen 40,6 und 38 Ringe.
  // Um den Schwerpunkt der übrigen verschoben liegt jeder um ein Drittel weiter außen: 4,4 mm (10,4) und 12,4 mm
  // (9,4), zusammen 39,6 und 38 Ringe.
  const symmetric: PeriodCard = {
    id: "symmetrisch",
    startedAtMs: 0,
    kind: "training",
    complete: true,
    shots: [at(1, 3300, 0), at(2, -3300, 0), at(3, 0, 9300), at(4, 0, -9300)],
  }

  it("Handwerte: Lage und Streuung in Zehnteln und ganzen Ringen, als ganze Zahlen", () => {
    // zum Höchstwert 43,6 fehlen 3,0 und 2 Ringe: die Lage −1,0 (Zentrieren kostet), die Streuung 4,0 und 2 Ringe
    expect(cardProjection(symmetric, LP_10M).ringLoss).toEqual({
      n: 4,
      position: [-10, 0],
      spread: [40, 2],
    })
  })

  it("ohne Scheibenbild und ohne Lage jedes Wertungsschusses kein Ringverlust", () => {
    expect(cardProjection(symmetric).ringLoss).toBeNull()
    expect(cardProjection(symmetric, null).ringLoss).toBeNull()
    const partial = {
      ...symmetric,
      shots: symmetric.shots.map((s, i) => (i === 2 ? { ...s, xUm: null, yUm: null } : s)),
    }
    // Lage und Streuung über die übrigen drei gäbe es, aber keine Summe über die ganze Scheibe (SF-07)
    expect(ringLossSplit(partial.shots, LP_10M)).toMatchObject({ n: 3, total: null })
    expect(cardProjection(partial, LP_10M).ringLoss).toBeNull()
    expect(cardProjection(EMPTY, LP_10M).ringLoss).toBeNull()
    expect(cardProjection(TOTAL_RINGS, LP_10M).ringLoss).toBeNull()
  })

  it("Lage und Streuung ergeben zusammen den Ringverlust der Scheibe, nur Probe wie Wertung", () => {
    let withLoss = 0
    for (const c of CARDS) {
      const loss = cardProjection(c, LP_10M).ringLoss
      const split = ringLossSplit(asOnPrintout(c.shots), LP_10M)
      if (!split?.total) {
        expect(loss, c.id).toBeNull()
        continue
      }
      withLoss++
      expect(loss?.n, c.id).toBe(split.n)
      expect((loss!.position[0] + loss!.spread[0]) / 10, c.id).toBe(split.total.decimal)
      expect(loss!.position[1] + loss!.spread[1], c.id).toBe(split.total.rings)
      expect(loss!.position.concat(loss!.spread).every(Number.isInteger), c.id).toBe(true)
    }
    expect(withLoss).toBeGreaterThanOrEqual(generated.length)
    expect(cardProjection(special[0], LP_10M).ringLoss?.n).toBe(10)
  })
})

describe("Serien in der Projektion", () => {
  const fromShots = (shots: readonly MetricShot[]) => {
    const rings = seriesCurve(asOnPrintout(shots), "rings")
    const decimal = seriesCurve(asOnPrintout(shots), "decimal")
    const sigma = new Map(
      seriesSigma(asOnPrintout(shots)).map((item) => [item.series, item.sigmaMm])
    )
    return rings.map((point, i) => ({
      series: point.series,
      shots: point.shots,
      rings: point.total,
      decimal: decimal[i].total,
      sigmaMm: sigma.get(point.series) ?? null,
    }))
  }

  it("σ je Serie wie unter der Scheibe (P5), roh in mm", () => {
    const match = special.find((c) => c.id === "match") as PeriodCard
    const series = cardProjection(match).series ?? []
    const sigma = seriesSigma(asOnPrintout(match.shots))
    expect(series.map((s) => s.sigmaMm)).toEqual(sigma.map((s) => s.sigmaMm))
    expect(series[0].sigmaMm).not.toBeNull()
  })

  it("aus den Schüssen wie unter der Scheibe, in beiden Wertungen", () => {
    const match = special.find((c) => c.id === "match") as PeriodCard
    const series = cardProjection(match).series
    expect(series).toHaveLength(4)
    expect(series).toEqual(fromShots(match.shots))
    expect(series?.[0]).toMatchObject({ series: 1, shots: 10 })
    expect(series?.[0].decimal).not.toBeNull()
  })

  it("nur Probe: die Probe wie Wertung", () => {
    const probe = special[0]
    expect(cardProjection(probe).series).toEqual(fromShots(probe.shots))
    expect(cardProjection(probe).series).toHaveLength(1)
  })

  it("ohne Schüsse aus den Serien-Summen, eine fehlende Wertung bleibt null", () => {
    expect(cardProjection(SERIES_TENTHS).series).toEqual([
      { series: 1, shots: 10, rings: null, decimal: 98.4, sigmaMm: null },
      { series: 2, shots: 10, rings: null, decimal: 99.1, sigmaMm: null },
      { series: 3, shots: 10, rings: null, decimal: 97.7, sigmaMm: null },
      { series: 4, shots: 10, rings: null, decimal: 100.2, sigmaMm: null },
    ])
  })

  it("Schüsse gehen vor Summen; nur ein Gesamtergebnis oder keine Werte: keine Serien", () => {
    expect(cardProjection(CASCADE).series).toEqual(fromShots(CASCADE.shots))
    expect(cardProjection(CASCADE).series?.[0]).toMatchObject({ rings: 94, decimal: null })
    expect(cardProjection(TOTAL_RINGS).series).toEqual([])
    expect(cardProjection(EMPTY).series).toEqual([])
  })
})

describe("Werte der Schüsse in der Projektion", () => {
  it("zählt je Schwelle wie shareAtLeast über die Scheibe wie am Ausdruck, in beiden Wertungen", () => {
    for (const c of CARDS) {
      const values = cardProjection(c).shotValues
      expect(values, c.id).toBeDefined()
      for (const scoring of ["rings", "decimal"] as const)
        for (const tenths of [0, 85, 90, 100]) {
          const live = shareAtLeast(asOnPrintout(c.shots), scoring, tenths)
          expect(
            projectedShotsAtLeast(values!, scoring, tenths),
            `${c.id} ${scoring} ${tenths}`
          ).toEqual(live ? { n: live.n, count: live.count } : { n: 0, count: 0 })
        }
    }
  })

  it("dünn besetzt und aufsteigend, ganze Ringe in Zehnteln", () => {
    const match = special.find((c) => c.id === "match") as PeriodCard
    const values = cardProjection(match).shotValues!
    for (const list of [values.rings, values.decimal]) {
      expect(list.every(([, count]) => count > 0)).toBe(true)
      expect(list.map(([t]) => t)).toEqual([...list.map(([t]) => t)].sort((a, b) => a - b))
    }
    expect(values.rings.every(([t]) => t % 10 === 0)).toBe(true)
  })

  it("die Folge in Abgabefolge, unabhängig von der Folge der Eingabe, ohne Probe neben Wertung", () => {
    const base = card("folge", 1, [94, 87, 101, 99], {
      shot: (i) => ({ seq: [3, 1, 4, 2][i] }),
    })
    // eine Probe vor der Wertung fällt weg wie am Ausdruck
    const withProbe: PeriodCard = {
      ...base,
      shots: [
        ...base.shots,
        { ...base.shots[0], seq: 0, kind: "probe", decimalTenths: 50, ring: 5 },
      ],
    }
    expect(cardProjection(withProbe).shotValues?.sequence).toEqual({
      rings: [80, 90, 90, 100],
      decimal: [87, 99, 94, 101],
    })
  })

  it("fehlt einem Schuss der Wert einer Wertung, ist nur deren Folge null", () => {
    const gap = card("lücke", 1, [94, 87, 101], {
      shot: (i) => (i === 1 ? { decimalTenths: null } : {}),
    })
    expect(cardProjection(gap).shotValues?.sequence).toEqual({
      rings: [90, 80, 100],
      decimal: null,
    })
  })

  it("nur Probe zählt wie Wertung, auch in der Folge", () => {
    const probe = card("probe", 1, [94, 87], { probe: true })
    expect(cardProjection(probe).shotValues?.sequence).toEqual({
      rings: [90, 80],
      decimal: [94, 87],
    })
  })

  it("aus Summen ohne Werte der Schüsse", () => {
    expect(cardProjection(SERIES_TENTHS).shotValues).toBeUndefined()
    expect(cardProjection(TOTAL_RINGS).shotValues).toBeUndefined()
  })
})

describe("projectCard", () => {
  it("Merkmale der Scheibe und ihre Projektion; die amtliche Wertung nur, wenn sie bekannt ist", () => {
    const official = { ...special[4], official: "rings" as const, flags: ["x"] }
    expect(projectCard(official)).toEqual({
      id: "match",
      startedAtMs: official.startedAtMs,
      kind: "competition",
      complete: true,
      flags: ["x"],
      official: "rings",
      projection: cardProjection(official),
    })
    expect(projectCard(special[0])).not.toHaveProperty("official")
    expect(projectCard(special[0]).flags).toEqual([])
  })
})

describe("Lagen für die kleinen Scheiben", () => {
  const shot = (over: Partial<MetricShot>): MetricShot => ({
    seq: 1,
    xUm: 0,
    yUm: 0,
    decimalTenths: 100,
    ring: 10,
    innerTen: false,
    firedAtMs: 0,
    kind: "match",
    series: 1,
    ...over,
  })

  it("wie am Ausdruck, in Abgabefolge, auf 10 µm, ohne Lage weg, ohne Wert ohne Ring", () => {
    const marks = cardMarks([
      shot({ seq: 3, xUm: 1234, yUm: -5675, ring: 9 }),
      shot({ seq: 1, xUm: -4, yUm: 6, ring: 10 }),
      shot({ seq: 2, xUm: null, yUm: null }),
      shot({ seq: 4, xUm: 100, yUm: 200, ring: null, decimalTenths: null }),
      shot({ seq: 5, xUm: 999, yUm: 999, kind: "probe", series: null }),
    ])
    expect(marks).toEqual([
      [0, 1, 10],
      [123, -567, 9],
      [10, 20, null],
    ])
    expect(markShots(marks)).toEqual([
      { xUm: 0, yUm: 10, ring: 10 },
      { xUm: 1230, yUm: -5670, ring: 9 },
      { xUm: 100, yUm: 200, ring: null },
    ])
  })

  it("ohne verdächtige Schüsse; Schüsse über der Soll-Zahl bleiben (SF-15, SF-08)", () => {
    const marks = cardMarks([
      shot({ seq: 1, xUm: 1000, yUm: 0, ring: 10 }),
      shot({ seq: 2, xUm: 0, yUm: 0, ring: 9, decimalTenths: 95, flags: [FLAG_SUSPICIOUS] }),
      shot({ seq: 3, xUm: 2000, yUm: 0, ring: 10 }),
      shot({ seq: 4, xUm: 300, yUm: 300, ring: 0, decimalTenths: 0, flags: [FLAG_OVER_TARGET] }),
    ])
    expect(marks).toEqual([
      [100, 0, 10],
      [200, 0, 10],
      [30, 30, 0],
    ])
  })

  it("nur Probe zeigt die Probe; an den erzeugten Scheiben höchstens 5 µm neben der Lage", () => {
    expect(cardMarks(special[0].shots)).toHaveLength(10)
    for (const c of generated) {
      const shown = inShotOrder(asOnPrintout(c.shots))
      const drawn = markShots(cardMarks(c.shots))
      expect(drawn).toHaveLength(shown.length)
      drawn.forEach((mark, i) => {
        expect(Math.abs(mark.xUm - (shown[i].xUm as number))).toBeLessThanOrEqual(5)
        expect(Math.abs(mark.yUm - (shown[i].yUm as number))).toBeLessThanOrEqual(5)
        expect(mark.ring).toBe(shown[i].ring)
      })
    }
  })
})

describe("Umfang und Ø über mehrere Scheiben aus der Projektion", () => {
  it("projectedVolume wie trainingVolume", () => {
    const week = (ms: number) => String(Math.floor(ms / (7 * DAY)))
    const day = (ms: number) => String(Math.floor(ms / DAY))
    expect(projectedVolume(PROJECTED, week, day)).toEqual(trainingVolume(CARDS, week, day))
  })

  it.each(["decimal", "rings"] as const)(
    "pooledMean wie computeMetric über die Schüsse zusammen (%s)",
    (scoring) => {
      const metric = inScoring(metricByKey("result.decimalMean")!, scoring)
      const groups = [CARDS, generated.slice(0, 3), special, [special[0]], [special[3], special[5]]]
      for (const group of groups) {
        const shots = group.flatMap((c) => [...asOnPrintout(c.shots)])
        expect(pooledMean(group.map(projectCard), scoring)).toBe(computeMetric(metric, shots))
      }
      expect(pooledMean([], scoring)).toBeNull()
    }
  )
})

describe("Ringverlust über mehrere Scheiben", () => {
  // 40 Schuss: Lage 3,0 und 2 Ringe, Streuung 48,0 und 46 Ringe; 30 Schuss: Lage −1,2 und 0, Streuung 40,2 und 38
  const forty = { n: 40, position: [30, 2], spread: [480, 46] } satisfies ProjectedRingLoss
  const thirty = { n: 30, position: [-12, 0], spread: [402, 38] } satisfies ProjectedRingLoss

  it("Handwerte: die Summen über alle Schüsse, je Wertung", () => {
    expect(pooledRingLoss([forty, thirty], "decimal")).toEqual({
      cards: 2,
      shots: 70,
      position: 1.8,
      spread: 88.2,
    })
    expect(pooledRingLoss([forty, thirty], "rings")).toEqual({
      cards: 2,
      shots: 70,
      position: 2,
      spread: 84,
    })
  })

  it("in Zehnteln gerechnet und erst am Ende geteilt: keine Reste der Gleitkommazahl", () => {
    const tenth = { n: 10, position: [1, 0], spread: [2, 0] } satisfies ProjectedRingLoss
    expect(pooledRingLoss([tenth, tenth, tenth], "decimal")).toMatchObject({
      position: 0.3,
      spread: 0.6,
    })
  })

  it("Scheiben ohne Ringverlust zählen nicht; ohne eine Scheibe mit Ringverlust null", () => {
    expect(pooledRingLoss([forty, null, undefined], "rings")).toEqual({
      cards: 1,
      shots: 40,
      position: 2,
      spread: 46,
    })
    expect(pooledRingLoss([], "decimal")).toBeNull()
    expect(pooledRingLoss([null, undefined], "rings")).toBeNull()
  })

  it("wie die Summe der Ringverluste der Scheiben aus ihren Schüssen", () => {
    const losses = generated.map((c) => cardProjection(c, LP_10M).ringLoss)
    const splits = generated.map((c) => ringLossSplit(asOnPrintout(c.shots), LP_10M)!)
    const pooled = pooledRingLoss(losses, "rings")
    expect(pooled?.cards).toBe(generated.length)
    expect(pooled?.shots).toBe(splits.reduce((sum, s) => sum + s.n, 0))
    expect((pooled?.position ?? 0) + (pooled?.spread ?? 0)).toBe(
      splits.reduce((sum, s) => sum + s.total!.rings, 0)
    )
  })
})

describe("Grenzfälle der Projektion", () => {
  // eigene Liste, nicht in `special`: Der Fingerabdruck der Ausgabe soll sich nicht ändern, nur weil Fälle dazukommen
  const base = card("rand", 110, [100, 101, 99, 102])
  const EDGE: PeriodCard[] = [
    { ...base, id: "leer", shots: [] },
    {
      ...base,
      id: "ohne-wert",
      shots: base.shots.map((s, i) => (i === 1 ? { ...s, decimalTenths: null, ring: null } : s)),
    },
    {
      ...base,
      id: "ohne-lage",
      shots: base.shots.map((s, i) => (i === 2 ? { ...s, xUm: null, yUm: null } : s)),
    },
    {
      ...base,
      id: "nur-ringe",
      shots: base.shots.map((s) => ({ ...s, decimalTenths: null })),
    },
    {
      ...base,
      id: "probe-ohne-wert",
      shots: base.shots.map((s, i) => ({
        ...s,
        kind: "probe" as const,
        series: null,
        ...(i === 0 ? { decimalTenths: null, ring: null } : {}),
      })),
    },
  ]
  const projected = EDGE.map(projectCard)

  it.each(["decimal", "rings"] as const)(
    "Werte, Rekorde und Ø wie aus den Schüssen (%s)",
    (scoring) => {
      for (const metric of METRICS.filter((m) => m.scopes.includes("card")))
        expect(projectedValues(projected, metric, scoring), metric.key).toEqual(
          cardValues(EDGE, metric, scoring, { includeProbeOnly: true })
        )
      expect(projectedRecords(projected, scoring)).toEqual(
        periodRecords(EDGE, scoring, { includeProbeOnly: true })
      )
      const metric = inScoring(metricByKey("result.decimalMean")!, scoring)
      for (const c of EDGE)
        expect(pooledMean([projectCard(c)], scoring), c.id).toBe(
          computeMetric(metric, [...asOnPrintout(c.shots)])
        )
      expect(pooledMean(projected, scoring)).toBe(
        computeMetric(
          metric,
          EDGE.flatMap((c) => [...asOnPrintout(c.shots)])
        )
      )
    }
  )

  it("Schusszahl, Umfang und Lagen", () => {
    for (const [i, c] of EDGE.entries()) {
      expect(projected[i].projection.printedShots, c.id).toBe(asOnPrintout(c.shots).length)
      const placed = asOnPrintout(c.shots).filter((s) => s.xUm !== null && s.yUm !== null)
      expect(cardMarks(c.shots), c.id).toHaveLength(placed.length)
    }
    // die leere ist nicht nur Probe: Sie wartet auf ihre Werte
    expect(projected.map((c) => c.projection.probeOnly)).toEqual([false, false, false, false, true])
    const week = (ms: number) => String(Math.floor(ms / (7 * DAY)))
    const day = (ms: number) => String(Math.floor(ms / DAY))
    expect(projectedVolume(projected, week, day)).toEqual(trainingVolume(EDGE, week, day))
    expect(cardMarks(EDGE[1].shots)[1]).toEqual([10, 0, null])
  })
})

describe("Projektion von Scheiben mit Angaben ohne Einzelschüsse ([[adr-033]])", () => {
  // eigene Liste, nicht in `CARDS`: Der Fingerabdruck der Ausgabe hängt nicht an neuen Fällen
  const projected = SUMS.map(projectCard)
  const week = (ms: number) => String(Math.floor(ms / (7 * DAY)))
  const day = (ms: number) => String(Math.floor(ms / DAY))
  const detailOf = (c: PeriodCard) => cardProjection(c).detail

  it.each(["decimal", "rings"] as const)(
    "Werte, Rekorde und Umfang wie aus den Angaben (%s)",
    (scoring) => {
      const all = { includeProbeOnly: true }
      for (const metric of METRICS.filter((m) => m.scopes.includes("card")))
        expect(projectedValues(projected, metric, scoring), metric.key).toEqual(
          cardValues(SUMS, metric, scoring, all)
        )
      expect(projectedRecords(projected, scoring)).toEqual(periodRecords(SUMS, scoring, all))
      expect(projectedVolume(projected, week, day)).toEqual(trainingVolume(SUMS, week, day))
    }
  )

  it("Ø je Schuss über ein Gesamtergebnis und Schüsse zusammen: 465 Ringe auf 50 Schuss", () => {
    expect(pooledMean([TOTAL_RINGS, SHOTS_RINGS].map(projectCard), "rings")).toBe(9.3)
  })

  it("eine Scheibe ohne Werte: leer, aber nicht nur Probe", () => {
    expect(cardProjection(EMPTY)).toMatchObject({
      probeOnly: false,
      printedShots: 0,
      values: {},
      records: { decimal: null, rings: null },
      detail: { rings: null, tenths: null, positions: 0, times: 0, center: null },
    })
  })

  it("die Grundlage nennt, woher Ergebnis und Mitte kommen", () => {
    expect(detailOf(TOTAL_RINGS)).toMatchObject({ rings: "total", tenths: null })
    expect(cardProjection(TOTAL_RINGS).printedShots).toBe(40)
    expect(detailOf(SERIES_TENTHS)?.tenths).toBe("series")
    expect(detailOf(CASCADE)).toMatchObject({ rings: "shots", tenths: "series" })
    expect(detailOf(CENTER_TOTAL)?.center).toEqual({
      xUm: 1200,
      yUm: -500,
      n: 40,
      from: "summary",
    })
    const measured = card("gemessen", 1, [100, 101, 99, 102])
    const projection = cardProjection(measured)
    expect(projection.detail?.center?.from).toBe("shots")
    expect(projection.detail?.center?.n).toBe(projection.values["group.mpiDistance"]?.n)
    expect(projection.detail).toMatchObject({
      rings: "shots",
      tenths: "shots",
      positions: 4,
      times: 4,
    })
  })

  it("Mitten mehrerer Scheiben gewichtet mit ihrer Schusszahl", () => {
    const shots: ProjectedCard = {
      ...projectCard(EMPTY),
      projection: {
        ...cardProjection(EMPTY),
        detail: {
          rings: null,
          tenths: null,
          positions: 10,
          times: 0,
          center: { xUm: -1000, yUm: 2000, n: 10, from: "shots" },
        },
      },
    }
    const pooled = pooledCenter(
      [projectCard(CENTER_TOTAL), shots].map((c) => c.projection.detail?.center)
    )
    expect(pooled).toMatchObject({ xUm: 760, n: 50, summaryShots: 40 })
    expect(pooled?.yUm ?? null).not.toBeNull()
    expect(pooled?.yUm).toBe(0)
    expect(pooledCenter([projectCard(EMPTY).projection.detail?.center])).toBeNull()
  })
})

describe("Übliche Schusszahl aus den Projektionen", () => {
  const NOW = 500 * DAY
  const tens = (count: number) => Array.from({ length: count }, () => 100)
  const forty = [card("a", 400, tens(40)), card("b", 410, tens(40))]
  const twenty = [
    card("c", 420, tens(20), { kind: "competition" }),
    card("d", 430, tens(20), { kind: "competition" }),
    card("e", 440, tens(20), { kind: "competition" }),
  ]
  const project = (cards: readonly PeriodCard[], mark: Partial<ProjectedCard> = {}) =>
    cards.map((c) => ({ ...projectCard(c), ...mark }))

  it("über alle Arten: die häufigste Schusszahl und Serienlänge der Scheiben, die zählen", () => {
    for (const scoring of ["decimal", "rings"] as const) {
      expect(projectedUsual(project(forty), scoring, NOW)).toEqual({ shots: 40, series: 10 })
      // drei Wettkämpfe zu 20 gegen zwei Trainings zu 40: Die Art teilt nicht
      expect(projectedUsual(project([...forty, ...twenty]), scoring, NOW).shots).toBe(20)
    }
    expect(projectedUsual([], "decimal", NOW)).toEqual({ shots: null, series: null })
  })

  it("das Fenster endet heute und reicht 365 Tage zurück", () => {
    const cards = project([...forty, ...twenty])
    // ein Jahr nach der letzten Scheibe zu 40 liegen nur noch die zu 20 im Fenster, davor beide
    expect(projectedUsual(cards, "decimal", 410 * DAY + USUAL_WINDOW_MS).shots).toBe(20)
    const late = [...project(forty), ...project(twenty.slice(0, 1))]
    expect(projectedUsual(late, "decimal", 410 * DAY + USUAL_WINDOW_MS).shots).toBe(40)
    expect(projectedUsual(late, "decimal", 411 * DAY + USUAL_WINDOW_MS).shots).toBe(20)
  })

  it("Einschießen nur mit dem Schalter, eine Scheibe, die nicht zählt, nie; ohne Rekorde keine Stimme", () => {
    const warmup = [...project(forty), ...project(twenty, { warmup: true })]
    expect(projectedUsual(warmup, "decimal", NOW).shots).toBe(40)
    expect(projectedUsual(warmup, "decimal", NOW, { includeWarmup: true }).shots).toBe(20)
    const excluded = [...project(forty), ...project(twenty, { excluded: true })]
    expect(projectedUsual(excluded, "decimal", NOW).shots).toBe(40)
    expect(projectedUsual(excluded, "decimal", NOW, { includeWarmup: true }).shots).toBe(40)
    // neu gewertet: zählt nicht für Rekorde, also auch nicht hier
    const rescored = [...project(forty), ...project(twenty, { flags: ["neu-gewertet"] })]
    expect(projectedUsual(rescored, "decimal", NOW).shots).toBe(40)
  })
})
