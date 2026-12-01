-- CreateEnum
CREATE TYPE "DiaryExerciseKind" AS ENUM ('above', 'series');

-- AlterTable
ALTER TABLE "DiaryEntry" ADD COLUMN     "exerciseId" TEXT;

-- CreateTable
CREATE TABLE "DiaryExercise" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "familyId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "DiaryExerciseKind" NOT NULL,
    "threshold" DECIMAL(6,1) NOT NULL,
    "scoring" "DiaryGoalScoring" NOT NULL,
    "seriesShots" INTEGER,
    "note" TEXT,
    "deletedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DiaryExercise_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DiaryExercise_userId_familyId_idx" ON "DiaryExercise"("userId", "familyId");

-- CreateIndex
CREATE INDEX "DiaryEntry_exerciseId_idx" ON "DiaryEntry"("exerciseId");

-- AddForeignKey
ALTER TABLE "DiaryEntry" ADD CONSTRAINT "DiaryEntry_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "DiaryExercise"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiaryExercise" ADD CONSTRAINT "DiaryExercise_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

