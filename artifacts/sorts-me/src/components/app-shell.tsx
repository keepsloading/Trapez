import { History, House, Pencil } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import type { ReactNode } from 'react';

const navItems = [
  { href: '/', label: 'Home', icon: House },
  { href: '/history', label: 'History', icon: History },
  { href: '/edit', label: 'Edit', icon: Pencil },
];

export function AppShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const isCountryChange = location === '/country-change';
  const isStandalone = location === '/onboarding' || isCountryChange;
  const pageTitle = isCountryChange
    ? 'Location'
    : location === '/onboarding'
      ? 'Setup'
      : location === '/history'
        ? 'History'
        : location === '/edit'
          ? 'Edit'
          : 'Home';

  const isHistory = location === '/history';

  return (
    <div className="min-h-[100dvh] bg-[#00011B] text-white">
      <main className="wireframe-page relative mx-auto flex h-[100dvh] max-h-[100dvh] w-full max-w-[470px] flex-col overflow-hidden border-x border-white/10 bg-[#00011B]">
        <div className="wireframe-tab trapezium-info">
          <span>{pageTitle}</span>
        </div>
        <div
          className={`min-h-0 flex-1 px-5 pt-11 sm:px-8 ${
            isStandalone
              ? 'wireframe-scroll mb-0 flex flex-col overflow-y-auto pb-6'
              : isHistory
                ? 'mb-[70px] flex flex-col overflow-hidden pb-0'
                : 'wireframe-scroll mb-[70px] overflow-y-auto pb-6'
          }`}
        >
          <div className={`reveal ${isStandalone || isHistory ? 'flex min-h-0 flex-1 flex-col' : ''}`}>
            {children}
          </div>
        </div>
        {!isStandalone && (
          <nav aria-label="Main navigation" className="wireframe-bottom-nav trapezium-action">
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
        )}
      </main>
    </div>
  );
}
