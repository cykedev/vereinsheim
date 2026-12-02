-- AlterTable
ALTER TABLE "Card" ADD COLUMN     "excludedShots" TEXT[] DEFAULT ARRAY[]::TEXT[];
