import type { PeriodCard } from "@vereinsheim/shot-core/analysis"
import { projectedRecords } from "@vereinsheim/shot-core/projection"
import { describe, expect, it } from "vitest"

import type { ListInputCard } from "../list/evenings"
import { urlFromRoute } from "../nav/routes"
import { NOW, periodCard, projected, TZ } from "../period/testSeason"
import { recordRows, replacedRecordKeys } from "../period/records"
import { startModel } from "./model"

const DAY = 86_400_000
/** Ortszeit MESZ (UTC+2) am Tag `day` im September 2026 */
const at = (day: number, hour: number, minute = 0) => Date.UTC(2026, 8, day, hour - 2, minute)
const lg = (card: PeriodCard): ListInputCard => ({ card: projected(card), family: "lg-freihand" })
const lp = (card: PeriodCard): ListInputCard => ({ card: projected(card), family: "lp-freihand" })
const context = { timeZone: TZ, nowMs: NOW, named: [], scoringOf: () => "decimal" as const }
const model = (cards: ListInputCard[], family: string | null = "lg-freihand") =>
  startModel({ ...context, cards, family })
/** `count` Scheiben vor dem 20. September, je ein Schuss, abwechselnd 10,0 und 10,2 */
const before = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    lg(
      periodCard(`b${i}`, 0, [i % 2 === 0 ? 100 : 102], {
        startedAtMs: at(20, 18) - (count - i) * DAY,
      })
    )
  )

describe("Start: der letzte Abend", () => {
  it("der Abend der neuesten Scheibe, je Familie ein Block in der Folge ihrer ersten Scheibe", () => {
    const m = model([
      lg(periodCard("old", 0, [100], { startedAtMs: at(27, 18) })),
      lp(periodCard("p1", 0, [95], { startedAtMs: at(29, 19) })),
      lg(periodCard("g1", 0, [101], { startedAtMs: at(29, 18) })),
    ])
    expect(m.day).toBe("2026-09-29")
    expect(m.blocks.map((b) => [b.family, b.rows.map((r) => r.id)])).toEqual([
      ["lg-freihand", ["g1"]],
      ["lp-freihand", ["p1"]],
    ])
  })

  it("eine Scheibe vor 4 Uhr gehört zum Abend davor", () => {
    const m = model([
      lg(periodCard("e", 0, [100], { startedAtMs: at(29, 21) })),
      lg(periodCard("late", 0, [100], { startedAtMs: at(30, 1, 30) })),
    ])
    expect(m.day).toBe("2026-09-29")
    expect(m.blocks[0].rows.map((r) => r.id)).toEqual(["e", "late"])
  })

  it("Ø je Schuss über alle Schüsse des Abends, nicht Mittel der Mittel", () => {
    // 4 × 10,0 und 2 × 9,0: (40 + 18) / 6 = 9,667; das Mittel der Mittel wäre 9,5
    const m = model([
      lg(periodCard("x", 0, [100, 100, 100, 100], { startedAtMs: at(29, 18) })),
      lg(periodCard("y", 0, [90, 90], { startedAtMs: at(29, 19) })),
    ])
    expect(m.blocks[0].mean).not.toBeNull()
    expect(m.blocks[0].mean).toBeCloseTo(58 / 6, 9)
    expect(m.blocks[0].shots).toBe(6)
  })

  it("Schnitt der fünf Scheiben vor dem Abend; eine sechste ältere zählt nicht", () => {
    const cards = [
      lg(periodCard("o", 0, [50], { startedAtMs: at(20, 18) })),
      ...[100, 102, 98, 101, 99].map((t, i) =>
        lg(periodCard(`f${i}`, 0, [t], { startedAtMs: at(21 + i, 18) }))
      ),
      lg(periodCard("e", 0, [100], { startedAtMs: at(29, 18) })),
    ]
    expect(model(cards).blocks[0].average).toEqual({ value: 10, n: 5 })
    // unter zehn Scheiben kein Band und kein Urteil
    expect(model(cards).blocks[0].band).toBeNull()
    expect(model(cards).blocks[0].verdict).toBeNull()
    expect(
      model([lg(periodCard("e", 0, [100], { startedAtMs: at(29, 18) }))]).blocks[0].average
    ).toBeNull()
  })

  it("Formband wie im Verlauf des Fortschritts: an der Scheibe des Abends, mit ihr gerechnet", () => {
    // abwechselnd 10,0 und 10,2, dann der Abend: Abweichungen vom Fünferschnitt ± 0,08 und die des Abends; der MAD
    // bleibt 0,08 (Schwankung 1,4826 · 0,08), die Mitte ist der Schnitt der letzten fünf mit dem Abend
    const spread = 1.4826 * 0.08
    const evening = (t: number) =>
      model([...before(12), lg(periodCard("e", 0, [t], { startedAtMs: at(29, 18) }))]).blocks[0]
    const within = evening(101)
    // der Schnitt im Satz bleibt der der fünf Scheiben davor
    expect(within.average?.value).toBeCloseTo(10.12, 9)
    expect(within.band?.low).toBeCloseTo(10.1 - spread, 9)
    expect(within.band?.high).toBeCloseTo(10.1 + spread, 9)
    expect(within.verdict).toBe("within")
    const above = evening(103)
    expect(above.band?.low).toBeCloseTo(10.14 - spread, 9)
    expect(above.verdict).toBe("above")
    const below = evening(99)
    expect(below.band?.high).toBeCloseTo(10.06 + spread, 9)
    expect(below.verdict).toBe("below")
  })

  it("in ganzen Ringen: Zahl und Streifen in Ringen", () => {
    // 9,9 und 10,1: in Zehnteln 10,0 je Schuss, in ganzen Ringen (9 + 10) / 2 = 9,5
    const cards = [lg(periodCard("r", 0, [99, 101], { startedAtMs: at(29, 18) }))]
    const rings = startModel({ ...context, scoringOf: () => "rings", cards, family: null })
      .blocks[0]
    expect(rings.scoring).toBe("rings")
    expect(rings.mean).not.toBeNull()
    expect(rings.mean).toBeCloseTo(9.5, 9)
    expect(rings.strip[0].value).toBeCloseTo(9.5, 9)
    expect(model(cards).blocks[0].mean).toBeCloseTo(10, 9)
  })

  it("jeder Block in der Wertung seiner Familie: Zahl, Streifen, Ø der Zeilen, Rekorde und Form", () => {
    // 9,9 und 10,1: in Zehnteln 10,0 je Schuss, in ganzen Ringen (9 + 10) / 2 = 9,5. Eine Woche davor je eine
    // schwächere Scheibe zu zwei Schuss, damit der Rekord des Abends einen früheren ablöst
    const cards = [
      lg(periodCard("g0", 0, [95, 95], { startedAtMs: at(22, 18) })),
      lp(periodCard("p0", 0, [95, 95], { startedAtMs: at(22, 19) })),
      lg(periodCard("g", 0, [99, 101], { startedAtMs: at(29, 18) })),
      lp(periodCard("p", 0, [99, 101], { startedAtMs: at(29, 19) })),
    ]
    const asked: string[] = []
    const m = startModel({
      ...context,
      scoringOf: (family) => {
        asked.push(family)
        return family === "lg-freihand" ? "rings" : "decimal"
      },
      cards,
      family: "lg-freihand",
    })
    const [lgBlock, lpBlock] = m.blocks
    expect([lgBlock.family, lgBlock.scoring, lpBlock.family, lpBlock.scoring]).toEqual([
      "lg-freihand",
      "rings",
      "lp-freihand",
      "decimal",
    ])
    expect(lgBlock.mean).toBeCloseTo(9.5, 9)
    expect(lgBlock.strip.at(-1)?.value).toBeCloseTo(9.5, 9)
    expect(lgBlock.rows[0].mean).toBeCloseTo(9.5, 9)
    expect(lgBlock.records.find((r) => r.key === "R1:2")?.value).toBe("19 Ringe")
    expect(lpBlock.mean).toBeCloseTo(10, 9)
    expect(lpBlock.rows[0].mean).toBeCloseTo(10, 9)
    expect(lpBlock.records.find((r) => r.key === "R1:2")?.value).toBe("20,0 Ringe")
    // die Form über beide Scheiben in ganzen Ringen: (9 + 9 + 9 + 10) / 4
    expect(m.form?.mean).toBeCloseTo(9.25, 9)
    expect(new Set(asked)).toEqual(new Set(["lg-freihand", "lp-freihand"]))
  })

  it("ein Training nur aus Probe zählt wie Wertung, in der Zahl und im Streifen", () => {
    const m = model([lg(periodCard("p", 0, [100, 102], { startedAtMs: at(29, 18), probe: true }))])
    expect(m.blocks[0].mean).not.toBeNull()
    expect(m.blocks[0].mean).toBeCloseTo(10.1, 9)
    expect(m.blocks[0].shots).toBe(2)
    expect(m.blocks[0].strip.map((x) => x.id)).toEqual(["p"])
  })

  it("Scheiben davor ohne Wert: kein Schnitt, aber auch kein erster Abend", () => {
    const m = model([
      lg(periodCard("x", 0, [], { startedAtMs: at(20, 18) })),
      lg(periodCard("e", 0, [100], { startedAtMs: at(29, 18) })),
    ])
    expect(m.blocks[0].average).toBeNull()
    expect(m.blocks[0].cardsBefore).toBe(1)
  })

  it("Streifen: höchstens 20 Scheiben bis zum Abend, die des Abends markiert", () => {
    const m = model([
      ...before(25),
      lg(periodCard("e1", 0, [100], { startedAtMs: at(29, 18) })),
      lg(periodCard("e2", 0, [101], { startedAtMs: at(29, 19) })),
    ])
    const strip = m.blocks[0].strip
    expect(strip).toHaveLength(20)
    expect(strip.filter((s) => s.tonight).map((s) => s.id)).toEqual(["e1", "e2"])
    expect(strip.at(-1)?.id).toBe("e2")
    // je Scheibe der gleitende Schnitt und das Band an ihrer Stelle, wie im Verlauf des Fortschritts
    // Werte mit Schwankung, damit es ein Band gibt
    const varied = Array.from({ length: 25 }, (_, i) =>
      lg(
        periodCard(`v${i}`, 0, [[100, 103, 98, 101, 104, 99, 102][i % 7]], {
          startedAtMs: at(20, 18) - (25 - i) * DAY,
        })
      )
    )
    const all = model([
      ...varied,
      lg(periodCard("e1", 0, [100], { startedAtMs: at(29, 18) })),
      lg(periodCard("e2", 0, [101], { startedAtMs: at(29, 19) })),
    ]).blocks[0]
    expect(all.strip.every((s) => typeof s.mean === "number")).toBe(true)
    expect(all.strip.at(-1)?.band).toEqual(all.band)
    expect(all.strip.some((s) => s.band !== null)).toBe(true)
    expect(all.strip.every((s) => !s.partial)).toBe(true)
    // die ersten vier Scheiben der Familie: Schnitt über weniger als fünf, gestrichelt
    const few = model([...before(6), lg(periodCard("e", 0, [100], { startedAtMs: at(29, 18) }))])
      .blocks[0]
    expect(few.strip.map((s) => s.partial)).toEqual([true, true, true, true, false, false, false])
  })

  it("neue Rekorde: nur die, deren Scheibe am Abend liegt", () => {
    const m = model([
      lg(periodCard("old2", 0, [104, 104], { startedAtMs: at(20, 18) })),
      lg(periodCard("old1", 0, [100], { startedAtMs: at(21, 18) })),
      lg(periodCard("e", 0, [106], { startedAtMs: at(29, 18) })),
    ])
    const records = m.blocks[0].records
    expect(records.length).toBeGreaterThan(0)
    expect(records.every((r) => r.record.cardId === "e")).toBe(true)
    expect(records.some((r) => r.label === "Bestes Ergebnis, Scheibe zu 1 Schuss")).toBe(true)
  })

  it("neue Rekorde: höchstens fünf in der Folge der Gruppen, der Rest als Zahl mit Weg in den Fortschritt", () => {
    // eine schwächere Scheibe zu vier Schuss davor: Der Abend löst mehr als fünf ihrer Rekorde ab
    const old = periodCard("old", 0, [100, 92, 88, 91], { startedAtMs: at(22, 18) })
    const evening = periodCard("e", 0, [100, 104, 95, 109], { startedAtMs: at(29, 18) })
    const block = model([lg(old), lg(evening)]).blocks[0]
    const rows = recordRows(
      projectedRecords([projected(old), projected(evening)], "decimal"),
      "decimal"
    )
    const before = recordRows(projectedRecords([projected(old)], "decimal"), "decimal")
    const replaced = replacedRecordKeys(rows, before, (id) => id === "e")
    const all = rows.filter((r) => replaced.has(r.key))
    expect(all.length).toBeGreaterThan(5)
    expect(block.records.map((r) => r.key)).toEqual(all.slice(0, 5).map((r) => r.key))
    expect(block.moreRecords).toBe(all.length - 5)
    // der Reiter „Ergebnis“ mit den Rekorden: Die Analyse öffnet sonst mit dem Überblick
    expect(urlFromRoute(block.recordsRoute)).toBe("/progress?family=lg-freihand#result")
    // ein Abend mit höchstens fünf: nichts übrig
    const few = model([
      lg(periodCard("old2", 0, [104, 104], { startedAtMs: at(20, 18) })),
      lg(periodCard("old1", 0, [100], { startedAtMs: at(21, 18) })),
      lg(periodCard("e", 0, [106], { startedAtMs: at(29, 18) })),
    ]).blocks[0]
    expect(few.records.length).toBeGreaterThan(0)
    expect(few.records.length).toBeLessThanOrEqual(5)
    expect(few.moreRecords).toBe(0)
  })

  it("der erste Rekord einer Schusszahl ist kein neuer, auch nicht am ersten Abend", () => {
    const first = model([lg(periodCard("e", 0, [100, 104, 95, 109], { startedAtMs: at(29, 18) }))])
    expect(first.blocks[0].records).toEqual([])
    expect(first.blocks[0].moreRecords).toBe(0)
    // eine Scheibe zu zwei Schuss davor: Die erste Scheibe zu vier Schuss hält ihre Rekorde, löst aber keinen ab (den
    // besten Teiler behält die Scheibe davor)
    const later = model([
      lg(periodCard("old", 0, [80, 80], { startedAtMs: at(22, 18) })),
      lg(periodCard("e", 0, [100, 104, 95, 109], { startedAtMs: at(29, 18) })),
    ]).blocks[0]
    expect(later.records).toEqual([])
    expect(later.moreRecords).toBe(0)
  })

  it("neue Rekorde nur der üblichen Schusszahl und ohne Schusszahl; andere zählen nur im Link", () => {
    // üblich sind zwei Schuss; der Abend hat eine Scheibe zu fünf, davor eine schwächere zu fünf: Der Abend löst jeden
    // Rekord zu fünf Schuss ab, aber keinen ohne Schusszahl (kein Zehner, kein Schuss ab 9, der Teiler der ersten bleibt)
    const before = [
      ...[20, 21, 22].map((day, i) =>
        lg(periodCard(`old${i}`, 0, [100, 100], { startedAtMs: at(day, 18) }))
      ),
      lg(periodCard("old5", 0, [80, 80, 80, 80, 80], { startedAtMs: at(19, 18) })),
    ]
    const long = lg(periodCard("e", 0, [85, 85, 85, 85, 85], { startedAtMs: at(29, 18) }))
    const block = model([...before, long]).blocks[0]
    const rows = recordRows(
      projectedRecords(
        [...before, long].map((c) => c.card),
        "decimal"
      ),
      "decimal"
    )
    // die beste Form (R8) entsteht erst mit der fünften Scheibe am Abend: Sie löst nichts ab und zählt nicht
    expect(rows.find((r) => r.key === "R8")?.record.cardId).toBe("e")
    const replaced = replacedRecordKeys(
      rows,
      recordRows(
        projectedRecords(
          before.map((c) => c.card),
          "decimal"
        ),
        "decimal"
      ),
      (id) => id === "e"
    )
    const all = rows.filter((r) => replaced.has(r.key))
    expect(all.length).toBeGreaterThan(0)
    expect(all.every((r) => r.shots === 5)).toBe(true)
    expect(block.records).toEqual([])
    expect(block.moreRecords).toBe(all.length)
    // dieselbe Scheibe zu zwei Schuss mit dem besten Ergebnis: Ihr Rekord steht da
    const usual = lg(periodCard("e", 0, [105, 105], { startedAtMs: at(29, 18) }))
    const shown = model([...before, usual]).blocks[0]
    expect(shown.records.map((r) => r.key)).toContain("R1:2")
    expect(shown.records.every((r) => r.shots === null || r.shots === 2)).toBe(true)
  })

  it("der Weg zu allen Rekorden trägt keine Wertung: sonst gälte der gemerkte Zeitraum nicht", () => {
    const rings = startModel({
      ...context,
      scoringOf: () => "rings",
      cards: [lg(periodCard("e", 0, [100, 104, 95, 109], { startedAtMs: at(29, 18) }))],
      family: "lg-freihand",
    })
    expect(urlFromRoute(rings.blocks[0].recordsRoute)).toBe("/progress?family=lg-freihand#result")
  })

  it("Form der letzten 90 Tage für die zuletzt gewählte Familie, mit Vergleich; ohne Wahl die des ersten Blocks", () => {
    const cards = [
      lp(periodCard("p", 0, [95], { startedAtMs: at(28, 18) })),
      lg(periodCard("g", 0, [100], { startedAtMs: at(29, 18) })),
    ]
    const form = model(cards, "lp-freihand").form
    expect(form?.family).toBe("lp-freihand")
    expect(form?.mean).toBeCloseTo(9.5, 9)
    expect(urlFromRoute(form!.route)).toBe("/compare?family=lp-freihand")
    expect(model(cards, null).form?.family).toBe("lg-freihand")
  })

  it("ohne Scheiben kein Abend und keine Form", () => {
    expect(model([])).toEqual({ day: null, blocks: [], form: null })
  })
})

describe("Start: Grundlage des Abends", () => {
  it("eine Scheibe vom Ausdruck wartet: die Grundlage nennt sie; ohne sie keine", () => {
    const tonight = [
      lg(periodCard("g1", 0, [101, 99], { startedAtMs: at(29, 18) })),
      lg(periodCard("g2", 0, [100], { startedAtMs: at(29, 19) })),
    ]
    expect(model(tonight).blocks[0].basis).toBeNull()
    const waiting: ListInputCard = {
      ...lg(periodCard("w", 0, [], { startedAtMs: at(29, 20) })),
      provenance: "printout",
    }
    expect(model([...tonight, waiting]).blocks[0].basis).toEqual({
      counted: 2,
      of: 3,
      missing: [{ reason: "waiting", count: 1 }],
    })
  })
})

describe("Start: Einschießen", () => {
  // Einschießen Ø 8,0 (beim Lesen markiert), danach die Wertung Ø 9,5
  const warmup: ListInputCard = {
    card: {
      ...projected(periodCard("e", 0, [80, 80], { startedAtMs: at(29, 18), probe: true })),
      warmup: true,
    },
    family: "lg-freihand",
  }
  const scored = lg(periodCard("w", 0, [95, 95], { startedAtMs: at(29, 19) }))

  it("der Abend zeigt beide Kacheln, rechnet Ø und Grundlage ohne das Einschießen; die Schusszahl zählt beide", () => {
    const block = model([...before(5), warmup, scored]).blocks[0]
    expect(block.rows.map((r) => r.id)).toEqual(["e", "w"])
    expect(block.mean).not.toBeNull()
    expect(block.mean).toBeCloseTo(9.5, 9)
    expect(block.basis).toBeNull()
    expect(block.shots).toBe(4)
    // die Folge der Scheiben (Streifen) und die neuen Rekorde ohne Einschießen
    expect(block.strip.map((p) => p.id)).not.toContain("e")
    expect(block.records.map((r) => r.record.cardId)).not.toContain("e")
  })

  it("ein Abend nur mit Probe zählt wie ein Training", () => {
    const block = model([
      ...before(5),
      lg(periodCard("t", 0, [96, 98], { startedAtMs: at(29, 18), probe: true })),
    ]).blocks[0]
    expect(block.mean).not.toBeNull()
    expect(block.mean).toBeCloseTo(9.7, 9)
    expect(block.strip.map((p) => p.id)).toContain("t")
  })
})

describe("Start: Scheiben, die nicht zählen", () => {
  /** eine Scheibe, die nicht zählt, am 29. September oder an `day` */
  const excluded = (id: string, hour: number, values: number[], day = 29): ListInputCard => ({
    card: {
      ...projected(periodCard(id, 0, values, { startedAtMs: at(day, hour) })),
      excluded: true,
    },
    family: "lg-freihand",
  })

  it("ein halber Abend rechnet über die übrigen: Kachel da, Ø, Streifen und Rekorde ohne sie", () => {
    const block = model([
      ...before(5),
      excluded("x", 18, [109, 109]),
      lg(periodCard("w", 0, [95, 95], { startedAtMs: at(29, 19) })),
    ]).blocks[0]
    expect(block.rows.map((r) => r.id)).toEqual(["x", "w"])
    expect(block.rows[0].excluded).toBe(true)
    expect(block.excluded).toBe(false)
    expect(block.mean).not.toBeNull()
    expect(block.mean).toBeCloseTo(9.5, 9)
    expect(block.strip.map((p) => p.id)).not.toContain("x")
    expect(block.records.map((r) => r.record.cardId)).not.toContain("x")
  })

  it("ein Abend nur aus ihnen steht da, ohne Ø, Urteil, Rekorde und ohne Abend im Streifen", () => {
    const block = model([...before(12), excluded("x", 18, [109, 109])]).blocks[0]
    expect(block.day).toBe("2026-09-29")
    expect(block.rows.map((r) => r.id)).toEqual(["x"])
    expect(block.excluded).toBe(true)
    expect(block.mean).toBeNull()
    expect(block.verdict).toBeNull()
    expect(block.records).toEqual([])
    expect(block.basis).toBeNull()
    expect(block.strip.some((p) => p.tonight)).toBe(false)
    expect(block.strip.length).toBeGreaterThan(0)
  })

  it("Einschießen vor einer Wertung, die nicht zählt: der Abend zählt nicht, mit Grund", () => {
    const probe: ListInputCard = {
      card: {
        ...projected(periodCard("e", 0, [80, 80], { startedAtMs: at(29, 17), probe: true })),
        warmup: true,
      },
      family: "lg-freihand",
    }
    const block = model([...before(12), probe, excluded("x", 18, [109, 109])]).blocks[0]
    expect(block.rows.map((r) => r.id)).toEqual(["e", "x"])
    expect(block.mean).toBeNull()
    expect(block.excluded).toBe(true)
    // nur Einschießen ist kein Abend, der nicht zählt
    const onlyWarmup = model([...before(12), probe]).blocks[0]
    expect(onlyWarmup.excluded).toBe(false)
  })

  it("„Dein erster Abend“ zählt nur Scheiben, die zählen", () => {
    const block = model([
      excluded("x0", 18, [100], 28),
      lg(periodCard("w", 0, [95], { startedAtMs: at(29, 19) })),
    ]).blocks[0]
    expect(block.cardsBefore).toBe(0)
  })

  it("die Form der letzten 90 Tage ohne sie", () => {
    const counted = [...before(5), lg(periodCard("w", 0, [95, 95], { startedAtMs: at(29, 19) }))]
    const plain = model(counted).form
    const withExcluded = model([...counted, excluded("x", 18, [109, 109])]).form
    expect(withExcluded?.cards).toBe(plain?.cards)
    expect(withExcluded?.mean).toBe(plain?.mean)
  })
})
