import { describe, expect, it } from "vitest"

import type {
  PatternVerdicts,
  PeriodShape,
  PositionOverTime,
} from "@vereinsheim/shot-core/analysis"
import type { ProjectedRingLoss } from "@vereinsheim/shot-core/projection"

import type { PeriodItem } from "./item"
import { ownPattern, OWN_PATTERN_MIN_CARDS, type OwnPatternInput } from "./ownPattern"

/** eine Scheibe zu 40 Schuss mit Ringverlust: Lage 3,2 und 3 Ringe, Streuung 48,1 und 48 Ringe */
const LOSS: ProjectedRingLoss = { n: 40, position: [32, 3], spread: [481, 48] }

const item = (id: string, extra: Partial<PeriodItem> = {}): PeriodItem => ({
  id,
  startedAtMs: Number(id.replace(/\D/g, "")) || 0,
  kind: "training",
  probeOnly: false,
  shots: 40,
  metrics: {},
  records: { decimal: null, rings: null },
  flags: [],
  ringLoss: LOSS,
  ...extra,
})
const items = (n: number, extra: Partial<PeriodItem> = {}) =>
  Array.from({ length: n }, (_, i) => item(`c${i}`, extra))

const shape = (verdict: PeriodShape["verdict"]): PeriodShape => ({
  shots: 400,
  cards: 10,
  sigmaUm: 1500,
  ratio: 1.3,
  angleRad: 0,
  p: 0.001,
  verdict,
})
const overTime = (verdict: PositionOverTime["verdict"]): PositionOverTime => ({
  points: [],
  mean: { xUm: -1900, yUm: 1900 },
  offsetUm: Math.hypot(1900, 1900),
  p: verdict === "offset" ? 0.01 : 0.4,
  wander: false,
  wanderAxes: { x: false, y: false },
  region: { xUm: 300, yUm: 300 },
  verdict,
})
const verdicts = (
  position: PositionOverTime["verdict"] = "offset",
  form: PeriodShape["verdict"] | null = "elongated"
): PatternVerdicts => ({ overTime: overTime(position), shape: form ? shape(form) : null })

const pattern = (input: Partial<OwnPatternInput> = {}) =>
  ownPattern({
    items: items(10),
    verdicts: verdicts(),
    scoring: "rings",
    includeWarmup: false,
    usual: 40,
    ...input,
  })
const leads = (input: Partial<OwnPatternInput> = {}) => pattern(input).sentences.map((s) => s.lead)

describe("Dein Muster in Sätzen", () => {
  it("drei Sätze in fester Folge: Ringverlust, Lage, Form; die Kopfzeile ist die erste Antwort", () => {
    const own = pattern()
    expect(own.sentences).toEqual([
      {
        lead: "Die Ringe hängen an der Streuung.",
        more: "Auf 40 Schuss fehlen dir im Schnitt 51 Ringe, etwa 48 durch die Streuung, 3 durch die Lage.",
      },
      { lead: "Deine Lage ist versetzt: links hoch, im Mittel 2,7 mm.", more: null },
      { lead: "Die Gruppe ist länglich, eher waagrecht.", more: null },
    ])
    expect(own.headline).toBe("Die Ringe hängen an der Streuung.")
    expect(own.reason).toBeNull()
    expect(own.basis).toBe("Über 10 Scheiben mit Lage je Schuss, zusammen 400 Schuss.")
  })

  it("in Zehnteln mit einer Stelle, in ganzen Ringen ohne", () => {
    expect(pattern({ scoring: "decimal" }).sentences[0].more).toBe(
      "Auf 40 Schuss fehlen dir im Schnitt 51,3 Ringe, etwa 48,1 durch die Streuung, 3,2 durch die Lage."
    )
  })

  it("auf die übliche Schusszahl gerechnet, über alle Schüsse: 40 und 20 Schuss gemischt", () => {
    // 5 × 40 Schuss (51 Ringe) und 5 × 20 Schuss (20 Ringe): 355 Ringe auf 300 Schuss, auf 40 Schuss 47,3
    const mixed = [
      ...items(5),
      ...Array.from({ length: 5 }, (_, i) =>
        item(`k${i}`, { shots: 20, ringLoss: { n: 20, position: [10, 1], spread: [190, 19] } })
      ),
    ]
    expect(pattern({ items: mixed, verdicts: verdicts("fits", "none") }).sentences[0].more).toBe(
      "Auf 40 Schuss fehlen dir im Schnitt 47 Ringe. Sie gehen auf die Streuung, ein Versatz ist nicht belegt."
    )
    expect(
      pattern({ items: mixed, verdicts: verdicts("fits", "none"), usual: 20 }).sentences[0].more
    ).toBe(
      "Auf 20 Schuss fehlen dir im Schnitt 24 Ringe. Sie gehen auf die Streuung, ein Versatz ist nicht belegt."
    )
  })

  it("die gezeigten Anteile ergeben zusammen die gezeigte Summe, auch auf eine andere Schusszahl gerechnet", () => {
    // 30 Schuss je Scheibe auf 40 gerechnet: Lage 2,67, Streuung 46,67, Summe 49,33 Ringe. Einzeln gerundet stünde
    // „49 Ringe, etwa 47 … 3“ da
    const thirty = items(10, {
      shots: 30,
      ringLoss: { n: 30, position: [20, 2], spread: [355, 35] },
    })
    expect(pattern({ items: thirty }).sentences[0].more).toBe(
      "Auf 40 Schuss fehlen dir im Schnitt 49 Ringe, etwa 46 durch die Streuung, 3 durch die Lage."
    )
    // in Zehnteln: Lage 2,67 → 2,7, Summe 50 → 50,0, Streuung der Rest 47,3
    expect(pattern({ items: thirty, scoring: "decimal" }).sentences[0].more).toBe(
      "Auf 40 Schuss fehlen dir im Schnitt 50,0 Ringe, etwa 47,3 durch die Streuung, 2,7 durch die Lage."
    )
  })

  it("die Schwelle: mit neun Scheiben der Satz, was fehlt; mit zehn das Muster", () => {
    expect(OWN_PATTERN_MIN_CARDS).toBe(10)
    const few = pattern({ items: items(9) })
    expect(few).toEqual({
      sentences: [],
      headline: "Noch zu wenige Scheiben.",
      reason: "Für dein Muster braucht es zehn Scheiben mit Lage je Schuss, im Zeitraum sind es 9.",
      basis: null,
    })
    expect(pattern({ items: items(10) }).reason).toBeNull()
    expect(pattern({ items: items(1) }).reason).toBe(
      "Für dein Muster braucht es zehn Scheiben mit Lage je Schuss, im Zeitraum ist es eine."
    )
    expect(pattern({ items: [] }).reason).toBe(
      "Für dein Muster braucht es zehn Scheiben mit Lage je Schuss, im Zeitraum ist es keine."
    )
  })

  it("gezählt werden nur Scheiben mit Ringverlust, ohne die, die nicht zählen", () => {
    const mixed = [
      ...items(9),
      item("ohne", { ringLoss: undefined }),
      item("raus", { excluded: true }),
    ]
    expect(pattern({ items: mixed }).reason).toContain("im Zeitraum sind es 9.")
    expect(pattern({ items: [...mixed, item("c10")] }).basis).toBe(
      "Über 10 Scheiben mit Lage je Schuss, zusammen 400 Schuss."
    )
  })

  it("Einschießen zählt nur mit dem Schalter", () => {
    const withWarmup = [...items(9), item("warm", { warmup: true })]
    expect(pattern({ items: withWarmup }).reason).toContain("im Zeitraum sind es 9.")
    expect(pattern({ items: withWarmup, includeWarmup: true }).reason).toBeNull()
  })

  it("Lage nicht belegt: kein Lage-Anteil und kein Satz zur Lage", () => {
    const own = pattern({ verdicts: verdicts("fits") })
    expect(own.sentences).toEqual([
      {
        lead: "Die Ringe hängen an der Streuung.",
        more: "Auf 40 Schuss fehlen dir im Schnitt 51 Ringe. Sie gehen auf die Streuung, ein Versatz ist nicht belegt.",
      },
      { lead: "Die Gruppe ist länglich, eher waagrecht.", more: null },
    ])
    // auch zu wenige Scheiben für ein Urteil über die Lage sind kein belegter Versatz
    expect(leads({ verdicts: verdicts("few") })).toEqual(own.sentences.map((s) => s.lead))
  })

  it("Lage versetzt, kostet aber nichts: die Streuung trägt alles, der Satz zur Lage bleibt", () => {
    const free = items(10, { ringLoss: { n: 40, position: [-12, 0], spread: [525, 51] } })
    const own = pattern({ items: free })
    expect(own.sentences[0]).toEqual({
      lead: "Die Ringe hängen an der Streuung.",
      more: "Auf 40 Schuss fehlen dir im Schnitt 51 Ringe. Sie gehen auf die Streuung, die Lage kostet nichts.",
    })
    expect(own.sentences[1].lead).toBe("Deine Lage ist versetzt: links hoch, im Mittel 2,7 mm.")
    // in Zehnteln liegt der Lage-Anteil unter null: derselbe Satz, die Streuung trägt den ganzen Verlust
    expect(pattern({ items: free, scoring: "decimal" }).sentences[0].more).toBe(
      "Auf 40 Schuss fehlen dir im Schnitt 51,3 Ringe. Sie gehen auf die Streuung, die Lage kostet nichts."
    )
  })

  it("kostet die Lage mehr als die Streuung, hängen die Ringe an der Lage", () => {
    const off = items(10, { ringLoss: { n: 40, position: [300, 30], spread: [200, 20] } })
    expect(pattern({ items: off }).sentences[0]).toEqual({
      lead: "Die Ringe hängen an der Lage.",
      more: "Auf 40 Schuss fehlen dir im Schnitt 50 Ringe, etwa 20 durch die Streuung, 30 durch die Lage.",
    })
    // ohne belegten Versatz nie „an der Lage“
    expect(leads({ items: off, verdicts: verdicts("fits", "none") })).toEqual([
      "Die Ringe hängen an der Streuung.",
    ])
  })

  it("Form: der Satz nur bei „länglich“", () => {
    for (const form of ["none", "few", null] as const)
      expect(leads({ verdicts: verdicts("offset", form) })).toEqual([
        "Die Ringe hängen an der Streuung.",
        "Deine Lage ist versetzt: links hoch, im Mittel 2,7 mm.",
      ])
  })

  it("ohne übliche Schusszahl kein Satz zum Ringverlust; Lage und Form bleiben", () => {
    const own = pattern({ usual: null })
    expect(own.sentences.map((s) => s.lead)).toEqual([
      "Deine Lage ist versetzt: links hoch, im Mittel 2,7 mm.",
      "Die Gruppe ist länglich, eher waagrecht.",
    ])
    // die Kopfzeile kurz, ohne Richtung und Zahl
    expect(own.headline).toBe("Deine Lage ist versetzt.")
    expect(own.reason).toBeNull()
    expect(pattern({ usual: null, verdicts: verdicts("fits") }).headline).toBe(
      "Die Gruppe ist länglich."
    )
  })

  it("trägt kein Urteil einen Satz, sagt die Karte das in einem Satz", () => {
    const own = pattern({ usual: null, verdicts: verdicts("fits", "none") })
    expect(own.sentences).toEqual([
      {
        lead: "Kein klares Muster.",
        more: "Ein Versatz ist nicht belegt. Auch eine längliche Gruppe ist nicht belegt.",
      },
    ])
    expect(own.headline).toBe("Kein klares Muster.")
  })

  it("„1 Ring“ in der Einzahl; nie ein Fachbegriff oder ein Hinweis zum Visier", () => {
    const one = items(10, { ringLoss: { n: 40, position: [0, 0], spread: [10, 1] } })
    expect(pattern({ items: one, verdicts: verdicts("fits", "none") }).sentences[0].more).toBe(
      "Auf 40 Schuss fehlt dir im Schnitt 1 Ring. Er geht auf die Streuung, ein Versatz ist nicht belegt."
    )
    for (const scoring of ["rings", "decimal"] as const)
      for (const position of ["offset", "fits", "few"] as const)
        expect(JSON.stringify(pattern({ scoring, verdicts: verdicts(position) }))).not.toMatch(
          /σ|Visier|Klick|T²|Median/
        )
  })

  it("höchstens drei Sätze", () => {
    expect(pattern().sentences.length).toBeLessThanOrEqual(3)
  })
})
