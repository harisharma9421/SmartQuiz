import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

interface TypewriterTextProps {
  phrases: readonly string[];
  typingSpeedMs?: number;
  deletingSpeedMs?: number;
  pauseMs?: number;
  className?: string;
  caretClassName?: string;
}

export function TypewriterText({
  phrases,
  typingSpeedMs = 48,
  deletingSpeedMs = 26,
  pauseMs = 1900,
  className,
  caretClassName,
}: TypewriterTextProps) {
  const firstPhrase = phrases[0] ?? '';
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [charCount, setCharCount] = useState(firstPhrase.length);
  const [deleting, setDeleting] = useState(false);

  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (reducedMotion || phrases.length <= 1) return;

    const current = phrases[phraseIdx % phrases.length] ?? '';

    if (!deleting && charCount === current.length) {
      const holdTimer = window.setTimeout(() => setDeleting(true), pauseMs);
      return () => window.clearTimeout(holdTimer);
    }

    if (deleting && charCount === 0) {
      const nextTimer = window.setTimeout(() => {
        setDeleting(false);
        setPhraseIdx((prev) => (prev + 1) % phrases.length);
      }, 220);
      return () => window.clearTimeout(nextTimer);
    }

    const stepTimer = window.setTimeout(
      () => {
        setCharCount((prev) => prev + (deleting ? -1 : 1));
      },
      deleting ? deletingSpeedMs : typingSpeedMs,
    );

    return () => window.clearTimeout(stepTimer);
  }, [charCount, deleting, deletingSpeedMs, pauseMs, phraseIdx, phrases, reducedMotion, typingSpeedMs]);

  const activePhrase = reducedMotion ? firstPhrase : (phrases[phraseIdx % phrases.length] ?? '');
  const visibleText = reducedMotion ? firstPhrase : activePhrase.slice(0, charCount);

  return (
    <span className={cn('inline-flex items-center', className)}>
      <span aria-hidden="true">{visibleText}</span>
      <span className="sr-only">{firstPhrase}</span>
      {!reducedMotion && (
        <span
          aria-hidden="true"
          className={cn('qp-caret ml-1 inline-block h-[1.05em] w-[2.5px] rounded-full bg-secondary', caretClassName)}
        />
      )}
    </span>
  );
}
