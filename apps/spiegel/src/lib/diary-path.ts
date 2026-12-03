/** gehört die Adresse zum Tagebuch: `/diary` und alles darunter (nur der Pfad, der Rahmen setzt damit den Bereich) */
export const isDiaryPath = (pathname: string) =>
  pathname === "/diary" || pathname.startsWith("/diary/")

/** gehört die Adresse zu den Zielen: `/diary/goals` und die Seiten eines Ziels (der Rahmen markiert dann „Ziele“) */
export const isGoalsPath = (pathname: string) =>
  pathname === "/diary/goals" || pathname.startsWith("/diary/goals/")
