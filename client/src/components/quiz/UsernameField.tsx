import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Sparkles, XCircle } from 'lucide-react';
import { usernameSchema, type UsernameAvailabilityDto } from '@quizpulse/shared';
import { Input } from '@/components/ui/Input';
import { apiFetch } from '@/lib/api';

interface UsernameFieldProps {
  id?: string;
  label?: string;
  value: string;
  onChange: (nextUsername: string) => void;
  currentUsername?: string;
  fullName?: string;
  country?: string;
  placeholder?: string;
  externalError?: string | null;
  externalSuggestions?: string[];
  onAvailabilityChange?: (isAvailable: boolean) => void;
}

export function UsernameField({
  id = 'username',
  label = 'Unique Username',
  value,
  onChange,
  currentUsername,
  fullName,
  country,
  placeholder = 'alex_scholar',
  externalError,
  externalSuggestions = [],
  onAvailabilityChange,
}: UsernameFieldProps) {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UsernameAvailabilityDto | null>(null);

  const normalized = value.trim().toLowerCase();
  const isSameAsCurrent = Boolean(currentUsername && normalized === currentUsername.trim().toLowerCase());
  const localCheck = usernameSchema.safeParse(normalized);

  useEffect(() => {
    if (!normalized) {
      setResult(null);
      setChecking(false);
      onAvailabilityChange?.(false);
      return;
    }

    if (isSameAsCurrent) {
      setResult({
        requested: value,
        normalized,
        valid: true,
        available: true,
        isCurrent: true,
        suggestions: [],
        algorithm: 'PrefixTrie+HashSet+BatchBTreeLookup',
      });
      setChecking(false);
      onAvailabilityChange?.(true);
      return;
    }

    let cancelled = false;
    setChecking(true);

    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ username: normalized });
        if (fullName?.trim()) params.set('fullName', fullName.trim());
        if (country?.trim()) params.set('country', country.trim());

        const data = await apiFetch<UsernameAvailabilityDto>(
          `/users/username-availability?${params.toString()}`,
        );
        if (cancelled) return;
        if (data && typeof data.available === 'boolean') {
          setResult(data);
          onAvailabilityChange?.(data.available);
        } else {
          setResult(null);
          onAvailabilityChange?.(localCheck.success);
        }
      } catch {
        if (!cancelled) {
          setResult(null);
          onAvailabilityChange?.(localCheck.success);
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [normalized, isSameAsCurrent, fullName, country, localCheck.success, onAvailabilityChange, value]);

  const activeSuggestions =
    (result?.suggestions && result.suggestions.length > 0
      ? result.suggestions
      : externalSuggestions) ?? [];

  const isTakenOrInvalid =
    Boolean(normalized) &&
    !isSameAsCurrent &&
    !checking &&
    (result ? !result.available : !localCheck.success);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant">
          {label}
        </label>

        {normalized && (
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            {checking ? (
              <span className="inline-flex items-center gap-1 text-on-surface-variant">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Checking availability...
              </span>
            ) : isSameAsCurrent ? (
              <span className="inline-flex items-center gap-1 text-secondary">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Current username
              </span>
            ) : result?.available ? (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                @{normalized} is available
              </span>
            ) : isTakenOrInvalid ? (
              <span className="inline-flex items-center gap-1 text-error">
                <XCircle className="h-3.5 w-3.5" />
                {result?.reason ?? localCheck.error?.issues[0]?.message ?? 'Unavailable'}
              </span>
            ) : null}
          </div>
        )}
      </div>

      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-on-surface-variant">
          @
        </span>
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value.toLowerCase().replace(/\s+/g, '_'))}
          placeholder={placeholder}
          className={`pl-7 font-mono ${
            isTakenOrInvalid ? 'border-error focus-visible:ring-error/40' : ''
          }`}
          autoComplete="username"
        />
      </div>

      {externalError && <p className="text-xs font-medium text-error">{externalError}</p>}

      {activeSuggestions.length > 0 && (
        <div className="rounded-xl border border-amber-300/70 bg-amber-50/80 p-3 dark:border-amber-700/60 dark:bg-amber-950/30">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-tertiary" />
            <span>Username suggestions available right now (click to use):</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {activeSuggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => onChange(suggestion)}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1 font-mono text-xs font-semibold text-primary shadow-sm transition hover:border-primary hover:bg-primary hover:text-on-primary"
              >
                @{suggestion}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
