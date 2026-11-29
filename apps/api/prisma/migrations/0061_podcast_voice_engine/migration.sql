-- Motore scelto per ogni voce dello studio (HeyGen Voice 1 o ElevenLabs v3 via HeyGen).
ALTER TABLE "PodcastVoice" ADD COLUMN "engine" TEXT;

-- Listino misurato sul wallet HeyGen (novembre 2026):
--  * HeyGen Voice 1 (POST /v3/models/audio/tts): ~$0,01 ogni 2.000 caratteri, come da listino ($15 per milione).
--    Sostituisce la riga di 0059, che riportava il costo del motore ElevenLabs.
--  * ElevenLabs via HeyGen (POST /v3/voices/speech, engine elevenlabs_v3): ~$0,068 ogni 494 caratteri ($140 per milione).
-- Solo INSERT (il listino è versionato, mai UPDATE).
INSERT INTO "PricingRate" ("id","provider","model","unit","region","unitPriceUsd","perUnits","validFrom","note")
VALUES
  ('rate_heygen_voice_global_2611b', 'HEYGEN', 'heygen-voice-1', 'CHARACTERS', 'global', 15.00000000, 1000000, '2026-11-29T00:00:00Z', 'HeyGen Voice 1 (podcast), listino e misura sul wallet'),
  ('rate_heygen_elevenlabs_v3_global', 'HEYGEN', 'heygen-elevenlabs-v3', 'CHARACTERS', 'global', 140.00000000, 1000000, '2026-11-01T00:00:00Z', 'ElevenLabs v3 via HeyGen (podcast), misura sul wallet');
