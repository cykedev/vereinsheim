import { describe, expect, it } from "vitest"

import type { GoalPoint, GoalRule, GoalStand } from "./measure"
import type { GoalSummary } from "./queries"
import { askText, goalRow } from "./row-text"

const ZONE = "Europe/Berlin"
const rowOf = (g: GoalSummary) => goalRow(g, ZONE)

const rule = (extra: Partial<GoalRule> = {}): GoalRule => ({
  measure: "card",
  threshold: 355,
  scoring: "rings",
  shots: 40,
  cards: "all",
  from: "2026-09-01",
  to: "2027-02-28",
  ...extra,
})

const point = (i: number, hit: boolean | null, value = 350): GoalPoint => ({
  cardId: `c${i}`,
  day: `2026-10-${String(i + 1).padStart(2, "0")}`,
  startedAtMs: i,
  series: null,
  value,
  hit,
})

/** ein Stand aus Treffern in zeitlicher Folge, wie `measureGoal` ihn liefert */
const stand = (hits: readonly boolean[], extra: Partial<GoalStand> = {}): GoalStand => {
  const points = hits.map((hit, i) => point(i, hit))
  const recent = points.slice(-10)
  return {
    unit: "card",
    counted: points.length,
    hits: points.filter((p) => p.hit).length,
    recent: { counted: recent.length, hits: recent.filter((p) => p.hit).length },
    best: null,
    mean: null,
    points,
    cards: points.length,
    left: { noValue: 0, otherShots: 0, noSeries: 0, noPosition: 0, noShots: 0 },
    ...extra,
  }
}

const goal = (extra: Partial<GoalSummary> = {}): GoalSummary => ({
  id: "g1",
  title: "Saison über 355",
  kind: "result",
  family: { id: 1, slug: "lg", name: "LG" },
  from: "2026-09-01",
  to: "2027-02-28",
  phase: { phase: "running", daysLeft: 91 },
  outcome: null,
  rule: rule(),
  stand: stand([true, false]),
  entries: 0,
  ...extra,
})

// 40 gezählte: die ersten 30 mit 7 Treffern, die letzten zehn abwechselnd, beginnend ohne Treffer (5 Treffer)
const forty = [
  ...Array.from({ length: 30 }, (_, i) => i < 7),
  ...Array.from({ length: 10 }, (_, i) => i % 2 === 1),
]

describe("Zeile eines Ziels auf Start und in der Liste", () => {
  it("Scheibe: Stand in den Worten des Ziels, zuletzt zehn, die Punkte der letzten zehn in zeitlicher Folge", () => {
    const row = rowOf(goal({ stand: stand(forty) }))
    expect(row).toEqual({
      id: "g1",
      title: "Saison über 355",
      meta: "LG · noch 3 Monate",
      stand: "12 von 40 Scheiben ab 355",
      recent: "zuletzt 5 von 10",
      dots: [false, true, false, true, false, true, false, true, false, true],
      state: null,
    })
  })

  it("genau zehn gezählte ohne Zeile, elf mit", () => {
    const ten = rowOf(goal({ stand: stand(Array.from({ length: 10 }, (_, i) => i < 4)) }))
    expect([ten.recent, ten.dots]).toEqual([null, null])
    const eleven = rowOf(goal({ stand: stand(Array.from({ length: 11 }, (_, i) => i < 4)) }))
    expect(eleven.recent).toBe("zuletzt 3 von 10")
    expect(eleven.dots).toHaveLength(10)
  })

  it("bis zehn gezählte: der Stand sagt dasselbe, keine Zeile und keine Punkte", () => {
    const row = rowOf(
      goal({
        rule: rule({ measure: "series", threshold: 87, shots: 10 }),
        stand: stand([true, false, true, true, false, false, true, true], { unit: "series" }),
      })
    )
    expect(row.stand).toBe("5 von 8 Serien ab 87")
    expect([row.recent, row.dots]).toEqual([null, null])
  })

  it("Streuung: die Punkte folgen dem Treffer der Messung (kleiner ist besser)", () => {
    const hits = [true, true, false, false, true, true, false, true, true, true, false, true]
    const row = rowOf(
      goal({
        rule: rule({ measure: "spread", threshold: 10, shots: 10 }),
        stand: stand(hits, { unit: "series" }),
      })
    )
    expect(row.stand).toBe("8 von 12 Serien bis 10,0 mm")
    expect(row.recent).toBe("zuletzt 6 von 10")
    expect(row.dots).toEqual(hits.slice(-10))
  })

  it("Jeder Schuss: zuletzt die Schüsse der letzten zehn Scheiben, ohne Punkte", () => {
    const row = rowOf(
      goal({
        rule: rule({ measure: "shot", threshold: 9, shots: null }),
        stand: {
          ...stand(Array.from({ length: 12 }, () => false)),
          unit: "shot",
          counted: 480,
          hits: 371,
          recent: { counted: 400, hits: 312 },
          points: Array.from({ length: 12 }, (_, i) => point(i, null, 78)),
        },
      })
    )
    expect(row.stand).toBe("371 von 480 Schüssen ab 9")
    expect(row.recent).toBe("zuletzt 312 von 400 Schüssen")
    expect(row.dots).toBeNull()
  })

  it("Schnitt: der Abstand zur Messlatte statt Punkten", () => {
    const average = (mean: number, threshold = 350, scoring: GoalRule["scoring"] = "rings") =>
      rowOf(
        goal({
          rule: rule({ measure: "average", threshold, scoring }),
          stand: stand(
            Array.from({ length: 12 }, () => false),
            { mean }
          ),
        })
      )
    expect(average(346.2)).toMatchObject({
      stand: "Schnitt 346,2 über 12 Scheiben",
      recent: "es fehlen 3,8 bis 350",
      dots: null,
    })
    expect(average(351.2).recent).toBe("1,2 über 350")
    expect(average(350).recent).toBe("genau 350")
    // vom gezeigten Schnitt aus: 364,8 und 0,7 ergeben 365,5; 350,0 und 0,1 ergeben 350,1
    expect(average(364.75, 365.5, "decimal")).toMatchObject({
      stand: "Schnitt 364,8 über 12 Scheiben",
      recent: "es fehlen 0,7 bis 365,5",
    })
    expect(average(349.95, 350.1, "decimal").recent).toBe("es fehlen 0,1 bis 350,1")
    expect(average(349.95).recent).toBe("genau 350")
  })

  it("ohne Messung: Prozessziel mit Einträgen, offen ohne Restzeit", () => {
    const row = rowOf(
      goal({
        kind: "process",
        rule: null,
        stand: null,
        entries: 4,
        to: null,
        phase: { phase: "running", daysLeft: null },
        family: null,
      })
    )
    expect(row).toMatchObject({
      meta: "Ohne Disziplin · offen",
      stand: "Prozessziel · 4 Einträge im Zeitraum",
      recent: null,
      dots: null,
    })
  })

  it("laufend mit Antwort: die Antwort rechts", () => {
    expect(rowOf(goal({ outcome: "yes" })).state).toBe("Ja")
  })

  it("kommend: Beginn statt Restzeit, kein Stand darüber hinaus", () => {
    const row = rowOf(
      goal({ from: "2027-01-01", phase: { phase: "upcoming" }, stand: stand(forty) })
    )
    expect(row).toMatchObject({
      meta: "LG · beginnt am 01.01.2027",
      recent: null,
      dots: null,
      state: null,
    })
  })

  it("vorbei: der ganze Zeitraum, Endstand ohne Punkte, ohne Antwort „vorbei“", () => {
    const row = rowOf(
      goal({ to: "2026-11-30", phase: { phase: "past" }, stand: stand(forty.slice(0, 30)) })
    )
    expect(row).toMatchObject({
      meta: "LG · 01.09.2026 – 30.11.2026",
      stand: "7 von 30 Scheiben ab 355",
      recent: null,
      dots: null,
      state: "vorbei",
    })
  })

  it("vorbei beim Schnitt: der Abstand zur Messlatte und die Antwort", () => {
    const row = rowOf(
      goal({
        to: "2026-11-30",
        phase: { phase: "past" },
        outcome: "partly",
        rule: rule({ measure: "average", threshold: 350 }),
        stand: stand(
          Array.from({ length: 12 }, () => false),
          { mean: 346.2 }
        ),
      })
    )
    expect(row).toMatchObject({ recent: "es fehlen 3,8 bis 350", dots: null, state: "Teilweise" })
  })

  it("die Frage nennt Ziel und Ende", () => {
    expect(askText({ title: "Saison über 350", to: "2026-11-30" }, ZONE)).toBe(
      "„Saison über 350“ ist am 30.11.2026 zu Ende gegangen."
    )
  })
})
