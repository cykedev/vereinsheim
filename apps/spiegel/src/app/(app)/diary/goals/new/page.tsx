import type { Metadata } from "next"

import { GoalForm } from "@/diary/components/GoalForm"
import { goalFormEntry, goalFormFamilies, todayIn } from "@/diary/goals/queries"
import { nextSeason, seasonOf } from "@/diary/goals/season"
import { requireDiary } from "@/diary/page-guard"
import { db } from "@/lib/db"

export const metadata: Metadata = { title: "Neues Ziel" }

const isKey = (value: string | string[] | undefined): value is string =>
  typeof value === "string" && /^[a-z0-9]{1,64}$/i.test(value)

// Neues Ziel: vorbelegt mit der laufenden Saison und der Disziplin der neuesten Scheibe. Aus dem Blatt einer Scheibe
// (`?entry=&card=`) offen seit dem Abend des Eintrags in seiner Disziplin; danach geht es zurück in den Eintrag.
export default async function NewGoalRoute({
  searchParams,
}: {
  searchParams: Promise<{ entry?: string | string[]; card?: string | string[] }>
}) {
  const { userId, timeZone } = await requireDiary()
  const { entry, card } = await searchParams
  const today = todayIn(timeZone)
  const [families, fromEntry] = await Promise.all([
    goalFormFamilies(db, userId, timeZone),
    isKey(entry) ? goalFormEntry(db, userId, entry, isKey(card) ? card : null) : null,
  ])
  return (
    <GoalForm
      goalId={null}
      goal={null}
      families={families}
      seasons={{ current: seasonOf(today), next: nextSeason(today) }}
      today={today}
      timeZone={timeZone}
      entry={fromEntry}
    />
  )
}
