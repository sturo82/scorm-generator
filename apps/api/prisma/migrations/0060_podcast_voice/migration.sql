-- Voci create dagli utenti nello studio voci (HeyGen). Ogni voce è visibile solo a chi l'ha
-- creata e a Knowkube (che gestisce l'account HeyGen condiviso).
CREATE TABLE "PodcastVoice" (
  "id"          TEXT NOT NULL,
  "tenantId"    TEXT NOT NULL,
  "userId"      TEXT NOT NULL,
  "provider"    TEXT NOT NULL DEFAULT 'heygen',
  "voiceId"     TEXT NOT NULL,
  "name"        TEXT NOT NULL,
  "language"    TEXT NOT NULL,
  "mode"        TEXT NOT NULL,
  "description" TEXT,
  "consentAt"   TIMESTAMP(3),
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PodcastVoice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PodcastVoice_voiceId_key" ON "PodcastVoice" ("voiceId");
CREATE INDEX "PodcastVoice_tenantId_userId_idx" ON "PodcastVoice" ("tenantId", "userId");
ALTER TABLE "PodcastVoice"
  ADD CONSTRAINT "PodcastVoice_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PodcastVoice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PodcastVoice" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "PodcastVoice"
  USING ("tenantId" = app_current_tenant())
  WITH CHECK ("tenantId" = app_current_tenant());
