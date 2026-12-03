'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ChevronDown, LifeBuoy, LogOut, Menu, Settings, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme-toggle';
import { SidebarNav } from './sidebar';
import { WalletBadge } from './wallet-badge';
import { AppBrand } from './app-brand';
import { getSession, logout, type DevSession } from '@/lib/auth';
import { resolveOidcLogoutUrl } from '@/lib/oidc';
import { APP_NAME } from '@/lib/app-brand';

const menuItem =
  'flex cursor-pointer select-none items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none transition-colors data-[highlighted]:bg-accent';
const ROLE_LABEL: Record<string, string> = { OWNER: 'Proprietario', ADMIN: 'Amministratore', EDITOR: 'Editor', VIEWER: 'Visualizzatore' };

/** Header responsive: menu hamburger + drawer su mobile, user menu, theme toggle. */
export function AppHeader() {
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [session, setSession] = React.useState<DevSession | null>(null);
  React.useEffect(() => setSession(getSession()), []);
  // Il marchio della piattaforma è fisso: sotto il nome utente compare sempre il nome dell'app
  // (o «Spazio personale» per gli account personali).
  const tenantLabel = session?.tenant.id.startsWith('personal-') ? 'Spazio personale' : APP_NAME;

  const initials = session?.user.displayName
    ? session.user.displayName.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()
    : 'U';

  async function handleLogout() {
    // Pulisce la sessione locale...
    logout();
    // ...e invalida anche la SESSIONE del pool Cognito (altrimenti un nuovo
    // accesso rientra senza chiedere credenziali). L'endpoint /logout di Cognito
    // chiude il cookie di sessione e rimanda a /login. Fallback locale se OIDC
    // non è configurato.
    const url = await resolveOidcLogoutUrl();
    if (url) {
      window.location.assign(url);
    } else {
      router.push('/login');
    }
  }

  return (
    <>
      <header className="brand-header sticky top-0 z-30 flex h-[63px] items-center gap-3 px-4 md:px-6 lg:px-8">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="Apri menu"
          onClick={() => setDrawerOpen(true)}
        >
          <Menu className="size-5" />
        </Button>

        <div className="lg:hidden">
          <AppBrand iconOnly size={28} />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <WalletBadge />
          <ThemeToggle />
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                aria-label="Menu utente"
                className="flex items-center gap-3 rounded-full border border-white/15 bg-white/10 py-1 pl-3 pr-1 transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 data-[state=open]:bg-white/20"
              >
                <span className="hidden text-right sm:block">
                  <span className="block text-sm font-medium leading-tight text-white">{session?.user.displayName ?? 'Utente'}</span>
                  <span className="block text-xs leading-tight text-white/70">{tenantLabel}</span>
                </span>
                <span className="grid size-8 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground shadow-sm">
                  {initials}
                </span>
                <ChevronDown className="mr-1 size-4 text-white/70" aria-hidden />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={8}
                className="z-50 w-64 rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-float animate-fade-in"
              >
                <div className="px-2.5 py-2">
                  <p className="truncate text-sm font-medium">{session?.user.displayName ?? 'Utente'}</p>
                  {session?.user.email && <p className="truncate text-xs text-muted-foreground">{session.user.email}</p>}
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {tenantLabel}
                    {session?.user.role ? ` · ${ROLE_LABEL[session.user.role] ?? session.user.role}` : ''}
                  </p>
                </div>
                <DropdownMenu.Separator className="my-1 h-px bg-border" />
                <DropdownMenu.Item className={menuItem} onSelect={() => router.push('/settings')}>
                  <Settings className="size-4" aria-hidden /> Impostazioni
                </DropdownMenu.Item>
                <DropdownMenu.Item className={menuItem} onSelect={() => router.push('/help')}>
                  <LifeBuoy className="size-4" aria-hidden /> Guida
                </DropdownMenu.Item>
                <DropdownMenu.Separator className="my-1 h-px bg-border" />
                <DropdownMenu.Item className={cn(menuItem, 'text-destructive data-[highlighted]:bg-destructive/10')} onSelect={() => void handleLogout()}>
                  <LogOut className="size-4" aria-hidden /> Esci
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </header>

      {/* Drawer mobile: Radix Dialog (focus trap, Esc, blocco scroll). */}
      <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 animate-fade-in lg:hidden" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed left-0 top-0 z-50 h-full w-72 overflow-y-auto bg-card shadow-xl focus:outline-none lg:hidden"
          >
            <DialogPrimitive.Title className="sr-only">Menu di navigazione</DialogPrimitive.Title>
            <div className="sidebar-logo-area flex h-[63px] items-center justify-between px-4 md:px-8">
              <AppBrand size={48} className="text-[hsl(var(--header-foreground))]" />
              <DialogPrimitive.Close asChild>
                <Button variant="ghost" size="icon" aria-label="Chiudi menu" className="text-[hsl(var(--header-foreground))]">
                  <X className="size-5" />
                </Button>
              </DialogPrimitive.Close>
            </div>
            <SidebarNav onNavigate={() => setDrawerOpen(false)} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
