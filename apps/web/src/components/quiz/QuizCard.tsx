import { Link } from 'react-router-dom';
import { Play, Radio, Users } from 'lucide-react';
import type { QuizSummaryDto } from '@quizpulse/shared';

interface QuizCardProps {
  quiz: QuizSummaryDto;
  onStartSolo?: (quizId: string) => void;
  onHostLive?: (quizId: string) => void;
  canHost?: boolean;
  busy?: boolean;
}

const DIFFICULTY_STYLES: Record<string, string> = {
  EASY: 'bg-surface-container text-primary',
  MEDIUM: 'bg-secondary-fixed text-on-secondary-fixed',
  HARD: 'bg-tertiary-fixed text-on-tertiary-fixed',
};

export function QuizCard({ quiz, onStartSolo, onHostLive, canHost, busy }: QuizCardProps) {
  const initials = quiz.creator.displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const estimatedXp = 25 + quiz.questionCount * 15 + 30;

  return (
    <div className="group flex flex-col justify-between rounded-2xl bg-surface-container-lowest p-6 shadow-sm transition-all duration-300 hover:shadow-xl">
      <div>
        <div className="mb-4 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-md bg-primary-fixed px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-on-primary-fixed">
            {quiz.category.name}
          </span>
          <span
            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
              DIFFICULTY_STYLES[quiz.difficulty] ?? 'bg-surface-container text-on-surface'
            }`}
          >
            {quiz.difficulty}
          </span>
        </div>

        <Link to={`/quizzes/${quiz.id}`}>
          <h3 className="font-headline text-lg font-bold leading-snug text-on-surface transition-colors group-hover:text-primary">
            {quiz.title}
          </h3>
        </Link>

        <p className="mt-2 line-clamp-2 text-xs text-on-surface-variant">
          {quiz.description || 'Interactive assessment with server-authoritative timing and instant review.'}
        </p>

        {/* Metrics Strip matching PUB-01 & STU-01 Stitch cards */}
        <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-surface-container-low px-3.5 py-3 text-center">
          <div>
            <span className="block text-[11px] text-on-surface-variant">Questions</span>
            <span className="font-mono text-xs font-bold text-on-surface">{quiz.questionCount} Qs</span>
          </div>
          <div>
            <span className="block text-[11px] text-on-surface-variant">Timer</span>
            <span className="font-mono text-xs font-bold text-on-surface">
              {quiz.timeLimitSec
                ? `${Math.ceil(quiz.timeLimitSec / 60)}m`
                : `${quiz.defaultQuestionTimeSec}s / Q`}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-on-surface-variant">Reward</span>
            <span className="font-mono text-xs font-bold text-tertiary">+{estimatedXp} XP</span>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-4 pt-2">
        <div className="flex items-center justify-between text-xs text-on-surface-variant">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-fixed text-[10px] font-bold text-on-primary-fixed">
              {initials}
            </div>
            <span className="font-medium text-on-surface">{quiz.creator.displayName}</span>
          </div>
          <span className="flex items-center gap-1 text-[11px] text-outline">
            <Users className="h-3.5 w-3.5" />
            {quiz.attemptCount} plays
          </span>
        </div>

        <div className={canHost && onHostLive ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-1'}>
          {onStartSolo ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onStartSolo(quiz.id)}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-surface-container px-3 py-2.5 text-xs font-bold text-on-surface transition-colors hover:bg-primary hover:text-on-primary disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              Solo Drill
            </button>
          ) : (
            <Link
              to={`/quizzes/${quiz.id}`}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-surface-container px-3 py-2.5 text-xs font-bold text-on-surface transition-colors hover:bg-primary hover:text-on-primary"
            >
              <Play className="h-3.5 w-3.5" />
              View Quiz
            </Link>
          )}

          {canHost && onHostLive && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onHostLive(quiz.id)}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-secondary px-3 py-2.5 text-xs font-bold text-on-secondary shadow-sm transition-colors hover:bg-on-secondary-container disabled:opacity-50"
            >
              <Radio className="h-3.5 w-3.5" />
              Host Live
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
