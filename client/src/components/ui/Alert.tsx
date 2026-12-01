import * as React from 'react';
import { cn } from '@/lib/utils';

export function Alert({
  className,
  variant = 'error',
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { variant?: 'error' | 'info' | 'success' }) {
  const styles =
    variant === 'error'
      ? 'border-red-200 bg-red-50 text-red-800'
      : variant === 'success'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
        : 'border-indigo-200 bg-indigo-50 text-indigo-800';

  return (
    <div
      role="alert"
      className={cn('rounded-lg border px-4 py-3 text-sm font-medium', styles, className)}
      {...props}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-slate-200', className)} />;
}
