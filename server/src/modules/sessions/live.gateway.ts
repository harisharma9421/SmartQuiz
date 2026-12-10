import crypto from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import type Redis from 'ioredis';
import {
  joinRoomSchema,
  liveAnswerSchema,
  type ClientToServerEvents,
  type LeaderboardEntryDto,
  type LiveParticipantDto,
  type LiveQuestionBroadcastDto,
  type ServerToClientEvents,
} from '../../shared/index.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { verifyAccessToken, type AccessTokenClaims } from '../../middleware/auth.js';
import { ScoringEngine } from '../scoring/scoring.service.js';
import type { LiveSessionInitRecord, SessionStore } from './sessions.store.js';

export interface LiveSocketData {
  user?: AccessTokenClaims;
  pin?: string;
  participantId?: string;
}

export type TypedSocketIOServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  LiveSocketData
>;

interface ActiveParticipant extends LiveParticipantDto {
  userId: string | null;
  correctCount: number;
  maxStreak: number;
  rank: number;
  /** Socket ids currently representing this participant. */
  socketIds: Set<string>;
}

interface ActiveRoomState {
  session: LiveSessionInitRecord;
  currentQuestionIndex: number;
  phase: 'LOBBY' | 'QUESTION_ACTIVE' | 'QUESTION_REVEALED' | 'COMPLETED';
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  timerHandle: NodeJS.Timeout | null;
  participants: Map<string, ActiveParticipant>;
  answersForQuestion: Map<
    string,
    Map<string, { selectedOptionIds: string[]; isCorrect: boolean; pointsAwarded: number; responseTimeMs: number }>
  >;
  allAnswers: Array<{
    participantId: string;
    questionId: string;
    selectedOptionIds: string[];
    isCorrect: boolean;
    pointsAwarded: number;
    responseTimeMs: number;
  }>;
}

export class LiveRoomCoordinator {
  private readonly roomsByPin = new Map<string, ActiveRoomState>();

  constructor(private readonly sessionStore: SessionStore) {}

  registerCreatedRoom(session: LiveSessionInitRecord): void {
    if (!this.roomsByPin.has(session.pinCode)) {
      this.roomsByPin.set(session.pinCode, {
        session,
        currentQuestionIndex: -1,
        phase: 'LOBBY',
        questionStartedAt: null,
        questionEndsAt: null,
        timerHandle: null,
        participants: new Map(),
        answersForQuestion: new Map(),
        allAnswers: [],
      });
    }
  }

  async getOrLoadRoom(pin: string): Promise<ActiveRoomState | null> {
    const cached = this.roomsByPin.get(pin);
    if (cached) return cached;

    const loaded = await this.sessionStore.findSessionByPin(pin);
    if (!loaded) return null;

    this.registerCreatedRoom(loaded);
    return this.roomsByPin.get(pin) ?? null;
  }

  getParticipantCount(pin: string): number {
    return this.roomsByPin.get(pin)?.participants.size ?? 0;
  }

  getActiveSummaries() {
    return [...this.roomsByPin.values()]
      .filter((r) => r.phase !== 'COMPLETED')
      .map((r) => ({
        id: r.session.id,
        pinCode: r.session.pinCode,
        quizId: r.session.quizId,
        quizTitle: r.session.quizTitle,
        status: r.phase === 'LOBBY' ? ('LOBBY' as const) : ('IN_PROGRESS' as const),
        participantCount: r.participants.size,
        createdAt: new Date().toISOString(),
        endedAt: null,
      }));
  }

  private buildQuestionBroadcast(room: ActiveRoomState): LiveQuestionBroadcastDto | null {
    if (room.currentQuestionIndex < 0 || room.currentQuestionIndex >= room.session.questions.length) {
      return null;
    }
    const q = room.session.questions[room.currentQuestionIndex]!;
    return {
      index: room.currentQuestionIndex,
      total: room.session.questions.length,
      question: {
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        mediaUrl: q.mediaUrl,
        points: q.points,
        // Never leak isCorrect or explanation before reveal!
        options: q.options.map((o) => ({ id: o.id, label: o.label })),
      },
      startedAt: new Date(room.questionStartedAt ?? Date.now()).toISOString(),
      endsAt: new Date(room.questionEndsAt ?? Date.now()).toISOString(),
    };
  }

  private buildLeaderboard(room: ActiveRoomState): LeaderboardEntryDto[] {
    const sorted = [...room.participants.values()].sort((a, b) => b.score - a.score);
    sorted.forEach((p, idx) => {
      p.rank = idx + 1;
    });
    return sorted.map((p) => ({
      participantId: p.id,
      nickname: p.nickname,
      score: p.score,
      rank: p.rank,
      streak: p.streak,
    }));
  }

  async revealQuestion(
    room: ActiveRoomState,
    emitToRoom: (event: keyof ServerToClientEvents, payload: never) => void,
  ): Promise<void> {
    if (room.phase !== 'QUESTION_ACTIVE') return;
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }

    room.phase = 'QUESTION_REVEALED';
    const q = room.session.questions[room.currentQuestionIndex];
    if (!q) return;

    const qAnswers = room.answersForQuestion.get(q.id) ?? new Map();
    const optionCounts: Record<string, number> = {};
    for (const o of q.options) optionCounts[o.id] = 0;

    for (const ans of qAnswers.values()) {
      for (const optId of ans.selectedOptionIds) {
        optionCounts[optId] = (optionCounts[optId] ?? 0) + 1;
      }
    }

    // Reset streaks for participants who did not answer correctly
    for (const [pid, participant] of room.participants.entries()) {
      const ans = qAnswers.get(pid);
      if (!ans || !ans.isCorrect) {
        participant.streak = 0;
      }
    }

    emitToRoom('question:reveal', {
      questionId: q.id,
      correctOptionIds: q.options.filter((o) => o.isCorrect).map((o) => o.id),
      explanation: q.explanation,
      optionCounts,
    } as never);

    const topPlayers = this.buildLeaderboard(room).slice(0, 10);
    emitToRoom('leaderboard:update', {
      topPlayers,
      totalPlayers: room.participants.size,
    } as never);
  }

  async finalizeRoom(
    room: ActiveRoomState,
    emitToRoom: (event: keyof ServerToClientEvents, payload: never) => void,
  ): Promise<void> {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
    room.phase = 'COMPLETED';
    const podium = this.buildLeaderboard(room);

    emitToRoom('session:ended', {
      sessionId: room.session.id,
      podium,
    } as never);

    try {
      await this.sessionStore.persistSessionResults({
        sessionId: room.session.id,
        status: 'COMPLETED',
        participants: [...room.participants.values()].map((p) => ({
          id: p.id,
          userId: p.userId,
          nickname: p.nickname,
          score: p.score,
          correctCount: p.correctCount,
          maxStreak: p.maxStreak,
          rank: p.rank || 1,
        })),
        answers: room.allAnswers,
      });
    } catch (err) {
      logger.error({ err, sessionId: room.session.id }, 'Failed to persist live session results');
    }

    this.roomsByPin.delete(room.session.pinCode);
  }

  startQuestion(
    room: ActiveRoomState,
    index: number,
    emitToRoom: (event: keyof ServerToClientEvents, payload: never) => void,
  ): void {
    const q = room.session.questions[index];
    if (!q) return;

    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }

    room.currentQuestionIndex = index;
    room.phase = 'QUESTION_ACTIVE';
    const now = Date.now();
    const durationMs = Math.max(5, q.timeLimitSec) * 1000;
    room.questionStartedAt = now;
    room.questionEndsAt = now + durationMs;
    room.answersForQuestion.set(q.id, new Map());

    const payload = this.buildQuestionBroadcast(room)!;
    emitToRoom('question:start', payload as never);

    room.timerHandle = setTimeout(() => {
      void this.revealQuestion(room, emitToRoom);
    }, durationMs);
  }

  buildSyncState(room: ActiveRoomState, participantId?: string) {
    const currentQ =
      room.phase === 'QUESTION_ACTIVE' || room.phase === 'QUESTION_REVEALED'
        ? this.buildQuestionBroadcast(room)
        : null;
    const remainingMs =
      room.phase === 'QUESTION_ACTIVE' && room.questionEndsAt
        ? Math.max(0, room.questionEndsAt - Date.now())
        : 0;
    const qId = currentQ?.question.id;
    const hasAnsweredCurrent = Boolean(
      qId && participantId && room.answersForQuestion.get(qId)?.has(participantId),
    );

    return {
      sessionId: room.session.id,
      pin: room.session.pinCode,
      quizTitle: room.session.quizTitle,
      status:
        room.phase === 'LOBBY'
          ? ('LOBBY' as const)
          : room.phase === 'COMPLETED'
            ? ('COMPLETED' as const)
            : ('IN_PROGRESS' as const),
      participants: [...room.participants.values()].map((p) => ({
        id: p.id,
        nickname: p.nickname,
        score: p.score,
        streak: p.streak,
        isConnected: p.isConnected,
      })),
      currentQuestion: currentQ,
      remainingMs,
      hasAnsweredCurrent,
    };
  }
}

export async function createLiveSocketServer(
  httpServer: HttpServer,
  sessionStore: SessionStore,
  redisPubSub?: { pubClient: Redis; subClient: Redis },
): Promise<{ io: TypedSocketIOServer; coordinator: LiveRoomCoordinator }> {
  const coordinator = new LiveRoomCoordinator(sessionStore);
  const io: TypedSocketIOServer = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    },
  });

  if (redisPubSub) {
    try {
      await Promise.all([
        redisPubSub.pubClient.status === 'wait' ? redisPubSub.pubClient.connect() : Promise.resolve(),
        redisPubSub.subClient.status === 'wait' ? redisPubSub.subClient.connect() : Promise.resolve(),
      ]);
      io.adapter(createAdapter(redisPubSub.pubClient, redisPubSub.subClient));
      logger.info('Socket.IO Redis adapter attached');
    } catch (err) {
      logger.warn({ err }, 'Redis adapter unavailable; running Socket.IO in single-node mode');
    }
  }

  const liveNs = io.of('/live');

  liveNs.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const pin = socket.handshake.auth?.pin;
    if (typeof pin === 'string') socket.data.pin = pin;
    if (typeof token === 'string' && token.length > 0) {
      try {
        socket.data.user = verifyAccessToken(token);
      } catch {
        return next(new Error('UNAUTHORIZED'));
      }
    }
    return next();
  });

  const emitRoom = (pin: string) => (event: keyof ServerToClientEvents, payload: never) => {
    liveNs.to(`room:${pin}`).emit(event, payload);
  };

  liveNs.on('connection', (socket: Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, LiveSocketData>) => {
    socket.on('room:join', async (raw) => {
      const parsed = joinRoomSchema.safeParse(raw);
      if (!parsed.success) {
        socket.emit('room:error', { code: 'VALIDATION_ERROR', message: 'Invalid PIN or nickname' });
        return;
      }

      const room = await coordinator.getOrLoadRoom(parsed.data.pin);
      if (!room || room.phase === 'COMPLETED') {
        socket.emit('room:error', { code: 'ROOM_NOT_FOUND', message: 'Live room not found or ended' });
        return;
      }

      socket.join(`room:${room.session.pinCode}`);
      socket.data.pin = room.session.pinCode;

      const userId = socket.data.user?.sub ?? null;
      const isHost = userId !== null && userId === room.session.hostId;

      if (!isHost) {
        // Reconnect existing participant by userId/nickname or create new
        let participant = [...room.participants.values()].find(
          (p) => (userId && p.userId === userId) || p.nickname.toLowerCase() === parsed.data.nickname.toLowerCase(),
        );
        if (!participant) {
          if (room.participants.size >= room.session.maxParticipants) {
            socket.emit('room:error', { code: 'ROOM_FULL', message: 'Live room is full' });
            return;
          }
          participant = {
            id: crypto.randomUUID(),
            userId,
            nickname: parsed.data.nickname,
            score: 0,
            streak: 0,
            correctCount: 0,
            maxStreak: 0,
            rank: room.participants.size + 1,
            isConnected: true,
            socketIds: new Set([socket.id]),
          };
          room.participants.set(participant.id, participant);
        } else {
          participant.socketIds.add(socket.id);
          participant.isConnected = true;
        }
        socket.data.participantId = participant.id;
        liveNs.to(`room:${room.session.pinCode}`).emit('room:player_joined', {
          participant: {
            id: participant.id,
            nickname: participant.nickname,
            score: participant.score,
            streak: participant.streak,
            isConnected: true,
          },
          count: room.participants.size,
        });
      }

      socket.emit('room:state', coordinator.buildSyncState(room, socket.data.participantId));
    });

    socket.on('room:sync', async ({ pin }) => {
      const room = await coordinator.getOrLoadRoom(pin);
      if (!room) {
        socket.emit('room:error', { code: 'ROOM_NOT_FOUND', message: 'Live room not found' });
        return;
      }
      socket.join(`room:${pin}`);
      socket.emit('room:state', coordinator.buildSyncState(room, socket.data.participantId));
    });

    socket.on('disconnect', () => {
      const pin = socket.data.pin;
      const participantId = socket.data.participantId;
      if (!pin || !participantId) return;

      void coordinator.getOrLoadRoom(pin).then((room) => {
        const participant = room?.participants.get(participantId);
        if (!room || !participant) return;

        participant.socketIds.delete(socket.id);
        if (participant.socketIds.size > 0) return;

        participant.isConnected = false;
        const connectedCount = [...room.participants.values()].filter((p) => p.isConnected).length;
        liveNs.to(`room:${pin}`).emit('room:player_left', {
          participantId,
          count: connectedCount,
        });
      });
    });

    socket.on('host:start', async ({ pin }) => {
      const room = await coordinator.getOrLoadRoom(pin);
      if (!room) return;
      if (socket.data.user?.sub !== room.session.hostId) {
        socket.emit('room:error', { code: 'FORBIDDEN', message: 'Only the host can start the room' });
        return;
      }
      if (room.session.questions.length === 0) {
        socket.emit('room:error', { code: 'NO_QUESTIONS', message: 'Quiz has no questions' });
        return;
      }
      coordinator.startQuestion(room, 0, emitRoom(pin));
    });

    socket.on('host:next', async ({ pin }) => {
      const room = await coordinator.getOrLoadRoom(pin);
      if (!room) return;
      if (socket.data.user?.sub !== room.session.hostId) {
        socket.emit('room:error', { code: 'FORBIDDEN', message: 'Only the host can advance questions' });
        return;
      }

      if (room.phase === 'QUESTION_ACTIVE') {
        await coordinator.revealQuestion(room, emitRoom(pin));
        return;
      }

      const nextIndex = room.currentQuestionIndex + 1;
      if (nextIndex >= room.session.questions.length) {
        await coordinator.finalizeRoom(room, emitRoom(pin));
      } else {
        coordinator.startQuestion(room, nextIndex, emitRoom(pin));
      }
    });

    socket.on('host:end', async ({ pin }) => {
      const room = await coordinator.getOrLoadRoom(pin);
      if (!room) return;
      if (socket.data.user?.sub !== room.session.hostId) {
        socket.emit('room:error', { code: 'FORBIDDEN', message: 'Only the host can end the room' });
        return;
      }
      await coordinator.finalizeRoom(room, emitRoom(pin));
    });

    socket.on('player:answer', async (raw) => {
      const parsed = liveAnswerSchema.safeParse(raw);
      if (!parsed.success) {
        socket.emit('room:error', { code: 'VALIDATION_ERROR', message: 'Invalid answer payload' });
        return;
      }

      const room = await coordinator.getOrLoadRoom(parsed.data.pin);
      const pid = socket.data.participantId;
      if (!room || !pid) {
        socket.emit('room:error', { code: 'UNAUTHORIZED', message: 'Join the room before answering' });
        return;
      }
      if (room.phase !== 'QUESTION_ACTIVE' || !room.questionStartedAt || !room.questionEndsAt) {
        socket.emit('room:error', { code: 'QUESTION_LOCKED', message: 'Question is not active' });
        return;
      }

      const q = room.session.questions[room.currentQuestionIndex];
      if (!q || q.id !== parsed.data.questionId) {
        socket.emit('room:error', { code: 'STALE_QUESTION', message: 'Question mismatch' });
        return;
      }

      const now = Date.now();
      if (now > room.questionEndsAt + 1000) {
        socket.emit('room:error', { code: 'TIME_EXPIRED', message: 'Question timer already ended' });
        return;
      }

      const qAnswers = room.answersForQuestion.get(q.id)!;
      if (qAnswers.has(pid)) {
        socket.emit('room:error', { code: 'DUPLICATE_SUBMISSION', message: 'Answer already locked' });
        return;
      }

      const participant = room.participants.get(pid);
      if (!participant) return;

      const correctIds = q.options.filter((o) => o.isCorrect).map((o) => o.id);
      const isCorrect = ScoringEngine.evaluateQuestionAnswer(
        q.type,
        correctIds,
        parsed.data.selectedOptionIds,
      );
      const totalDurationMs = Math.max(1000, room.questionEndsAt - room.questionStartedAt);
      const remainingMs = Math.max(0, room.questionEndsAt - now);
      const responseTimeMs = Math.max(1, now - room.questionStartedAt);

      if (isCorrect) {
        participant.streak += 1;
        participant.correctCount += 1;
        participant.maxStreak = Math.max(participant.maxStreak, participant.streak);
      } else {
        participant.streak = 0;
      }

      const pointsAwarded = ScoringEngine.calculateLiveScore({
        isCorrect,
        basePoints: q.points,
        totalDurationMs,
        remainingMs,
        newStreak: participant.streak,
      });
      participant.score += pointsAwarded;

      const record = {
        selectedOptionIds: parsed.data.selectedOptionIds,
        isCorrect,
        pointsAwarded,
        responseTimeMs,
      };
      qAnswers.set(pid, record);
      room.allAnswers.push({
        participantId: pid,
        questionId: q.id,
        ...record,
      });

      socket.emit('answer:ack', {
        questionId: q.id,
        accepted: true,
        responseTimeMs,
      });

      // Auto-reveal if every connected participant has answered
      const connectedCount = [...room.participants.values()].filter((p) => p.isConnected).length;
      if (connectedCount > 0 && qAnswers.size >= connectedCount) {
        await coordinator.revealQuestion(room, emitRoom(room.session.pinCode));
      }
    });
  });

  return { io, coordinator };
}
