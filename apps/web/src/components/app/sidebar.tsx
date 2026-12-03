'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as React from 'react';
import { ChevronsLeft, ChevronsRight, Plus } from 'lucide-react';
import { cn } from '@/lib/cn';
import { NAV_GROUP_LABEL, NAV_ITEMS, ROLE_RANK, type NavGroup } from './nav-items';
import { AppBrand } from './app-brand';
import { getSession } from '@/lib/auth';
import { useWallet, useWalletPreparing } from '@/lib/api/hooks';
import type { AppUserRole } from '@/lib/api/types';

/** Contenuto della navigazione, condiviso tra sidebar desktop e drawer mobile. */
export function SidebarNav({ onNavigate, collapsed = false }: { onNavigate?: () => void; collapsed?: boolean }) {
  const pathname = usePathname();
  // Gating cosmetico: nasconde le voci che richiedono un ruolo superiore a
  // quello dell'utente corrente. L'enforcement reale è server-side.
  const roleStr = getSession()?.user.role;
  const myRank = ROLE_RANK[(roleStr as AppUserRole) ?? 'VIEWER'] ?? 0;
  const walletOn = useWallet().data?.personalAvailable === true;
  // Wallet in creazione (nuovo utente): la voce c'è già, con l'indicazione che si sta preparando.
  const walletPreparing = useWalletPreparing();
  const items = NAV_ITEMS.filter(
    (it) => (!it.requiresRole || myRank >= ROLE_RANK[it.requiresRole]) && (!it.requiresWallet || walletOn || walletPreparing),
  );
  const groups = (Object.keys(NAV_GROUP_LABEL) as NavGroup[])
    .map((g) => ({ id: g, label: NAV_GROUP_LABEL[g], items: items.filter((it) => it.group === g) }))
    .filter((g) => g.items.length > 0);
  return (
    <nav className={cn('flex flex-col gap-0.5 py-4', collapsed ? 'px-2' : 'px-3')} aria-label="Navigazione principale">
      {/* Un solo punto di partenza per creare: corso, video con avatar o podcast. */}
      <Link
        href="/create"
        onClick={onNavigate}
        aria-label={collapsed ? 'Crea' : undefined}
        title={collapsed ? 'Crea' : undefined}
        className="mb-3 flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <Plus className="size-4" aria-hidden /> {!collapsed && 'Crea'}
      </Link>
      {groups.map((group, gi) => (
        <div key={group.id} role="group" aria-label={group.label ?? 'Principale'} className={cn(gi > 0 && 'mt-3')}>
          {group.label &&
            (collapsed ? (
              <div aria-hidden className="mx-2 mb-1 h-px bg-border" />
            ) : (
              <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground/80">{group.label}</p>
            ))}
          {group.items.map((item) => {
            const active = [item.href, ...(item.also ?? [])].some((h) => pathname === h || pathname.startsWith(h + '/'));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                aria-label={collapsed ? item.label : undefined}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'group relative flex items-center rounded-lg py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  collapsed ? 'justify-center px-0' : 'gap-3 px-3',
                  active ? 'bg-sidebar-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )}
              >
                {/* Indicatore attivo: barretta colorata a sinistra. */}
                <span
                  aria-hidden
                  className={cn(
                    'absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary transition-opacity',
                    active ? 'opacity-100' : 'opacity-0',
                  )}
                />
                <span
                  className={cn(
                    'grid size-7 place-items-center rounded-md transition-colors',
                    active ? 'bg-primary/10 text-primary' : 'text-muted-foreground group-hover:text-foreground',
                  )}
                >
                  <item.icon className="size-4" />
                </span>
                {!collapsed && item.label}
                {!collapsed && item.requiresWallet && walletPreparing && !walletOn && (
                  <span className="ml-auto rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary motion-safe:animate-pulse">
                    in preparazione
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

const COLLAPSE_KEY = 'kcoach.sidebar.collapsed';

/** Sidebar fissa su desktop (nascosta su mobile), comprimibile a sole icone. */
export function DesktopSidebar() {
  const [collapsed, setCollapsed] = React.useState(false);
  React.useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1');
    } catch {
      /* storage non disponibile */
    }
  }, []);
  function toggle() {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      } catch {
        /* ignora */
      }
      return !c;
    });
  }
  return (
    <aside className={cn('hidden shrink-0 transition-[width] duration-200 lg:flex lg:flex-col sidebar-premium', collapsed ? 'w-16' : 'w-64')}>
      <div className={cn('sidebar-logo-area flex h-[63px] items-center', collapsed ? 'justify-center px-0' : 'px-8')}>
        {collapsed ? (
          <span aria-label="K Coach" className="grid size-9 place-items-center rounded-lg bg-primary text-lg font-bold text-primary-foreground">K</span>
        ) : (
          <AppBrand size={48} className="text-[hsl(var(--header-foreground))]" />
        )}
      </div>
      <div className="flex-1 overflow-y-auto">
        <SidebarNav collapsed={collapsed} />
      </div>
      <div className={cn('flex items-center border-t py-2', collapsed ? 'justify-center px-2' : 'justify-between px-5')}>
        {!collapsed && <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground/70">Knowkube</p>}
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? 'Espandi il menu' : 'Comprimi il menu'}
          aria-pressed={collapsed}
          title={collapsed ? 'Espandi il menu' : 'Comprimi il menu'}
          className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {collapsed ? <ChevronsRight className="size-4" aria-hidden /> : <ChevronsLeft className="size-4" aria-hidden />}
        </button>
      </div>
    </aside>
  );
}
