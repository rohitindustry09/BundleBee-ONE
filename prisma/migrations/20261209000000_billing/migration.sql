-- CreateTable
CREATE TABLE "BillingShop" (
    "shop" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "subscriptionLineItemId" TEXT,
    "periodStart" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "BillingUsage" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shop" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "salesCents" INTEGER NOT NULL DEFAULT 0,
    "feeCents" INTEGER NOT NULL DEFAULT 0,
    "freeOrdersUsed" INTEGER NOT NULL DEFAULT 0,
    "orders" INTEGER NOT NULL DEFAULT 0,
    "capHit" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "BillingEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shop" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "periodKey" TEXT NOT NULL,
    "bundleCents" INTEGER NOT NULL,
    "feeCents" INTEGER NOT NULL,
    "free" BOOLEAN NOT NULL DEFAULT false,
    "usageRecordId" TEXT,
    "byOffer" TEXT NOT NULL DEFAULT '{}',
    "lines" TEXT NOT NULL DEFAULT '{}',
    "creditedCents" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "BillingUsage_shop_periodKey_key" ON "BillingUsage"("shop", "periodKey");

-- CreateIndex
CREATE INDEX "BillingEvent_shop_periodKey_idx" ON "BillingEvent"("shop", "periodKey");

-- CreateIndex
CREATE UNIQUE INDEX "BillingEvent_shop_orderId_key" ON "BillingEvent"("shop", "orderId");

