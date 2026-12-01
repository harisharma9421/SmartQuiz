import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
  {
    variants: {
      variant: {
        brand: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
        live: 'bg-cyan-50 text-cyan-700 border border-cyan-200',
        xp: 'bg-amber-50 text-amber-700 border border-amber-200',
        success: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        danger: 'bg-red-50 text-red-700 border border-red-200',
        muted: 'bg-slate-100 text-slate-700 border border-slate-200',
      },
    },
    defaultVariants: {
      variant: 'brand',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, className }))} {...props} />;
}
