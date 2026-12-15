-- AlterTable
ALTER TABLE "ApiUsage" ADD COLUMN     "timeouts" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "SearchStat" (
    "date" DATE NOT NULL,
    "searches" INTEGER NOT NULL DEFAULT 0,
    "cacheHits" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SearchStat_pkey" PRIMARY KEY ("date")
);
