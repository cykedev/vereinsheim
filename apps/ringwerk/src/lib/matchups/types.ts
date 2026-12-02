import { MatchStatus, Round, ScoringType } from "@/generated/prisma/client"

export type { MatchStatus, Round, ScoringType }

export interface MatchupParticipant {
  id: string
  firstName: string
  lastName: string
  withdrawn: boolean
  /**
   * Wertungsart der Serien des Teilnehmers: die der Disziplin des Wettbewerbs, im gemischten Wettbewerb die der
   * Anmeldung (null = keine Disziplin)
   */
  scoringType: ScoringType | null
  /** Teiler-Korrekturfaktor der Teilnehmer-Disziplin (null = keine per-CP-Disziplin) */
  teilerFaktor: number | null
}

export interface MatchResultSummary {
  participantId: string
  rings: number
  teiler: number
  /** Teiler × Faktor der Disziplin im gemischten Wettbewerb, sonst der Teiler vom Ausdruck; entscheidet das Duell */
  correctedTeiler: number
  ringteiler: number
  /** Present only for BEST_OF_SINGLE matchups — identifies which duel this result belongs to. */
  duelNumber: number | null
  /** True for Stechschuss (tiebreak) series. */
  isTiebreak: boolean
}

export interface MatchupListItem {
  id: string
  round: Round
  roundIndex: number
  status: MatchStatus
  dueDate: Date | null
  homeParticipant: MatchupParticipant
  awayParticipant: MatchupParticipant | null // null = BYE
  results: MatchResultSummary[]
}

export interface ScheduleStatus {
  hasSchedule: boolean
  /** Warum (neu) generieren gesperrt ist — null, solange noch kein Ergebnis erfasst ist. */
  regenerationBlocker: string | null
  /** Regelset der Liga gesperrt, weil ein Ergebnis existiert (`isRulesetLocked`). */
  rulesetLocked: boolean
}
