import { History, House, Settings2 } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import type { ReactNode } from 'react';

const navItems = [
  { href: '/', label: 'Home', icon: House },
  { href: '/history', label: 'History', icon: History },
  { href: '/settings', label: 'Settings', icon: Settings2 },
];

export function AppShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const pageTitle = location === '/history' ? 'History' : location === '/settings' ? 'Settings' : 'Home';

  return (
    <div className="min-h-[100dvh] bg-[#00011B] text-white">
      <main className="wireframe-page relative mx-auto min-h-[100dvh] w-full max-w-[470px] border-x border-white/10 bg-[#00011B] pb-28">
        <div className="wireframe-tab">
          <span>{pageTitle}</span>
        </div>
        <div className="px-5 pb-8 pt-11 sm:px-8">
          <div className="reveal">{children}</div>
        </div>
        <nav aria-label="Main navigation" className="wireframe-bottom-nav">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = location === href;
            return (
              <Link
                key={href}
                href={href}
                className={`pressable relative z-10 flex flex-col items-center gap-1 py-2 text-[10px] font-semibold no-underline ${active ? 'text-white' : 'text-white/48'}`}
                data-testid={`link-${label.toLowerCase()}`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={20} strokeWidth={active ? 1.8 : 1.4} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </main>
    </div>
  );
}