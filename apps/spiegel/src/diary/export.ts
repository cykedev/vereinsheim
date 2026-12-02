// Export des Tagebuchs als eigener Teil ([[adr-033]] „Datenschutz des Tagebuchs“): Einstellung, alle Einträge (mit
// „geübt“ je Scheibe), Ziele und Abläufe mit allen Feldern und Werten, auch die im Papierkorb; Scheiben und Familien als
// Kennung. Die Übungen aus der Zeit vor den Zielen stehen dabei, solange es sie in der Datenbank gibt.

import type { Db } from "@/lib/db"

import { dayOfDate } from "./validation"

export async function diaryExport(db: Db, userId: string): Promise<unknown> {
  const [settings, entries, goals, routines, exercises] = await Promise.all([
    db.diarySettings.findUnique({
      where: { userId },
      select: { enabled: true, noticeSeenAt: true },
    }),
    db.diaryEntry.findMany({
      where: { userId },
      orderBy: [{ day: "asc" }, { createdAt: "asc" }],
      include: {
        cards: { select: { cardId: true, link: true } },
        scales: { select: { part: true, aspect: true, value: true } },
        executions: { select: { cardId: true, series: true, value: true } },
        practices: { select: { cardId: true, goalId: true } },
      },
    }),
    db.diaryGoal.findMany({ where: { userId }, orderBy: [{ from: "asc" }, { createdAt: "asc" }] }),
    db.diaryRoutine.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    db.diaryExercise.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
  ])
  return {
    settings: { enabled: settings?.enabled ?? false, noticeSeenAt: settings?.noticeSeenAt ?? null },
    entries: entries.map((entry) => ({
      id: entry.id,
      day: dayOfDate(entry.day),
      kind: entry.kind,
      familyId: entry.familyId,
      intention: entry.intention,
      note: entry.note,
      outcome: entry.outcome,
      learned: entry.learned,
      question: entry.question,
      disturbed: entry.disturbed,
      expectedScore: entry.expectedScore === null ? null : Number(entry.expectedScore),
      practiceGoalId: entry.practiceGoalId,
      exerciseId: entry.exerciseId,
      deletedAt: entry.deletedAt,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      cards: entry.cards,
      scales: entry.scales,
      executions: entry.executions,
      practices: entry.practices,
    })),
    goals: goals.map((goal) => ({
      id: goal.id,
      title: goal.title,
      note: goal.note,
      kind: goal.kind,
      familyId: goal.familyId,
      from: dayOfDate(goal.from),
      to: goal.to === null ? null : dayOfDate(goal.to),
      measure: goal.measure,
      threshold: goal.threshold === null ? null : Number(goal.threshold),
      scoring: goal.scoring,
      shots: goal.shots,
      cards: goal.cards,
      outcome: goal.outcome,
      deletedAt: goal.deletedAt,
      createdAt: goal.createdAt,
      updatedAt: goal.updatedAt,
    })),
    routines: routines.map((routine) => ({
      id: routine.id,
      name: routine.name,
      familyId: routine.familyId,
      steps: routine.steps,
      deletedAt: routine.deletedAt,
      createdAt: routine.createdAt,
      updatedAt: routine.updatedAt,
    })),
    exercises: exercises.map((exercise) => ({
      id: exercise.id,
      name: exercise.name,
      kind: exercise.kind,
      familyId: exercise.familyId,
      threshold: Number(exercise.threshold),
      scoring: exercise.scoring,
      seriesShots: exercise.seriesShots,
      cardShots: exercise.cardShots,
      note: exercise.note,
      deletedAt: exercise.deletedAt,
      createdAt: exercise.createdAt,
      updatedAt: exercise.updatedAt,
    })),
  }
}
