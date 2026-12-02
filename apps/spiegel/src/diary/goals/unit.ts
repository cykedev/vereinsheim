// Was ein Ziel zählt, ohne Abhängigkeit zum Fachkern: Client-Komponenten (Sätze des Stands) nehmen es, ohne die
// Projektion ins Bündel des Browsers zu ziehen.

import type { GoalMeasure } from "./measure"

/** was gezählt wird: Scheiben (`card`, `average`), Serien (`series`, `spread`) oder Schüsse (`shot`) */
export type GoalUnit = "card" | "series" | "shot"

export const unitOf = (measure: GoalMeasure): GoalUnit =>
  measure === "shot" ? "shot" : measure === "series" || measure === "spread" ? "series" : "card"
