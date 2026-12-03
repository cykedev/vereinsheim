// Nahtstelle auf Start: was das Tagebuch dort als eigenen Kasten zeigt. Start kennt nur den Platz, nicht das Tagebuch
// ([[adr-033]]).

import type { ReactNode } from "react"

import { StartGoals } from "@/diary/components/StartGoals"
import { startGoalBox } from "@/diary/goals/queries"
import { askText, goalRow } from "@/diary/goals/row-text"
import { diarySettings } from "@/diary/settings"
import type { Db } from "@/lib/db"

/** der Kasten „Deine Ziele“ nach den Abenden; null ohne Tagebuch und ohne etwas zu zeigen */
export async function startParts(
  db: Db,
  userId: string,
  timeZone: string,
  nowMs = Date.now()
): Promise<{ goals: ReactNode }> {
  if (!(await diarySettings(db, userId)).enabled) return { goals: null }
  const box = await startGoalBox(db, userId, timeZone, nowMs)
  if (!box) return { goals: null }
  return {
    goals: (
      <StartGoals
        ask={box.ask && { id: box.ask.id, text: askText(box.ask, timeZone) }}
        rows={box.running.map((goal) => goalRow(goal, timeZone))}
        more={box.more}
      />
    ),
  }
}
