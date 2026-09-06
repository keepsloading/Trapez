import { type ReactNode, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import {
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';
import { AppShell } from '@/components/app-shell';
import Home from '@/pages/home';
import History from '@/pages/history';
import Edit from '@/pages/edit';
import Onboarding from '@/pages/onboarding';
import CountryChange from '@/pages/country-change';
import { bridge } from '@/engine/bridge';
import { detectLocalCountry } from '@/engine/country-detector';

const queryClient = new QueryClient();

function Router() {
  const [location, setLocation] = useLocation();

  // Ensure focused input fields remain comfortably visible when virtual keyboard opens
  useEffect(() => {
    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.getAttribute('contenteditable') === 'true')
      ) {
        setTimeout(() => {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 250);
      }
    };

    window.addEventListener('focusin', handleFocusIn);
    return () => window.removeEventListener('focusin', handleFocusIn);
  }, []);

  useEffect(() => {
    bridge
      .getSettings()
      .then((settings) => {
        if (!settings.onboardingCompleted && location !== '/onboarding' && location !== '/country-change') {
          setLocation('/onboarding');
          return;
        }

        const dismissed = sessionStorage.getItem('sorts_me_dismissed_country_change');
        if (settings.onboardingCompleted && !dismissed && location === '/') {
          const detected = detectLocalCountry();
          if (settings.currency !== detected.currency) {
            setLocation('/country-change');
          }
        }
      })
      .catch((err) => {
        console.error('Failed to load settings in router:', err);
      });
  }, [location, setLocation]);

  return (
    // Keep a shared shell (sidebar, navbar) outside the boundary so it
    // survives a page crash.
    <RoutedErrorBoundary>
      <AppShell>
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/history" component={History} />
          <Route path="/edit" component={Edit} />
          <Route path="/onboarding" component={Onboarding} />
          <Route path="/country-change" component={CountryChange} />
          <Route component={NotFound} />
        </Switch>
      </AppShell>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
