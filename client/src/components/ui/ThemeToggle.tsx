import { Moon, Sun } from 'lucide-react';
import type { AuthUserDto } from '@quizpulse/shared';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth.store';
import { useThemeStore } from '@/store/theme.store';

export function ThemeToggle({
  className,
  showLabel = false,
}: {
  className?: string;
  showLabel?: boolean;
}) {
  const { resolved, toggleLightDark } = useThemeStore();
  const { user, setUser } = useAuthStore();

  async function handleToggle() {
    const next = toggleLightDark();
    if (user) {
      try {
        const updated = await apiFetch<AuthUserDto>('/users/me/profile', {
          method: 'PATCH',
          body: JSON.stringify({ preferences: { theme: next } }),
        });
        setUser(updated);
      } catch {
        // Local theme already applied; ignore background persistence failure
      }
    }
  }

  const isDark = resolved === 'dark';

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={cn(
        'inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-2.5 text-xs font-semibold text-on-surface-variant shadow-sm transition-colors hover:bg-surface-container-high hover:text-on-surface',
        className,
      )}
    >
      {isDark ? <Sun className="h-4 w-4 text-tertiary" /> : <Moon className="h-4 w-4 text-primary" />}
      {showLabel && <span>{isDark ? 'Light' : 'Dark'}</span>}
    </button>
  );
}
