import { beforeEach, describe, expect, it, vi } from "vitest"

const { competitionFindUnique, matchupFindMany } = vi.hoisted(() => ({
  competitionFindUnique: vi.fn(),
  matchupFindMany: vi.fn(),
}))

vi.mock("@/lib/db", () => ({
  db: {
    competition: { findUnique: competitionFindUnique },
    matchup: { findMany: matchupFindMany },
  },
}))

import { getMatchupsForCompetition } from "./queries"

const decimal = (n: number) => ({ toNumber: () => n })
const person = (id: string) => ({ id, firstName: id, lastName: id, competitions: [] })

describe("getMatchupsForCompetition: korrigierter Teiler", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    matchupFindMany.mockResolvedValue([
      {
        id: "m1",
        round: "FIRST_LEG",
        roundIndex: 1,
        status: "COMPLETED",
        dueDate: null,
        homeParticipant: person("h"),
        awayParticipant: person("a"),
        series: [
          {
            participantId: "h",
            rings: decimal(95),
            teiler: decimal(90),
            ringteiler: decimal(35),
            duelNumber: null,
            isTiebreak: false,
            discipline: { teilerFaktor: decimal(0.5) },
          },
        ],
      },
    ])
  })

  it("feste Disziplin: der Teiler vom Ausdruck, auch wenn die Disziplin einen Faktor hat", async () => {
    competitionFindUnique.mockResolvedValue({ disciplineId: "lp" })
    const [m] = await getMatchupsForCompetition("c1")
    expect(m.results[0]).toMatchObject({ teiler: 90, correctedTeiler: 90 })
  })

  it("gemischt: Teiler × Faktor der Disziplin der Serie", async () => {
    competitionFindUnique.mockResolvedValue({ disciplineId: null })
    const [m] = await getMatchupsForCompetition("c1")
    expect(m.results[0]).toMatchObject({ teiler: 90, correctedTeiler: 45 })
  })
})

describe("getMatchupsForCompetition: Wertungsart je Teilnehmer", () => {
  const enrolled = (id: string, scoringType: string | null) => ({
    ...person(id),
    competitions: [
      {
        status: "ACTIVE",
        discipline: scoringType ? { scoringType, teilerFaktor: decimal(1) } : null,
      },
    ],
  })
  const matchupOf = (home: object, away: object) => ({
    id: "m1",
    round: "FIRST_LEG",
    roundIndex: 1,
    status: "PENDING",
    dueDate: null,
    homeParticipant: home,
    awayParticipant: away,
    series: [],
  })

  beforeEach(() => vi.resetAllMocks())

  it("feste Disziplin in Zehnteln, Anmeldung ohne Disziplin: Zehntel für beide", async () => {
    competitionFindUnique.mockResolvedValue({
      disciplineId: "lg-auflage",
      discipline: { scoringType: "DECIMAL" },
    })
    matchupFindMany.mockResolvedValue([matchupOf(enrolled("h", null), enrolled("a", null))])
    const [m] = await getMatchupsForCompetition("c1")
    expect(m.homeParticipant.scoringType).toBe("DECIMAL")
    expect(m.awayParticipant?.scoringType).toBe("DECIMAL")
  })

  it("feste Disziplin geht vor der Disziplin der Anmeldung, wie beim Speichern", async () => {
    competitionFindUnique.mockResolvedValue({
      disciplineId: "lg",
      discipline: { scoringType: "WHOLE" },
    })
    matchupFindMany.mockResolvedValue([
      matchupOf(enrolled("h", "DECIMAL"), enrolled("a", "DECIMAL")),
    ])
    const [m] = await getMatchupsForCompetition("c1")
    expect(m.homeParticipant.scoringType).toBe("WHOLE")
    expect(m.awayParticipant?.scoringType).toBe("WHOLE")
  })

  it("gemischt: die Disziplin der Anmeldung, ohne sie keine", async () => {
    competitionFindUnique.mockResolvedValue({ disciplineId: null, discipline: null })
    matchupFindMany.mockResolvedValue([matchupOf(enrolled("h", "DECIMAL"), enrolled("a", null))])
    const [m] = await getMatchupsForCompetition("c1")
    expect(m.homeParticipant.scoringType).toBe("DECIMAL")
    expect(m.awayParticipant?.scoringType).toBeNull()
  })
})
