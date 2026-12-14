BEGIN;

-- AlterTable
ALTER TABLE "JournalEntry" ADD COLUMN     "stageId" TEXT;

-- CreateTable
CREATE TABLE "ProjectStage" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "notes" TEXT,
    "budgetMinor" BIGINT,
    "currency" TEXT NOT NULL,
    "targetDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectStage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StageFile" (
    "id" TEXT NOT NULL,
    "stageId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mediaType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StageFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProjectStage_projectId_kind_createdAt_idx" ON "ProjectStage"("projectId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "StageFile_stageId_createdAt_idx" ON "StageFile"("stageId", "createdAt");

-- CreateIndex
CREATE INDEX "JournalEntry_stageId_postedAt_idx" ON "JournalEntry"("stageId", "postedAt");

-- AddForeignKey
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "ProjectStage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectStage" ADD CONSTRAINT "ProjectStage_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageFile" ADD CONSTRAINT "StageFile_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "ProjectStage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProjectStage"
  ADD CONSTRAINT "ProjectStage_kind_check" CHECK ("kind" IN ('SALE', 'DEVELOPMENT', 'CONSTRUCTION')),
  ADD CONSTRAINT "ProjectStage_status_check" CHECK ("status" IN ('PLANNED', 'ACTIVE', 'DONE')),
  ADD CONSTRAINT "ProjectStage_currency_check" CHECK ("currency" IN ('EGP', 'USD', 'SAR')),
  ADD CONSTRAINT "ProjectStage_budget_check" CHECK ("budgetMinor" >= 0);

ALTER TABLE "StageFile"
  ADD CONSTRAINT "StageFile_size_check" CHECK ("size" BETWEEN 1 AND 3145728 AND octet_length("bytes") = "size"),
  ADD CONSTRAINT "StageFile_type_check" CHECK ("mediaType" IN ('application/pdf', 'image/png', 'image/jpeg'));

ALTER TABLE "ProjectStage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StageFile" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "ProjectStage", "StageFile" FROM PUBLIC, anon, authenticated;

COMMIT;
