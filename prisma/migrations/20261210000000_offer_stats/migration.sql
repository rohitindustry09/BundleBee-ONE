-- CreateTable
CREATE TABLE "OfferStat" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shop" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "interacts" INTEGER NOT NULL DEFAULT 0,
    "adds" INTEGER NOT NULL DEFAULT 0
);

-- CreateIndex
CREATE INDEX "OfferStat_shop_day_idx" ON "OfferStat"("shop", "day");

-- CreateIndex
CREATE UNIQUE INDEX "OfferStat_shop_offerId_day_key" ON "OfferStat"("shop", "offerId", "day");
