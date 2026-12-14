import { getEffectiveScoringType } from "@/lib/series/scoring-format"
import { BestOfEntryDialog } from "@/components/app/matchups/BestOfEntryDialog"
import type { ScoringMode } from "@/generated/prisma/client"
import type { MatchupListItem } from "@/lib/matchups/types"
import { deriveBestOfLabel } from "./bestOfLabel"
import { participantName, type BestOfConfig } from "./types"
import { PendingClock } from "./ParticipantResult"
import { Missing } from "@/components/app/shell/Missing"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@vereinsheim/ui/table"
import { WinnerName } from "./WinnerName"

interface Props {
  matchups: MatchupListItem[]
  canManage: boolean
  scoringMode: ScoringMode
  shotsPerSeries: number
  bestOfConfig: BestOfConfig
}

export function BestOfMatchupTable({
  matchups,
  canManage,
  scoringMode,
  shotsPerSeries,
  bestOfConfig,
}: Props) {
  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="border-b bg-muted/40">
            <TableHead className="px-2 py-2 text-left font-medium whitespace-normal text-muted-foreground sm:px-4">
              Teilnehmer A
            </TableHead>
            <TableHead className="px-2 py-2 text-left font-medium whitespace-normal text-muted-foreground sm:px-4">
              Teilnehmer B
            </TableHead>
            <TableHead className="w-28 px-2 py-2 text-center font-medium text-muted-foreground sm:px-4">
              Stand
            </TableHead>
            {canManage && <TableHead className="w-[50px] px-2 py-2 sm:w-[60px] sm:px-4" />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {matchups.map((m) => {
            const isBye = m.status === "BYE" || !m.awayParticipant
            const isVoid = m.homeParticipant.withdrawn || m.awayParticipant?.withdrawn === true

            if (isBye) {
              return (
                <TableRow key={m.id} className="opacity-60">
                  <TableCell className="px-2 py-3 whitespace-normal sm:px-4">
                    <span className="font-medium">{participantName(m.homeParticipant)}</span>
                  </TableCell>
                  <TableCell className="px-2 py-3 sm:px-4">
                    <Missing kind="noOpponent" />
                  </TableCell>
                  <TableCell className="px-2 py-3 text-center sm:px-4">
                    <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                      Freilos
                    </span>
                  </TableCell>
                  {canManage && <TableCell className="px-2 py-3 sm:px-4" />}
                </TableRow>
              )
            }

            if (isVoid) {
              return (
                <TableRow key={m.id} className="opacity-50">
                  <TableCell className="px-2 py-3 whitespace-normal sm:px-4">
                    <span className="line-through text-muted-foreground">
                      {participantName(m.homeParticipant)}
                    </span>
                  </TableCell>
                  <TableCell className="px-2 py-3 whitespace-normal sm:px-4">
                    <span className="line-through text-muted-foreground">
                      {participantName(m.awayParticipant!)}
                    </span>
                  </TableCell>
                  <TableCell className="px-2 py-3 text-center sm:px-4">
                    <Missing kind="notScored" />
                  </TableCell>
                  {canManage && <TableCell className="px-2 py-3 sm:px-4" />}
                </TableRow>
              )
            }

            const scoringType = getEffectiveScoringType(
              scoringMode,
              m.homeParticipant.scoringType ? { scoringType: m.homeParticipant.scoringType } : null
            )

            const { label, isComplete, winner } = deriveBestOfLabel(
              m.homeParticipant.id,
              m.awayParticipant!.id,
              m.results,
              scoringMode,
              bestOfConfig.groupTiebreaker1,
              bestOfConfig.groupTiebreaker2,
              bestOfConfig.groupBestOf,
              bestOfConfig.groupPlayAllDuels
            )

            const hasResults = m.results.length > 0

            return (
              <TableRow key={m.id} className="transition-colors hover:bg-muted/20">
                <TableCell
                  className={`px-2 py-3 whitespace-normal sm:px-4 ${winner === "home" ? "bg-success/10" : ""}`}
                >
                  <WinnerName
                    name={participantName(m.homeParticipant)}
                    winner={winner === "home"}
                  />
                </TableCell>
                <TableCell
                  className={`px-2 py-3 whitespace-normal sm:px-4 ${winner === "away" ? "bg-success/10" : ""}`}
                >
                  <WinnerName
                    name={participantName(m.awayParticipant!)}
                    winner={winner === "away"}
                  />
                </TableCell>
                <TableCell className="px-2 py-3 text-center sm:px-4">
                  {isComplete ? (
                    <span className="inline-flex items-center rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success">
                      {label}
                    </span>
                  ) : hasResults ? (
                    <span className="text-xs text-muted-foreground">{label}</span>
                  ) : (
                    <PendingClock />
                  )}
                </TableCell>
                {canManage && (
                  <TableCell className="px-2 py-3 text-right sm:px-4">
                    <BestOfEntryDialog
                      matchupId={m.id}
                      homeParticipant={m.homeParticipant}
                      awayParticipant={m.awayParticipant!}
                      series={m.results}
                      canManage={canManage}
                      hasResults={hasResults}
                      scoringMode={scoringMode}
                      disciplineId={bestOfConfig.disciplineId}
                      groupBestOf={bestOfConfig.groupBestOf}
                      groupPlayAllDuels={bestOfConfig.groupPlayAllDuels}
                      groupTiebreaker1={bestOfConfig.groupTiebreaker1}
                      groupTiebreaker2={bestOfConfig.groupTiebreaker2}
                      shotsPerSeries={shotsPerSeries}
                      scoringType={scoringType}
                      teilerFaktor={bestOfConfig.competitionTeilerFaktor}
                    />
                  </TableCell>
                )}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
