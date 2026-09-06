import { Link, useLocation } from 'wouter';
import { BarChart3, Home, Settings2, WalletCards } from 'lucide-react';
import type { ReactNode } from 'react';

const navItems = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/history', label: 'History', icon: BarChart3 },
  { href: '/settings', label: 'Settings', icon: Settings2 },
];

export function AppShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();

  return (
    <div className="min-h-[100dvh] bg-[#00011B] text-white">
      <div className="mx-auto flex min-h-[100dvh] max-w-[1360px]">
        <aside className="hidden w-[250px] shrink-0 flex-col border-r border-white/10 px-7 py-8 lg:flex">
          <Link href="/" className="mb-16 flex items-center gap-3 text-white no-underline" data-testid="link-brand">
            <span className="grid size-9 place-items-center rounded-[13px] border border-white/20 bg-white/10">
              <WalletCards size={18} strokeWidth={1.8} />
            </span>
            <span className="text-[15px] font-semibold tracking-[-0.02em]">Sorts Me</span>
          </Link>
          <nav aria-label="Main navigation" className="space-y-2">
            {navItems.map(({ href, label, icon: Icon }) => {
              const active = location === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`pressable flex items-center gap-3 rounded-2xl px-4 py-3 text-sm no-underline ${active ? 'bg-white text-[#00011B]' : 'text-white/52 hover:bg-white/[0.07] hover:text-white'}`}
                  data-testid={`link-desktop-${label.toLowerCase()}`}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon size={17} strokeWidth={active ? 2.2 : 1.7} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="mt-auto rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-white/36">A daily check-in</p>
            <p className="mt-2 text-xs leading-5 text-white/58">Small glances. Clearer choices.</p>
          </div>
        </aside>

        <main className="min-w-0 flex-1 pb-24 lg:pb-0">
          <div className="mx-auto w-full max-w-[940px] px-5 py-7 sm:px-8 sm:py-10 lg:px-14 lg:py-12">
            <div className="reveal">{children}</div>
          </div>
        </main>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-4 bottom-4 z-20 grid grid-cols-3 rounded-[22px] border border-white/15 bg-[#00011B]/90 p-1.5 shadow-2xl backdrop-blur-xl lg:hidden"
      >
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = location === href;
          return (
            <Link
              key={href}
              href={href}
              className={`pressable flex flex-col items-center gap-1 rounded-[17px] py-2.5 text-[10px] font-semibold no-underline ${active ? 'bg-white text-[#00011B]' : 'text-white/48'}`}
              data-testid={`link-mobile-${label.toLowerCase()}`}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={17} strokeWidth={active ? 2.3 : 1.7} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}