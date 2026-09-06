import { History, House } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import type { ReactNode } from 'react';

const navItems = [
  { href: '/', label: 'Home', icon: House },
  { href: '/history', label: 'History', icon: History },
];

export function AppShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const pageTitle = location === '/history' ? 'History' : 'Home';

  return (
    <div className="min-h-[100dvh] bg-[#00011B] text-white">
      <main className="wireframe-page relative mx-auto flex h-[100dvh] max-h-[100dvh] w-full max-w-[470px] flex-col overflow-hidden border-x border-white/10 bg-[#00011B]">
        <div className="wireframe-tab">
          <svg viewBox="0 0 138 42" aria-hidden="true">
            <polygon points="10,1 128,1 113,41 25,41" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          </svg>
          <span>{pageTitle}</span>
        </div>
        <div className="wireframe-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-32 pt-11 sm:px-8">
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
                {active && <span className="wireframe-nav-caret" aria-hidden="true" />}
              </Link>
            );
          })}
        </nav>
      </main>
    </div>
  );
}