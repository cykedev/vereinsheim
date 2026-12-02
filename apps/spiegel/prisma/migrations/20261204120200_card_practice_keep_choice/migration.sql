-- Ein endgültig gelöschtes Ziel lässt die Wahl je Scheibe als „nichts geübt“ stehen, statt sie zu löschen: Sonst
-- übernähme die Scheibe beim Lesen die Wahl der Scheibe davor.

-- DropForeignKey
ALTER TABLE "DiaryCardPractice" DROP CONSTRAINT "DiaryCardPractice_goalId_fkey";

-- AddForeignKey
ALTER TABLE "DiaryCardPractice" ADD CONSTRAINT "DiaryCardPractice_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "DiaryGoal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
