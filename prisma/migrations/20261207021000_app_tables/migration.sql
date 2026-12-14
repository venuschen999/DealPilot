-- CreateEnum
CREATE TYPE "Platform" AS ENUM ('AMAZON', 'EBAY', 'WALMART', 'BEST_BUY', 'TARGET', 'OTHER');

-- CreateEnum
CREATE TYPE "FlagStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateEnum
CREATE TYPE "FlagReason" AS ENUM ('DIFFERENT_PRODUCT', 'WRONG_COLOR_OR_SIZE', 'WRONG_PRICE', 'OTHER');

-- CreateEnum
CREATE TYPE "Resolution" AS ENUM ('RELABEL_SIMILAR', 'REMOVE_FROM_SEARCH', 'BLOCK_EVERYWHERE', 'DISMISSED');

-- CreateTable
CREATE TABLE "WishlistItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "imageUrl" TEXT,
    "priceAtSave" DECIMAL(10,2) NOT NULL,
    "priceNow" DECIMAL(10,2),
    "snapshot" JSONB NOT NULL,
    "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WishlistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchHistory" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "attributes" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchCache" (
    "queryHash" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SearchCache_pkey" PRIMARY KEY ("queryHash")
);

-- CreateTable
CREATE TABLE "SourceConfig" (
    "platform" "Platform" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SourceConfig_pkey" PRIMARY KEY ("platform")
);

-- CreateTable
CREATE TABLE "ApiUsage" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 0,
    "estCostUsd" DECIMAL(10,4) NOT NULL DEFAULT 0,

    CONSTRAINT "ApiUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchFlag" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "listingUrl" TEXT NOT NULL,
    "listing" JSONB NOT NULL,
    "query" TEXT NOT NULL,
    "queryHash" TEXT NOT NULL,
    "attributes" JSONB NOT NULL,
    "reason" "FlagReason" NOT NULL,
    "note" TEXT,
    "status" "FlagStatus" NOT NULL DEFAULT 'OPEN',
    "resolution" "Resolution",
    "adminNote" TEXT,
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchFlag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListingOverride" (
    "id" TEXT NOT NULL,
    "listingUrl" TEXT NOT NULL,
    "queryHash" TEXT,
    "action" "Resolution" NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingOverride_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WishlistItem_userId_url_key" ON "WishlistItem"("userId", "url");

-- CreateIndex
CREATE INDEX "SearchHistory_userId_createdAt_idx" ON "SearchHistory"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "SearchCache_expiresAt_idx" ON "SearchCache"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "ApiUsage_source_date_key" ON "ApiUsage"("source", "date");

-- CreateIndex
CREATE INDEX "MatchFlag_status_createdAt_idx" ON "MatchFlag"("status", "createdAt");

-- CreateIndex
CREATE INDEX "MatchFlag_listingUrl_idx" ON "MatchFlag"("listingUrl");

-- CreateIndex
CREATE UNIQUE INDEX "ListingOverride_listingUrl_queryHash_key" ON "ListingOverride"("listingUrl", "queryHash");
