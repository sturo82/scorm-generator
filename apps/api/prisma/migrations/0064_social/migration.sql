-- Social, Livello 1: filoni, uscite e integrazione webhook per azienda.
CREATE TYPE "SocialPostStatus" AS ENUM ('DRAFT', 'APPROVED', 'ARCHIVED');

CREATE TABLE "SocialSeries" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "objective" TEXT NOT NULL DEFAULT '',
  "audience" TEXT NOT NULL DEFAULT '',
  "tone" TEXT NOT NULL DEFAULT '',
  "language" TEXT NOT NULL DEFAULT 'it',
  "channels" JSONB NOT NULL DEFAULT '[]',
  "sourceCourseId" TEXT,
  "knowledgeDocIds" JSONB NOT NULL DEFAULT '[]',
  "brandId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SocialSeries_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SocialSeries_tenantId_updatedAt_idx" ON "SocialSeries" ("tenantId", "updatedAt");
ALTER TABLE "SocialSeries" ADD CONSTRAINT "SocialSeries_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SocialPost" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "seriesId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "angle" TEXT NOT NULL DEFAULT '',
  "status" "SocialPostStatus" NOT NULL DEFAULT 'DRAFT',
  "work" TEXT NOT NULL DEFAULT 'idle',
  "workError" TEXT,
  "leaseUntil" TIMESTAMP(3),
  "billing" JSONB,
  "master" JSONB,
  "copies" JSONB NOT NULL DEFAULT '{}',
  "audioKey" TEXT,
  "audioMarks" JSONB,
  "audioSec" DOUBLE PRECISION,
  "audioOf" TEXT,
  "srtKey" TEXT,
  "videos" JSONB NOT NULL DEFAULT '{}',
  "illustrations" JSONB NOT NULL DEFAULT '{}',
  "covers" JSONB NOT NULL DEFAULT '{}',
  "deliveries" JSONB NOT NULL DEFAULT '{}',
  "approvedAt" TIMESTAMP(3),
  "approvedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SocialPost_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SocialPost_tenantId_seriesId_createdAt_idx" ON "SocialPost" ("tenantId", "seriesId", "createdAt");
ALTER TABLE "SocialPost" ADD CONSTRAINT "SocialPost_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SocialPost" ADD CONSTRAINT "SocialPost_seriesId_fkey"
  FOREIGN KEY ("seriesId") REFERENCES "SocialSeries" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SocialWebhook" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "url" TEXT,
  "secretEnc" TEXT NOT NULL,
  "secretHint" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "lastStatus" TEXT,
  "lastAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SocialWebhook_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SocialWebhook_tenantId_key" ON "SocialWebhook" ("tenantId");
ALTER TABLE "SocialWebhook" ADD CONSTRAINT "SocialWebhook_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS: isolamento per tenant come le altre tabelle con tenantId diretto.
ALTER TABLE "SocialSeries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SocialSeries" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "SocialSeries" USING ("tenantId" = app_current_tenant()) WITH CHECK ("tenantId" = app_current_tenant());
ALTER TABLE "SocialPost" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SocialPost" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "SocialPost" USING ("tenantId" = app_current_tenant()) WITH CHECK ("tenantId" = app_current_tenant());
ALTER TABLE "SocialWebhook" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SocialWebhook" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "SocialWebhook" USING ("tenantId" = app_current_tenant()) WITH CHECK ("tenantId" = app_current_tenant());
