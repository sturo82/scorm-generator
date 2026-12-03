-- Riserva di crediti e scadenza del lavoro per i documenti di knowledge strutturati dall'AI:
-- servono a liberare i lavori interrotti da un riavvio.
ALTER TABLE "KnowledgeDoc" ADD COLUMN "billing" JSONB;
ALTER TABLE "KnowledgeDoc" ADD COLUMN "leaseUntil" TIMESTAMP(3);
