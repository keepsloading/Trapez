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
    <div className="h-[100dvh] h-screen w-full overflow-hidden bg-[#00011B] text-white flex flex-col box-border pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      <main className="wireframe-page relative mx-auto flex h-full max-h-full w-full max-w-[470px] flex-col overflow-hidden border-x border-white/10 bg-[#00011B] pt-1.5">
        <div className="wireframe-tab trapezium-info">
          <span>{pageTitle}</span>
        </div>
        <div
          className={`min-h-0 flex-1 pl-5 pr-4 pt-11 sm:pl-8 sm:pr-7 mr-1 ${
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
          <div className="relative">
            <div
              className="pointer-events-none absolute -top-3.5 left-[14px] right-[14px] z-30 grid grid-cols-3"
              aria-hidden="true"
            >
              {navItems.map(({ href }) => {
                const active = location === href;
                return (
                  <div key={href} className="flex items-center justify-center">
                    {active && (
                      <svg
                        width="16"
                        height="5"
                        viewBox="0 0 16 5"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        className="stroke-white"
                      >
                        <path
                          d="M1.5 4L8 1.5L14.5 4"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </div>
                );
              })}
            </div>
            <nav aria-label="Main navigation" className="wireframe-bottom-nav trapezium-action">
              {navItems.map(({ href, label, icon: Icon }) => {
                const active = location === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    className="pressable relative z-10 flex flex-col items-center gap-0.5 py-1 text-[9px] tracking-tight font-semibold no-underline"
                    data-testid={`link-${label.toLowerCase()}`}
                    aria-current={active ? 'page' : undefined}
                  >
                    <Icon
                      size={19}
                      strokeWidth={1.8}
                      stroke="white"
                      fill="none"
                      className="text-white stroke-white"
                    />
                    <span className={active ? 'text-white font-bold' : 'text-white/70'}>{label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        )}
      </main>
    </div>
  );
}
