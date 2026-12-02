// Schüsse herausnehmen (SF-12): was das Blatt an der Scheibe zeigt. Reine Funktionen; das Weglassen beim Schreiben
// (`withoutExcluded`, `shiftedSpan`) steht in `db/cards.ts`, wo `writeRevision` es braucht.

import {
  asOnPrintout,
  contextOf,
  inShotOrder,
  intervalsInOrder,
  pauseThresholdOf,
  shotNumbers,
  type MetricShot,
} from "@vereinsheim/shot-core/metrics"

import { shotFingerprint, toMetricShot, type ShotInput } from "../db/cards"

/** ein Schuss im Blatt „Schüsse herausnehmen“ */
export interface ShotChoice {
  fingerprint: string
  /** die Nummer wie auf der Seite, über alle Schüsse samt herausgenommenen */
  number: number
  firedAtMs: number | null
  decimalTenths: number | null
  ring: number | null
  xUm: number | null
  yUm: number | null
  /** herausgenommen */
  out: boolean
  /** Länge der Pause vor diesem Schuss, wenn sie über der Schwelle der Scheibe liegt; sonst null */
  pauseBeforeMs: number | null
}

type Marked = MetricShot & { fingerprint: string; out: boolean }

/**
 * Die Schüsse für das Blatt: die aktuellen und die herausgenommenen zusammen, so wie die Seite sie zeigt
 * (`asOnPrintout`: Probe neben Wertung fällt weg, nur Probe steht als Wertung), in Abgabefolge mit den Nummern der Seite
 * vor dem Herausnehmen. Eine Pause über der Schwelle der Scheibe (`pauseThresholdOf`, dieselbe Regel wie in der Analyse)
 * steht am Schuss danach: Dort beginnt oft ein anderer Schütze.
 */
export function shotChoices(
  current: readonly ShotInput[],
  out: readonly ShotInput[]
): ShotChoice[] {
  const all: Marked[] = [
    ...current.map((shot) => ({
      ...toMetricShot(shot),
      fingerprint: shotFingerprint(shot),
      out: false,
    })),
    ...out.map((shot) => ({
      ...toMetricShot(shot),
      fingerprint: shotFingerprint(shot),
      out: true,
    })),
  ]
  const shown = asOnPrintout(all) as readonly Marked[]
  const numbers = shotNumbers(shown)
  const ordered = inShotOrder(shown)
  // die ganze Karte als Kontext: Probe zwischen Wertung reißt keine Lücke (SF-04)
  const context = contextOf(shown, all)
  const threshold = pauseThresholdOf(shown, context)
  const pauses = new Map(
    intervalsInOrder(ordered, context).map((step) => [
      step.shot,
      step.intervalMs !== null && Number.isFinite(threshold) && step.intervalMs > threshold
        ? step.intervalMs
        : null,
    ])
  )
  return ordered.map((shot) => ({
    fingerprint: shot.fingerprint,
    number: numbers.get(shot) ?? 0,
    firedAtMs: shot.firedAtMs,
    decimalTenths: shot.decimalTenths,
    ring: shot.ring,
    xUm: shot.xUm,
    yUm: shot.yUm,
    out: shot.out,
    pauseBeforeMs: pauses.get(shot) ?? null,
  }))
}
