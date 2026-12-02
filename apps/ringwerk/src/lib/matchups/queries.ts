import { db } from "@/lib/db"
import { calculateCorrectedTeiler, effectiveTeilerFaktor } from "@/lib/scoring/calculateScore"
import type { MatchupListItem, MatchupParticipant, ScheduleStatus } from "./types"
import {
  isRulesetLocked,
  scheduleRegenerationBlocker,
  type ScheduleResultCounts,
} from "./regeneration"

// Rohtyp aus Prisma-Select (inkl. verschachteltem LP-Status und Disziplin)
type RawParticipant = {
  id: string
  firstName: string
  lastName: string
  competitions: Array<{
    status: string
    discipline: {
      scoringType: string
      teilerFaktor: { toNumber: () => number }
    } | null
  }>
}

/**
 * `competitionScoringType`: Wertungsart der Disziplin des Wettbewerbs, im gemischten Wettbewerb null. Sie geht vor
 * der Disziplin der Anmeldung, wie beim Speichern der Serien (`saveMatchResult`, `saveBestOfDuel`).
 */
function mapParticipant(
  p: RawParticipant,
  competitionScoringType: MatchupParticipant["scoringType"]
): MatchupParticipant {
  const cp = p.competitions[0]
  return {
    id: p.id,
    firstName: p.firstName,
    lastName: p.lastName,
    withdrawn: cp?.status === "WITHDRAWN",
    scoringType:
      competitionScoringType ??
      (cp?.discipline?.scoringType as MatchupParticipant["scoringType"]) ??
      null,
    teilerFaktor: cp?.discipline?.teilerFaktor?.toNumber() ?? null,
  }
}

function participantSelect(competitionId: string) {
  return {
    id: true,
    firstName: true,
    lastName: true,
    competitions: {
      where: { competitionId },
      select: {
        status: true,
        discipline: { select: { scoringType: true, teilerFaktor: true } },
      },
    },
  } as const
}

export async function getMatchupsForCompetition(competitionId: string): Promise<MatchupListItem[]> {
  const competition = await db.competition.findUnique({
    where: { id: competitionId },
    select: { disciplineId: true, discipline: { select: { scoringType: true } } },
  })
  const competitionDisciplineId = competition?.disciplineId ?? null
  const competitionScoringType = competition?.discipline?.scoringType ?? null
  const rows = await db.matchup.findMany({
    where: { competitionId },
    select: {
      id: true,
      round: true,
      roundIndex: true,
      status: true,
      dueDate: true,
      homeParticipant: { select: participantSelect(competitionId) },
      awayParticipant: { select: participantSelect(competitionId) },
      series: {
        select: {
          participantId: true,
          rings: true,
          teiler: true,
          ringteiler: true,
          duelNumber: true,
          isTiebreak: true,
          discipline: { select: { teilerFaktor: true } },
        },
      },
    },
    orderBy: [
      { round: "asc" },
      { roundIndex: "asc" },
      { homeParticipant: { lastName: "asc" } },
      { homeParticipant: { firstName: "asc" } },
      { id: "asc" },
    ],
  })

  return rows.map((row) => ({
    id: row.id,
    round: row.round,
    roundIndex: row.roundIndex,
    status: row.status,
    dueDate: row.dueDate,
    homeParticipant: mapParticipant(row.homeParticipant, competitionScoringType),
    awayParticipant: row.awayParticipant
      ? mapParticipant(row.awayParticipant, competitionScoringType)
      : null,
    // Decimal-Felder in number umwandeln (Prisma 7)
    results: row.series.map((r) => ({
      participantId: r.participantId,
      rings: r.rings.toNumber(),
      teiler: r.teiler.toNumber(),
      correctedTeiler: calculateCorrectedTeiler(
        r.teiler.toNumber(),
        effectiveTeilerFaktor(competitionDisciplineId, r.discipline.teilerFaktor.toNumber())
      ),
      ringteiler: r.ringteiler.toNumber(),
      duelNumber: r.duelNumber,
      isTiebreak: r.isTiebreak,
    })),
  }))
}

/**
 * Erfasste Ergebnisse einer Liga — Grundlage der Sperre für „Spielplan neu generieren“.
 * `client` erlaubt den Aufruf innerhalb der Transaktion, die danach löscht und neu anlegt.
 */
export async function getScheduleResultCounts(
  competitionId: string,
  client: Pick<typeof db, "matchup" | "series" | "playoffMatch"> = db
): Promise<ScheduleResultCounts> {
  const [completed, walkover, series, playoffs] = await Promise.all([
    client.matchup.count({ where: { competitionId, status: "COMPLETED" } }),
    client.matchup.count({ where: { competitionId, status: "WALKOVER" } }),
    // über die Paarung, nicht über Series.competitionId — das ist bei Liga-Serien null
    client.series.count({ where: { matchup: { competitionId } } }),
    client.playoffMatch.count({ where: { competitionId } }),
  ])
  return { completed, walkover, series, playoffs }
}

export async function getScheduleStatus(competitionId: string): Promise<ScheduleStatus> {
  const [total, counts] = await Promise.all([
    db.matchup.count({ where: { competitionId } }),
    getScheduleResultCounts(competitionId),
  ])

  return {
    hasSchedule: total > 0,
    regenerationBlocker: scheduleRegenerationBlocker(counts),
    rulesetLocked: isRulesetLocked(counts),
  }
}
