import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import { RoomManager, type RoomManagerOptions, type Session } from './roomManager';

export interface CatanServerOptions extends RoomManagerOptions {
  heartbeatMs?: number;
}

export interface CatanServer {
  httpServer: ReturnType<typeof createServer>;
  wss: WebSocketServer;
  manager: RoomManager;
  listen: (port: number, host?: string) => Promise<{ port: number; host: string }>;
  close: () => Promise<void>;
}

function readRaw(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8');
  return data.toString('utf8');
}

export function createCatanServer(options: CatanServerOptions = {}): CatanServer {
  const manager = new RoomManager(options);
  const startedAt = Date.now();
  const httpServer = createServer((request: IncomingMessage, response: ServerResponse) => {
    if (request.url === '/health') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({
          ok: true,
          rooms: manager.roomCount,
          sessions: manager.sessionCount,
          uptimeMs: Date.now() - startedAt,
        }),
      );
      return;
    }
    response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Catan server. Connect a WebSocket client to /ws.\n');
  });

  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws',
    maxPayload: 64 * 1024,
  });
  const alive = new WeakMap<WebSocket, boolean>();

  wss.on('connection', (socket: WebSocket) => {
    alive.set(socket, true);
    const session: Session = manager.connect(socket);
    socket.on('pong', () => alive.set(socket, true));
    socket.on('message', (data: RawData) => {
      manager.handleRaw(session, readRaw(data));
    });
    socket.on('close', () => {
      alive.delete(socket);
      manager.disconnect(session);
    });
    socket.on('error', () => {
      alive.delete(socket);
      manager.disconnect(session);
    });
  });

  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (alive.get(socket) === false) {
        socket.terminate();
        continue;
      }
      alive.set(socket, false);
      try {
        socket.ping();
      } catch {
        socket.terminate();
      }
    }
  }, options.heartbeatMs ?? 30_000);
  heartbeat.unref?.();

  return {
    httpServer,
    wss,
    manager,
    listen(port: number, host = '0.0.0.0') {
      return new Promise((resolve, reject) => {
        const onError = (error: Error) => {
          httpServer.off('listening', onListening);
          reject(error);
        };
        const onListening = () => {
          httpServer.off('error', onError);
          const address = httpServer.address() as AddressInfo;
          resolve({ port: address.port, host });
        };
        httpServer.once('error', onError);
        httpServer.once('listening', onListening);
        httpServer.listen(port, host);
      });
    },
    async close() {
      clearInterval(heartbeat);
      manager.dispose();
      for (const socket of wss.clients) socket.terminate();
      await new Promise<void>((resolve) => {
        wss.close(() => resolve());
      });
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
      });
    },
  };
}
