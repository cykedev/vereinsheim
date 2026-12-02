import { redirect } from "next/navigation"

// Übungen sind Ziele: Die alte Adresse führt auf „Neues Ziel“
export default function NewExerciseRoute() {
  redirect("/diary/goals/new")
}
