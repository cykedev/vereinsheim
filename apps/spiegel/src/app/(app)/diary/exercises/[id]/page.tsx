import { redirect } from "next/navigation"

// Übungen sind Ziele mit derselben Kennung: Die alte Adresse führt auf die Seite des Ziels
export default async function ExerciseRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  redirect(`/diary/goals/${encodeURIComponent(id)}`)
}
