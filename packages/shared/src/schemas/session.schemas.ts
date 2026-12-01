import { z } from 'zod';
import type { LiveSessionStatus, QuestionType } from '../enums.js';

export const pinCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Room PIN must be a 6-digit code');

export const createSessionSchema = z.object({
  quizId: z.string().uuid(),
  maxParticipants: z.number().int().min(2).max(500).default(100),
});

export const joinRoomSchema = z.object({
  pin: pinCodeSchema,
  nickname: z.string().trim().min(2, 'Nickname must be at least 2 characters').max(40),
});

export const liveAnswerSchema = z.object({
  pin: pinCodeSchema,
  questionId: z.string().uuid(),
  selectedOptionIds: z.array(z.string().uuid()).min(1).max(8),
});

export interface LiveParticipantDto {
  id: string;
  nickname: string;
  score: number;
  streak: number;
  isConnected: boolean;
}

export interface LiveQuestionBroadcastDto {
  index: number;
  total: number;
  question: {
    id: string;
    type: QuestionType;
    prompt: string;
    mediaUrl: string | null;
    points: number;
    options: Array<{ id: string; label: string }>;
  };
  startedAt: string;
  endsAt: string;
}

export interface RoomStatePayload {
  sessionId: string;
  pin: string;
  quizTitle: string;
  status: LiveSessionStatus;
  participants: LiveParticipantDto[];
  currentQuestion: LiveQuestionBroadcastDto | null;
  remainingMs: number;
  hasAnsweredCurrent: boolean;
}

export interface LeaderboardEntryDto {
  participantId: string;
  nickname: string;
  score: number;
  rank: number;
  streak: number;
}

export interface ClientToServerEvents {
  'room:join': (payload: z.infer<typeof joinRoomSchema>) => void;
  'room:sync': (payload: { pin: string }) => void;
  'host:start': (payload: { pin: string }) => void;
  'host:next': (payload: { pin: string }) => void;
  'host:end': (payload: { pin: string }) => void;
  'player:answer': (payload: z.infer<typeof liveAnswerSchema>) => void;
}

export interface ServerToClientEvents {
  'room:state': (payload: RoomStatePayload) => void;
  'room:player_joined': (payload: { participant: LiveParticipantDto; count: number }) => void;
  'room:player_left': (payload: { participantId: string; count: number }) => void;
  'question:start': (payload: LiveQuestionBroadcastDto) => void;
  'answer:ack': (payload: { questionId: string; accepted: true; responseTimeMs: number }) => void;
  'question:reveal': (payload: {
    questionId: string;
    correctOptionIds: string[];
    explanation: string | null;
    optionCounts: Record<string, number>;
    yourResult?: { isCorrect: boolean; pointsAwarded: number; streak: number };
  }) => void;
  'leaderboard:update': (payload: { topPlayers: LeaderboardEntryDto[]; totalPlayers: number }) => void;
  'session:ended': (payload: { sessionId: string; podium: LeaderboardEntryDto[] }) => void;
  'room:error': (payload: { code: string; message: string }) => void;
}
