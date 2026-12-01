import type { Metadata } from "next"

import { ExerciseForm } from "@/diary/components/ExerciseForm"
import { goalFormFamilies } from "@/diary/goals/queries"
import { requireDiary } from "@/diary/page-guard"
import { db } from "@/lib/db"

export const metadata: Metadata = { title: "Neue Übung" }

// Neue Übung: vorbelegt mit der Disziplin aus `?family=` (aus einem Eintrag), sonst der der neuesten Scheibe; mit
// `?entry=` geht es danach zurück in diesen Eintrag, die Übung dort gewählt
export default async function NewExerciseRoute({
  searchParams,
}: {
  searchParams: Promise<{ family?: string | string[]; entry?: string | string[] }>
}) {
  const { userId, timeZone } = await requireDiary()
  const { family, entry } = await searchParams
  const families = await goalFormFamilies(db, userId, timeZone)
  return (
    <ExerciseForm
      exerciseId={null}
      exercise={null}
      families={families}
      familySlug={typeof family === "string" ? family : null}
      entryId={typeof entry === "string" && /^[a-z0-9]{1,64}$/i.test(entry) ? entry : null}
    />
  )
}
