import { BookOpen, Database, LayoutDashboard, LifeBuoy, Palette, Gauge, Mic, ScrollText, Settings, Video, Wallet } from 'lucide-react';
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
}

/** Voci di navigazione principali dell'area applicativa. */
export const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/courses', label: 'Corsi', icon: BookOpen },
  { href: '/knowledge', label: 'Knowledge', icon: Database },
  { href: '/videos', label: 'Video', icon: Video },
  { href: '/podcasts', label: 'Podcast', icon: Mic },
  { href: '/brands', label: 'Brand', icon: Palette },
  { href: '/usage', label: 'Utilizzo', icon: Gauge },
  { href: '/wallet', label: 'Wallet', icon: Wallet, requiresWallet: true },
  { href: '/audit', label: 'Audit', icon: ScrollText },
  { href: '/help', label: 'Guida', icon: LifeBuoy },
  { href: '/settings', label: 'Impostazioni', icon: Settings },
];

/** Gerarchia ruoli per il gating cosmetico della nav. */
export const ROLE_RANK: Record<AppUserRole, number> = { OWNER: 3, ADMIN: 2, EDITOR: 1, VIEWER: 0 };
