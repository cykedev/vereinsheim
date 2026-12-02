import { redirect } from "next/navigation"

// Übungen sind Ziele mit derselben Kennung: Die alte Adresse führt auf „Ziel ändern“
export default async function EditExerciseRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  redirect(`/diary/goals/${encodeURIComponent(id)}/edit`)
}
