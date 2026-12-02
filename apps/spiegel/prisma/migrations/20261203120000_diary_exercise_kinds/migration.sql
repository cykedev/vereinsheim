-- AlterEnum
ALTER TYPE "DiaryExerciseKind" ADD VALUE 'target';
ALTER TYPE "DiaryExerciseKind" ADD VALUE 'group';

-- AlterTable
ALTER TABLE "DiaryExercise" ADD COLUMN     "cardShots" INTEGER;
