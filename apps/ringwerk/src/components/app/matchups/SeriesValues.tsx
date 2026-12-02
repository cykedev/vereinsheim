import { formatDecimal1, formatRings } from "@/lib/series/scoring-format"
import type { MatchResultSummary } from "@/lib/matchups/types"
import type { ScoringType } from "@/generated/prisma/client"

/**
 * Ringe, Teiler und Ringteiler einer Serie in einer Paarung. Am Telefon reicht die Breite oft nicht für eine Zeile:
 * Umgebrochen wird nur zwischen den Werten, nie zwischen Zahl und Kürzel, und der Punkt bleibt am Ende der Zeile.
 * So brechen alle Zeilen einer Liste gleich um, ob mit ganzen Ringen oder Zehnteln.
 */
export function SeriesValues({
  series,
  scoringType,
}: {
  series: Pick<MatchResultSummary, "rings" | "teiler" | "ringteiler">
  scoringType: ScoringType
}) {
  return (
    <>
      <span className="whitespace-nowrap">{formatRings(series.rings, scoringType)} R ·</span>{" "}
      <span className="whitespace-nowrap">{formatDecimal1(series.teiler)} T ·</span>{" "}
      <span className="whitespace-nowrap">RT {formatDecimal1(series.ringteiler)}</span>
    </>
  )
}
