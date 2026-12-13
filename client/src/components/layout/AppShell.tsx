
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Compass,
  Database,
  Flame,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Pin,
  Search,
  ShieldCheck,
  Trophy,
  UserCircle,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { getLevelProgress, type NotificationDto, type Role } from '@quizpulse/shared';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth.store';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  STUDENT: [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    { label: 'Explore Quizzes', to: '/explore', icon: Compass },
    { label: 'My Attempts', to: '/attempts', icon: History },
    { label: 'Achievements', to: '/achievements', icon: Award },
    { label: 'Leaderboards', to: '/leaderboards', icon: Trophy },
    { label: 'Analytics', to: '/analytics', icon: BarChart3 },
    { label: 'Profile', to: '/profile', icon: UserCircle },
  ],
  INSTRUCTOR: [
    { label: 'Instructor Studio', to: '/instructor', icon: LayoutDashboard },
    { label: 'My Quizzes', to: '/instructor/quizzes', icon: BookOpen },
    { label: 'Question Bank', to: '/instructor/question-bank', icon: Database },
    { label: 'Explore Quizzes', to: '/explore', icon: Compass },
    { label: 'Leaderboards', to: '/leaderboards', icon: Trophy },
    { label: 'Profile', to: '/profile', icon: UserCircle },
  ],
  ADMIN: [
    { label: 'Moderation & Ops', to: '/admin', icon: ShieldCheck },
    { label: 'Users & Roles', to: '/admin/users', icon: Users },
    { label: 'Explore Quizzes', to: '/explore', icon: Compass },
    { label: 'Instructor Studio', to: '/instructor/quizzes', icon: BookOpen },
    { label: 'Leaderboards', to: '/leaderboards', icon: Trophy },
    { label: 'Profile', to: '/profile', icon: UserCircle },
  ],
  SUPER_ADMIN: [
    { label: 'Super Admin Console', to: '/super-admin', icon: ShieldCheck },
    { label: 'Moderation & Ops', to: '/admin', icon: Users },
    { label: 'Explore Quizzes', to: '/explore', icon: Compass },
    { label: 'Leaderboards', to: '/leaderboards', icon: Trophy },
    { label: 'Profile', to: '/profile', icon: UserCircle },
  ],
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, clearSession } = useAuthStore();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const notifQuery = useQuery({
    queryKey: ['notifications', 'header'],
    queryFn: () =>
      apiFetch<{ items: NotificationDto[]; unreadCount: number }>(
        '/notifications?unreadOnly=true',
      ),
    enabled: Boolean(user),
    retry: false,
  });

  useEffect(() => {
    if (!mobileMenuOpen) return;

    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) {
      document.body.style.overflow = '';
      return;
    }

    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  if (!user) return <>{children}</>;

  const navItems = NAV_BY_ROLE[user.role];
  const levelInfo = getLevelProgress(user.totalXp);
  const unreadCount = notifQuery.data?.unreadCount ?? 0;

  function closeMobileMenu() {
    setMobileMenuOpen(false);
    menuButtonRef.current?.focus();
  }

  async function handleLogout() {
    try {
      await apiFetch('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({}),
      });
    } catch {
      // Clear local state regardless
    }

    clearSession();
    navigate('/login');
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();

    navigate(
      searchTerm.trim()
        ? `/explore?q=${encodeURIComponent(searchTerm.trim())}`
        : '/explore',
    );
  }

  return (
    <div className="min-h-screen bg-surface font-body text-on-surface">
      <a
        href="#main-content"
        className="sr-only z-[100] rounded-lg bg-primary px-4 py-2 text-on-primary focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={closeMobileMenu}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] md:hidden"
        />
      )}

      {/* Responsive Sidebar */}
      <aside
        id="mobile-navigation"
        aria-label="Main navigation"
        className={cn(
          'fixed left-0 top-0 z-50 flex h-dvh w-60 flex-col justify-between overflow-y-auto bg-surface-container-lowest py-5 shadow-[0_1px_8px_rgba(0,0,0,0.04)] transition-transform duration-300 ease-in-out motion-reduce:transition-none md:translate-x-0',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        )}
      >
        <div className="flex flex-col">
          <div className="flex items-center justify-between px-6 pb-6">
            <Link to="/" className="flex items-center gap-3" onClick={closeMobileMenu}>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-container text-on-primary-container shadow-sm">
                <Zap className="h-5 w-5" aria-hidden="true" />
              </div>

              <div className="flex flex-col">
                <span className="font-headline text-lg font-extrabold leading-none tracking-tight text-on-surface">
                  QuizPulse
                </span>

                <span className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-secondary">
                  {user.role === 'ADMIN'
                    ? 'Admin Console'
                    : user.role === 'INSTRUCTOR'
                      ? 'Scholar Studio'
                      : 'Electric Scholar'}
                </span>
              </div>
            </Link>

            <button
              ref={closeButtonRef}
              type="button"
              aria-label="Close navigation menu"
              onClick={closeMobileMenu}
              className="rounded-lg p-2 text-on-surface-variant transition-colors hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <nav className="space-y-1 px-4" aria-label="Workspace navigation">
            {navItems.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={
                    item.to === '/dashboard' ||
                    item.to === '/instructor' ||
                    item.to === '/admin'
                  }
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      isActive
                        ? 'bg-primary-container font-semibold text-on-primary-container shadow-sm'
                        : 'font-medium text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface',
                    )
                  }
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-3 px-4">
          <div className="rounded-xl bg-surface-container-low p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={`${user.displayName}'s profile`}
                    className="h-8 w-8 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold text-on-primary"
                  >
                    {user.displayName.slice(0, 2).toUpperCase()}
                  </div>
                )}

                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-on-surface">
                    {user.displayName}
                  </p>

                  <p className="truncate text-[11px] text-on-surface-variant">
                    @{user.username} · Lv.{levelInfo.level}
                  </p>
                </div>
              </div>

              <span className="shrink-0 rounded-full bg-tertiary-fixed px-2 py-0.5 font-mono text-[10px] font-bold text-on-tertiary-fixed">
                {user.totalXp} XP
              </span>
            </div>

            <div
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high"
              role="progressbar"
              aria-label="Level progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(levelInfo.progressPct)}
            >
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${levelInfo.progressPct}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:bg-error-container hover:text-on-error-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="md:pl-60">
        <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 bg-surface/85 px-4 py-2 shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl sm:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              ref={menuButtonRef}
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl p-2 text-on-surface-variant transition-colors hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <form
              onSubmit={handleSearchSubmit}
              role="search"
              className="hidden max-w-md flex-1 sm:block"
            >
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3.5 h-4 w-4 text-on-surface-variant"
                  aria-hidden="true"
                />

                <label htmlFor="quiz-search" className="sr-only">
                  Search quizzes, decks and topics
                </label>

                <input
                  id="quiz-search"
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search quizzes, decks, topics..."
                  className="h-10 w-full rounded-xl bg-surface-container-low pl-10 pr-4 text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
            </form>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link
              to="/join"
              className="flex h-10 items-center gap-2 rounded-xl bg-primary px-3.5 font-headline text-xs font-semibold uppercase tracking-wide text-on-primary shadow-sm transition-all hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Pin className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Join with PIN</span>
              <span className="sm:hidden">Join</span>
            </Link>

            <Link
              to="/achievements"
              className="hidden items-center gap-1.5 rounded-xl bg-tertiary-fixed px-3 py-1.5 font-headline text-xs font-bold text-on-tertiary-fixed shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:flex"
            >
              <Flame className="h-4 w-4 text-tertiary" aria-hidden="true" />
              <span>
                Level {levelInfo.level} · {user.totalXp} XP
              </span>
            </Link>

            <Link
              to="/notifications"
              aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
              className="relative rounded-xl p-2 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Bell className="h-5 w-5" aria-hidden="true" />

              {unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-error"
                />
              )}
            </Link>

            <ThemeToggle />
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="min-w-0 px-4 py-6 pb-16 sm:px-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
