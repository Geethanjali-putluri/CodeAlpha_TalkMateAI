'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  Cloud,
  HardDrive,
  History,
  Languages,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Star,
  Sun,
  X,
} from 'lucide-react';
import { TalkMateLogo } from './TalkMateLogo';
import { useTheme } from './ThemeProvider';
import { useFirebaseAuth } from './FirebaseProvider';
import { useTranslationsStore } from './TranslationsProvider';
import { useToast } from './ToastProvider';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Translator', icon: Languages },
  { href: '/history', label: 'Translation History', icon: History },
  { href: '/favourites', label: 'Favourites', icon: Star },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme, mounted } = useTheme();
  const { user, signInWithGoogle, logOut, authError } = useFirebaseAuth();
  const { storageMode, health, healthLoading, records } = useTranslationsStore();
  const { showToast } = useToast();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const favCount = records.filter((r) => r.isFavourite).length;

  const handleSignIn = async () => {
    setSigningIn(true);
    const ok = await signInWithGoogle();
    setSigningIn(false);
    if (ok) {
      showToast('Signed in — cloud sync enabled', 'success');
    } else if (authError) {
      showToast(authError, 'error');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    showToast('Signed out — using Local Storage fallback', 'info');
  };

  const connectionSummary = (() => {
    if (healthLoading || !health) {
      return {
        label: 'Checking services',
        tone: 'text-slate-500 dark:text-slate-400',
        dot: 'bg-slate-400',
      };
    }
    if (health.geminiConfigured) {
      return {
        label: 'Gemini connected',
        tone: 'text-emerald-700 dark:text-emerald-400',
        dot: 'bg-emerald-500',
      };
    }
    return {
      label: 'Setup required',
      tone: 'text-amber-700 dark:text-amber-400',
      dot: 'bg-amber-500',
    };
  })();

  const renderNavLinks = (isCollapsed: boolean, onNavigate?: () => void) => (
    <nav aria-label="Primary navigation" className="flex flex-col gap-1 px-2.5">
      {NAV_ITEMS.map((item) => {
        const isActive = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
        const Icon = item.icon;
        const count =
          item.href === '/history'
            ? records.length
            : item.href === '/favourites'
              ? favCount
              : null;

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            title={isCollapsed ? item.label : undefined}
            className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              isActive
                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
            } ${isCollapsed ? 'justify-center px-2' : ''}`}
          >
            <Icon
              className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                isActive
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
              }`}
              aria-hidden="true"
            />
            {!isCollapsed && (
              <>
                <span className="flex-1 truncate">{item.label}</span>
                {count !== null && count > 0 && (
                  <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                    {count}
                  </span>
                )}
              </>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const renderStorageFooter = (isCollapsed: boolean) => (
    <div className="mt-auto border-t border-slate-200 dark:border-slate-800 p-3">
      {!isCollapsed ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 px-1">
            {storageMode === 'firebase' ? (
              <Cloud className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            ) : (
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            )}
            <span className="truncate font-medium">
              {storageMode === 'firebase' ? 'Firebase Cloud Sync' : 'Local Storage fallback'}
            </span>
          </div>

          {user ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 px-2.5 py-2 border border-slate-200/70 dark:border-slate-800">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                  {user.displayName || user.email || 'Signed in'}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {user.emailVerified ? 'Synced to Firestore' : 'Email unverified'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors shrink-0"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              disabled={signingIn}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <LogIn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {signingIn ? 'Signing in...' : 'Sign in for cloud sync'}
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2">
          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              title={`Signed in as ${user.email ?? 'user'} — Click to sign out`}
              aria-label="Sign out"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              disabled={signingIn}
              title="Sign in with Google for Firebase cloud sync"
              aria-label="Sign in for cloud sync"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-indigo-400 transition-colors disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8F9FC] dark:bg-[#0B1020]">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden md:flex shrink-0 flex-col border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0F1629] transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[68px]' : 'w-[244px]'
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-slate-200/80 dark:border-slate-800/80 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <Link href="/" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg">
            <TalkMateLogo showText={!collapsed} compact={collapsed} />
          </Link>
        </div>

        <div className="flex-1 py-4 overflow-y-auto tm-scroll">
          {renderNavLinks(collapsed)}
        </div>

        <div className="px-2.5 pb-2">
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100 transition-colors ${
              collapsed ? 'justify-center px-2' : ''
            }`}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4 shrink-0" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4 shrink-0" />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>

        {renderStorageFooter(collapsed)}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 z-40 bg-slate-950/50 md:hidden"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col bg-white dark:bg-[#0F1629] border-r border-slate-200 dark:border-slate-800 md:hidden"
            >
              <div className="flex h-16 items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800">
                <Link href="/" onClick={() => setMobileMenuOpen(false)}>
                  <TalkMateLogo />
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 py-4 overflow-y-auto">
                {renderNavLinks(false, () => setMobileMenuOpen(false))}
              </div>
              {renderStorageFooter(false)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 md:h-16 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800/90 bg-white/90 dark:bg-[#0F1629]/90 backdrop-blur-sm px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden rounded-lg p-2 -ml-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="md:hidden">
              <Link href="/">
                <TalkMateLogo compact />
              </Link>
            </div>
            <div className="hidden md:flex items-center gap-2 min-w-0">
              <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                TalkMate AI
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                /
              </span>
              <span className="text-sm text-slate-500 dark:text-slate-400 truncate">
                {pathname === '/history'
                  ? 'Translation History'
                  : pathname === '/favourites'
                    ? 'Favourites'
                    : pathname === '/settings'
                      ? 'Settings'
                      : 'Translator'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/settings"
              title="View service connection status and setup instructions"
              className={`inline-flex items-center gap-2 text-xs font-medium transition-opacity hover:opacity-80 whitespace-nowrap shrink-0 ${connectionSummary.tone}`}
            >
              <span className={`h-2 w-2 rounded-full shrink-0 ${connectionSummary.dot}`} aria-hidden="true" />
              <span className="hidden sm:inline">{connectionSummary.label}</span>
              <span className="sm:hidden">
                {health?.geminiConfigured ? 'Connected' : 'Setup'}
              </span>
            </Link>

            <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={mounted && theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={mounted && theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              {mounted && theme === 'dark' ? (
                <Sun className="h-[18px] w-[18px]" />
              ) : (
                <Moon className="h-[18px] w-[18px]" />
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
