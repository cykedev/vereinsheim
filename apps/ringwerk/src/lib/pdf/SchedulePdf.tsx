import { Document, Page, View, Text } from "@react-pdf/renderer"
import type { ReactElement } from "react"
import type { ScoringMode, ScoringType } from "@/generated/prisma/client"
import { pairingOutcome } from "@/lib/matchups/outcome"
import type { MatchResultSummary, MatchupListItem } from "@/lib/matchups/types"
import type { StandingRow } from "@/lib/standings/calculateStandings"
import { hasLeagueResult, leagueTieColumn } from "@/lib/standings/standingsSort"
import { formatRings, formatDecimal1 } from "@/lib/series/scoring-format"
import { styles } from "@/lib/pdf/styles"
import { HeaderMeta } from "@/lib/pdf/HeaderMeta"
import { TrophyMark } from "@/lib/pdf/marks"
import type { PublicPdfLink } from "@/lib/competitions/publicPdfLink"
import { formatDateOnly } from "@vereinsheim/lib/format"

// ─── Typen ────────────────────────────────────────────────────────────────────

export interface SchedulePdfProps {
  displayTimeZone: string
  leagueName: string
  disciplineName: string
  scoringType: ScoringType
  /** Wertung der Liga: entscheidet, wer eine Paarung gewinnt */
  scoringMode: ScoringMode
  standings: StandingRow[]
  matchups: MatchupListItem[]
  firstLegDeadline: Date | null
  secondLegDeadline: Date | null
  generatedAt: Date
  /** Nur interne Exporte (nie die öffentliche Route): QR-Code zum öffentlichen PDF. */
  publicLink?: PublicPdfLink | null
}

// ─── Hilfsfunktionen ──────────────────────────────────────────────────────────

/** Podiumsfarbe für Platz 1–3; `podium = false` (Zeile ohne Ergebnis) bleibt neutral grau. */
function rankBadgeColor(rank: number, podium: boolean): string {
  if (!podium) return "#9ca3af"
  if (rank === 1) return "#b8860b"
  if (rank === 2) return "#6b7280"
  if (rank === 3) return "#c2410c"
  return "#9ca3af"
}

type PairingResult = Pick<MatchResultSummary, "rings" | "correctedTeiler" | "ringteiler">

/** Wer eine Paarung gewonnen hat, nach der Wertung der Liga wie auf dem Bildschirm (`pairingOutcome`) */
export function pairingWinner(
  home: PairingResult,
  away: PairingResult,
  scoringMode: ScoringMode
): "home" | "away" | null {
  const outcome = pairingOutcome(home, away, scoringMode)
  return outcome === "HOME_WIN" ? "home" : outcome === "AWAY_WIN" ? "away" : null
}

// ─── Kopfzeile ────────────────────────────────────────────────────────────────

function PdfHeader({
  leagueName,
  disciplineName,
  generatedAt,
  displayTimeZone,
  publicLink,
}: {
  leagueName: string
  disciplineName: string
  generatedAt: Date
  displayTimeZone: string
  publicLink?: PublicPdfLink | null
}): ReactElement {
  // fixed: Kopf (inkl. QR-Code) auf jeder Seite — Aushänge hängen nicht immer alle Seiten auf
  return (
    <View style={styles.headerBlock} fixed>
      <View style={styles.headerLeft}>
        <Text style={styles.headerTitle}>{leagueName}</Text>
        <Text style={styles.headerSubtitle}>{disciplineName} · Spielplan &amp; Tabelle</Text>
      </View>
      <HeaderMeta
        generatedAt={generatedAt}
        displayTimeZone={displayTimeZone}
        publicLink={publicLink}
      />
    </View>
  )
}

// ─── Tabellen-Abschnitt ───────────────────────────────────────────────────────

// Spaltenbreiten (in pt, Summe ≤ 515pt bei A4 portrait mit 40pt Rand je Seite)
const W = { rank: 28, name: 165, sp: 28, s: 28, u: 28, n: 28, pkt: 32, rt: 50 }

function StandingsSection({
  rows,
  scoringMode,
  scoringType,
}: {
  rows: StandingRow[]
  scoringMode: ScoringMode
  scoringType: ScoringType
}): ReactElement {
  const tie = leagueTieColumn(scoringMode)
  return (
    <View>
      <Text style={styles.sectionTitle}>Tabelle</Text>
      <View style={styles.table}>
        {/* Header */}
        <View style={styles.tableHeaderRow}>
          <Text style={[styles.tableHeaderCell, { width: W.rank }]}>Pl.</Text>
          <Text style={[styles.tableHeaderCellLeft, { width: W.name }]}>Name</Text>
          <Text style={[styles.tableHeaderCell, { width: W.sp }]}>Sp.</Text>
          <Text style={[styles.tableHeaderCell, { width: W.s }]}>S</Text>
          <Text style={[styles.tableHeaderCell, { width: W.u }]}>U</Text>
          <Text style={[styles.tableHeaderCell, { width: W.n }]}>N</Text>
          <Text style={[styles.tableHeaderCell, { width: W.pkt }]}>Pkt.</Text>
          <Text style={[styles.tableHeaderCell, { width: W.rt }]}>{tie.label}</Text>
        </View>

        {/* Zeilen */}
        {rows.map((row, idx) => {
          const isAlt = idx % 2 === 1
          const name = `${row.firstName} ${row.lastName}${row.withdrawn ? " (Zur.)" : ""}`
          return (
            <View
              key={row.participantId}
              style={[
                styles.tableRow,
                isAlt ? styles.tableRowAlt : {},
                row.withdrawn ? styles.tableRowWithdrawn : {},
              ]}
            >
              {/* Rang-Abzeichen */}
              <View style={{ width: W.rank, alignItems: "center" }}>
                {!row.withdrawn && (
                  <View
                    style={[
                      styles.rankBadge,
                      // Podiumsfarbe nur mit Ergebnis, wie in der Tabelle.
                      { backgroundColor: rankBadgeColor(row.rank, hasLeagueResult(row)) },
                    ]}
                  >
                    <Text style={styles.rankBadgeText}>{row.rank}</Text>
                  </View>
                )}
              </View>
              <Text
                style={[
                  row.withdrawn ? styles.tableCellMuted : styles.tableCellLeft,
                  { width: W.name },
                ]}
              >
                {name}
              </Text>
              <Text style={[styles.tableCell, { width: W.sp }]}>{row.played}</Text>
              <Text style={[styles.tableCell, { width: W.s }]}>{row.wins}</Text>
              <Text style={[styles.tableCell, { width: W.u }]}>{row.draws}</Text>
              <Text style={[styles.tableCell, { width: W.n }]}>{row.losses}</Text>
              <Text style={[styles.tableCellBold, { width: W.pkt }]}>{row.points}</Text>
              <Text style={[styles.tableCell, { width: W.rt }]}>
                {tie.format(tie.value(row), scoringType)}
              </Text>
            </View>
          )
        })}
      </View>
    </View>
  )
}

// ─── Spielplan-Abschnitt (ein Umlauf) ─────────────────────────────────────────

// Spaltenbreiten Spielplan (kein separater Ergebnis-Block mehr)
const SW = { home: 225, away: 225, status: 65 }

type MatchStatus = "PENDING" | "COMPLETED" | "BYE" | "WALKOVER"

function statusLabel(status: MatchStatus): string {
  switch (status) {
    case "COMPLETED":
      return "Abg."
    case "BYE":
      return "Freilos"
    case "WALKOVER":
      return "Kampfl."
    default:
      return "Offen"
  }
}

function PlayerCell({
  name,
  result,
  isWinner,
  isRowWithdrawn,
  scoringType,
}: {
  name: string
  result: { rings: number; teiler: number; ringteiler: number } | null
  isWinner: boolean
  isRowWithdrawn: boolean
  scoringType: ScoringType
}): ReactElement {
  if (isRowWithdrawn) {
    return (
      <View style={styles.playerCell}>
        <Text style={styles.playerNameWithdrawn}>{name}</Text>
      </View>
    )
  }

  return (
    <View style={[styles.playerCell, isWinner ? styles.playerCellWinner : {}]}>
      {isWinner ? (
        <View style={styles.playerNameWinnerRow}>
          <TrophyMark color={styles.playerNameWinner.color} offset={2} />
          <Text style={[styles.playerNameWinner, { flexShrink: 1 }]}>{name}</Text>
        </View>
      ) : (
        <Text style={styles.playerName}>{name}</Text>
      )}
      {result && (
        <Text style={styles.resultSmall}>
          {`${formatRings(result.rings, scoringType)} R \u00b7 T ${formatDecimal1(result.teiler)} \u00b7 RT `}
          <Text style={isWinner ? styles.resultSmallRT : {}}>
            {formatDecimal1(result.ringteiler)}
          </Text>
        </Text>
      )}
    </View>
  )
}

function MatchupSection({
  title,
  subtitle,
  matchups,
  scoringType,
  scoringMode,
}: {
  title: string
  subtitle: string
  matchups: MatchupListItem[]
  scoringType: ScoringType
  scoringMode: ScoringMode
}): ReactElement {
  const byRound = new Map<number, MatchupListItem[]>()
  for (const m of matchups) {
    const existing = byRound.get(m.roundIndex) ?? []
    existing.push(m)
    byRound.set(m.roundIndex, existing)
  }
  const rounds = [...byRound.entries()].sort(([a], [b]) => a - b)

  return (
    <View break>
      <Text style={styles.sectionTitle}>{title}</Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      <View style={styles.table}>
        {/* Header */}
        <View style={styles.tableHeaderRow}>
          <Text style={[styles.tableHeaderCellLeft, { width: SW.home }]}>Schütze 1</Text>
          <Text style={[styles.tableHeaderCellLeft, { width: SW.away }]}>Schütze 2</Text>
          <Text style={[styles.tableHeaderCell, { width: SW.status }]}>Status</Text>
        </View>

        {rounds.map(([roundIndex, items]) => (
          <View key={roundIndex}>
            {items
              .filter((m) => m.status !== "BYE" && m.status !== "WALKOVER")
              .map((m, idx) => {
                const homeRes = m.results.find((r) => r.participantId === m.homeParticipant.id)
                const awayRes = m.awayParticipant
                  ? m.results.find((r) => r.participantId === m.awayParticipant!.id)
                  : null

                const winner =
                  homeRes && awayRes ? pairingWinner(homeRes, awayRes, scoringMode) : null
                const homeWins = winner === "home"
                const awayWins = winner === "away"

                const isCompleted = m.status === "COMPLETED"
                const isPending = m.status === "PENDING"

                const homeName = `${m.homeParticipant.firstName} ${m.homeParticipant.lastName}`
                const awayName = m.awayParticipant
                  ? `${m.awayParticipant.firstName} ${m.awayParticipant.lastName}`
                  : "— Freilos —"

                const isRowWithdrawn =
                  m.homeParticipant.withdrawn || (m.awayParticipant?.withdrawn ?? false)
                const isAlt = idx % 2 === 1
                const rowBg = isAlt ? styles.tableRowAlt : {}

                return (
                  <View
                    key={m.id}
                    wrap={false}
                    style={[styles.tableRow, rowBg, { alignItems: "center" }]}
                  >
                    <View style={{ width: SW.home }}>
                      <PlayerCell
                        name={homeName}
                        result={isCompleted && homeRes && !isRowWithdrawn ? homeRes : null}
                        isWinner={!isRowWithdrawn && homeWins}
                        isRowWithdrawn={isRowWithdrawn}
                        scoringType={scoringType}
                      />
                    </View>
                    <View style={{ width: SW.away }}>
                      <PlayerCell
                        name={awayName}
                        result={isCompleted && awayRes && !isRowWithdrawn ? awayRes : null}
                        isWinner={!isRowWithdrawn && awayWins}
                        isRowWithdrawn={isRowWithdrawn}
                        scoringType={scoringType}
                      />
                    </View>
                    <Text
                      style={[
                        isPending ? styles.statusPending : styles.statusDone,
                        { width: SW.status },
                      ]}
                    >
                      {m.homeParticipant.withdrawn || (m.awayParticipant?.withdrawn ?? false)
                        ? "Zur."
                        : statusLabel(m.status)}
                    </Text>
                  </View>
                )
              })}
          </View>
        ))}
      </View>
    </View>
  )
}

// ─── Dokument ─────────────────────────────────────────────────────────────────

export function SchedulePdf({
  leagueName,
  disciplineName,
  scoringType,
  scoringMode,
  standings,
  matchups,
  firstLegDeadline,
  secondLegDeadline,
  generatedAt,
  displayTimeZone,
  publicLink,
}: SchedulePdfProps): ReactElement {
  const firstLeg = matchups.filter((m) => m.round === "FIRST_LEG")
  const secondLeg = matchups.filter((m) => m.round === "SECOND_LEG")

  return (
    <Document title={`${leagueName} – Spielplan`} author="Ringwerk" creator="Ringwerk">
      <Page size="A4" style={styles.page}>
        {/* Kopfzeile */}
        <PdfHeader
          leagueName={leagueName}
          disciplineName={disciplineName}
          generatedAt={generatedAt}
          displayTimeZone={displayTimeZone}
          publicLink={publicLink}
        />

        {/* Tabelle */}
        {standings.length > 0 && (
          <StandingsSection rows={standings} scoringMode={scoringMode} scoringType={scoringType} />
        )}

        {/* Hinrunde */}
        {firstLeg.length > 0 && (
          <MatchupSection
            title="Hinrunde"
            subtitle={
              firstLegDeadline
                ? `Abgabe bis ${formatDateOnly(firstLegDeadline, displayTimeZone)}`
                : ""
            }
            matchups={firstLeg}
            scoringType={scoringType}
            scoringMode={scoringMode}
          />
        )}

        {/* Rückrunde */}
        {secondLeg.length > 0 && (
          <MatchupSection
            title="Rückrunde"
            subtitle={
              secondLegDeadline
                ? `Abgabe bis ${formatDateOnly(secondLegDeadline, displayTimeZone)}`
                : ""
            }
            matchups={secondLeg}
            scoringType={scoringType}
            scoringMode={scoringMode}
          />
        )}

        {/* Fußzeile */}
        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>{leagueName}</Text>
          <Text
            style={styles.footerText}
            render={({ pageNumber, totalPages }: { pageNumber: number; totalPages: number }) =>
              `Seite ${pageNumber} / ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  )
}
