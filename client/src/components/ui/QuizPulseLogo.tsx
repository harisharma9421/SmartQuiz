import { cn } from '@/lib/utils';

interface QuizPulseLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
}

const sizeMap = {
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
  lg: 'h-11 w-11',
};

export function QuizPulseLogo({ className, size = 'md', showText = true }: QuizPulseLogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 40 40"
        fill="none"
        className={cn('shrink-0', sizeMap[size])}
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="10" className="fill-primary" />
        <circle cx="19" cy="19" r="9.5" stroke="#ffffff" strokeWidth="3.2" />
        <path
          d="M23.5 23.5L27 27L29.5 23.5L32.5 28"
          stroke="#ffffff"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showText && (
        <span className="font-headline text-lg font-bold tracking-tight text-on-surface">
          Quiz<span className="text-primary">Pulse</span>
        </span>
      )}
    </span>
  );
}
