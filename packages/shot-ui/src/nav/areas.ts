// Bereiche der Navigation (`vault/spiegel/spiegel-navigation.md`, „Bereiche und Adressen“, „App-Rahmen“): zu welchem
// Bereich eine Seite gehört und wohin die Einträge der Navigation führen. Reine Funktionen.

import {
  DEFAULT_COMPARE,
  DEFAULT_LIST,
  DEFAULT_PROGRESS,
  type CompareQuery,
  type CardOrigin,
  type ListRoute,
  type ProgressRoute,
  type Route,
} from "./routes"

/** die Bereiche der Navigation; Admin sieht nur ein Admin, Tagebuch und Ziele nur mit Tagebuch */
export type Area =
  "start" | "cards" | "diary" | "goals" | "scan" | "progress" | "compare" | "profile" | "admin"

/** der Bereich einer Herkunft: die Liste und ein direkter Link gehören zu Scheiben */
const originArea = (origin: CardOrigin): Area =>
  origin?.from === "start" ? "start" : origin?.from === "progress" ? "progress" : "cards"

/**
 * der Bereich einer Seite; eine Scheibe gehört zu dem, aus dem sie kam; Vergleichen ist eine Unterseite von Fortschritt,
 * Ziele eine des Tagebuchs
 */
export function areaOf(route: Route): Area | null {
  switch (route.page) {
    case "start":
    case "open":
      return "start"
    case "cards":
      return "cards"
    case "progress":
      return "progress"
    case "scan":
      return "scan"
    case "profile":
    case "trash":
      return "profile"
    case "admin":
      return "admin"
    case "diary":
      return "diary"
    case "goals":
      return "goals"
    case "card":
      return originArea(route.origin)
    case "compare":
      return "compare"
    case "unknown":
      return null
  }
}

/** die letzte Adresse der Bereiche mit Filtern; null: noch nicht besucht */
export interface AreaMemory {
  cards: ListRoute | null
  progress: ProgressRoute | null
}

/**
 * Wohin die Einträge der Navigation führen: Scheiben und Fortschritt zur letzten Adresse des Bereichs, wie
 * Reiter einer App, mit der zuletzt gewählten Familie; ohne letzte Adresse die Vorgabe
 * mit dieser Familie. Der Abend der Liste und der Abschnitt des Fortschritts fallen weg; wechselt die Familie,
 * auch die Wahl im Fortschritt (sie gehört zur anderen). Trug die gemerkte Adresse keine Familie, hat der Server sie
 * aufgelöst; die Wahl bleibt (gehört sie doch zu einer anderen, zeigt der Fortschritt sie nur nicht). Ohne Familie bleibt
 * die gemerkte.
 */
export function areaLinks(memory: AreaMemory, family: string | null): Record<Area, Route> {
  const listFamily = family ?? memory.cards?.query.family ?? null
  const progress = memory.progress?.query ?? { ...DEFAULT_PROGRESS }
  const progressFamily = family ?? progress.family
  return {
    start: { page: "start" },
    cards: {
      page: "cards",
      query: { ...(memory.cards?.query ?? DEFAULT_LIST), family: listFamily },
      evening: null,
    },
    scan: { page: "scan" },
    progress: {
      page: "progress",
      query: {
        ...progress,
        family: progressFamily,
        chosen:
          progress.family === null || progressFamily === progress.family ? progress.chosen : null,
      },
      section: null,
    },
    // Vergleichen beginnt mit seinen Vorgaben in der Familie des Fortschritts
    compare: {
      page: "compare",
      query: { ...DEFAULT_COMPARE, family: progressFamily } as CompareQuery,
    },
    diary: { page: "diary" },
    goals: { page: "goals" },
    profile: { page: "profile" },
    admin: { page: "admin", section: null },
  }
}
