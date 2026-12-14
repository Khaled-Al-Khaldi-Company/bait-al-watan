BEGIN;

-- CreateTable
CREATE TABLE "LedgerAccount" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "code" TEXT NOT NULL,

    CONSTRAINT "LedgerAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalEntry" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "debitId" TEXT NOT NULL,
    "creditId" TEXT NOT NULL,
    "reversesId" TEXT,
    "postedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LedgerAccount_projectId_currency_code_key" ON "LedgerAccount"("projectId", "currency", "code");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerAccount_id_currency_key" ON "LedgerAccount"("id", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "JournalEntry_requestId_key" ON "JournalEntry"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "JournalEntry_reversesId_key" ON "JournalEntry"("reversesId");

-- CreateIndex
CREATE INDEX "JournalEntry_debitId_postedAt_idx" ON "JournalEntry"("debitId", "postedAt");

-- CreateIndex
CREATE INDEX "JournalEntry_creditId_postedAt_idx" ON "JournalEntry"("creditId", "postedAt");

-- AddForeignKey
ALTER TABLE "LedgerAccount" ADD CONSTRAINT "LedgerAccount_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_debitId_currency_fkey" FOREIGN KEY ("debitId", "currency") REFERENCES "LedgerAccount"("id", "currency") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_creditId_currency_fkey" FOREIGN KEY ("creditId", "currency") REFERENCES "LedgerAccount"("id", "currency") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_reversesId_fkey" FOREIGN KEY ("reversesId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "LedgerAccount"
  ADD CONSTRAINT "LedgerAccount_currency_check" CHECK ("currency" IN ('EGP', 'USD', 'SAR'));

ALTER TABLE "JournalEntry"
  ADD CONSTRAINT "JournalEntry_positive_amount" CHECK ("amountMinor" > 0),
  ADD CONSTRAINT "JournalEntry_distinct_accounts" CHECK ("debitId" <> "creditId"),
  ADD CONSTRAINT "JournalEntry_reversal_reference" CHECK (
    ("kind" = 'REVERSAL') = ("reversesId" IS NOT NULL)
    AND "id" IS DISTINCT FROM "reversesId"
  );

ALTER TABLE "LedgerAccount" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "JournalEntry" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "LedgerAccount", "JournalEntry" FROM PUBLIC, anon, authenticated;

COMMIT;
