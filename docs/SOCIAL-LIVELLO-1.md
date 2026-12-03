# Social, Livello 1: progetto

Pubblicare sui social i contenuti dell'azienda senza dipendere dalle API delle piattaforme. Il
Livello 2 (account collegati, pubblicazione diretta) e il Livello 3 (calendario) arrivano dopo.

## Modello

- **Filone** (`SocialSeries`): una linea editoriale. Titolo, obiettivo, pubblico, tono, lingua,
  canali attivi, fonti (un corso e/o documenti di Knowledge), brand (colori dei video).
- **Uscita** (`SocialPost`): un contenuto del filone. Stato: `DRAFT` → `APPROVED` (→ `ARCHIVED`).
  - **Master**: gancio, 4-7 scene (testo parlato + soggetto dell'illustrazione), chiusura con
    invito all'azione. È la fonte unica da cui nascono video e testi.
  - **Testi per canale**: titolo (dove serve), testo del post, hashtag, primo commento (LinkedIn).
  - **Voce** (MP3 + tempi parola per parola) e **sottotitoli** `.srt`, uguali per tutti i canali.
  - **Video per formato**: 9:16 (Instagram, TikTok, Shorts, Facebook), 4:5 (LinkedIn), 16:9 (X).
    Si rende solo il formato dei canali attivi.
  - **Copertina per canale**.
  - **Consegne per canale**: non pronto, pronto, inviato all'integrazione, pubblicato (segnato a
    mano con il link), errore.
- **Integrazione** (`SocialWebhook`, una per azienda): indirizzo HTTPS e segreto per la firma HMAC.

## Regole per canale

| Canale | Formato | Durata max | Testo |
|---|---|---|---|
| Instagram Reels | 9:16 1080×1920 | 90 s | gancio nei primi 125 caratteri, 3-5 hashtag |
| TikTok | 9:16 | 10 min (consigliati < 60 s) | breve, hashtag di nicchia |
| YouTube Shorts | 9:16 | 60 s | titolo ≤ 100, descrizione con #Shorts |
| LinkedIn | 4:5 1080×1350 | 10 min | gancio prima di ~210 caratteri («…vedi altro»), max 3 hashtag, primo commento |
| Facebook | 9:16 | 90 s (Reels) | discorsivo con invito all'azione |
| X | 16:9 1920×1080 | 140 s | ≤ 280 caratteri |

Il master punta a 30-55 secondi. Prima dell'invio un controllo blocca i formati fuori durata.

**Zone sicure 9:16**: i sottotitoli stanno sopra il 24% inferiore e lasciano libero il 16% destro
(pulsanti di Reels/TikTok/Shorts). L'anteprima può disegnare le zone coperte.

## Generazione e crediti (feature già prezzate)

| Passo | Feature |
|---|---|
| Idee per il filone, master, testi per canale | `text_standard` (1 per chiamata) |
| Voce | `audio_narration` (per 1.000 caratteri) |
| Illustrazioni delle scene (1:1, valide per tutti i formati) | `image_generation` (per immagine) |
| Video per formato | `video_cartoon` (al minuto, per formato) |

## Pubblicazione (Livello 1)

1. **Kit ZIP**: una cartella per canale con video, copertina, `.srt` e `testo.txt`.
2. **Copia rapida**: blocchi separati per titolo, testo, hashtag e primo commento, ognuno con «Copia».
3. **Invio all'integrazione** (Make, Zapier, n8n, Buffer…): POST JSON firmato
   (`X-KCoach-Signature: sha256=<hmac(segreto, timestamp + "." + corpo)>`, `X-KCoach-Timestamp`),
   con gli indirizzi dei file (validi 6 ore) e i testi per canale. Parte solo da un clic di un
   EDITOR su un'uscita **approvata**.

Nessun passo automatico approva o invia: approvare e inviare sono sempre azioni di una persona.
Ogni approvazione, invio, segnatura come pubblicato e modifica dell'integrazione va nell'Audit.

## Fasi

- **S1**: filoni, uscite, idee, master, testi per canale con limiti e anteprima del taglio, approvazione.
- **S2**: voce, `.srt`, video per formato, anteprima con zone sicure e controllo della durata.
- **S3**: copertine, kit ZIP, copia rapida, integrazione webhook, stato per canale, audit.
