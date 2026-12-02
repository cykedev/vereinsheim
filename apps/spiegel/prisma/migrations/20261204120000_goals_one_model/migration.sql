-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DiaryGoalMeasure" ADD VALUE 'shot';
ALTER TYPE "DiaryGoalMeasure" ADD VALUE 'spread';

-- AlterTable
ALTER TABLE "CardProjection" ADD COLUMN     "shotValues" JSONB;

-- AlterTable
ALTER TABLE "DiaryEntry" ADD COLUMN     "practiceGoalId" TEXT;

-- AlterTable
ALTER TABLE "DiaryGoal" ALTER COLUMN "to" DROP NOT NULL;

-- CreateTable
CREATE TABLE "DiaryCardPractice" (
    "cardId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "goalId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DiaryCardPractice_pkey" PRIMARY KEY ("cardId")
);

-- CreateIndex
CREATE INDEX "DiaryCardPractice_entryId_idx" ON "DiaryCardPractice"("entryId");

-- CreateIndex
CREATE INDEX "DiaryCardPractice_goalId_idx" ON "DiaryCardPractice"("goalId");

-- CreateIndex
CREATE INDEX "DiaryEntry_practiceGoalId_idx" ON "DiaryEntry"("practiceGoalId");

-- AddForeignKey
ALTER TABLE "DiaryEntry" ADD CONSTRAINT "DiaryEntry_practiceGoalId_fkey" FOREIGN KEY ("practiceGoalId") REFERENCES "DiaryGoal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiaryCardPractice" ADD CONSTRAINT "DiaryCardPractice_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "DiaryEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiaryCardPractice" ADD CONSTRAINT "DiaryCardPractice_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "DiaryGoal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

