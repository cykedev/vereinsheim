// „Geübt“ lesen: welche Ziele an einem Abend zur Wahl stehen und welche Scheibe eines Eintrags womit geübt ist. Die
// Regel steht rein in `practice.ts`; hier nur die Zeilen dazu.

import type { Prisma } from "@/generated/prisma/client"
import type { Db } from "@/lib/db"

import { dateOfDay } from "../validation"
import { practiceOf } from "./practice"
import { ruleLabel } from "./stand-text"
import { storedMeasure } from "./validation"

export interface PracticeOption {
  id: string
  title: string
  /** die Messlatte in Worten („Jeder Schuss ab 9“) */
  rule: string
}

export interface EntryPractice {
  /** die Ziele zur Wahl, das zuletzt angelegte zuerst */
  options: PracticeOption[]
  /** je Scheibe des Eintrags das geübte Ziel; null: nichts geübt */
  byCard: Record<string, string | null>
}

/**
 * Ziele, mit denen man an einem Abend üben kann: eigene Ergebnisziele mit Messung, nicht im Papierkorb, mit der
 * Disziplin des Eintrags, deren Zeitraum den Tag einschließt (offen: ab dem Beginn)
 */
export const practiceGoalWhere = (userId: string, familyId: number, day: string) => {
  const date = dateOfDay(day)
  return {
    userId,
    deletedAt: null,
    kind: "result" as const,
    familyId,
    measure: { not: null },
    from: { lte: date },
    OR: [{ to: null }, { to: { gte: date } }],
  }
}

const GOAL_SELECT = {
  id: true,
  title: true,
  measure: true,
  threshold: true,
  scoring: true,
  shots: true,
  cards: true,
} as const

/** die Ziele zur Wahl an diesem Abend; ohne Disziplin keine */
export async function practiceOptions(
  db: Db | Prisma.TransactionClient,
  userId: string,
  familyId: number | null,
  day: string
): Promise<PracticeOption[]> {
  if (familyId === null) return []
  const rows = await db.diaryGoal.findMany({
    where: practiceGoalWhere(userId, familyId, day),
    orderBy: { createdAt: "desc" },
    select: GOAL_SELECT,
  })
  return rows.flatMap((row) => {
    const measure = storedMeasure(row)
    return measure ? [{ id: row.id, title: row.title, rule: ruleLabel(measure) }] : []
  })
}

/** die Wahl je Scheibe eines Eintrags und die Ziele dazu; `cards` in zeitlicher Folge */
export async function entryPractice(
  db: Db,
  userId: string,
  entry: { id: string; day: string; familyId: number | null; practiceGoalId: string | null },
  cards: readonly { id: string; warmup: boolean }[]
): Promise<EntryPractice> {
  const [options, rows] = await Promise.all([
    practiceOptions(db, userId, entry.familyId, entry.day),
    db.diaryCardPractice.findMany({
      where: { entryId: entry.id },
      select: { cardId: true, goalId: true },
    }),
  ])
  const byCard = practiceOf(
    cards,
    new Map(rows.map((row) => [row.cardId, row.goalId])),
    entry.practiceGoalId,
    new Set(options.map((option) => option.id))
  )
  return { options, byCard: Object.fromEntries(byCard) }
}
