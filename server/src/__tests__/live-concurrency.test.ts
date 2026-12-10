import http from 'node:http';
import { io as createSocketClient, type Socket } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import { createLiveSocketServer } from '../modules/sessions/live.gateway.js';
import type { LiveSessionInitRecord, SessionStore } from '../modules/sessions/sessions.store.js';

const PIN = '123456';
const HOST_ID = '00000000-0000-0000-0000-000000000001';
const QUESTION_ID = '00000000-0000-0000-0000-000000000002';
const OPTION_ID = '00000000-0000-0000-0000-000000000003';

function createSession(): LiveSessionInitRecord {
  return {
    id: '00000000-0000-0000-0000-000000000004',
    pinCode: PIN,
    quizId: '00000000-0000-0000-0000-000000000005',
    quizTitle: 'Concurrent Live Quiz',
    hostId: HOST_ID,
    maxParticipants: 100,
    status: 'LOBBY',
    questions: [
      {
        id: QUESTION_ID,
        type: 'MCQ',
        prompt: 'Which option is correct?',
        mediaUrl: null,
        explanation: null,
        points: 100,
        timeLimitSec: 5,
        options: [
          { id: OPTION_ID, label: 'Correct', isCorrect: true },
          {
            id: '00000000-0000-0000-0000-000000000006',
            label: 'Incorrect',
            isCorrect: false,
          },
        ],
      },
    ],
  };
}

function createSessionStore(session: LiveSessionInitRecord): SessionStore {
  return {
    createSession: async () => session,
    findSessionByPin: async (pin) => (pin === session.pinCode ? session : null),
    findSessionById: async () => null,
    listMySessions: async () => [],
    listActivePublicSessions: async () => [],
    persistSessionResults: async () => undefined,
  };
}

describe('live Socket.IO concurrency and Redis fallback', () => {
  let httpServer: http.Server | null = null;
  let sockets: Array<Socket> = [];

  afterEach(async () => {
    for (const socket of sockets) socket.disconnect();
    sockets = [];
    if (httpServer) {
      await new Promise<void>((resolve) => httpServer!.close(() => resolve()));
      httpServer = null;
    }
  });

  it('falls back to single-node mode and handles concurrent student joins, answers, and leaderboard updates', async () => {
    const session = createSession();
    const store = createSessionStore(session);
    httpServer = http.createServer();

    const unavailableRedis = {
      status: 'wait',
      connect: async () => {
        throw new Error('Redis unavailable for fallback test');
      },
    };
    const { io, coordinator } = await createLiveSocketServer(httpServer, store, {
      pubClient: unavailableRedis as never,
      subClient: unavailableRedis as never,
    });
    coordinator.registerCreatedRoom(session);

    await new Promise<void>((resolve) => httpServer!.listen(0, resolve));
    const port = (httpServer.address() as { port: number }).port;
    const baseUrl = `http://127.0.0.1:${port}`;
    const studentCount = 32;
    const joinedStates: Array<Promise<{ participants: Array<{ nickname: string }> }>> = [];

    for (let index = 0; index < studentCount; index += 1) {
      const socket = createSocketClient(`${baseUrl}/live`, {
        auth: { pin: PIN },
        transports: ['websocket'],
        reconnection: false,
      });
      sockets.push(socket);
      joinedStates.push(
        new Promise((resolve) => {
          socket.once('room:state', resolve);
          socket.once('connect', () => {
            socket.emit('room:join', { pin: PIN, nickname: `Student${index}` });
          });
        }),
      );
    }

    await Promise.all(joinedStates);
    const room = await coordinator.getOrLoadRoom(PIN);
    expect(room).not.toBeNull();
    expect(room?.participants.size).toBe(studentCount);

    const leaderboardPromise = new Promise<{ totalPlayers: number }>((resolve) => {
      sockets[0]!.once('leaderboard:update', resolve);
    });
    const broadcastAt = Date.now();
    coordinator.startQuestion(room!, 0, (event, payload) => {
      io.of('/live').to(`room:${PIN}`).emit(event, payload);
    });

    await Promise.all(
      sockets.map(
        (socket) =>
          new Promise<void>((resolve) => {
            socket.once('question:start', (question) => {
              socket.emit('player:answer', {
                pin: PIN,
                questionId: question.question.id,
                selectedOptionIds: [OPTION_ID],
              });
              resolve();
            });
          }),
      ),
    );

    const leaderboard = await leaderboardPromise;
    expect(leaderboard.totalPlayers).toBe(studentCount);
    expect(Date.now() - broadcastAt).toBeLessThan(1000);
    io.close();
  });
});
