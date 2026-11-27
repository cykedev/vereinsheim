// Passt eine Lesung zur Disziplin der Scheibe? ([[meyton-printout]] „Werte lesen“). Rein. Das Scheibenbild erkennt
// Spiegel an den gezeichneten Ringen: Ihre Verhältnisse sind je Scheibe eindeutig, gleich in welchem Maßstab das Bild
// gedruckt ist. Ein anderes Scheibenbild ist ein Widerspruch (die Werte gehören zu einer anderen Scheibe). Schusszahl,
// Serienlänge und Schreibweise der Summen sind nur Hinweise: Meyton kennt mehr Schüsse als das Soll (SF-08),
// Zwischenausdrucke weniger, und übernommene Scheiben werten Probe als Training.

import type { PrintoutReading } from "@vereinsheim/meyton-pdf/reading"
import { plannedShotsOf, seriesShotsOf } from "@vereinsheim/shot-core/discipline"
import { TARGETS, type TargetId, type TargetImage } from "@vereinsheim/shot-core/targets"

import type { Scoring } from "@/generated/prisma/client"

const MM = 1000

/** jedes Verhältnis Punkt je mm höchstens so weit neben dem Median */
export const SCALE_TOLERANCE = 0.005
/** mit weniger Ringen ist ein Bild kein Beleg für ein Scheibenbild */
const MIN_RINGS = 4
/** so viele Kreise darf ein Bild mehr zeichnen als die Scheibe Ringe hat (etwa eine zweite Innenzehn) */
const MAX_EXTRA_RINGS = 2

/** Durchmesser der Ringe der Scheibe in mm, absteigend: Ring 1 bis 10, dann der Innenzehner */
export function ringDiametersMm(target: TargetImage): number[] {
  return [...target.ringRadiiUm.map((r) => (2 * r) / MM), target.innerTen.diameterMm]
}

/**
 * die Ringe, wie ein Trefferbild sie zeigt: gleiche Durchmesser einmal, wie der Leser sie zusammenfasst. Beim Luftgewehr
 * sind Ring 10 und Innenzehn beide 0,5 mm, gezeichnet ist ein Kreis
 */
export function drawnRingDiametersMm(target: TargetImage): number[] {
  return ringDiametersMm(target).filter(
    (mm, i, all) => !all.slice(0, i).some((before) => Math.abs(before - mm) < 1e-9)
  )
}

function median(sorted: readonly number[]): number {
  const mid = sorted.length / 2
  return sorted.length % 2 === 1 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2
}

/** Punkt je mm aus den gezeichneten Ringen (Median der Verhältnisse); null, wenn die Zahl der Ringe nicht passt */
export function scaleFromRings(
  ringPt: readonly number[],
  ringMm: readonly number[]
): number | null {
  if (ringPt.length !== ringMm.length || ringPt.length === 0) return null
  const ratios = ringPt.map((pt, i) => pt / ringMm[i]).sort((a, b) => a - b)
  return median(ratios)
}

/** passen gezeichnete Ringe genau zu diesen Durchmessern? Jedes Verhältnis nahe am gemeinsamen Maßstab */
export function ringsFit(ringPt: readonly number[], ringMm: readonly number[]): boolean {
  const scale = scaleFromRings(ringPt, ringMm)
  if (scale === null || !(scale > 0)) return false
  return ringPt.every((pt, i) => Math.abs(pt / ringMm[i] / scale - 1) <= SCALE_TOLERANCE)
}

/**
 * Die gezeichneten Kreise, die die Ringe dieser Scheibe sind, in derselben Folge: Jeder Ring der Scheibe muss im
 * gemeinsamen Maßstab gezeichnet sein (`ringsFit`); bis zu `MAX_EXTRA_RINGS` weitere Kreise bleiben außen vor. Null, wenn
 * ein Ring fehlt oder mehr Kreise übrig sind. Der Maßstab kommt aus einem der äußersten Kreise als Ring 1.
 */
export function matchRings(ringPt: readonly number[], ringMm: readonly number[]): number[] | null {
  const extra = ringPt.length - ringMm.length
  if (ringMm.length === 0 || extra < 0 || extra > MAX_EXTRA_RINGS) return null
  if (extra === 0) return ringsFit(ringPt, ringMm) ? [...ringPt] : null
  for (let anchor = 0; anchor <= extra; anchor++) {
    const scale = ringPt[anchor] / ringMm[0]
    if (!(scale > 0)) continue
    const matched: number[] = []
    let from = anchor
    for (const mm of ringMm) {
      const at = ringPt.findIndex(
        (pt, i) => i >= from && Math.abs(pt / mm / scale - 1) <= SCALE_TOLERANCE
      )
      if (at === -1) break
      matched.push(ringPt[at])
      from = at + 1
    }
    if (matched.length === ringMm.length && ringsFit(matched, ringMm)) return matched
  }
  return null
}

/**
 * Das Scheibenbild eines Trefferbilds aus seinen Ringen: genau eins aus der Bibliothek passt → seine Id; keins →
 * `other` (eine Scheibe, die Spiegel nicht kennt); zu wenige Ringe oder mehrere passen → null (nicht entscheidbar)
 */
export function recognizeTarget(ringDiametersPt: readonly number[]): TargetId | "other" | null {
  if (ringDiametersPt.length < MIN_RINGS) return null
  const fitting = (Object.keys(TARGETS) as TargetId[]).filter(
    (id) => matchRings(ringDiametersPt, drawnRingDiametersMm(TARGETS[id])) !== null
  )
  if (fitting.length === 1) return fitting[0]
  return fitting.length === 0 ? "other" : null
}

/** was Spiegel über die Disziplin einer Scheibe weiß */
export interface DisciplineFacts {
  targetId: TargetId | null
  meytonId: number | null
  /** wie gespeichert: null aus der DisziplinID, 0 keine feste (`plannedShotsOf`) */
  plannedShots: number | null
  /** wie gespeichert (`seriesShotsOf`) */
  seriesShots: number | null
  officialScoring: Scoring | null
}

/** die Spalten einer Disziplin, aus denen `disciplineFacts` liest */
export const DISCIPLINE_FACTS_SELECT = {
  targetId: true,
  meytonId: true,
  plannedShots: true,
  seriesShots: true,
  officialScoring: true,
} as const

/** die Zeile einer Disziplin als Fakten; ein Scheibenbild, das die Bibliothek nicht kennt, gilt als keins */
export function disciplineFacts(row: {
  targetId: string | null
  meytonId: number | null
  plannedShots: number | null
  seriesShots: number | null
  officialScoring: Scoring | null
}): DisciplineFacts {
  const targetId =
    row.targetId !== null && Object.hasOwn(TARGETS, row.targetId)
      ? (row.targetId as TargetId)
      : null
  return { ...row, targetId }
}

/** ein Widerspruch: Die Werte gehören zu einer anderen Scheibe */
export type FitProblem = "target"
/** Hinweise, keine Widersprüche */
export type FitNote = "shots" | "seriesLength" | "scoring"

export function disciplineFit(
  reading: PrintoutReading,
  discipline: DisciplineFacts
): { problem: FitProblem | null; notes: FitNote[] } {
  const whole = reading.pictures[0]
  const recognized = whole ? recognizeTarget(whole.ringDiametersPt) : null
  // ohne Scheibenbild der Disziplin (eine eigene Scheibe) passt nur ein Bild, das keins der Bibliothek ist
  const problem =
    recognized !== null && recognized !== (discipline.targetId ?? "other") ? "target" : null

  const notes: FitNote[] = []
  if (!reading.probe) {
    const planned = plannedShotsOf(discipline.meytonId, discipline.plannedShots)
    if (planned !== null && reading.shots.length > planned) notes.push("shots")
    const perSeries = seriesShotsOf(discipline.seriesShots, planned)
    if (
      perSeries !== null &&
      reading.series.some(
        (series, i) =>
          series.shots > perSeries || (i < reading.series.length - 1 && series.shots !== perSeries)
      )
    )
      notes.push("seriesLength")
  }
  // gespeicherte Lesungen vor v3 tragen keine Schreibweise
  const notation = reading.notation as PrintoutReading["notation"] | undefined
  if (
    (notation === "tenthsFirst" && discipline.officialScoring === "rings") ||
    (notation === "ringsFirst" && discipline.officialScoring === "decimal")
  )
    notes.push("scoring")
  return { problem, notes }
}
