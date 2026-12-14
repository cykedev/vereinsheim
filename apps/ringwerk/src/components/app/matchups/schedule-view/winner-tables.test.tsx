import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { MatchResultSummary, MatchupListItem } from "@/lib/matchups/types"

import { BestOfMatchupTable } from "./BestOfMatchupTable"
import { ClassicLegTable } from "./ClassicLegTable"

// Der Pokal vor dem Sieger einer Paarung: an der richtigen Seite, nie bei Unentschieden und nie in einer Zeile, die
// durch einen Rückzug nicht gewertet wird

const person = (id: string, lastName: string, withdrawn = false) => ({
  id,
  firstName: "Test",
  lastName,
  withdrawn,
  scoringType: null,
  teilerFaktor: null,
})

const result = (
  participantId: string,
  rings: number,
  duelNumber: number | null = null
): MatchResultSummary => ({
  participantId,
  rings,
  teiler: 50,
  correctedTeiler: 50,
  ringteiler: 150 - rings,
  duelNumber,
  isTiebreak: false,
})

const pairing = (
  id: string,
  home: ReturnType<typeof person>,
  away: ReturnType<typeof person>,
  results: MatchResultSummary[]
): MatchupListItem =>
  ({
    id,
    round: "FIRST_LEG",
    roundIndex: 1,
    status: "COMPLETED",
    dueDate: null,
    homeParticipant: home,
    awayParticipant: away,
    results,
  }) as unknown as MatchupListItem

/** die Namen, vor denen ein Pokal steht */
const trophyNames = (html: string) =>
  [...html.matchAll(/lucide-trophy[^>]*aria-label="Sieg"[^]*?<\/svg>([^<]+)/g)].map((m) => m[1])

describe("ClassicLegTable", () => {
  const render = (matchups: MatchupListItem[]) =>
    renderToStaticMarkup(
      createElement(ClassicLegTable, {
        title: "Hinrunde",
        matchups,
        deadline: null,
        canManage: false,
        scoringMode: "RINGS",
        shotsPerSeries: 10,
      })
    )

  it("der Pokal steht beim Sieger, auch wenn der Gast gewinnt", () => {
    const html = render([
      pairing("m1", person("h", "Heim"), person("g", "Gast"), [result("h", 90), result("g", 95)]),
    ])
    expect(trophyNames(html)).toEqual(["Gast, Test"])
  })

  it("kein Pokal bei Unentschieden und keiner in einer Zeile mit Rückzug", () => {
    const html = render([
      pairing("m1", person("a", "Ahorn"), person("b", "Birke"), [result("a", 92), result("b", 92)]),
      pairing("m2", person("c", "Ceder"), person("d", "Dorn", true), [
        result("c", 99),
        result("d", 80),
      ]),
    ])
    expect(html).not.toContain("lucide-trophy")
  })
})

describe("BestOfMatchupTable", () => {
  const render = (matchups: MatchupListItem[]) =>
    renderToStaticMarkup(
      createElement(BestOfMatchupTable, {
        matchups,
        canManage: false,
        scoringMode: "RINGS",
        shotsPerSeries: 10,
        bestOfConfig: {
          disciplineId: null,
          groupBestOf: 3,
          groupPlayAllDuels: false,
          groupTiebreaker1: null,
          groupTiebreaker2: null,
          competitionTeilerFaktor: 1,
        },
      })
    )

  it("der Pokal erst, wenn das Match entschieden ist, und beim Sieger", () => {
    const decided = pairing("m1", person("h", "Heim"), person("g", "Gast"), [
      result("h", 90, 1),
      result("g", 95, 1),
      result("h", 91, 2),
      result("g", 96, 2),
    ])
    const running = pairing("m2", person("a", "Ahorn"), person("b", "Birke"), [
      result("a", 95, 1),
      result("b", 90, 1),
    ])
    expect(trophyNames(render([decided, running]))).toEqual(["Gast, Test"])
  })
})
