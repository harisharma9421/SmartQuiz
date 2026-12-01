import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import type Redis from 'ioredis';
import type { ClientToServerEvents, ServerToClientEvents } from '@quizpulse/shared';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { verifyAccessToken, type AccessTokenClaims } from '../../middleware/auth.js';

export interface LiveSocketData {
  user?: AccessTokenClaims;
  pin?: string;
}

export type TypedSocketIOServer = SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  LiveSocketData
>;

export async function createLiveSocketServer(
  httpServer: HttpServer,
  redisPubSub?: { pubClient: Redis; subClient: Redis },
): Promise<TypedSocketIOServer> {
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
    if (typeof pin === 'string') {
      socket.data.pin = pin;
    }
    if (typeof token === 'string' && token.length > 0) {
      try {
        socket.data.user = verifyAccessToken(token);
      } catch {
        return next(new Error('UNAUTHORIZED'));
      }
    }
    return next();
  });

  liveNs.on('connection', (socket) => {
    logger.debug({ socketId: socket.id, pin: socket.data.pin }, 'Client connected to /live');

    socket.on('room:join', ({ pin }) => {
      socket.join(`room:${pin}`);
    });

    socket.on('room:sync', ({ pin }) => {
      socket.emit('room:error', {
        code: 'ROOM_NOT_FOUND',
        message: `Live session engine for room ${pin} initializes in Phase 6`,
      });
    });
  });

  return io;
}
