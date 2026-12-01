import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Radio, Rocket, ShieldCheck, Zap } from 'lucide-react';
import { pinCodeSchema } from '@quizpulse/shared';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { ApiClientError, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

interface RoomLookup {
  sessionId: string;
  pinCode: string;
  quizTitle: string;
  status: string;
  participantCount: number;
}

export function JoinRoomPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuthStore();

  const [pin, setPin] = useState(searchParams.get('pin') ?? '');
  const [nickname, setNickname] = useState(user?.displayName ?? '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedPin = pinCodeSchema.safeParse(pin);
    if (!parsedPin.success) {
      setError('Please enter a valid 6-digit numeric PIN');
      return;
    }
    const cleanNick = nickname.trim();
    if (cleanNick.length < 2) {
      setError('Nickname must be at least 2 characters');
      return;
    }

    setLoading(true);
    try {
      await apiFetch<RoomLookup>(`/sessions/pin/${parsedPin.data}`);
      navigate(`/live/${parsedPin.data}?nickname=${encodeURIComponent(cleanNick)}`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to find an active live room with that PIN.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface px-4 py-12">
      <div className="mb-6 flex w-full max-w-md items-center justify-between">
        <Link
          to={user ? '/dashboard' : '/'}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-on-surface-variant hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <ThemeToggle />
      </div>

      <Card className="w-full max-w-md overflow-hidden rounded-2xl border-0 bg-surface-container-lowest shadow-xl">
        <div className="h-1.5 w-full bg-gradient-to-r from-primary via-secondary to-primary" />
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary-fixed text-secondary">
            <Radio className="h-6 w-6" />
          </div>
          <CardTitle className="font-headline text-2xl font-extrabold">
            Join Live Arena Room
          </CardTitle>
          <p className="text-sm text-on-surface-variant">
            Enter your 6-digit Game PIN and arena display name.
          </p>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleJoin} className="space-y-4">
            {error && <Alert variant="error">{error}</Alert>}

            <div>
              <label htmlFor="join-pin" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                6-Digit Room PIN
              </label>
              <Input
                id="join-pin"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="482910"
                inputMode="numeric"
                maxLength={6}
                className="h-12 bg-surface-container-low text-center font-mono text-2xl font-extrabold tracking-[0.35em]"
              />
            </div>

            <div>
              <label htmlFor="join-nick" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Player Nickname
              </label>
              <Input
                id="join-nick"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Alex Rivera"
                maxLength={40}
                className="bg-surface-container-low"
              />
            </div>

            <Button type="submit" variant="live" size="lg" className="w-full" disabled={loading}>
              <Rocket className="h-4 w-4" />
              {loading ? 'Connecting...' : 'Enter Live Lobby'}
            </Button>

            <p className="flex items-center justify-center gap-1.5 pt-2 text-xs text-on-surface-variant">
              <ShieldCheck className="h-4 w-4 text-secondary" />
              Synced via Socket.IO real-time room timers
            </p>
          </form>
        </CardContent>
      </Card>

      <div className="mt-6 flex items-center gap-2 text-xs text-on-surface-variant">
        <Zap className="h-3.5 w-3.5 text-primary" />
        <span>Hosting a classroom session? Start any published quiz in Live mode.</span>
      </div>
    </div>
  );
}
