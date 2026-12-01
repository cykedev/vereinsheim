import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { ExerciseScreen } from "@/diary/components/ExerciseScreen"
import { exerciseView } from "@/diary/exercises/queries"
import { requireDiary } from "@/diary/page-guard"
import { db } from "@/lib/db"

export const metadata: Metadata = { title: "Übung" }

// Seite einer Übung: nur die eigene, nicht im Papierkorb
export default async function ExerciseRoute({ params }: { params: Promise<{ id: string }> }) {
  const { userId, timeZone } = await requireDiary()
  const { id } = await params
  const exercise = await exerciseView(db, userId, id, timeZone)
  if (!exercise) notFound()
  return <ExerciseScreen key={exercise.id} exercise={exercise} timeZone={timeZone} />
}
