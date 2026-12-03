import { describe, expect, it } from "vitest"

import type { GoalSummary } from "./queries"
import { goalHeadMeta, goalListMeta, goalListStand, goalListState, goalPhaseText } from "./labels"
import { GOAL_TEXTS } from "./texts"

const ZONE = "Europe/Berlin"
const goal = (extra: Partial<GoalSummary> = {}): GoalSummary => ({
  id: "g",
  title: "355 im Training",
  kind: "result",
  family: { id: 1, slug: "lp", name: "Luftpistole" },
  from: "2026-09-01",
  to: "2027-08-31",
  phase: { phase: "running", daysLeft: 305 },
  outcome: null,
  rule: null,
  stand: null,
  entries: 3,
  ...extra,
})

describe("Wörter eines Ziels", () => {
  it("Unterzeile in der Liste: bis zum Ende, vorbei der ganze Zeitraum, ohne Disziplin benannt", () => {
    expect(goalListMeta(goal(), ZONE)).toBe("Luftpistole · bis 31.08.2027")
    expect(goalListMeta(goal({ phase: { phase: "past" } }), ZONE)).toBe(
      "Luftpistole · 01.09.2026 – 31.08.2027"
    )
    expect(goalListMeta(goal({ family: null }), ZONE)).toBe("Ohne Disziplin · bis 31.08.2027")
  })

  it("offen: seit dem Beginn, im Kopf mit „offen“, Zustand ohne Restzeit", () => {
    const open = goal({ from: "2026-12-01", to: null, phase: { phase: "running", daysLeft: null } })
    expect(goalListMeta(open, ZONE)).toBe("Luftpistole · seit 01.12.2026")
    expect(goalHeadMeta(open, ZONE)).toBe("Luftpistole · seit 01.12.2026, offen")
    expect(goalPhaseText(open, ZONE)).toBe("läuft · offen")
  })

  it("Stand ohne Messung", () => {
    expect(goalListStand(goal())).toBe("Ergebnisziel ohne Messung")
    expect(goalListStand(goal({ kind: "process" }))).toBe("Prozessziel · 3 Einträge im Zeitraum")
    expect(goalListStand(goal({ kind: "process", entries: 1 }))).toBe(
      "Prozessziel · 1 Eintrag im Zeitraum"
    )
  })

  it("Zustand: die Antwort geht vor", () => {
    expect(goalListState(goal(), ZONE)).toBe("läuft")
    expect(goalListState(goal({ outcome: "partly" }), ZONE)).toBe("Teilweise")
    expect(goalListState(goal({ phase: { phase: "upcoming" } }), ZONE)).toBe(
      "beginnt am 01.09.2026"
    )
    expect(goalPhaseText(goal(), ZONE)).toBe("läuft · noch 10 Monate")
    expect(goalPhaseText(goal({ phase: { phase: "running", daysLeft: 1 } }), ZONE)).toBe(
      "läuft · noch 1 Tag"
    )
  })

  it("Restzeit in der Einheit, die man sagen würde, gerundet", () => {
    const left = (days: number) => GOAL_TEXTS.timeLeft(days)
    expect([1, 2, 13].map(left)).toEqual(["noch 1 Tag", "noch 2 Tage", "noch 13 Tage"])
    expect([14, 17, 18, 55].map(left)).toEqual([
      "noch 2 Wochen",
      "noch 2 Wochen",
      "noch 3 Wochen",
      "noch 8 Wochen",
    ])
    // 61 Tage sind zwei Monate, nicht drei
    expect([56, 61, 76, 365].map(left)).toEqual([
      "noch 2 Monate",
      "noch 2 Monate",
      "noch 2 Monate",
      "noch 12 Monate",
    ])
  })

  it("Kopf: Art der Scheiben nur, wenn nicht alle zählen", () => {
    const rule = {
      measure: "card" as const,
      threshold: 355,
      scoring: "rings" as const,
      shots: 40,
      from: "2026-09-01",
      to: "2027-08-31",
    }
    expect(goalHeadMeta(goal({ rule: { ...rule, cards: "training" } }), ZONE)).toBe(
      "Luftpistole · Training · 01.09.2026 – 31.08.2027"
    )
    expect(goalHeadMeta(goal({ rule: { ...rule, cards: "all" } }), ZONE)).toBe(
      "Luftpistole · 01.09.2026 – 31.08.2027"
    )
    expect(goalHeadMeta(goal({ kind: "process", family: null }), ZONE)).toBe(
      "Ohne Disziplin · Prozessziel · 01.09.2026 – 31.08.2027"
    )
  })
})
