-- Libreria immagini del tenant (caricate, generate con l'AI, stock), riutilizzabili nei corsi.
CREATE TABLE "ImageAsset" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "alt" TEXT NOT NULL DEFAULT '',
  "source" TEXT NOT NULL DEFAULT 'upload',
  "storageKey" TEXT NOT NULL,
  "mimeType" TEXT,
  "sizeBytes" INTEGER,
  "width" INTEGER,
  "height" INTEGER,
  "prompt" TEXT,
  "attribution" JSONB,
  "originCourseId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ImageAsset_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ImageAsset_tenantId_storageKey_key" ON "ImageAsset" ("tenantId", "storageKey");
CREATE INDEX "ImageAsset_tenantId_createdAt_idx" ON "ImageAsset" ("tenantId", "createdAt");
ALTER TABLE "ImageAsset"
  ADD CONSTRAINT "ImageAsset_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- RLS: isolamento per tenant come le altre tabelle con tenantId diretto.
ALTER TABLE "ImageAsset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ImageAsset" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ImageAsset"
  USING ("tenantId" = app_current_tenant())
  WITH CHECK ("tenantId" = app_current_tenant());
