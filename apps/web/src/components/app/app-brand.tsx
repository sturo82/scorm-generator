import { cn } from '@/lib/cn';
import { APP_NAME } from '@/lib/app-brand';

interface AppBrandProps {
  /** Solo marchio (header mobile compatto), senza la dicitura d'ecosistema. */
  iconOnly?: boolean;
  className?: string;
  /** Altezza del marchio in px (il wordmark scala in larghezza). */
  size?: number;
  /** Mostra «by Knowkube» sotto il marchio (default nei contesti ampi: sidebar e drawer). */
  showEcosystem?: boolean;
}

/**
 * Marchio della piattaforma. È FISSO: «K Coach» con la dicitura d'ecosistema «by Knowkube»,
 * uguale per tutte le aziende e non modificabile. Il brand scelto per i corsi (colori e logo
 * dei pacchetti) è un'altra cosa e si gestisce da Brand.
 */
export function AppBrand({ iconOnly = false, className, size = 32, showEcosystem = true }: AppBrandProps) {
  if (iconOnly) {
    return (
      <span className={cn('flex items-center', className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/kcoach-wordmark-white.png" alt={APP_NAME} style={{ height: size }} className="w-auto shrink-0 object-contain" />
      </span>
    );
  }
  return (
    <span className={cn('flex flex-col gap-0.5', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/kcoach-wordmark-white.png" alt={APP_NAME} style={{ height: Math.round(size * 0.6) }} className="w-auto object-contain" />
      {showEcosystem && <span className="pl-0.5 text-[10px] font-medium uppercase tracking-widest opacity-70">by Knowkube</span>}
    </span>
  );
}
