import { BookOpen, Check, MessageCircle, Sparkles } from 'lucide-react';

/**
 * Finestra di prodotto disegnata in CSS (nessuna immagine): un corso con le sue lezioni, la chat «Chiedi al corso»
 * e un video verticale per i social. Serve a far capire a colpo d'occhio cosa si ottiene. È decorativa.
 */
export function HeroMock() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-5xl">
      <div className="landing-glow absolute -inset-x-10 -top-10 bottom-0 -z-10 rounded-[3rem] blur-3xl" />
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[hsl(160_20%_9%)] shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)] ring-1 ring-white/5">
        {/* Barra della finestra */}
        <div className="flex items-center gap-2 border-b border-white/10 bg-white/[0.03] px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-white/20" />
          <span className="size-2.5 rounded-full bg-white/20" />
          <span className="size-2.5 rounded-full bg-white/20" />
          <span className="ml-3 hidden rounded-md bg-white/[0.06] px-3 py-1 text-[11px] text-white/50 sm:block">K Coach · Sicurezza sul lavoro</span>
          <span className="ml-auto flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
            <Check className="size-3" /> Pronto per l&apos;LMS
          </span>
        </div>

        <div className="grid gap-px bg-white/5 md:grid-cols-[210px_1fr_250px]">
          {/* Indice del corso */}
          <div className="hidden bg-[hsl(160_20%_9%)] p-4 md:block">
            <p className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/40">
              <BookOpen className="size-3.5" /> Struttura
            </p>
            <ul className="space-y-1.5 text-[13px]">
              {[
                ['Introduzione', true],
                ['Rischi e prevenzione', true],
                ['DPI e procedure', false],
                ['Emergenze', false],
                ['Test finale', false],
              ].map(([t, done], i) => (
                <li key={String(t)} className={`flex items-center gap-2 rounded-lg px-2.5 py-2 ${i === 2 ? 'bg-emerald-400/10 text-white ring-1 ring-emerald-400/30' : 'text-white/60'}`}>
                  <span className={`grid size-4 shrink-0 place-items-center rounded-full text-[9px] ${done ? 'bg-emerald-400 text-black' : 'border border-white/25'}`}>{done ? <Check className="size-2.5" /> : ''}</span>
                  {t}
                </li>
              ))}
            </ul>
          </div>

          {/* Lezione */}
          <div className="bg-[hsl(160_20%_9%)] p-5">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">Lezione 3</span>
              <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[11px] text-white/60">SCORM 2004</span>
              <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[11px] text-white/60">Brand Acme</span>
            </div>
            <h3 className="text-lg font-semibold text-white">DPI e procedure</h3>
            <div className="mt-3 space-y-2">
              <div className="h-2 w-full rounded bg-white/10" />
              <div className="h-2 w-[92%] rounded bg-white/10" />
              <div className="h-2 w-[78%] rounded bg-white/10" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="relative aspect-video overflow-hidden rounded-xl bg-gradient-to-br from-emerald-500/40 via-teal-700/30 to-slate-900 ring-1 ring-white/10">
                <div className="absolute bottom-2 left-2 rounded bg-black/50 px-1.5 py-0.5 text-[10px] text-white/80">Video con avatar · 02:14</div>
                <div className="absolute inset-0 grid place-items-center">
                  <span className="grid size-9 place-items-center rounded-full bg-white/90 text-black">▶</span>
                </div>
              </div>
              <div className="rounded-xl bg-white/[0.05] p-3 ring-1 ring-white/10">
                <p className="text-[11px] font-semibold text-white/80">Verifica</p>
                <p className="mt-1 text-[12px] leading-snug text-white/60">Quando va sostituito un casco protettivo?</p>
                <div className="mt-2 space-y-1">
                  {['Dopo un urto', 'Una volta l’anno', 'Mai'].map((o, i) => (
                    <div key={o} className={`rounded-md px-2 py-1 text-[11px] ${i === 0 ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-400/40' : 'bg-white/[0.05] text-white/55'}`}>{o}</div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Chat + social */}
          <div className="hidden space-y-3 bg-[hsl(160_20%_9%)] p-4 md:block">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/40">
              <MessageCircle className="size-3.5" /> Chiedi al corso
            </p>
            <div className="ml-auto w-[88%] rounded-xl rounded-br-sm bg-emerald-500/25 px-3 py-2 text-[12px] text-white/90">Chi deve usare i guanti?</div>
            <div className="rounded-xl rounded-bl-sm bg-white/[0.07] px-3 py-2 text-[12px] leading-snug text-white/75">
              Chi maneggia sostanze chimiche o utensili taglienti.
              <span className="mt-1.5 block w-fit rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/55">Fonte · Lezione 3</span>
            </div>
            <div className="flex items-end gap-3 pt-1">
              <div className="relative aspect-[9/16] w-[88px] shrink-0 overflow-hidden rounded-xl bg-gradient-to-b from-violet-600/60 via-fuchsia-800/40 to-slate-900 ring-1 ring-white/10">
                <span className="absolute left-1.5 right-1.5 top-3 rotate-[-2deg] rounded bg-yellow-300 px-1 py-0.5 text-center text-[8px] font-black uppercase leading-tight text-black">Zero urgenza</span>
                <span className="absolute inset-x-0 bottom-5 text-center text-[9px] font-extrabold uppercase text-white">Il corso non<br />risponde</span>
                <span className="absolute inset-x-0 top-0 h-[2px] bg-yellow-300" />
              </div>
              <p className="pb-1 text-[11px] leading-snug text-white/50">
                <Sparkles className="mb-1 size-3.5 text-yellow-300" />
                Lo stesso corso diventa un video per i social.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
