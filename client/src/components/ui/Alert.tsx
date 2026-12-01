import * as React from 'react';
import { cn } from '@/lib/utils';

export function Alert({
  className,
  variant = 'error',
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { variant?: 'error' | 'info' | 'success' }) {
  const styles =
    variant === 'error'
      ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200'
      : variant === 'success'
        ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200'
        : 'border-indigo-300 bg-indigo-50 text-indigo-900 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-200';

  return (
    <div
      role="alert"
      className={cn('rounded-lg border px-4 py-3 text-sm font-medium', styles, className)}
      {...props}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-surface-container-high', className)} />;
}
