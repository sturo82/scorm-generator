'use client';
import * as React from 'react';
import { Check, Loader2, Mic, Play, RotateCcw, Sparkles, Square, Trash2, Upload, Wand2, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { podcastVoiceKey, type VoiceLibraryItem, type VoiceStudioEstimate } from '@scorm/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { getApiClient } from '@/lib/api/client';
import { usePodcastVoiceCapabilities, useVoiceLibrary, useVoiceStudioEstimate } from '@/lib/api/hooks';
import type { VoiceEngineId } from '@/lib/api/types';
import { toWav24kMono } from '@/lib/audio-wav';
import { cn } from '@/lib/cn';
import { PODCAST_LANGUAGES, errText } from './podcast-labels';

// --- Scelte guidate ------------------------------------------------------------------------------

type Opt = { id: string; label: string; en: string };

const GENDERS: Opt[] = [
  { id: 'female', label: 'Donna', en: 'woman' },
  { id: 'male', label: 'Uomo', en: 'man' },
  { id: 'neutral', label: 'Neutra', en: 'person with a gender-neutral voice' },
];
const AGES: Opt[] = [
  { id: '20', label: '20-30 anni', en: 'in their twenties' },
  { id: '35', label: '30-40 anni', en: 'in their mid-thirties' },
  { id: '45', label: '40-55 anni', en: 'in their mid-forties' },
  { id: '60', label: '55-70 anni', en: 'in their early sixties' },
  { id: '75', label: 'Oltre 70', en: 'in their mid-seventies' },
];
const PITCH: Opt[] = [
  { id: 'low', label: 'Grave', en: 'low-pitched' },
  { id: 'mid', label: 'Media', en: 'medium-pitched' },
  { id: 'high', label: 'Acuta', en: 'high-pitched' },
];
const TEXTURE: Opt[] = [
  { id: 'warm', label: 'Calda', en: 'warm' },
  { id: 'clear', label: 'Limpida', en: 'clear and bright' },
  { id: 'deep', label: 'Profonda', en: 'deep and resonant' },
  { id: 'husky', label: 'Roca', en: 'husky, slightly raspy' },
  { id: 'velvet', label: 'Vellutata', en: 'smooth and velvety' },
  { id: 'breathy', label: 'Soffiata', en: 'soft and breathy' },
];
const PACE: Opt[] = [
  { id: 'slow', label: 'Pacato', en: 'Speaks slowly and calmly, with relaxed pauses.' },
  { id: 'natural', label: 'Naturale', en: 'Speaks at a natural conversational pace.' },
  { id: 'fast', label: 'Veloce', en: 'Speaks at a fast, lively pace.' },
  { id: 'rapid', label: 'A raffica', en: 'Speaks very fast, almost rapid-fire, full of energy.' },
];
const TRAITS: Opt[] = [
  { id: 'ironic', label: 'Ironico', en: 'ironic' },
  { id: 'warm', label: 'Empatico', en: 'empathetic' },
  { id: 'authoritative', label: 'Autorevole', en: 'authoritative' },
  { id: 'enthusiastic', label: 'Entusiasta', en: 'enthusiastic' },
  { id: 'reassuring', label: 'Rassicurante', en: 'reassuring' },
  { id: 'sarcastic', label: 'Sarcastico', en: 'sarcastic' },
  { id: 'curious', label: 'Curioso', en: 'curious' },
  { id: 'skeptical', label: 'Scettico', en: 'skeptical' },
  { id: 'sunny', label: 'Solare', en: 'cheerful' },
  { id: 'serious', label: 'Serio', en: 'serious' },
  { id: 'laughs', label: 'Ride facilmente', en: 'laughs easily' },
];
const STYLES: Opt[] = [
  { id: 'friends', label: 'Chiacchierata tra amici', en: 'Conversational and spontaneous, like a podcast host chatting with friends.' },
  { id: 'radio', label: 'Conduttore radio', en: 'Energetic radio host delivery.' },
  { id: 'narrator', label: 'Narratore', en: 'Engaging storyteller, like an audiobook narrator.' },
  { id: 'teacher', label: 'Docente', en: 'Clear and patient, like a good teacher explaining.' },
  { id: 'journalist', label: 'Giornalista', en: 'Precise, like a news journalist.' },
  { id: 'comedian', label: 'Comico', en: 'Playful and witty, like a stand-up comedian.' },
];
/** Accenti per lingua: il primo è quello standard. */
const ACCENTS: Record<string, Opt[]> = {
  it: [
    { id: 'std', label: 'Italiano standard', en: 'a neutral standard Italian accent' },
    { id: 'rome', label: 'Romano', en: 'a light Roman accent' },
    { id: 'milan', label: 'Milanese', en: 'a light Milanese accent' },
    { id: 'turin', label: 'Torinese', en: 'a light Turin (Piedmont) accent' },
    { id: 'veneto', label: 'Veneto', en: 'a light Venetian accent' },
    { id: 'tuscany', label: 'Toscano', en: 'a light Tuscan accent' },
    { id: 'naples', label: 'Napoletano', en: 'a light Neapolitan accent' },
    { id: 'puglia', label: 'Pugliese', en: 'a light Apulian accent' },
    { id: 'sicily', label: 'Siciliano', en: 'a light Sicilian accent' },
    { id: 'sardinia', label: 'Sardo', en: 'a light Sardinian accent' },
    { id: 'en', label: 'Straniero: inglese', en: 'a noticeable English-speaker accent' },
    { id: 'fr', label: 'Straniero: francese', en: 'a noticeable French accent' },
    { id: 'es', label: 'Straniero: spagnolo', en: 'a noticeable Spanish accent' },
  ],
  en: [
    { id: 'us', label: 'Americano', en: 'a General American accent' },
    { id: 'uk', label: 'Britannico', en: 'a British (RP) accent' },
    { id: 'au', label: 'Australiano', en: 'an Australian accent' },
    { id: 'ie', label: 'Irlandese', en: 'an Irish accent' },
    { id: 'sc', label: 'Scozzese', en: 'a Scottish accent' },
    { id: 'south', label: 'Sud degli USA', en: 'a Southern US accent' },
    { id: 'it', label: 'Straniero: italiano', en: 'a noticeable Italian accent' },
  ],
  es: [
    { id: 'es', label: 'Spagnolo (Spagna)', en: 'a Castilian Spanish accent' },
    { id: 'and', label: 'Andaluso', en: 'an Andalusian accent' },
    { id: 'mx', label: 'Messicano', en: 'a Mexican accent' },
    { id: 'ar', label: 'Argentino', en: 'an Argentine (Rioplatense) accent' },
  ],
  fr: [
    { id: 'fr', label: 'Francese standard', en: 'a standard Parisian French accent' },
    { id: 'qc', label: 'Québécois', en: 'a Québécois accent' },
    { id: 'be', label: 'Belga', en: 'a Belgian French accent' },
    { id: 'south', label: 'Sud della Francia', en: 'a southern French accent' },
  ],
  de: [
    { id: 'de', label: 'Tedesco standard', en: 'a standard German accent' },
    { id: 'by', label: 'Bavarese', en: 'a light Bavarian accent' },
    { id: 'at', label: 'Austriaco', en: 'an Austrian accent' },
    { id: 'ch', label: 'Svizzero', en: 'a Swiss German accent' },
  ],
  pt: [
    { id: 'br', label: 'Brasiliano', en: 'a Brazilian (São Paulo) accent' },
    { id: 'rio', label: 'Carioca', en: 'a Carioca (Rio de Janeiro) accent' },
    { id: 'pt', label: 'Portoghese europeo', en: 'a European Portuguese accent' },
  ],
};
const LANG_EN: Record<string, string> = { it: 'Italian', en: 'English', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese' };

interface DesignChoices {
  gender: string;
  age: string;
  accent: string;
  pitch: string;
  texture: string;
  pace: string;
  traits: string[];
  style: string;
  notes: string;
}
const DEFAULT_CHOICES: DesignChoices = { gender: 'female', age: '35', accent: '', pitch: 'mid', texture: 'warm', pace: 'natural', traits: [], style: 'friends', notes: '' };

const pick = (list: Opt[], id: string) => list.find((o) => o.id === id);

/** Descrizione per HeyGen (in inglese, la lingua che il modello di progettazione capisce meglio). */
export function composeVoiceDescription(language: string, c: DesignChoices): string {
  const accents = ACCENTS[language] ?? [];
  const accent = pick(accents, c.accent) ?? accents[0];
  const parts = [
    `A ${pick(GENDERS, c.gender)?.en ?? 'person'} ${pick(AGES, c.age)?.en ?? ''}, native ${LANG_EN[language] ?? 'Italian'} speaker${accent ? ` with ${accent.en}` : ''}.`,
    `${cap(pick(PITCH, c.pitch)?.en ?? 'medium-pitched')}, ${pick(TEXTURE, c.texture)?.en ?? 'warm'} voice.`,
    pick(PACE, c.pace)?.en ?? '',
    c.traits.length ? `${cap(c.traits.map((t) => pick(TRAITS, t)?.en).filter(Boolean).join(', '))} personality.` : '',
    pick(STYLES, c.style)?.en ?? '',
    'Natural, human, never robotic.',
  ].filter(Boolean);
  const base = parts.join(' ').replace(/\s+/g, ' ').trim();
  const notes = c.notes.trim().replace(/\s+/g, ' ');
  return (notes ? `${base} Also: ${notes}` : base).slice(0, 500);
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Testo da leggere per clonare la propria voce (circa un minuto). */
const READ_ALOUD: Record<string, string> = {
  it: 'Ciao! Sto registrando la mia voce per il podcast. Parlo come parlerei a un amico: con calma, ma senza leggere in modo impostato. Ieri, per esempio, sono uscito presto, ho preso un caffè al bar sotto casa e ho chiacchierato con il barista del più e del meno: del tempo, del traffico, della partita di domenica. Mi piace quando le conversazioni nascono così, per caso. A volte mi entusiasmo e parlo un po\u2019 più veloce, altre volte mi fermo a pensare... e poi riparto. Ecco, vorrei che la voce clonata avesse proprio questo ritmo: naturale, con le sue pause, con qualche risata quando serve. Adesso faccio una domanda: secondo te, si capisce che è una voce vera? Io spero di sì. Grazie per l\u2019ascolto, ci sentiamo alla prossima puntata!',
  en: 'Hi! I am recording my voice for the podcast. I am speaking the way I would talk to a friend: relaxed, not reading in a stiff way. Yesterday, for example, I went out early, grabbed a coffee at the place around the corner and chatted with the barista about this and that: the weather, the traffic, last weekend\u2019s game. I love it when conversations just happen like that. Sometimes I get excited and speak a bit faster, other times I stop to think... and then I carry on. That is the rhythm I would like the cloned voice to have: natural, with its pauses, and a laugh when it fits. Now a question: do you think you can tell this is a real voice? I hope so. Thanks for listening, see you in the next episode!',
};

type Phase =
  | { kind: 'form' }
  | { kind: 'working'; label: string }
  | { kind: 'ready'; voiceId: string; name: string; urls: Partial<Record<VoiceEngineId, string>>; engine: VoiceEngineId };

const ENGINES: Array<{ id: VoiceEngineId; label: string; hint: string }> = [
  { id: 'heygen-voice-1', label: 'HeyGen Voice 1', hint: 'Fedele alla voce creata, intonazione viva. Consigliato per le voci da descrizione.' },
  { id: 'elevenlabs_v3', label: 'ElevenLabs v3', hint: 'Molto espressivo sulle voci clonate; sulle voci da descrizione può appiattirle.' },
];

/**
 * Studio voci: crea una voce da una descrizione guidata (lingua, accento, età, timbro, carattere) o
 * clonandola da una registrazione propria. Mostra il preventivo prima di creare, poi l'ascolto di
 * prova con il motore delle puntate: la voce si tiene o si scarta (e si riprova).
 */
export function VoiceStudio({
  initialLanguage = 'it',
  lockLanguage,
  showLibrary,
  onUse,
}: {
  initialLanguage?: string;
  /** La lingua è quella del podcast: non si cambia. */
  lockLanguage?: boolean;
  /** Mostra l'elenco delle proprie voci (pagina dello studio). */
  showLibrary?: boolean;
  /** Se presente, «Usa questa voce» la assegna (es. a un partecipante). */
  onUse?: (voiceKey: string) => void;
}) {
  const toast = useToast();
  const qc = useQueryClient();
  const estimate = useVoiceStudioEstimate();
  const [language, setLanguage] = React.useState(initialLanguage.slice(0, 2));
  const [mode, setMode] = React.useState<'design' | 'clone'>('design');
  const [name, setName] = React.useState('');
  const [choices, setChoices] = React.useState<DesignChoices>(DEFAULT_CHOICES);
  const [manual, setManual] = React.useState<string | null>(null);
  const [phase, setPhase] = React.useState<Phase>({ kind: 'form' });
  // Clonazione
  const [file, setFile] = React.useState<Blob | null>(null);
  const [fileLabel, setFileLabel] = React.useState('');
  const [similarity, setSimilarity] = React.useState<'medium' | 'high' | 'extra_high' | 'max'>('extra_high');
  const [removeNoise, setRemoveNoise] = React.useState(true);
  const [consent, setConsent] = React.useState(false);

  const description = manual ?? composeVoiceDescription(language, choices);
  const set = <K extends keyof DesignChoices>(k: K, v: DesignChoices[K]) => setChoices((c) => ({ ...c, [k]: v }));
  const busy = phase.kind === 'working';

  async function waitReady(voiceId: string, label: string) {
    const api = getApiClient();
    setPhase({ kind: 'working', label });
    // Di solito pochi secondi; si controlla ogni 3 secondi, al massimo per 3 minuti.
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      const st = await api.getPodcastVoiceDesignStatus(voiceId);
      if (st.status === 'FAILED') throw new Error(failureText(st.failureReason, mode));
      if (st.status === 'ACTIVE') {
        await qc.invalidateQueries({ queryKey: ['podcasts', 'voices'] });
        setPhase({ kind: 'working', label: 'Preparo gli ascolti di prova…' });
        // La stessa frase letta dai due motori, per scegliere come suonerà nelle puntate.
        const [a, b] = await Promise.all(
          ENGINES.map((e) =>
            api
              .previewPodcastVoice(voiceId, 'heygen', language, e.id)
              .then((p) => p.url)
              .catch(() => undefined),
          ),
        );
        setPhase({
          kind: 'ready',
          voiceId,
          name: name.trim(),
          urls: { 'heygen-voice-1': a, elevenlabs_v3: b },
          // Da descrizione: HeyGen Voice 1 (ElevenLabs le appiattisce); clonata: ElevenLabs v3.
          engine: mode === 'design' ? 'heygen-voice-1' : 'elevenlabs_v3',
        });
        return;
      }
    }
    throw new Error('La voce ci sta mettendo troppo: ricontrolla tra qualche minuto, comparirà tra le tue voci.');
  }

  async function create() {
    const api = getApiClient();
    try {
      if (mode === 'design') {
        setPhase({ kind: 'working', label: 'Creo la voce…' });
        const { voiceId } = await api.designPodcastVoice({ name: name.trim(), description, language });
        await waitReady(voiceId, 'Creo la voce…');
      } else {
        if (!file) return;
        setPhase({ kind: 'working', label: 'Carico la registrazione…' });
        const { voiceId } = await api.clonePodcastVoice({ file, name: name.trim(), language, similarity, removeNoise, consentConfirmed: consent });
        await waitReady(voiceId, 'Clono la voce…');
      }
    } catch (e) {
      toast.show(errText(e), 'error');
      setPhase({ kind: 'form' });
    }
  }

  async function discard(retry: boolean) {
    if (phase.kind !== 'ready') return;
    try {
      await getApiClient().deletePodcastVoice(phase.voiceId);
      await qc.invalidateQueries({ queryKey: ['podcasts', 'voices'] });
      toast.show(retry ? 'Voce scartata: cambia qualcosa e riprova' : 'Voce scartata', 'success');
    } catch (e) {
      toast.show(errText(e), 'error');
    }
    setPhase({ kind: 'form' });
  }

  const canCreate =
    !busy &&
    name.trim().length > 0 &&
    (mode === 'design' ? description.trim().length >= 20 : Boolean(file) && consent);

  return (
    <div className="space-y-6">
      {phase.kind === 'ready' ? (
        <ReadyPanel
          phase={phase}
          perMinute={estimate.data?.perMinuteByEngine}
          onEngine={(engine) => setPhase({ ...phase, engine })}
          onKeep={async () => {
            try {
              await getApiClient().setPodcastVoiceEngine(phase.voiceId, phase.engine);
              await qc.invalidateQueries({ queryKey: ['podcasts', 'voices'] });
            } catch (e) {
              toast.show(errText(e), 'error');
              return;
            }
            toast.show(`La voce «${phase.name}» è tra le tue voci`, 'success');
            if (onUse) onUse(podcastVoiceKey({ provider: 'heygen', id: phase.voiceId }));
            setPhase({ kind: 'form' });
            setName('');
          }}
          keepLabel={onUse ? 'Usa questa voce' : 'Tieni questa voce'}
          onDiscard={() => void discard(false)}
          onRetry={() => void discard(true)}
        />
      ) : (
        <div className="space-y-5">
          <div className="inline-flex rounded-lg bg-muted p-1" role="tablist" aria-label="Come creare la voce">
            {(
              [
                ['design', 'Da descrizione', Wand2],
                ['clone', 'Dalla mia voce', Mic],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={mode === id}
                disabled={busy}
                onClick={() => setMode(id)}
                className={cn('flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors', mode === id ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground')}
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="vs-name">Nome della voce</Label>
              <Input id="vs-name" value={name} maxLength={60} placeholder={mode === 'design' ? 'Es. Giulia, la scettica' : 'Es. La mia voce'} onChange={(e) => setName(e.target.value)} disabled={busy} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vs-lang">Lingua</Label>
              <Select
                id="vs-lang"
                value={language}
                disabled={busy || lockLanguage}
                onChange={(e) => {
                  setLanguage(e.target.value);
                  set('accent', '');
                }}
              >
                {PODCAST_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {mode === 'design' ? (
            <DesignForm language={language} choices={choices} set={set} disabled={busy} description={description} manual={manual} setManual={setManual} />
          ) : (
            <CloneForm
              language={language}
              disabled={busy}
              fileLabel={fileLabel}
              onFile={(b, label) => {
                setFile(b);
                setFileLabel(label);
              }}
              similarity={similarity}
              setSimilarity={setSimilarity}
              removeNoise={removeNoise}
              setRemoveNoise={setRemoveNoise}
              consent={consent}
              setConsent={setConsent}
            />
          )}

          <EstimateBox estimate={estimate.data} loading={estimate.isLoading} />

          <div className="flex items-center justify-end gap-3">
            {busy && <span className="text-sm text-muted-foreground">{phase.label}</span>}
            <Button onClick={() => void create()} disabled={!canCreate}>
              {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} {mode === 'design' ? 'Crea e ascolta' : 'Clona e ascolta'}
              {estimate.data?.billed && estimate.data.createCredits > 0 ? ` (${estimate.data.createCredits} crediti)` : ''}
            </Button>
          </div>
        </div>
      )}

      {showLibrary && <VoiceLibrary language={language} />}
    </div>
  );
}

function failureText(reason: string | undefined, mode: 'design' | 'clone'): string {
  switch (reason) {
    case 'INVALID_AUDIO':
      return 'La registrazione non si legge: prova con un file MP3 o WAV diverso.';
    case 'PREPROCESSING_FAILED':
      return 'La registrazione non ha superato i controlli: serve parlato chiaro, senza musica, di almeno mezzo minuto.';
    case 'DESIGN_FAILED':
      return mode === 'clone' ? 'Non è stato possibile ricavare una voce da questa registrazione: prova con una più pulita.' : 'HeyGen non è riuscito a creare la voce: cambia un po\u2019 la descrizione.';
    case 'INTERNAL_ERROR':
      return 'Errore temporaneo di HeyGen: riprova.';
    default:
      return mode === 'clone' ? 'HeyGen non è riuscito a clonare la voce.' : 'HeyGen non è riuscito a creare la voce: prova con un\u2019altra descrizione.';
  }
}

function Chips({ options, value, onChange, disabled, multi }: { options: Opt[]; value: string | string[]; onChange: (id: string) => void; disabled?: boolean; multi?: boolean }) {
  const on = (id: string) => (Array.isArray(value) ? value.includes(id) : value === id);
  return (
    <div className="flex flex-wrap gap-1.5" role={multi ? 'group' : 'radiogroup'}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role={multi ? 'checkbox' : 'radio'}
          aria-checked={on(o.id)}
          disabled={disabled}
          onClick={() => onChange(o.id)}
          className={cn(
            'rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50',
            on(o.id) ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background hover:bg-muted',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[9rem_1fr] sm:items-start">
      <span className="pt-1 text-sm font-medium">{label}</span>
      <div>{children}</div>
    </div>
  );
}

function DesignForm({
  language,
  choices,
  set,
  disabled,
  description,
  manual,
  setManual,
}: {
  language: string;
  choices: DesignChoices;
  set: <K extends keyof DesignChoices>(k: K, v: DesignChoices[K]) => void;
  disabled: boolean;
  description: string;
  manual: string | null;
  setManual: (v: string | null) => void;
}) {
  const accents = ACCENTS[language] ?? [];
  const locked = manual !== null;
  return (
    <div className="space-y-3">
      <Row label="Sesso">
        <Chips options={GENDERS} value={choices.gender} onChange={(v) => set('gender', v)} disabled={disabled || locked} />
      </Row>
      <Row label="Età">
        <Chips options={AGES} value={choices.age} onChange={(v) => set('age', v)} disabled={disabled || locked} />
      </Row>
      {accents.length > 0 && (
        <Row label="Accento">
          <Select aria-label="Accento" value={choices.accent || accents[0]!.id} disabled={disabled || locked} onChange={(e) => set('accent', e.target.value)}>
            {accents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </Select>
        </Row>
      )}
      <Row label="Altezza">
        <Chips options={PITCH} value={choices.pitch} onChange={(v) => set('pitch', v)} disabled={disabled || locked} />
      </Row>
      <Row label="Timbro">
        <Chips options={TEXTURE} value={choices.texture} onChange={(v) => set('texture', v)} disabled={disabled || locked} />
      </Row>
      <Row label="Ritmo">
        <Chips options={PACE} value={choices.pace} onChange={(v) => set('pace', v)} disabled={disabled || locked} />
      </Row>
      <Row label="Carattere (fino a 3)">
        <Chips
          multi
          options={TRAITS}
          value={choices.traits}
          disabled={disabled || locked}
          onChange={(v) => set('traits', choices.traits.includes(v) ? choices.traits.filter((t) => t !== v) : [...choices.traits, v].slice(-3))}
        />
      </Row>
      <Row label="Stile">
        <Chips options={STYLES} value={choices.style} onChange={(v) => set('style', v)} disabled={disabled || locked} />
      </Row>
      <Row label="Altro (facoltativo)">
        <Input value={choices.notes} maxLength={160} placeholder="Es. sorride mentre parla, voce un po' nasale" disabled={disabled || locked} onChange={(e) => set('notes', e.target.value)} />
      </Row>
      <div className="space-y-1.5 rounded-md bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">Descrizione che riceve HeyGen</span>
          <button type="button" className="text-xs font-medium text-primary" disabled={disabled} onClick={() => setManual(locked ? null : description)}>
            {locked ? 'Torna alle scelte guidate' : 'Modifica a mano'}
          </button>
        </div>
        {locked ? (
          <Textarea aria-label="Descrizione della voce" rows={4} maxLength={500} value={manual ?? ''} disabled={disabled} onChange={(e) => setManual(e.target.value)} />
        ) : (
          <p className="text-xs leading-relaxed">{description}</p>
        )}
        <p className="text-[11px] text-muted-foreground">{description.length}/500 caratteri · in inglese perché il modello la capisce meglio; la voce parlerà {PODCAST_LANGUAGES.find((l) => l.code === language)?.label.toLowerCase()}.</p>
      </div>
    </div>
  );
}

function CloneForm({
  language,
  disabled,
  fileLabel,
  onFile,
  similarity,
  setSimilarity,
  removeNoise,
  setRemoveNoise,
  consent,
  setConsent,
}: {
  language: string;
  disabled: boolean;
  fileLabel: string;
  onFile: (b: Blob | null, label: string) => void;
  similarity: 'medium' | 'high' | 'extra_high' | 'max';
  setSimilarity: (v: 'medium' | 'high' | 'extra_high' | 'max') => void;
  removeNoise: boolean;
  setRemoveNoise: (v: boolean) => void;
  consent: boolean;
  setConsent: (v: boolean) => void;
}) {
  const toast = useToast();
  const [recording, setRecording] = React.useState(false);
  const [seconds, setSeconds] = React.useState(0);
  const [playUrl, setPlayUrl] = React.useState<string | null>(null);
  const recRef = React.useRef<{ rec: MediaRecorder; stream: MediaStream; chunks: Blob[]; timer: number } | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => () => {
    if (playUrl) URL.revokeObjectURL(playUrl);
  }, [playUrl]);
  React.useEffect(() => () => stopTracks(), []);

  function stopTracks() {
    const r = recRef.current;
    if (!r) return;
    window.clearInterval(r.timer);
    r.stream.getTracks().forEach((t) => t.stop());
  }

  function takeBlob(b: Blob, label: string) {
    setPlayUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(b);
    });
    onFile(b, label);
  }

  async function startRec() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      rec.onstop = async () => {
        stopTracks();
        setRecording(false);
        try {
          const { wav, seconds: s } = await toWav24kMono(new Blob(chunks, { type: rec.mimeType }));
          if (s < 20) toast.show('Registrazione corta: per un buon clone serve circa un minuto', 'error');
          takeBlob(wav, `Registrazione di ${Math.round(s)} secondi`);
        } catch {
          toast.show('Non riesco a leggere la registrazione: prova a caricare un file MP3 o WAV', 'error');
        }
      };
      setSeconds(0);
      const timer = window.setInterval(() => setSeconds((x) => (x >= 179 ? (rec.stop(), x) : x + 1)), 1000);
      recRef.current = { rec, stream, chunks, timer };
      rec.start(1000);
      setRecording(true);
    } catch {
      toast.show('Microfono non disponibile: controlla i permessi del browser', 'error');
    }
  }

  return (
    <div className="space-y-4">
      <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
        <li>Bastano 1-2 minuti di parlato chiaro (HeyGen usa al massimo i primi 3).</li>
        <li>Stanza silenziosa e senza eco, niente musica, una sola persona: il clone copia anche il suono della stanza.</li>
        <li>Parla come nel podcast: naturale, con le tue pause.</li>
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        {recording ? (
          <Button type="button" variant="destructive" onClick={() => recRef.current?.rec.stop()}>
            <Square /> Ferma ({Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')})
          </Button>
        ) : (
          <Button type="button" variant="outline" disabled={disabled} onClick={() => void startRec()}>
            <Mic /> Registra dal microfono
          </Button>
        )}
        <span className="text-xs text-muted-foreground">oppure</span>
        <Button type="button" variant="outline" disabled={disabled || recording} onClick={() => inputRef.current?.click()}>
          <Upload /> Carica MP3 o WAV
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,.mp3,.wav"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            if (f.size > 15 * 1024 * 1024) {
              toast.show('File troppo grande: massimo 15 MB (bastano 1-2 minuti)', 'error');
              return;
            }
            takeBlob(f, f.name);
          }}
        />
        {fileLabel && !recording && (
          <span className="flex items-center gap-1 text-xs">
            <Check className="size-3.5 text-emerald-600" /> {fileLabel}
            <button type="button" aria-label="Togli la registrazione" className="text-muted-foreground hover:text-foreground" onClick={() => onFile(null, '')}>
              <X className="size-3.5" />
            </button>
          </span>
        )}
      </div>

      {recording && (
        <div className="rounded-md border bg-muted/30 p-3">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Leggi con calma, come se lo raccontassi:</p>
          <p className="text-sm leading-relaxed">{READ_ALOUD[language] ?? READ_ALOUD['en']}</p>
        </div>
      )}
      {playUrl && fileLabel && !recording && (
        // eslint-disable-next-line jsx-a11y/media-has-caption -- riascolto della propria registrazione
        <audio controls src={playUrl} className="w-full" />
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="vs-sim">Somiglianza alla registrazione</Label>
          <Select id="vs-sim" value={similarity} disabled={disabled} onChange={(e) => setSimilarity(e.target.value as typeof similarity)}>
            <option value="medium">Media: più libera nell&apos;interpretare</option>
            <option value="high">Alta</option>
            <option value="extra_high">Molto alta (consigliata)</option>
            <option value="max">Massima: identica, anche il suono della stanza</option>
          </Select>
        </div>
        <div className="flex items-end pb-2">
          <Checkbox checked={removeNoise} onChange={setRemoveNoise} disabled={disabled} label="Togli il rumore di fondo" />
        </div>
      </div>

      <Checkbox
        checked={consent}
        onChange={setConsent}
        disabled={disabled}
        label={<span className="text-sm">Confermo che la voce registrata è la mia, oppure che la persona ha dato il consenso a clonarla e a usarla nei podcast.</span>}
      />
    </div>
  );
}

function EstimateBox({ estimate, loading }: { estimate?: VoiceStudioEstimate; loading: boolean }) {
  if (loading) return <div className="h-12 animate-pulse rounded-md bg-muted" />;
  if (!estimate) return null;
  return (
    <div className="rounded-md border bg-muted/20 p-3 text-sm">
      <p className="font-medium">Preventivo</p>
      <ul className="mt-1 space-y-0.5 text-muted-foreground">
        <li>
          Creare la voce: <strong className="text-foreground">{estimate.createCredits === 0 ? 'gratis' : `${estimate.createCredits} crediti`}</strong>
        </li>
        <li>
          Ascolto di prova: <strong className="text-foreground">{estimate.previewCredits === 0 ? 'gratis' : `${estimate.previewCredits} crediti`}</strong>
        </li>
        <li>
          Usarla nelle puntate:{' '}
          <strong className="text-foreground">
            {estimate.perMinuteByEngine
              ? ENGINES.map((e) => `${e.label}: ${estimate.perMinuteByEngine?.[e.id] == null ? 'n.d.' : `circa ${Math.ceil(estimate.perMinuteByEngine[e.id]!)}`}`).join(' · ') + ' crediti per minuto di audio'
              : estimate.perMinuteCredits === null
                ? 'prezzo non disponibile'
                : `circa ${Math.ceil(estimate.perMinuteCredits)} crediti per minuto di audio`}
          </strong>
        </li>
      </ul>
      {!estimate.billed && <p className="mt-1 text-xs text-muted-foreground">La tua azienda non paga crediti: i valori sono indicativi.</p>}
      <p className="mt-1 text-xs text-muted-foreground">
        {estimate.createCredits > 0
          ? 'La creazione si paga una volta, anche se poi scarti la voce. L\u2019ascolto di prova è incluso; nelle puntate paghi i minuti di audio.'
          : 'Creare e ascoltare una voce è incluso: paghi solo i minuti di audio delle puntate.'}
      </p>
    </div>
  );
}

function ReadyPanel({
  phase,
  perMinute,
  onEngine,
  onKeep,
  keepLabel,
  onDiscard,
  onRetry,
}: {
  phase: { voiceId: string; name: string; urls: Partial<Record<VoiceEngineId, string>>; engine: VoiceEngineId };
  perMinute?: Record<VoiceEngineId, number | null>;
  onEngine: (e: VoiceEngineId) => void;
  onKeep: () => void | Promise<void>;
  keepLabel: string;
  onDiscard: () => void;
  onRetry: () => void;
}) {
  const [saving, setSaving] = React.useState(false);
  return (
    <div className="space-y-4 rounded-lg border p-4">
      <p className="text-sm">
        La voce <strong>{phase.name}</strong> è pronta. Ascoltala letta dai due motori e scegli quello che suona meglio: lo useremo nelle puntate (puoi cambiarlo quando vuoi).
      </p>
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Motore della voce">
        {ENGINES.map((e) => {
          const on = phase.engine === e.id;
          const url = phase.urls[e.id];
          const credits = perMinute?.[e.id];
          return (
            <div key={e.id} className={cn('space-y-2 rounded-lg border p-3 transition-colors', on ? 'border-primary bg-primary/5' : 'border-input')}>
              <button type="button" role="radio" aria-checked={on} className="flex w-full items-start gap-2 text-left" onClick={() => onEngine(e.id)}>
                <span className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border', on ? 'border-primary' : 'border-input')}>{on && <span className="size-2 rounded-full bg-primary" />}</span>
                <span>
                  <span className="block text-sm font-medium">{e.label}</span>
                  <span className="block text-xs text-muted-foreground">{e.hint}</span>
                  {credits != null && <span className="block text-xs text-muted-foreground">Circa {Math.ceil(credits)} crediti per minuto di audio</span>}
                </span>
              </button>
              {url ? (
                // eslint-disable-next-line jsx-a11y/media-has-caption -- breve anteprima di una voce
                <audio controls src={url} className="w-full" onPlay={() => onEngine(e.id)} />
              ) : (
                <p className="text-xs text-muted-foreground">Ascolto non disponibile.</p>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onDiscard} disabled={saving}>
          <Trash2 /> Scarta
        </Button>
        <Button variant="outline" onClick={onRetry} disabled={saving}>
          <RotateCcw /> Scarta e riprova
        </Button>
        <Button
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            await onKeep();
            setSaving(false);
          }}
        >
          {saving ? <Loader2 className="animate-spin" /> : <Check />} {keepLabel} con {ENGINES.find((e) => e.id === phase.engine)?.label}
        </Button>
      </div>
    </div>
  );
}

/** Le voci dello studio: ascolto ed eliminazione. Knowkube le vede tutte, raggruppate per autore. */
export function VoiceLibrary({ language }: { language: string }) {
  const toast = useToast();
  const qc = useQueryClient();
  const caps = usePodcastVoiceCapabilities();
  const lib = useVoiceLibrary();
  const manageAll = Boolean(caps.data?.manageAll);
  const [playing, setPlaying] = React.useState<string | null>(null);
  const [toDelete, setToDelete] = React.useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [filter, setFilter] = React.useState('');
  const audio = React.useRef<HTMLAudioElement | null>(null);

  async function play(v: VoiceLibraryItem) {
    audio.current?.pause();
    if (playing === v.voiceId) return setPlaying(null);
    setPlaying(v.voiceId);
    try {
      const { url } = await getApiClient().previewPodcastVoice(v.voiceId, 'heygen', (v.language ?? language).slice(0, 2), v.engine);
      const el = new Audio(url);
      audio.current = el;
      el.onended = () => setPlaying(null);
      await el.play();
    } catch (e) {
      toast.show(errText(e), 'error');
      setPlaying(null);
    }
  }

  const q = filter.trim().toLowerCase();
  const items = (lib.data ?? []).filter((v) => !q || [v.name, v.owner?.name ?? '', v.owner?.email ?? '', v.owner?.tenantName ?? ''].some((t) => t.toLowerCase().includes(q)));
  // Knowkube: un gruppo per autore (utente e azienda); le voci senza autore sono dell'account.
  const groups = new Map<string, { label: string; items: VoiceLibraryItem[] }>();
  for (const v of items) {
    const k = manageAll ? (v.owner ? `${v.owner.tenantId}/${v.owner.userId}` : '_account') : '_mine';
    const label = !manageAll ? '' : v.owner ? `${v.owner.name}${v.owner.email && v.owner.email !== v.owner.name ? ` (${v.owner.email})` : ''} · ${v.owner.tenantName}` : 'Account Knowkube (voci create prima dello studio o da HeyGen)';
    if (!groups.has(k)) groups.set(k, { label, items: [] });
    groups.get(k)!.items.push(v);
  }
  const ordered = [...groups.entries()].sort(([a], [b]) => (a === '_account' ? 1 : b === '_account' ? -1 : 0)).map(([, g]) => g);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{manageAll ? 'Tutte le voci (per utente)' : 'Le tue voci'}</h2>
        {manageAll && <Input className="w-64" placeholder="Cerca voce, utente o azienda" value={filter} onChange={(e) => setFilter(e.target.value)} />}
      </div>
      {!manageAll && <p className="text-xs text-muted-foreground">Le tue voci le vedi solo tu (e lo staff Knowkube, che gestisce l’account delle voci).</p>}
      {lib.isLoading ? (
        <div className="h-16 animate-pulse rounded-md bg-muted" />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{q ? 'Nessuna voce trovata.' : 'Non hai ancora voci tue.'}</p>
      ) : (
        ordered.map((g) => (
          <div key={g.label || 'mine'} className="space-y-1">
            {g.label && (
              <p className="text-xs font-medium text-muted-foreground">
                {g.label} · {g.items.length} {g.items.length === 1 ? 'voce' : 'voci'}
              </p>
            )}
            <ul className="divide-y rounded-lg border">
              {g.items.map((v) => (
                <li key={v.voiceId} className="flex items-center gap-3 px-3 py-2">
                  <Button type="button" size="icon" variant="outline" aria-label={`Ascolta ${v.name}`} disabled={v.status !== 'ACTIVE'} onClick={() => void play(v)}>
                    {playing === v.voiceId ? <Loader2 className="animate-spin" /> : <Play />}
                  </Button>
                  <span className="min-w-0 flex-1 truncate text-sm">{v.name}</span>
                  <Badge variant="outline">{v.mode === 'clone' ? 'clonata' : v.mode === 'design' ? 'da descrizione' : 'account'}</Badge>
                  {v.language && <span className="text-xs uppercase text-muted-foreground">{v.language.slice(0, 2)}</span>}
                  <select
                    aria-label={`Motore di ${v.name}`}
                    className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                    value={v.engine}
                    onChange={async (e) => {
                      try {
                        await getApiClient().setPodcastVoiceEngine(v.voiceId, e.target.value as VoiceEngineId);
                        await qc.invalidateQueries({ queryKey: ['podcasts', 'voices'] });
                        toast.show(`«${v.name}» ora usa ${ENGINES.find((x) => x.id === e.target.value)?.label}: rigenera l\u2019audio delle puntate per sentirlo`, 'success');
                      } catch (err) {
                        toast.show(errText(err), 'error');
                      }
                    }}
                  >
                    {ENGINES.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                  {v.status !== 'ACTIVE' && <Badge variant={v.status === 'FAILED' ? 'destructive' : 'secondary'}>{v.status === 'FAILED' ? 'non riuscita' : 'in preparazione'}</Badge>}
                  <Button type="button" size="icon" variant="ghost" aria-label={`Elimina ${v.name}`} onClick={() => setToDelete({ id: v.voiceId, name: v.name })}>
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
      <ConfirmDialog
        open={toDelete !== null}
        title="Eliminare la voce?"
        message={`«${toDelete?.name ?? ''}» sparisce dall'account delle voci e non si può recuperare. Se un podcast la usa, prima cambiala lì.`}
        loading={deleting}
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          setDeleting(true);
          try {
            await getApiClient().deletePodcastVoice(toDelete.id);
            await qc.invalidateQueries({ queryKey: ['podcasts', 'voices'] });
            toast.show('Voce eliminata', 'success');
          } catch (e) {
            toast.show(errText(e), 'error');
          }
          setDeleting(false);
          setToDelete(null);
        }}
      />
    </div>
  );
}
