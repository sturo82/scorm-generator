-- Amazon Transcribe: i copioni da video registrano il consumo con region='global'
-- (la regione della trascrizione non cambia il prezzo): senza questa riga il costo
-- risultava 0 con l'avviso "Listino mancante". Stesso prezzo di 0017: $0.024/minuto.
INSERT INTO "PricingRate" ("id","provider","model","unit","region","unitPriceUsd","perUnits","validFrom","note")
VALUES
  ('rate_transcribe_global', 'TRANSCRIBE', 'transcribe-batch', 'SECONDS', 'global', 0.02400000, 60, '2025-10-01T00:00:00Z', 'Amazon Transcribe batch, listino AWS (region globale)')
ON CONFLICT ("id") DO NOTHING;
