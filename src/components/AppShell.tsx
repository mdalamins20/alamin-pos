'use client';

import { useState, useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { Menu, WifiOff } from 'lucide-react';
import toast from 'react-hot-toast';
import Sidebar from './Sidebar';
import WhatsNewModal from './WhatsNewModal';
import { auth } from '../lib/firebase/config';
import {
  resolveActiveCompanyId,
  clearTenantMemoryCache,
  getCachedCompanyIdSync,
} from '../lib/firebase/tenantAuth';

const PUBLIC_PATHS = new Set(['/', '/login', '/onboarding']);

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const mainRef = useRef<HTMLElement>(null);

  const normalizedPath = (pathname || '/').replace(/\/+$/, '') || '/';
  const isPublicRoute = PUBLIC_PATHS.has(normalizedPath);

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [authState, setAuthState] = useState<'checking' | 'ready'>(() =>
    auth.currentUser && getCachedCompanyIdSync(auth.currentUser.uid) ? 'ready' : 'checking'
  );
  const [companyTitle, setCompanyTitle] = useState('Al-amin POS');
  const [isOffline, setIsOffline] = useState(false);

  // Sync company title on client hydration
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('company_name');
      if (saved) setCompanyTitle(saved);
    }
  }, [authState]);

  // Network status listener (mounted ONCE for entire app session)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOffline(!navigator.onLine);
    const handleOffline = () => {
      setIsOffline(true);
      toast.error('Internet disconnected. Offline cache mode active.');
    };
    const handleOnline = () => {
      setIsOffline(false);
      toast.success('Back online! Syncing data with Firebase...');
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Scroll only main content area to top on route change (NEVER touch Sidebar scroll!)
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    setIsSidebarOpen(false);
  }, [normalizedPath]);

  // Persistent Auth Guard — runs only once per auth state change, never on page switch!
  useEffect(() => {
    if (isPublicRoute) {
      setAuthState('checking');
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        clearTenantMemoryCache();
        setAuthState('checking');
        router.replace('/login');
        return;
      }

      const companyId = await resolveActiveCompanyId();
      if (!companyId) {
        setAuthState('checking');
        router.replace('/onboarding');
        return;
      }

      if (typeof window !== 'undefined') {
        const cachedName = localStorage.getItem('company_name');
        if (cachedName) setCompanyTitle(cachedName);
      }

      setAuthState('ready');
    });

    return () => unsubscribe();
  }, [isPublicRoute, router]);

  if (isPublicRoute) {
    return <>{children}</>;
  }

  if (authState !== 'ready') {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
          <p className="text-sm font-medium">Loading your private showroom...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
      <WhatsNewModal />

      <div className="flex-1 flex flex-col min-w-0">
        {isOffline && (
          <div className="no-print flex items-center justify-center gap-2 bg-amber-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              Offline Mode: Internet disconnected. Local cache is active and changes will auto-sync once reconnected.
            </span>
          </div>
        )}

        {/* Mobile Header */}
        <header className="no-print lg:hidden flex items-center justify-between p-4 border-b border-border bg-card shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="p-2 -ml-2 hover:bg-muted rounded-md text-foreground shrink-0 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu size={24} />
            </button>
            <img src="/images/logo.png" alt={companyTitle} className="h-8 object-contain shrink-0" />
            <span className="font-bold text-lg text-primary tracking-tight truncate">{companyTitle}</span>
          </div>
        </header>

        {/* Main Content Area */}
        <main ref={mainRef} className="flex-1 overflow-auto bg-slate-50/50 relative flex flex-col">
          {children}
        </main>
      </div>
    </div>
  );
}
