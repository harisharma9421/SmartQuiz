import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  BookOpen,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { getLevelProgress, type Role } from '@quizpulse/shared';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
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
    { label: 'Achievements', to: '/achievements', icon: Award },
    { label: 'Leaderboards', to: '/leaderboards', icon: Trophy },
  ],
  INSTRUCTOR: [
    { label: 'Instructor Studio', to: '/instructor', icon: LayoutDashboard },
    { label: 'My Quizzes', to: '/instructor/quizzes', icon: BookOpen },
    { label: 'Question Bank', to: '/instructor/question-bank', icon: Sparkles },
    { label: 'Explore', to: '/explore', icon: Compass },
  ],
  ADMIN: [
    { label: 'Platform Overview', to: '/admin', icon: ShieldCheck },
    { label: 'Users & Roles', to: '/admin/users', icon: Users },
    { label: 'Analytics', to: '/admin/analytics', icon: BarChart3 },
    { label: 'Explore', to: '/explore', icon: Compass },
  ],
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, clearSession } = useAuthStore();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!user) return <>{children}</>;

  const navItems = NAV_BY_ROLE[user.role];
  const levelInfo = getLevelProgress(user.totalXp);

  async function handleLogout() {
    try {
      await apiFetch('/auth/logout', { method: 'POST', body: JSON.stringify({}) });
    } catch {
      // Clear client session even if token already expired
    }
    clearSession();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 md:hidden">
        <Link to="/" className="flex items-center gap-2 font-display text-lg font-extrabold text-slate-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
            <Zap className="h-4 w-4" />
          </span>
          QuizPulse
        </Link>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Toggle navigation menu"
          onClick={() => setMobileMenuOpen((o) => !o)}
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </header>

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-64 flex-col border-r border-slate-200 bg-white p-4 transition-transform md:static md:flex md:translate-x-0',
          mobileMenuOpen ? 'flex translate-x-0' : 'hidden md:flex',
        )}
      >
        <Link to="/" className="mb-6 hidden items-center gap-2.5 px-2 font-display text-xl font-extrabold text-slate-900 md:flex">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
            <Zap className="h-5 w-5" />
          </span>
          QuizPulse
        </Link>

        <nav className="flex-1 space-y-1" aria-label="Primary sidebar">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-indigo-50 text-brand font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )
                }
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-auto space-y-3 border-t border-slate-200 pt-4">
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 truncate">{user.displayName}</span>
              <Badge variant="xp" className="font-mono">
                Lv.{levelInfo.level}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              @{user.username} · {user.role}
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-brand transition-all"
                style={{ width: `${levelInfo.progressPct}%` }}
              />
            </div>
          </div>

          <Button variant="outline" className="w-full justify-start" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
