-- Social: format «tormentone» per uscita, immagini Premium e firma «Creato con K.Coach» nel filone.
ALTER TABLE "SocialPost" ADD COLUMN "style" TEXT NOT NULL DEFAULT 'classic';
ALTER TABLE "SocialPost" ADD COLUMN "premium" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SocialSeries" ADD COLUMN "madeWith" BOOLEAN NOT NULL DEFAULT true;
