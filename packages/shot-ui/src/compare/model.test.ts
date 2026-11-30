import type { PatternCard, PeriodCard } from "@vereinsheim/shot-core/analysis"
import { describe, expect, it } from "vitest"

import { item, marksOf, periodCard } from "../period/testSeason"
import { cardCompareModel, groupCompareModel } from "./model"
import { KIND_NAMES } from "./words"

/** `n` Scheiben zu 10 Schuss mit gleichem Wert, Lagen nebeneinander */
const cardsOf = (prefix: string, n: number, tenths: number, firstDay = 0) =>
  Array.from({ length: n }, (_, i) =>
    periodCard(`${prefix}${i}`, firstDay + i, [tenths, tenths - 1, tenths + 1, tenths, tenths], {
      spreadUm: 200 + 10 * i,
    })
  )

const positionsOf = (cards: readonly PeriodCard[]): PatternCard[] => {
  const marks = marksOf(cards)
  return cards.map((card) => ({
    id: card.id,
    atMs: card.startedAtMs,
    points: marks.get(card.id) ?? [],
  }))
}

const group = (a: readonly PeriodCard[], b: readonly PeriodCard[], extra = {}) =>
  groupCompareModel({
    type: "kind",
    a: a.map(item),
    b: b.map(item),
    positions: positionsOf([...a, ...b]),
    scoring: "decimal",
    includeWarmup: false,
    names: KIND_NAMES,
    shared: 0,
    ...extra,
  })

describe("groupCompareModel", () => {
  const strong = cardsOf("a", 6, 104)
  const weak = cardsOf("b", 6, 90, 10)

  it("A höher: Δ = A − B, Einheit die Scheibe, Seiten gezählt", () => {
    const model = group(strong, weak)
    expect(model.unit).toBe("card")
    expect(model.result.comparison?.verdict).toBe("higher")
    expect(model.result.comparison?.delta).toBeCloseTo(1.4, 9)
    expect(model.result.a).toBeCloseTo(10.4, 9)
    expect(model.result.b).toBeCloseTo(9, 9)
    expect(model.a).toMatchObject({ name: "Wettkampf", cards: 6, shots: 30, withoutPosition: 0 })
    expect(model.metrics.map((row) => row.key)).toContain("group.sigma")
  })

  it("Gegenprobe: A und B getauscht, dann kippt das Vorzeichen", () => {
    const model = group(weak, strong)
    expect(model.result.comparison?.verdict).toBe("lower")
    expect(model.result.comparison?.delta).toBeCloseTo(-1.4, 9)
  })

  it("unter fünf Scheiben je Seite: kein Test", () => {
    expect(group(strong.slice(0, 4), weak).result.comparison?.test).toBeNull()
  })

  it("ein Training nur aus Probe zählt immer, Einschießen nur mit dem Schalter", () => {
    const probe = periodCard("p", 3, [100, 100, 100], { probe: true })
    expect(group([...strong, probe], weak).a.cards).toBe(7)
    const warmup = { a: [...strong.map(item), { ...item(probe), warmup: true as const }] }
    expect(group([...strong, probe], weak, warmup).a.cards).toBe(6)
    expect(group([...strong, probe], weak, { ...warmup, includeWarmup: true }).a.cards).toBe(7)
  })

  it("eine Scheibe ohne Lagen zählt im Ergebnis, nicht im Bild", () => {
    const model = groupCompareModel({
      type: "periods",
      a: strong.map(item),
      b: weak.map(item),
      // die erste mit gelesenen, leeren Lagen; die zweite fehlt (über der Obergrenze nicht gelesen)
      positions: [
        { id: strong[0].id, atMs: strong[0].startedAtMs, points: [] },
        ...positionsOf([...strong.slice(2), ...weak]),
      ],
      scoring: "decimal",
      includeWarmup: false,
      names: KIND_NAMES,
      shared: 2,
    })
    expect(model.a.withoutPosition).toBe(1)
    expect(model.result.comparison?.a.n).toBe(6)
    // 4 Scheiben zu 5 Schuss mit Lage: unter 50 Schuss die Punkte
    expect(model.picture.style).toBe("dots")
    if (model.picture.a.kind === "dots") expect(model.picture.a.points).toHaveLength(20)
    expect(model.shared).toBe(2)
  })

  it("Werte über alle Schüsse: eine kurze Scheibe zählt weniger (ADR-034)", () => {
    const withShort = [...cardsOf("a", 5, 100), periodCard("k", 20, [109])]
    const model = group(withShort, weak)
    // 25 Schuss zu 10,0 und einer zu 10,9: 260,9/26, nicht 10,15 wie das Mittel der Scheiben
    expect(model.result.a).toBeCloseTo(260.9 / 26, 9)
    expect(model.result.comparison?.a.mean).toBeCloseTo(260.9 / 26, 9)
    expect(["shots", "evenings"]).toContain(model.result.comparison?.basis)
  })

  it("die Lage über alle Schüsse der Scheiben mit Lage", () => {
    const model = group(strong, weak)
    expect(model.position?.a.n).toBe(6)
    const points = positionsOf(strong).flatMap((card) => card.points)
    const meanX = points.reduce((sum, p) => sum + p.xUm, 0) / points.length
    expect(model.position?.a.center.xUm).toBeCloseTo(meanX, 9)
  })
})

describe("cardCompareModel", () => {
  const a = periodCard(
    "a",
    1,
    Array.from({ length: 20 }, () => 104)
  )
  const b = periodCard(
    "b",
    2,
    Array.from({ length: 20 }, () => 90)
  )
  const model = cardCompareModel({
    a,
    b,
    scoring: "decimal",
    names: {
      a: { name: "A", at: "am 29.09.", short: "29.09." },
      b: { name: "B", at: "am 28.09.", short: "28.09." },
    },
  })

  it("Schuss für Schuss: Einheit der Schuss, die Werte der Scheiben", () => {
    expect(model.unit).toBe("shot")
    expect(model.result.a).toBeCloseTo(10.4, 9)
    expect(model.result.b).toBeCloseTo(9, 9)
    expect(model.result.comparison?.a.n).toBe(20)
    expect(model.result.comparison?.verdict).toBe("higher")
    expect(model.a).toMatchObject({ cards: 1, shots: 20, withoutPosition: 0 })
  })

  it("die übrigen Kennzahlen ohne Vergleich, das Bild mit Punkten", () => {
    expect(model.metrics.every((row) => row.comparison === null)).toBe(true)
    expect(model.picture.style).toBe("dots")
  })
})

describe("Vergleichen ohne Einzelschüsse", () => {
  const SERIES = {
    series: [1, 2, 3, 4].map((series) => ({ series, shots: 10, rings: 96, decimalTenths: 1000 })),
    total: null,
    center: null,
  }
  const names = {
    a: { name: "A", at: "am 29.09.", short: "29.09." },
    b: { name: "B", at: "am 28.09.", short: "28.09." },
  }
  const measured = periodCard(
    "m",
    2,
    Array.from({ length: 20 }, () => 95)
  )

  it("zwei Scheiben, A aus Serien-Summen: kein Vergleich Schuss für Schuss, das Ergebnis aus den Summen", () => {
    const model = cardCompareModel({
      a: { ...periodCard("s", 1, []), sums: SERIES },
      b: measured,
      scoring: "decimal",
      names,
      provenance: { a: "entered" },
    })
    expect(model.result.a).toBeCloseTo(10, 9)
    expect(model.result.comparison).toBeNull()
    expect(model.a).toMatchObject({ reason: "nur Serien-Summen", withoutValues: 0 })
    expect(model.b.reason).toBeNull()
  })

  it("Serien nur in ganzen Ringen, verglichen in Zehnteln: der Grund nennt beides", () => {
    const rings = {
      ...SERIES,
      series: SERIES.series.map((s) => ({ ...s, decimalTenths: null })),
    }
    const model = cardCompareModel({
      a: { ...periodCard("r", 1, []), sums: rings },
      b: measured,
      scoring: "decimal",
      names,
      provenance: { a: "entered" },
    })
    expect(model.a.reason).toBe("nur Serien-Summen · ohne Zehntel")
  })

  it("A wartet auf die Anlage: ohne Werte, nicht ohne Lage", () => {
    const model = cardCompareModel({
      a: periodCard("w", 1, []),
      b: measured,
      scoring: "decimal",
      names,
      provenance: { a: "printout" },
    })
    expect(model.a).toMatchObject({
      withoutValues: 1,
      withoutPosition: 0,
      reason: "wartet auf die Anlage",
    })
  })

  it("Gruppe mit einer wartenden und zwei aus Summen: eine ohne Werte, zwei ohne Lage", () => {
    const sums = [1, 2].map((i) => ({ ...periodCard(`s${i}`, 20 + i, []), sums: SERIES }))
    const waiting = periodCard("w", 23, [])
    const model = group([...cardsOf("a", 3, 104), ...sums, waiting], cardsOf("b", 5, 90, 30))
    expect(model.a).toMatchObject({ cards: 6, withoutValues: 1, withoutPosition: 2 })
  })

  it("je Zeile die Grundlage jeder Seite: wie viele Scheiben zählen und warum die übrigen nicht", () => {
    const sums = [1, 2].map((i) => ({ ...periodCard(`s${i}`, 20 + i, []), sums: SERIES }))
    const model = group([...cardsOf("a", 3, 104), ...sums], cardsOf("b", 5, 90, 30))
    // der Ø zählt die Summen mit, die Streuung braucht Lagen je Schuss
    expect(model.result.basis).toEqual({
      a: { counted: 5, of: 5, missing: [] },
      b: { counted: 5, of: 5, missing: [] },
    })
    expect(model.spread.basis?.a).toEqual({
      counted: 3,
      of: 5,
      // derselbe Grund wie an der Kachel im Fortschritt
      missing: [{ reason: "noPositions", count: 2 }],
    })
    expect(model.spread.basis?.b).toEqual({ counted: 5, of: 5, missing: [] })
    // jede Kennzahl trägt sie, auch die übrigen Zeilen
    for (const row of model.metrics) expect(row.basis, row.key).not.toBeNull()
    // dieselbe Grundlage wie die Kachel im Fortschritt
    const sigma = model.metrics.find((row) => row.key === "group.sigma")
    expect(sigma?.basis).toEqual(model.spread.basis)
  })

  it("zwei Scheiben tragen keine Grundlage über Scheiben", () => {
    const model = cardCompareModel({ a: measured, b: measured, scoring: "decimal", names })
    expect(model.result.basis).toBeNull()
    for (const row of model.metrics) expect(row.basis, row.key).toBeNull()
  })
})
