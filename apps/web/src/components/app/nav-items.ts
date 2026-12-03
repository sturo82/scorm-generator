import { BookOpen, Clapperboard, Database, LayoutDashboard, LifeBuoy, Palette, Gauge, Mic, ScrollText, Share2, Settings, Wallet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AppUserRole } from '@/lib/api/types';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Se presente, la voce è mostrata solo a chi ha questo ruolo o superiore. */
  requiresRole?: AppUserRole;
  /** Mostrata solo se i crediti sono abilitati sull'installazione. */
  requiresWallet?: boolean;
  /** Altri percorsi che appartengono a questa voce (la voce resta evidenziata). */
  also?: string[];
  /** Gruppo di appartenenza nella sidebar. */
  group: NavGroup;
}

export type NavGroup = 'start' | 'create' | 'library' | 'account';

export const NAV_GROUP_LABEL: Record<NavGroup, string | null> = {
  start: null,
  create: 'Contenuti',
  library: 'Materiali',
  account: 'Account',
};

/** Voci di navigazione principali dell'area applicativa. */
export const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'start' },
  { href: '/courses', label: 'Corsi', icon: BookOpen, group: 'create' },
  { href: '/knowledge', label: 'Knowledge', icon: Database, group: 'library' },
  { href: '/media', label: 'Media', icon: Clapperboard, group: 'library', also: ['/videos'] },
  { href: '/podcasts', label: 'Podcast', icon: Mic, group: 'create' },
  { href: '/social', label: 'Social', icon: Share2, group: 'create' },
  { href: '/brands', label: 'Brand', icon: Palette, group: 'library' },
  { href: '/usage', label: 'Utilizzo', icon: Gauge, group: 'account' },
  { href: '/wallet', label: 'Wallet', icon: Wallet, requiresWallet: true, group: 'account' },
  { href: '/audit', label: 'Audit', icon: ScrollText, group: 'account' },
  { href: '/help', label: 'Guida', icon: LifeBuoy, group: 'account' },
  { href: '/settings', label: 'Impostazioni', icon: Settings, group: 'account' },
];

/** Gerarchia ruoli per il gating cosmetico della nav. */
export const ROLE_RANK: Record<AppUserRole, number> = { OWNER: 3, ADMIN: 2, EDITOR: 1, VIEWER: 0 };
