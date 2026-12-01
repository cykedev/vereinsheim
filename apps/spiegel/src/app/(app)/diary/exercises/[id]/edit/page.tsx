import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { ExerciseForm } from "@/diary/components/ExerciseForm"
import { exerciseForEdit } from "@/diary/exercises/queries"
import { goalFormFamilies } from "@/diary/goals/queries"
import { requireDiary } from "@/diary/page-guard"
import { db } from "@/lib/db"

export const metadata: Metadata = { title: "Übung ändern" }

// Übung ändern: nur die eigene, nicht im Papierkorb
export default async function EditExerciseRoute({ params }: { params: Promise<{ id: string }> }) {
  const { userId, timeZone } = await requireDiary()
  const { id } = await params
  const [exercise, families] = await Promise.all([
    exerciseForEdit(db, userId, id),
    goalFormFamilies(db, userId, timeZone),
  ])
  if (!exercise) notFound()
  return (
    <ExerciseForm
      exerciseId={exercise.id}
      exercise={exercise}
      entries={exercise.entries}
      families={families}
    />
  )
}
