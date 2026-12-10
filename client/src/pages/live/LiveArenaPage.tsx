import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import {
  ArrowLeft,
  Check,
  Crown,
  Flame,
  Hourglass,
  Play,
  SkipForward,
  Square,
  Timer,
  Trophy,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import type {
  ClientToServerEvents,
  LeaderboardEntryDto,
  LiveQuestionBroadcastDto,
  RoomStatePayload,
  ServerToClientEvents,
} from '@quizpulse/shared';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

interface PinRoomMeta {
  sessionId: string;
  pinCode: string;
  quizTitle: string;
  hostId: string;
  status: string;
}

const TILE_STYLES = [
  { shape: '▲', card: 'bg-primary-fixed text-on-primary-fixed', badge: 'bg-primary text-on-primary' },
  { shape: '◆', card: 'bg-secondary-fixed text-on-secondary-fixed', badge: 'bg-secondary text-on-secondary' },
  { shape: '●', card: 'bg-tertiary-fixed text-on-tertiary-fixed', badge: 'bg-tertiary text-on-tertiary' },
  { shape: '■', card: 'bg-surface-container-high text-on-surface', badge: 'bg-inverse-surface text-inverse-on-surface' },
];

export function LiveArenaPage() {
  const { pin = '' } = useParams<{ pin: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, accessToken } = useAuthStore();

  const nicknameParam = searchParams.get('nickname') || user?.displayName || 'Player';
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);

  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [question, setQuestion] = useState<LiveQuestionBroadcastDto | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [totalDurationMs, setTotalDurationMs] = useState<number>(30000);
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [answerLocked, setAnswerLocked] = useState(false);
  const [reveal, setReveal] = useState<{
    correctOptionIds: string[];
    explanation: string | null;
    optionCounts: Record<string, number>;
  } | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntryDto[]>([]);
  const [podium, setPodium] = useState<LeaderboardEntryDto[] | null>(null);
  const [socketError, setSocketError] = useState<string | null>(null);

  const metaQuery = useQuery({
    queryKey: ['session', 'pin', pin],
    queryFn: () => apiFetch<PinRoomMeta>(`/sessions/pin/${pin}`),
    enabled: Boolean(pin),
    retry: false,
  });

  const isHost = Boolean(user && metaQuery.data && user.id === metaQuery.data.hostId);

  useEffect(() => {
    if (!pin) return;
    const wsBase = import.meta.env.VITE_WS_URL ?? window.location.origin;
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(`${wsBase}/live`, {
      auth: { token: accessToken ?? undefined, pin },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketError(null);
      socket.emit('room:join', { pin, nickname: nicknameParam });
    });

    socket.on('room:state', (state) => {
      setRoomState(state);
      if (state.currentQuestion) {
        setQuestion(state.currentQuestion);
        setRemainingMs(state.remainingMs);
        setAnswerLocked(state.hasAnsweredCurrent);
      }
    });

    socket.on('room:player_joined', ({ participant }) => {
      setRoomState((prev) => {
        if (!prev) return prev;
        const exists = prev.participants.some((p) => p.id === participant.id);
        return {
          ...prev,
          participants: exists
            ? prev.participants.map((p) => (p.id === participant.id ? participant : p))
            : [...prev.participants, participant],
        };
      });
    });

    socket.on('room:player_left', ({ participantId }) => {
      setRoomState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          participants: prev.participants.map((p) =>
            p.id === participantId ? { ...p, isConnected: false } : p,
          ),
        };
      });
    });

    socket.on('question:start', (q) => {
      const start = new Date(q.startedAt).getTime();
      const end = new Date(q.endsAt).getTime();
      setQuestion(q);
      setReveal(null);
      setSelectedOptions([]);
      setAnswerLocked(false);
      setTotalDurationMs(Math.max(1000, end - start));
      setRemainingMs(Math.max(0, end - Date.now()));
      setRoomState((prev) => (prev ? { ...prev, status: 'IN_PROGRESS', currentQuestion: q } : prev));
    });

    socket.on('answer:ack', () => {
      setAnswerLocked(true);
    });

    socket.on('question:reveal', (data) => {
      setReveal(data);
      setRemainingMs(0);
    });

    socket.on('leaderboard:update', ({ topPlayers }) => {
      setLeaderboard(topPlayers);
    });

    socket.on('session:ended', ({ podium: finalPodium }) => {
      setPodium(finalPodium);
      setRoomState((prev) => (prev ? { ...prev, status: 'COMPLETED' } : prev));
    });

    socket.on('room:error', (err) => {
      setSocketError(err.message);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [pin, accessToken, nicknameParam]);

  // Smooth local countdown synced from server timestamps
  useEffect(() => {
    if (!question || reveal || remainingMs <= 0) return;
    const id = window.setInterval(() => {
      const end = new Date(question.endsAt).getTime();
      setRemainingMs(Math.max(0, end - Date.now()));
    }, 200);
    return () => window.clearInterval(id);
  }, [question, reveal, remainingMs]);

  const meEntry = useMemo(
    () => leaderboard.find((p) => p.nickname.toLowerCase() === nicknameParam.toLowerCase()),
    [leaderboard, nicknameParam],
  );

  function submitPlayerChoice(optionId: string) {
    if (!question || answerLocked || reveal || isHost) return;
    const isMulti = question.question.type === 'MULTI_SELECT';
    if (!isMulti) {
      setSelectedOptions([optionId]);
      socketRef.current?.emit('player:answer', {
        pin,
        questionId: question.question.id,
        selectedOptionIds: [optionId],
      });
      return;
    }
    setSelectedOptions((prev) =>
      prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId],
    );
  }

  function submitMultiChoice() {
    if (!question || answerLocked || selectedOptions.length === 0) return;
    socketRef.current?.emit('player:answer', {
      pin,
      questionId: question.question.id,
      selectedOptionIds: selectedOptions,
    });
  }

  const remainingSec = Math.ceil(remainingMs / 1000);
  const timerPct = Math.max(0, Math.min(100, Math.round((remainingMs / totalDurationMs) * 100)));

  return (
    <div className="flex min-h-screen flex-col bg-surface font-body text-on-surface">
      {/* Compact Arena Top Bar matching LIVE-02 */}
      <header className="sticky top-0 z-50 bg-surface/85 shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <button
            type="button"
            onClick={() => navigate(isHost ? '/instructor' : '/dashboard')}
            className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container-high"
          >
            <ArrowLeft className="h-4 w-4" /> Leave
          </button>
          <span className="font-headline text-sm font-bold uppercase tracking-tight">
            {isHost ? 'Host Live Control' : 'Live Arena Round'}
          </span>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-surface-container px-2.5 py-1 font-mono text-xs font-bold text-primary">
              PIN {pin.slice(0, 3)}-{pin.slice(3)}
            </span>
            <ThemeToggle className="h-8 w-8 px-0" />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col space-y-4 px-4 py-6">
        {socketError && <Alert variant="error">{socketError}</Alert>}

        {/* PODIUM SCREEN */}
        {podium ? (
          <Card className="rounded-2xl border-0 bg-surface-container-lowest p-6 text-center shadow-xl sm:p-8">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-tertiary-fixed text-tertiary">
              <Trophy className="h-7 w-7" />
            </div>
            <h1 className="font-headline text-2xl font-extrabold text-on-surface">
              Arena Complete — Final Podium
            </h1>
            <p className="mt-1 text-sm text-on-surface-variant">{metaQuery.data?.quizTitle}</p>

            <div className="mt-6 space-y-2.5 text-left">
              {podium.map((entry) => (
                <div
                  key={entry.participantId}
                  className={`flex items-center justify-between rounded-xl px-4 py-3 ${
                    entry.rank === 1
                      ? 'bg-tertiary-fixed text-on-tertiary-fixed font-bold'
                      : 'bg-surface-container-low'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-extrabold">
                      {entry.rank === 1 ? <Crown className="inline h-4 w-4" /> : `#${entry.rank}`}
                    </span>
                    <span className="font-headline">{entry.nickname}</span>
                  </div>
                  <span className="font-mono font-bold">{entry.score.toLocaleString()} pts</span>
                </div>
              ))}
            </div>

            <div className="mt-6 flex justify-center gap-3">
              <Link to={isHost ? '/instructor' : '/dashboard'}>
                <Button>Return to Dashboard</Button>
              </Link>
              <Link to="/leaderboards">
                <Button variant="outline">Global Leaderboards</Button>
              </Link>
            </div>
          </Card>
        ) : !question ? (
          /* LOBBY WAITING SCREEN */
          <Card className="rounded-2xl border-0 bg-surface-container-lowest p-6 text-center shadow-lg sm:p-8">
            <div className="inline-flex items-center gap-2 rounded-full bg-secondary-fixed px-3 py-1 text-xs font-bold text-on-secondary-fixed">
              <span className="h-2 w-2 animate-ping rounded-full bg-secondary" />
              LOBBY OPEN
            </div>
            <h1 className="mt-4 font-headline text-2xl font-extrabold text-on-surface">
              {metaQuery.data?.quizTitle ?? roomState?.quizTitle ?? 'Live Multiplayer Room'}
            </h1>
            <div className="mx-auto mt-4 w-fit rounded-2xl bg-surface-container-low px-8 py-4">
              <div className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
                Share Game PIN
              </div>
              <div className="mt-1 font-mono text-4xl font-extrabold tracking-widest text-primary">
                {pin.slice(0, 3)}-{pin.slice(3)}
              </div>
            </div>

            <div className="mt-6">
              <div className="mb-3 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                <Users className="h-4 w-4 text-secondary" />
                {roomState?.participants.length ?? 0} Players Joined
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {roomState?.participants.map((p) => (
                  <span
                    key={p.id}
                    className="rounded-full bg-primary-fixed px-3 py-1 font-headline text-xs font-bold text-on-primary-fixed"
                  >
                    {p.nickname}
                  </span>
                ))}
              </div>
            </div>

            {isHost ? (
              <div className="mt-8 flex justify-center gap-3">
                <Button size="lg" onClick={() => socketRef.current?.emit('host:start', { pin })}>
                  <Play className="h-4 w-4" /> Start Live Quiz
                </Button>
              </div>
            ) : (
              <p className="mt-6 text-sm text-on-surface-variant">
                Waiting for the host to start Question 1...
              </p>
            )}
          </Card>
        ) : (
          /* ACTIVE QUESTION & REVEAL SCREEN matching LIVE-02 */
          <>
            {/* Arena Status & Match Header */}
            <section className="flex flex-col space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 rounded-full bg-surface-container-high px-3 py-1.5 shadow-sm">
                  <span className="h-2 w-2 rounded-full bg-secondary" />
                  <span className="font-mono text-xs font-semibold">
                    PIN: {pin.slice(0, 3)}-{pin.slice(3)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 rounded-full bg-tertiary-fixed px-3 py-1.5 text-xs font-extrabold text-on-tertiary-fixed">
                    <Flame className="h-3.5 w-3.5 text-tertiary" />
                    <span>{meEntry?.streak ?? 0}x Streak</span>
                  </div>
                  <div className="flex items-center gap-1 rounded-full bg-surface-container-highest px-2.5 py-1.5 text-xs font-bold">
                    <TrendingUp className="h-3.5 w-3.5 text-primary" />
                    <span>Rank #{meEntry?.rank ?? '—'}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-primary/10 px-2.5 py-0.5 font-headline text-[11px] font-bold uppercase text-primary">
                    Q {question.index + 1} / {question.total}
                  </span>
                  <span className="text-xs font-medium text-on-surface-variant">
                    {roomState?.participants.length ?? 0} Players
                  </span>
                </div>
                <span className="flex items-center gap-1 font-mono text-[11px] font-semibold text-tertiary">
                  <Zap className="h-3.5 w-3.5" /> Speed Bonus Active
                </span>
              </div>
            </section>

            {/* Timer Bar & Countdown Header */}
            <section className="flex flex-col space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1 text-on-surface-variant">
                  <Hourglass className="h-3.5 w-3.5" />
                  <span>{reveal ? 'Question Locked' : 'Time remaining'}</span>
                </div>
                <div className="flex items-center gap-1 rounded-full bg-secondary-fixed px-2.5 py-0.5 font-mono text-xs font-bold text-on-secondary-fixed">
                  <Timer className="h-3.5 w-3.5" />
                  <span>{remainingSec}s</span>
                </div>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container p-0.5 shadow-inner">
                <div
                  className="h-full rounded-full bg-secondary-container transition-all duration-200"
                  style={{ width: `${timerPct}%` }}
                />
              </div>
            </section>

            {/* Question Prompt Card */}
            <article className="rounded-2xl bg-surface-container-lowest p-5 shadow-md">
              <div className="mb-2 flex items-center justify-between">
                <span className="rounded bg-surface-container-low px-2 py-1 font-headline text-[10px] font-bold uppercase tracking-widest text-primary">
                  {question.question.type.replace('_', ' ')} · {question.question.points} PTS
                </span>
                {answerLocked && !reveal && (
                  <span className="rounded-full bg-primary-fixed px-2.5 py-0.5 text-[11px] font-bold text-on-primary-fixed">
                    Answer Locked!
                  </span>
                )}
              </div>
              <h2 className="font-headline text-base font-bold leading-snug text-on-surface sm:text-lg">
                {question.question.prompt}
              </h2>
            </article>

            {/* Stacked / 2x2 Color-Coded Shape Answer Tiles matching LIVE-02 */}
            <section className="flex flex-col space-y-2.5">
              {question.question.options.map((opt, idx) => {
                const style = TILE_STYLES[idx % TILE_STYLES.length]!;
                const isSelected = selectedOptions.includes(opt.id);
                const isCorrect = reveal?.correctOptionIds.includes(opt.id);
                const count = reveal?.optionCounts[opt.id] ?? 0;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isHost || answerLocked || Boolean(reveal)}
                    onClick={() => submitPlayerChoice(opt.id)}
                    className={`relative flex min-h-[68px] w-full items-center justify-between rounded-xl p-3.5 text-left shadow-sm transition-all ${
                      reveal
                        ? isCorrect
                          ? 'bg-emerald-100 text-emerald-950 ring-2 ring-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-100 dark:ring-emerald-400'
                          : isSelected
                            ? 'bg-error-container text-on-error-container opacity-90'
                            : 'bg-surface-container-low opacity-60'
                        : `${style.card} ${isSelected ? 'ring-2 ring-primary shadow-md' : ''}`
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3 pr-2">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-bold shadow-sm ${style.badge}`}
                      >
                        {style.shape}
                      </div>
                      <span className="font-headline text-xs font-semibold leading-snug sm:text-sm">
                        {opt.label}
                      </span>
                    </div>

                    {reveal ? (
                      <span className="shrink-0 font-mono text-xs font-bold">{count} votes</span>
                    ) : isSelected ? (
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
                        <Check className="h-4 w-4" />
                      </div>
                    ) : null}
                  </button>
                );
              })}

              {!isHost && question.question.type === 'MULTI_SELECT' && !answerLocked && !reveal && (
                <Button onClick={submitMultiChoice} disabled={selectedOptions.length === 0}>
                  Lock Selected Choices
                </Button>
              )}
            </section>

            {/* Reveal Explanation & Live Leaderboard */}
            {reveal && (
              <Card className="space-y-4 rounded-2xl border-0 bg-surface-container-lowest p-5 shadow-md">
                {reveal.explanation && (
                  <div className="rounded-xl bg-surface-container-low p-3 text-xs text-on-surface-variant">
                    <strong className="text-on-surface">Explanation: </strong>
                    {reveal.explanation}
                  </div>
                )}

                <div>
                  <h3 className="mb-2 font-headline text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                    Live Standings
                  </h3>
                  <div className="space-y-1.5">
                    {leaderboard.slice(0, 5).map((p) => (
                      <div
                        key={p.participantId}
                        className="flex items-center justify-between rounded-lg bg-surface-container-low px-3 py-2 text-xs"
                      >
                        <span className="font-semibold">
                          #{p.rank} {p.nickname}
                        </span>
                        <span className="font-mono font-bold text-primary">{p.score} pts</span>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            )}

            {/* Host Controls vs Player Score Footer */}
            {isHost ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-container-lowest p-4 shadow-md">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => socketRef.current?.emit('host:end', { pin })}
                >
                  <Square className="h-3.5 w-3.5" /> End Session
                </Button>
                <Button onClick={() => socketRef.current?.emit('host:next', { pin })}>
                  <SkipForward className="h-4 w-4" />
                  {reveal
                    ? question.index + 1 >= question.total
                      ? 'Show Final Podium'
                      : 'Next Question'
                    : 'Reveal Answers Now'}
                </Button>
              </div>
            ) : (
              <section className="flex items-center justify-between rounded-2xl bg-surface-container-lowest p-4 shadow-lg">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-fixed font-headline text-xs font-bold text-on-primary-fixed">
                    {nicknameParam.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-headline text-xs font-bold text-on-surface">
                      {nicknameParam} (You)
                    </div>
                    <div className="font-mono text-xs font-extrabold text-primary">
                      {meEntry?.score ?? 0} pts
                    </div>
                  </div>
                </div>
                <span className="text-xs font-semibold text-on-surface-variant">
                  Rank #{meEntry?.rank ?? '—'}
                </span>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
