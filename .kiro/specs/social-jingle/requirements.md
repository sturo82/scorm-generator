# Requisiti — Social «Tormentone» (format jingle)

Nato dal pilota K.Coach (`scripts/pilot-kcoach.mjs`): un video breve in cui a ogni problema di chi guarda risponde lo
stesso «urlo» del brand, sempre più forte, con un'immagine d'impatto e il logo che arriva a schiaffo. Chiude con un
pulsante CTA e un indirizzo.

Decisioni prese con il committente (dicembre 2026):
- il format si sceglie **per uscita** (lo stesso filone alterna classico e tormentone);
- la firma «Creato con K.Coach» è **accesa di default**, senza incentivi;
- le immagini **Premium** (Stable Image Ultra) sono una scelta dell'uscita con il prezzo nel preventivo.

## 1. Scelta del format
1.1 Creando un'uscita l'utente sceglie «Classico» o «Tormentone». Il default è «Classico».
1.2 Il format si può cambiare dopo; il copione già scritto resta, ma l'interfaccia suggerisce di riscriverlo.
1.3 Le uscite esistenti restano classiche e i loro video non risultano da rifare.

## 2. Copione del tormentone
2.1 L'AI scrive: gancio, 2-4 problemi di chi guarda, il testo dell'urlo e la sua pronuncia, 1-2 frasi di
    risposta, l'invito finale e il testo del pulsante.
2.2 Dopo ogni problema e alla fine c'è un urlo; l'intensità cresce da 1 (sicuro) a 4 (urlato).
2.3 L'utente modifica tutto: frasi, testo e pronuncia dell'urlo, intensità di ogni urlo, pulsante e indirizzo.
2.4 Il testo dell'urlo di default è il nome del brand del filone (o il titolo del filone senza brand).
2.5 Massimo 12 battute in tutto.

## 3. Voce
3.1 Le frasi hanno la voce del filone con i tempi parola per parola (sottotitoli).
3.2 Ogni urlo è una clip a parte: con una voce HeyGen si usa il motore ElevenLabs v3 con il tag di emozione
    dell'intensità; con la voce di riserva (Polly) si usa il testo semplice.
3.3 Sotto ogni urlo c'è un colpo secco e un whoosh, più forti con l'intensità. Nessuna eco.
3.4 L'audio finale è normalizzato in volume. Serve ffmpeg: senza, la produzione fallisce con un messaggio chiaro.

## 4. Immagini
4.1 Le frasi hanno un'illustrazione come oggi; gli urli hanno uno sfondo d'impatto (fotografico, centro libero per
    il logo, colori del brand), sempre più esplosivo con l'intensità.
4.2 Ogni immagine si rigenera o si carica come oggi.
4.3 «Immagini Premium» usa Stable Image Ultra per tutte le immagini dell'uscita. Se Ultra non risponde si usa il
    modello normale e si addebita il prezzo normale.

## 5. Video
5.1 Battute: immagine, frase a schermo e sottotitoli centrati con margini uguali.
5.2 Urli: immagine d'impatto, logo del brand grande che arriva a schiaffo, onda d'urto, scossa, flash; nessun testo.
    Senza logo compare il testo dell'urlo.
5.3 Chiusura: logo, invito, pulsante che pulsa, indirizzo; con la firma accesa, «Creato con K.Coach» piccolo in basso.
5.4 Un video per formato del filone (9:16, 4:5, 1:1, 16:9), proporzioni adattate.
5.5 Un MP4 non ha link cliccabili: l'interfaccia lo spiega (link in bio, sticker, pulsante delle inserzioni).

## 6. Firma «Creato con K.Coach»
6.1 Interruttore del filone, acceso di default.
6.2 Vale per i tormentoni: firma nella chiusura del video e una riga in fondo ai testi dei post, se ci sta nei limiti.
6.3 Cambiarla rende i video dei tormentoni da rifare.

## 7. Preventivo e addebito
7.1 Il preventivo mostra voce, immagini e minuti di video prima di generare, come oggi.
7.2 Gli urli ElevenLabs pesano come nei podcast (140/30 rispetto alla voce normale).
7.3 Un'immagine Premium vale 3,5 immagini normali (0,14 $ contro 0,04 $), come unità di `image_generation`.
7.4 Si prenota prima e si addebita solo quanto riuscito.
