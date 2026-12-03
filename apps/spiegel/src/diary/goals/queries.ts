// Was die Seiten der Ziele lesen: die Liste in Gruppen, ein Ziel mit Stand und Einträgen im Zeitraum, die Vorgaben des
// Formulars und die Zeile auf Start. Scheiben nur über `resultGoalCards` (die schmale Schnittstelle).

import { zonedDayStartMs } from "@vereinsheim/lib/format"
import { DEFAULT_PROGRESS, urlFromRoute } from "@vereinsheim/shot-ui/nav/routes"
import { addDays, eveningDay } from "@vereinsheim/shot-ui/period/calendar"

import type { Db } from "@/lib/db"
import {
  resultFamilies,
  resultGoalCards,
  resultGoalDefaults,
  type GoalCard,
} from "@/lib/results-read"

import { cardsOfEntries, diaryList, type EntrySummary, type Family } from "../queries"
import { dayOfDate } from "../validation"
import { goalDetail, type GoalDetail } from "./detail"
import { closer, practiceComparison, type Closer, type PracticeComparison } from "./judgement"
import { measureGoal, type GoalRule, type GoalStand } from "./measure"
import { cardReadings, type CardReading } from "./reading"
import { practiceOf } from "./practice"
import { goalPhase, type GoalPhase } from "./season"
import { SUGGEST_DAYS, thresholdSuggestions, type Suggestions } from "./suggest"
import { storedMeasure, type GoalData } from "./validation"

const DAY_MS = 86_400_000

const GOAL_SELECT = {
  id: true,
  title: true,
  note: true,
  kind: true,
  familyId: true,
  from: true,
  to: true,
  measure: true,
  threshold: true,
  scoring: true,
  shots: true,
  cards: true,
  outcome: true,
  createdAt: true,
} as const

type GoalRow = {
  id: string
  title: string
  note: string | null
  kind: "result" | "process"
  familyId: number | null
  from: Date
  to: Date | null
  measure: "card" | "series" | "average" | "shot" | "spread" | null
  threshold: { toString(): string } | null
  scoring: "rings" | "decimal" | null
  shots: number | null
  cards: "all" | "training" | "competition"
  outcome: "yes" | "partly" | "no" | null
  createdAt: Date
}

/** heute als Abend in der Anzeige-Zone (vor 4 Uhr der Vortag), wie die Scheiben zählen */
export const todayIn = (timeZone: string, nowMs = Date.now()) => eveningDay(nowMs, timeZone)

/** die Regel der Messung eines Ziels; null ohne Messung oder ohne Disziplin */
function ruleOf(row: GoalRow): GoalRule | null {
  const measure = storedMeasure(row)
  if (!measure || row.familyId === null || row.kind !== "result") return null
  return { ...measure, from: dayOfDate(row.from), to: toDay(row) }
}

/** das Ende eines Ziels als ISO-Tag; null: offen */
const toDay = (row: Pick<GoalRow, "to">) => (row.to === null ? null : dayOfDate(row.to))

/** die Scheiben je Familie über die Zeiträume der Ziele (offen bis heute), eine Abfrage je Familie */
async function cardsByFamily(
  db: Db,
  userId: string,
  rows: readonly GoalRow[],
  timeZone: string,
  today: string
): Promise<Map<number, GoalCard[]>> {
  const ranges = new Map<number, { from: string; to: string }>()
  for (const row of rows) {
    if (!ruleOf(row)) continue
    const range = { from: dayOfDate(row.from), to: toDay(row) ?? today }
    const known = ranges.get(row.familyId!)
    ranges.set(
      row.familyId!,
      known
        ? {
            from: range.from < known.from ? range.from : known.from,
            to: range.to > known.to ? range.to : known.to,
          }
        : range
    )
  }
  const out = new Map<number, GoalCard[]>()
  for (const [familyId, range] of ranges) {
    const cards = await resultGoalCards(db, {
      ownerId: userId,
      familyId,
      // ein Tag mehr an beiden Enden: Der Abend zählt nach seinem Tag, ein Beginn kurz nach Mitternacht gehört davor
      fromMs: zonedDayStartMs(range.from, timeZone) - DAY_MS,
      toMs: zonedDayStartMs(range.to, timeZone) + 2 * DAY_MS,
      timeZone,
    })
    out.set(familyId, cards)
  }
  return out
}

export interface GoalSummary {
  id: string
  title: string
  kind: "result" | "process"
  family: Family | null
  from: string
  /** null: offen */
  to: string | null
  phase: GoalPhase
  outcome: "yes" | "partly" | "no" | null
  rule: GoalRule | null
  stand: GoalStand | null
  /** Einträge der Disziplin im Zeitraum (bei einem Ziel ohne Disziplin alle) */
  entries: number
}

const inPeriod = (entry: { day: string; family: Family | null }, goal: GoalRow) =>
  entry.day >= dayOfDate(goal.from) &&
  (goal.to === null || entry.day <= dayOfDate(goal.to)) &&
  (goal.familyId === null || entry.family?.id === goal.familyId)

/**
 * Ziele mit Stand: gemessen über die Scheiben ihrer Zeiträume, mit Disziplin und Zustand. Die Einträge im Zeitraum
 * zählt `entries: "all"` für jedes Ziel; `"process"` liest sie nur, wenn ein Prozessziel dabei ist (sonst 0), damit
 * Start nicht alle Einträge lädt.
 */
async function summarize(
  db: Db,
  userId: string,
  rows: readonly GoalRow[],
  timeZone: string,
  today: string,
  entries: "all" | "process" = "all"
): Promise<GoalSummary[]> {
  if (!rows.length) return []
  const needEntries = entries === "all" || rows.some((row) => row.kind === "process")
  const [families, entryList, cards] = await Promise.all([
    resultFamilies(db, userId),
    needEntries ? diaryList(db, userId, timeZone) : Promise.resolve([]),
    cardsByFamily(db, userId, rows, timeZone, today),
  ])
  const familyOf = new Map(families.map((family) => [family.id, family]))
  return rows.map((row): GoalSummary => {
    const rule = ruleOf(row)
    return {
      id: row.id,
      title: row.title,
      kind: row.kind,
      family: row.familyId === null ? null : (familyOf.get(row.familyId) ?? null),
      from: dayOfDate(row.from),
      to: toDay(row),
      phase: goalPhase({ from: dayOfDate(row.from), to: toDay(row) }, today),
      outcome: row.outcome,
      rule,
      stand: rule ? measureGoal(rule, cards.get(row.familyId!) ?? []) : null,
      entries: entryList.filter((entry) => inPeriod(entry, row)).length,
    }
  })
}

/** laufende nach Ende, offene danach nach Beginn */
const byEnd = (a: { from: string; to: string | null }, b: { from: string; to: string | null }) =>
  (a.to ?? "9999-12-31").localeCompare(b.to ?? "9999-12-31") || a.from.localeCompare(b.from)

/** die Ziele, die nicht im Papierkorb liegen, mit Stand, dazu das gefragte (`askedGoal`) */
export async function goalList(
  db: Db,
  userId: string,
  timeZone: string,
  nowMs = Date.now()
): Promise<{
  ask: AskedGoal | null
  running: GoalSummary[]
  upcoming: GoalSummary[]
  past: GoalSummary[]
}> {
  const today = todayIn(timeZone, nowMs)
  const rows = await db.diaryGoal.findMany({
    where: { userId, deletedAt: null },
    select: GOAL_SELECT,
  })
  const summaries = await summarize(db, userId, rows, timeZone, today)
  const ask = askedGoal(rows, today)
  return {
    ask,
    running: summaries.filter((goal) => goal.phase.phase === "running").sort(byEnd),
    upcoming: summaries
      .filter((goal) => goal.phase.phase === "upcoming")
      .sort((a, b) => a.from.localeCompare(b.from)),
    // das gefragte Ziel steht oben in der Frage, nicht noch einmal hier
    past: summaries
      .filter((goal) => goal.phase.phase === "past" && goal.id !== ask?.id)
      .sort((a, b) => b.to!.localeCompare(a.to!)),
  }
}

export interface GoalView extends GoalSummary {
  note: string | null
  entryList: EntrySummary[]
  /** der Fortschritt mit Zeitraum, Disziplin und Art des Ziels; null ohne Disziplin */
  progressHref: string | null
  /** „Woran es hängt“; null ohne Messung */
  detail: GoalDetail | null
  /** „Kommst du näher?“; null ohne Messung */
  closer: Closer | null
  /** „Beim Üben“: die geübten Scheiben gegen die übrigen; null ohne Messung */
  practice: PracticeComparison | null
  /** die gezählten Scheiben mit dem, was sie beigetragen haben, die neueste zuerst */
  recentCards: CardReading[]
}

/**
 * die Scheiben, die mit einem Ziel geübt sind: aus den Einträgen mit dem Ziel als Vorgabe des Abends oder an einer
 * Scheibe, je Eintrag nach `practiceOf`. Gilt das Ziel an einem Abend nicht (andere Disziplin, außerhalb des
 * Zeitraums), ist dort nichts damit geübt.
 */
export async function practicedCardIds(
  db: Db,
  userId: string,
  goal: Pick<GoalRow, "id" | "familyId" | "from" | "to">,
  timeZone: string
): Promise<Set<string>> {
  const entries = await db.diaryEntry.findMany({
    where: {
      userId,
      deletedAt: null,
      OR: [{ practiceGoalId: goal.id }, { practices: { some: { goalId: goal.id } } }],
    },
    select: { id: true, day: true, familyId: true, practiceGoalId: true },
  })
  const out = new Set<string>()
  if (!entries.length) return out
  const [byEntry, rows] = await Promise.all([
    cardsOfEntries(db, userId, timeZone),
    db.diaryCardPractice.findMany({
      where: { entryId: { in: entries.map((entry) => entry.id) } },
      select: { cardId: true, entryId: true, goalId: true },
    }),
  ])
  for (const entry of entries) {
    const day = dayOfDate(entry.day)
    const fits =
      entry.familyId !== null &&
      entry.familyId === goal.familyId &&
      day >= dayOfDate(goal.from) &&
      (goal.to === null || day <= dayOfDate(goal.to))
    const chosen = practiceOf(
      byEntry.get(entry.id) ?? [],
      new Map(
        rows.filter((row) => row.entryId === entry.id).map((row) => [row.cardId, row.goalId])
      ),
      entry.practiceGoalId,
      new Set(fits ? [goal.id] : [])
    )
    for (const [cardId, goalId] of chosen) if (goalId === goal.id) out.add(cardId)
  }
  return out
}

/** ein eigenes Ziel, das nicht im Papierkorb liegt; sonst null */
export async function goalView(
  db: Db,
  userId: string,
  goalId: string,
  timeZone: string,
  nowMs = Date.now()
): Promise<GoalView | null> {
  const row = await db.diaryGoal.findFirst({
    where: { id: goalId, userId, deletedAt: null },
    select: GOAL_SELECT,
  })
  if (!row) return null
  const today = todayIn(timeZone, nowMs)
  const [families, entries, cards, practicedIds] = await Promise.all([
    resultFamilies(db, userId),
    diaryList(db, userId, timeZone),
    cardsByFamily(db, userId, [row], timeZone, today),
    practicedCardIds(db, userId, row, timeZone),
  ])
  const family =
    row.familyId === null ? null : (families.find((f) => f.id === row.familyId) ?? null)
  const rule = ruleOf(row)
  const from = dayOfDate(row.from)
  const to = toDay(row)
  const end = to ?? today
  const entryList = entries.filter((entry) => inPeriod(entry, row))
  const familyCards = rule ? (cards.get(row.familyId!) ?? []) : []
  const practicedCards = familyCards.filter((card) => practicedIds.has(card.id))
  const stand = rule ? measureGoal(rule, familyCards) : null
  const recentCards = rule && stand ? cardReadings(rule, stand, familyCards, practicedIds) : []
  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
    family,
    from,
    to,
    phase: goalPhase({ from, to }, today),
    outcome: row.outcome,
    rule,
    stand,
    entries: entryList.length,
    note: row.note,
    entryList,
    progressHref: family
      ? urlFromRoute({
          page: "progress",
          section: null,
          query: {
            ...DEFAULT_PROGRESS,
            family: family.slug,
            kind: row.kind === "result" && rule ? rule.cards : "all",
            choice: { type: "free", from, to: today < end ? (today < from ? from : today) : end },
          },
        })
      : null,
    detail: rule && stand ? goalDetail(rule, stand, familyCards, recentCards, today) : null,
    closer: rule && stand ? closer(rule, stand) : null,
    practice: rule && stand ? practiceComparison(rule, stand, practicedCards) : null,
    recentCards,
  }
}

/** ein Ziel zum Ändern, wie das Formular es braucht; null, wenn es fehlt */
export async function goalForEdit(
  db: Db,
  userId: string,
  goalId: string
): Promise<(GoalData & { id: string }) | null> {
  const row = await db.diaryGoal.findFirst({
    where: { id: goalId, userId, deletedAt: null },
    select: GOAL_SELECT,
  })
  if (!row) return null
  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
    familyId: row.familyId,
    from: dayOfDate(row.from),
    to: toDay(row),
    measure: storedMeasure(row),
  }
}

/** Vorgaben des Formulars je Disziplin: Wertung und die häufigsten Schusszahlen ihrer Scheiben */
export interface FamilyDefaults {
  family: Family
  scoring: "rings" | "decimal"
  shots: number
  seriesShots: number
}

/**
 * die Disziplinen zur Wahl mit ihren Vorgaben, die der neuesten eigenen Scheibe zuerst; ohne eigene Scheiben die
 * Vorgaben 40 und 10 Schuss in Zehnteln
 */
export async function goalFormFamilies(
  db: Db,
  userId: string,
  timeZone: string
): Promise<FamilyDefaults[]> {
  const [families, defaults] = await Promise.all([
    resultFamilies(db, userId),
    resultGoalDefaults(db, userId, timeZone),
  ])
  const byFamily = new Map(defaults.map((d) => [d.familyId, d]))
  return families
    .map((family) => {
      const d = byFamily.get(family.id)
      return {
        defaults: {
          family,
          scoring: d?.scoring ?? ("decimal" as const),
          shots: d?.usualShots ?? 40,
          seriesShots: d?.usualSeriesShots ?? 10,
        },
        latest: d?.latestMs ?? 0,
      }
    })
    .sort(
      (a, b) => b.latest - a.latest || a.defaults.family.name.localeCompare(b.defaults.family.name)
    )
    .map((item) => item.defaults)
}

/** was eine Messung mit den Scheiben im Zeitraum ergäbe (die Vorschau im Formular) */
export async function goalPreview(
  db: Db,
  userId: string,
  familyId: number,
  rule: GoalRule,
  timeZone: string
): Promise<GoalStand> {
  const cards = await resultGoalCards(db, {
    ownerId: userId,
    familyId,
    fromMs: zonedDayStartMs(rule.from, timeZone) - DAY_MS,
    toMs: zonedDayStartMs(rule.to ?? todayIn(timeZone), timeZone) + 2 * DAY_MS,
    timeZone,
  })
  return measureGoal(rule, cards)
}

/**
 * Eintrag und Scheibe für „Neues Ziel“ aus dem Blatt einer Scheibe: nur ein eigener Eintrag, der nicht im Papierkorb
 * liegt, sonst null. Ob die Scheibe zum Eintrag gehört, prüft das Anlegen.
 */
export async function goalFormEntry(
  db: Db,
  userId: string,
  entryId: string,
  cardId: string | null
): Promise<{ id: string; cardId: string | null; day: string; familyId: number | null } | null> {
  const row = await db.diaryEntry.findFirst({
    where: { id: entryId, userId, deletedAt: null },
    select: { id: true, day: true, familyId: true },
  })
  return row ? { id: row.id, cardId, day: dayOfDate(row.day), familyId: row.familyId } : null
}

/** Vorschläge für die Messlatte über die Scheiben der Familie der letzten 180 Tage bis heute */
export async function goalSuggestions(
  db: Db,
  userId: string,
  familyId: number,
  rule: Pick<GoalRule, "measure" | "scoring" | "shots">,
  timeZone: string,
  nowMs = Date.now()
): Promise<Suggestions | null> {
  const today = todayIn(timeZone, nowMs)
  const cards = await resultGoalCards(db, {
    ownerId: userId,
    familyId,
    fromMs: zonedDayStartMs(today, timeZone) - SUGGEST_DAYS * DAY_MS,
    toMs: zonedDayStartMs(today, timeZone) + 2 * DAY_MS,
    timeZone,
  })
  return thresholdSuggestions(rule, cards)
}

/** so lange nach dem Ende fragt Start „Hat es geklappt?“; ältere Ziele, auch übernommene, fragen nicht ewig */
export const ASK_DAYS = 30
/** so viele laufende Ziele stehen auf Start, die übrigen hinter „Alle Ziele“ */
export const START_GOALS = 3

/** das Ziel, nach dem gefragt wird; nur was die Frage nennt */
export interface AskedGoal {
  id: string
  title: string
  /** ISO-Tag des Endes */
  to: string
}

export interface StartGoalBox {
  /** das zuletzt geendete Ziel ohne Antwort, höchstens `ASK_DAYS` her (`askedGoal`) */
  ask: AskedGoal | null
  /** die ersten `START_GOALS` laufenden in der Folge der Liste, mit Stand */
  running: GoalSummary[]
  /** laufende darüber hinaus */
  more: number
}

const span = (row: Pick<GoalRow, "from" | "to">) => ({ from: dayOfDate(row.from), to: toDay(row) })

/**
 * nach welchem Ziel Start und die Liste fragen („Hat es geklappt?“): das zuletzt geendete ohne Antwort, höchstens
 * `ASK_DAYS` Tage her, bei gleichem Ende das mit der kleineren Kennung (Start und Liste lesen in verschiedener Folge);
 * null, wenn keines
 */
export function askedGoal(
  rows: readonly Pick<GoalRow, "id" | "title" | "from" | "to" | "outcome">[],
  today: string
): AskedGoal | null {
  // auf Tagen gerechnet, nicht in Stunden: eine Zeitumstellung verschiebt die Grenze sonst um einen Tag
  const since = addDays(today, -ASK_DAYS)
  return (
    rows
      .filter((row) => row.outcome === null && goalPhase(span(row), today).phase === "past")
      .map((row) => ({ id: row.id, title: row.title, to: toDay(row)! }))
      .filter((goal) => goal.to >= since)
      .sort((a, b) => b.to.localeCompare(a.to) || a.id.localeCompare(b.id))[0] ?? null
  )
}

/**
 * der Kasten „Deine Ziele“ auf Start; null, wenn es nichts zu fragen und kein laufendes Ziel gibt. Liest nur Ziele, die
 * laufen oder höchstens `ASK_DAYS` vorbei sind, und misst nur die gezeigten laufenden: Start lädt bei jedem Aufruf.
 */
export async function startGoalBox(
  db: Db,
  userId: string,
  timeZone: string,
  nowMs = Date.now()
): Promise<StartGoalBox | null> {
  const today = todayIn(timeZone, nowMs)
  // auf Tagen gerechnet, nicht in Stunden: eine Zeitumstellung verschiebt die Grenze sonst um einen Tag
  const since = addDays(today, -ASK_DAYS)
  const rows = await db.diaryGoal.findMany({
    where: {
      userId,
      deletedAt: null,
      from: { lte: new Date(`${today}T00:00:00.000Z`) },
      OR: [{ to: null }, { to: { gte: new Date(`${since}T00:00:00.000Z`) } }],
    },
    select: GOAL_SELECT,
  })
  const running = rows.filter((row) => goalPhase(span(row), today).phase === "running")
  running.sort((a, b) => byEnd(span(a), span(b)))
  const ask = askedGoal(rows, today)
  if (!ask && !running.length) return null
  return {
    ask,
    running: await summarize(db, userId, running.slice(0, START_GOALS), timeZone, today, "process"),
    more: Math.max(0, running.length - START_GOALS),
  }
}
