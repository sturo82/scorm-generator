-- Brand dei filoni social: logo piccolo e scheda iniziale nei video.
ALTER TABLE "SocialSeries" ADD COLUMN "brandLogo" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "SocialSeries" ADD COLUMN "brandIntro" BOOLEAN NOT NULL DEFAULT true;
