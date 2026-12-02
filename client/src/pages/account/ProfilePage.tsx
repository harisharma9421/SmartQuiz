import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Camera,
  Check,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  KeyRound,
  Loader2,
  Monitor,
  Moon,
  Quote,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import {
  EDUCATION_STATUS_LABELS,
  EducationStatuses,
  GENDER_LABELS,
  GenderOptions,
  getLevelProgress,
  type AuthUserDto,
  type CloudinaryUploadSignatureDto,
  type EducationStatus,
  type GenderOption,
  type ThemeMode,
} from '@quizpulse/shared';
import { AppShell } from '@/components/layout/AppShell';
import { UsernameField } from '@/components/quiz/UsernameField';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ApiClientError, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';
import { useThemeStore } from '@/store/theme.store';

const POPULAR_COUNTRIES = [
  'India',
  'United States',
  'United Kingdom',
  'Canada',
  'Germany',
  'Australia',
  'Singapore',
  'Japan',
  'France',
  'Netherlands',
  'Brazil',
  'United Arab Emirates',
  'South Korea',
  'Indonesia',
  'Nigeria',
  'Pakistan',
  'Bangladesh',
  'Poland',
  'Spain',
  'Italy',
];

function evaluatePasswordStrength(pw: string): { score: number; label: string } {
  if (!pw) return { score: 0, label: 'Enter a password' };
  let score = 0;
  if (pw.length >= 8) score += 25;
  if (/[A-Z]/.test(pw)) score += 25;
  if (/[a-z]/.test(pw)) score += 25;
  if (/[0-9]/.test(pw)) score += 25;
  if (score <= 25) return { score, label: 'Weak' };
  if (score <= 50) return { score, label: 'Fair' };
  if (score <= 75) return { score, label: 'Good' };
  return { score, label: 'Strong' };
}

export function ProfilePage() {
  const { user, setUser } = useAuthStore();
  const { mode: themeMode, setMode: setThemeMode } = useThemeStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [country, setCountry] = useState(user?.country ?? '');
  const [ageInput, setAgeInput] = useState(user?.age ? String(user.age) : '');
  const [educationStatus, setEducationStatus] = useState<EducationStatus | ''>(
    user?.educationStatus ?? '',
  );
  const [gender, setGender] = useState<GenderOption | ''>(user?.gender ?? '');
  const [quote, setQuote] = useState(user?.quote ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');
  const [soundFx, setSoundFx] = useState<boolean>(user?.preferences?.soundFx !== false);
  const [emailOptIn, setEmailOptIn] = useState<boolean>(user?.preferences?.emailOptIn !== false);

  const [usernameAvailable, setUsernameAvailable] = useState(true);
  const [usernameSuggestions, setUsernameSuggestions] = useState<string[]>([]);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName ?? '');
    setEmail(user.email ?? '');
    setUsername(user.username ?? '');
    setCountry(user.country ?? '');
    setAgeInput(user.age !== null && user.age !== undefined ? String(user.age) : '');
    setEducationStatus(user.educationStatus ?? '');
    setGender(user.gender ?? '');
    setQuote(user.quote ?? '');
    setBio(user.bio ?? '');
    setAvatarUrl(user.avatarUrl ?? '');
    setSoundFx(user.preferences?.soundFx !== false);
    setEmailOptIn(user.preferences?.emailOptIn !== false);
  }, [user]);

  const profileMutation = useMutation({
    mutationFn: () => {
      const parsedAge = ageInput.trim() === '' ? null : Number(ageInput.trim());
      if (parsedAge !== null && (!Number.isInteger(parsedAge) || parsedAge < 5 || parsedAge > 120)) {
        throw new Error('Age must be a whole number between 5 and 120.');
      }

      const trimmedEmail = email.trim();
      if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        throw new Error('A valid Email ID is required to use QuizPulse.');
      }

      return apiFetch<AuthUserDto>('/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName.trim(),
          email: trimmedEmail,
          username: username.trim().toLowerCase(),
          country: country.trim() ? country.trim() : null,
          age: parsedAge,
          educationStatus: educationStatus || null,
          gender: gender || null,
          quote: quote.trim() ? quote.trim() : null,
          bio: bio.trim() ? bio.trim() : null,
          avatarUrl: avatarUrl.trim() ? avatarUrl.trim() : null,
          preferences: {
            theme: themeMode,
            soundFx,
            emailOptIn,
          },
        }),
      });
    },
    onSuccess: (updated) => {
      setUser(updated);
      setProfileError(null);
      setUsernameSuggestions([]);
      setProfileMsg('Profile saved to PostgreSQL.');
    },
    onError: (err) => {
      setProfileMsg(null);
      if (err instanceof ApiClientError && err.details) {
        const sug = err.details
          .filter((d) => d.path === 'usernameSuggestion')
          .map((d) => d.message);
        if (sug.length > 0) setUsernameSuggestions(sug);
      }
      setProfileError((err as Error).message);
    },
  });

  const passwordMutation = useMutation({
    mutationFn: () => {
      if (newPassword !== confirmPassword) {
        throw new Error('New password and confirmation do not match.');
      }
      return apiFetch('/users/me/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
    },
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordError(null);
      setPasswordMsg('Password updated and old sessions revoked cleanly.');
    },
    onError: (err) => {
      setPasswordMsg(null);
      setPasswordError((err as Error).message);
    },
  });

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setAvatarMsg(null);
    setAvatarError(null);

    if (!file.type.startsWith('image/')) {
      setAvatarError('Please select a valid image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Avatar image must be 5 MB or smaller.');
      return;
    }

    setUploadingAvatar(true);
    try {
      const sig = await apiFetch<CloudinaryUploadSignatureDto>('/users/me/avatar/signature', {
        method: 'POST',
      });

      const formData = new FormData();
      formData.append('file', file);
      formData.append('api_key', sig.apiKey);
      formData.append('timestamp', String(sig.timestamp));
      formData.append('signature', sig.signature);
      formData.append('folder', sig.folder);
      formData.append('public_id', sig.publicId);
      formData.append('overwrite', String(sig.overwrite));

      const uploadRes = await fetch(sig.uploadUrl, {
        method: 'POST',
        body: formData,
      });

      const uploadJson = (await uploadRes.json()) as {
        secure_url?: string;
        error?: { message?: string };
      };

      if (!uploadRes.ok || !uploadJson.secure_url) {
        throw new Error(uploadJson.error?.message ?? 'Cloudinary upload failed');
      }

      setAvatarUrl(uploadJson.secure_url);
      const updated = await apiFetch<AuthUserDto>('/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl: uploadJson.secure_url }),
      });
      setUser(updated);
      setAvatarMsg('Profile photo uploaded to Cloudinary and saved.');
    } catch (err) {
      setAvatarError((err as Error).message || 'Unable to upload avatar right now.');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    setAvatarMsg(null);
    setAvatarError(null);
    try {
      const updated = await apiFetch<AuthUserDto>('/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl: null }),
      });
      setAvatarUrl('');
      setUser(updated);
      setAvatarMsg('Profile photo removed.');
    } catch (err) {
      setAvatarError((err as Error).message);
    }
  }

  async function handleThemeSelect(nextTheme: ThemeMode) {
    setThemeMode(nextTheme);
    if (!user) return;
    try {
      const updated = await apiFetch<AuthUserDto>('/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ preferences: { theme: nextTheme, soundFx, emailOptIn } }),
      });
      setUser(updated);
    } catch {
      // Theme already applied visually via localStorage
    }
  }

  function handleResetForm() {
    if (!user) return;
    setDisplayName(user.displayName ?? '');
    setEmail(user.email ?? '');
    setUsername(user.username ?? '');
    setCountry(user.country ?? '');
    setAgeInput(user.age ? String(user.age) : '');
    setEducationStatus(user.educationStatus ?? '');
    setGender(user.gender ?? '');
    setQuote(user.quote ?? '');
    setBio(user.bio ?? '');
    setProfileError(null);
    setProfileMsg(null);
    setUsernameSuggestions([]);
  }

  const initials = (displayName || user?.displayName || 'QP')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const levelInfo = getLevelProgress(user?.totalXp ?? 0);
  const pwStrength = evaluatePasswordStrength(newPassword);

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Hero Banner Card matching Stitch Light/Dark User Profile */}
        <Card className="overflow-hidden rounded-2xl border border-outline-variant/60 bg-surface-container-lowest shadow-sm">
          <div className="h-28 bg-gradient-to-r from-primary/20 via-secondary/20 to-tertiary/20 dark:from-primary/30 dark:via-secondary/20 dark:to-surface-container" />
          <div className="px-6 pb-6">
            <div className="-mt-12 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                <div className="relative h-24 w-24 shrink-0">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName || user?.username || 'User avatar'}
                      className="h-24 w-24 rounded-2xl border-4 border-surface-container-lowest bg-surface-container object-cover shadow-md"
                    />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center rounded-2xl border-4 border-surface-container-lowest bg-primary font-headline text-2xl font-extrabold text-on-primary shadow-md">
                      {initials}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    aria-label="Upload profile photo"
                    title="Upload photo to Cloudinary"
                    className="absolute -bottom-2 -right-2 flex h-8 w-8 items-center justify-center rounded-full border-2 border-surface-container-lowest bg-primary text-on-primary shadow transition hover:bg-primary-container disabled:opacity-60"
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Camera className="h-4 w-4" />
                    )}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => void handleAvatarUpload(e)}
                  />
                </div>

                <div className="space-y-1.5 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-headline text-2xl font-extrabold text-on-surface">
                      {displayName || user?.displayName}
                    </h1>
                    <Badge variant="brand">{user?.role ?? 'STUDENT'}</Badge>
                    <Badge variant="xp">
                      Lv.{levelInfo.level} · {user?.totalXp ?? 0} XP
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-on-surface-variant">
                    <span className="font-mono font-semibold text-primary">@{username || user?.username}</span>
                    {country && (
                      <span className="inline-flex items-center gap-1">
                        <Globe className="h-3.5 w-3.5 text-secondary" />
                        {country}
                      </span>
                    )}
                    {educationStatus && (
                      <span className="inline-flex items-center gap-1">
                        <GraduationCap className="h-3.5 w-3.5 text-primary" />
                        {EDUCATION_STATUS_LABELS[educationStatus]}
                      </span>
                    )}
                    {ageInput && <span>Age {ageInput}</span>}
                    {gender && <span>{GENDER_LABELS[gender]}</span>}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={uploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadingAvatar ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <Camera className="h-3.5 w-3.5" />
                      Upload Photo
                    </>
                  )}
                </Button>
                {avatarUrl && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleRemoveAvatar()}
                    title="Remove profile photo"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-error" />
                    Remove
                  </Button>
                )}
              </div>
            </div>

            {quote && (
              <blockquote className="mt-4 flex items-start gap-2.5 rounded-xl border-l-4 border-primary bg-surface-container-low px-4 py-3 text-sm italic text-on-surface">
                <Quote className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>“{quote}”</span>
              </blockquote>
            )}

            <div className="mt-4">
              <div className="mb-1 flex items-center justify-between text-xs font-semibold text-on-surface-variant">
                <span>Level {levelInfo.level} Progress</span>
                <span className="font-mono">{levelInfo.progressPct}% to Lv.{levelInfo.level + 1}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container-high">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-all duration-300"
                  style={{ width: `${levelInfo.progressPct}%` }}
                />
              </div>
            </div>

            {avatarMsg && (
              <Alert variant="success" className="mt-4">
                {avatarMsg}
              </Alert>
            )}
            {avatarError && (
              <Alert variant="error" className="mt-4">
                {avatarError}
              </Alert>
            )}
          </div>
        </Card>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Public Scholar Identity Form */}
          <Card className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest shadow-sm lg:col-span-2">
            <CardHeader>
              <div className="flex items-center gap-2">
                <UserIcon className="h-5 w-5 text-primary" />
                <CardTitle>Scholar Identity &amp; Profile</CardTitle>
              </div>
              <p className="text-xs text-on-surface-variant">
                Customize your public QuizPulse identity. If a username is already taken, our Prefix
                Trie engine suggests available handles right away.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {!user?.email?.trim() && (
                <Alert variant="error">
                  Email ID is required. Please add and save your email address before using QuizPulse features.
                </Alert>
              )}
              {profileMsg && <Alert variant="success">{profileMsg}</Alert>}
              {profileError && <Alert variant="error">{profileError}</Alert>}

              <div>
                <label
                  htmlFor="profile-displayName"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-on-surface-variant"
                >
                  Full Name
                </label>
                <Input
                  id="profile-displayName"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-email"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-on-surface-variant"
                >
                  Email ID <span className="text-error">*</span>
                </label>
                <Input
                  id="profile-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@quizpulse.dev"
                />
              </div>

              <UsernameField
                id="profile-username"
                value={username}
                onChange={(val) => {
                  setUsername(val);
                  setUsernameSuggestions([]);
                }}
                currentUsername={user?.username}
                fullName={displayName}
                country={country}
                externalSuggestions={usernameSuggestions}
                onAvailabilityChange={setUsernameAvailable}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="profile-country"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-on-surface-variant"
                  >
                    Country
                  </label>
                  <Input
                    id="profile-country"
                    list="quizpulse-countries"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="Select or type country"
                  />
                  <datalist id="quizpulse-countries">
                    {POPULAR_COUNTRIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label
                    htmlFor="profile-age"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-on-surface-variant"
                  >
                    Age
                  </label>
                  <Input
                    id="profile-age"
                    type="number"
                    min={5}
                    max={120}
                    value={ageInput}
                    onChange={(e) => setAgeInput(e.target.value)}
                    placeholder="e.g. 21"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="profile-education"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-on-surface-variant"
                  >
                    Education Status
                  </label>
                  <select
                    id="profile-education"
                    value={educationStatus}
                    onChange={(e) => setEducationStatus(e.target.value as EducationStatus | '')}
                    className="h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <option value="">Prefer not to specify</option>
                    {EducationStatuses.map((status) => (
                      <option key={status} value={status}>
                        {EDUCATION_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="profile-gender"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-on-surface-variant"
                  >
                    Gender
                  </label>
                  <select
                    id="profile-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value as GenderOption | '')}
                    className="h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <option value="">Prefer not to specify</option>
                    {GenderOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {GENDER_LABELS[opt]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="profile-quote"
                    className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant"
                  >
                    Personal Quote / Motto
                  </label>
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    {quote.length}/200
                  </span>
                </div>
                <Input
                  id="profile-quote"
                  maxLength={200}
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  placeholder="The expert in anything was once a beginner."
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="profile-bio"
                    className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant"
                  >
                    Bio
                  </label>
                  <span className="font-mono text-[11px] text-on-surface-variant">
                    {bio.length}/300
                  </span>
                </div>
                <textarea
                  id="profile-bio"
                  rows={3}
                  maxLength={300}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Share what topics you are mastering or teaching..."
                  className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <Button type="button" variant="ghost" onClick={handleResetForm}>
                  <RotateCcw className="h-4 w-4" />
                  Reset
                </Button>
                <Button
                  type="button"
                  onClick={() => profileMutation.mutate()}
                  disabled={
                    profileMutation.isPending ||
                    displayName.trim().length < 2 ||
                    !usernameAvailable
                  }
                >
                  {profileMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      Save Profile
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Right Rail: Theme & Preferences + Security */}
          <div className="space-y-6">
            <Card className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest shadow-sm">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-secondary" />
                  <CardTitle>Appearance &amp; Mode</CardTitle>
                </div>
                <p className="text-xs text-on-surface-variant">
                  Switch between Stitch Electric Scholar Light and Dark surfaces.
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'light', label: 'Light', icon: Sun },
                      { id: 'dark', label: 'Dark', icon: Moon },
                      { id: 'system', label: 'System', icon: Monitor },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = themeMode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => void handleThemeSelect(item.id)}
                        className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-semibold transition ${
                          active
                            ? 'border-primary bg-primary-fixed text-on-primary-fixed shadow-sm'
                            : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-xl bg-surface-container-low px-3 py-2.5 text-xs font-medium text-on-surface">
                  <span>Quiz Sound Effects</span>
                  <input
                    type="checkbox"
                    checked={soundFx}
                    onChange={(e) => setSoundFx(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-xl bg-surface-container-low px-3 py-2.5 text-xs font-medium text-on-surface">
                  <span>Weekly Progress Emails</span>
                  <input
                    type="checkbox"
                    checked={emailOptIn}
                    onChange={(e) => setEmailOptIn(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                </label>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest shadow-sm">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  <CardTitle>Change Password</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-3.5">
                {passwordMsg && <Alert variant="success">{passwordMsg}</Alert>}
                {passwordError && <Alert variant="error">{passwordError}</Alert>}

                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                    Current Password
                  </label>
                  <div className="relative">
                    <Input
                      type={showCurrentPw ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                      onClick={() => setShowCurrentPw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                    >
                      {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                    New Password
                  </label>
                  <div className="relative">
                    <Input
                      type={showNewPw ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                      onClick={() => setShowNewPw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                    >
                      {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {newPassword && (
                    <div className="mt-2 space-y-1">
                      <div className="flex justify-between text-[11px] font-semibold text-on-surface-variant">
                        <span>Password Strength</span>
                        <span>{pwStrength.label}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                        <div
                          className={`h-full transition-all ${
                            pwStrength.score >= 100
                              ? 'bg-emerald-500'
                              : pwStrength.score >= 50
                                ? 'bg-amber-500'
                                : 'bg-red-500'
                          }`}
                          style={{ width: `${pwStrength.score}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-on-surface-variant">
                    Confirm New Password
                  </label>
                  <Input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => passwordMutation.mutate()}
                  disabled={
                    passwordMutation.isPending || !currentPassword || !newPassword || !confirmPassword
                  }
                >
                  <KeyRound className="h-4 w-4" />
                  Update Password
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
