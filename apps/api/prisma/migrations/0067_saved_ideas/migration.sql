-- Idee proposte dall'AI per i filoni social e per i podcast: salvate finché l'utente non le cancella.
ALTER TABLE "SocialSeries" ADD COLUMN "ideas" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "Podcast" ADD COLUMN "ideas" JSONB NOT NULL DEFAULT '[]';
