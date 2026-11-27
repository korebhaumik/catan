import { createCatanServer } from './server';

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '0.0.0.0';
const botDelayMs = Number(process.env.BOT_DELAY_MS ?? 450);

const server = createCatanServer({
  botDelayMs: Number.isFinite(botDelayMs) ? botDelayMs : 450,
  compression: process.env.WS_COMPRESSION !== 'off',
  onLog: (message) => console.log(`[rooms] ${message}`),
});

server
  .listen(port, host)
  .then((address) => {
    console.log(`Catan server listening on ws://${address.host}:${address.port}/ws`);
  })
  .catch((error: unknown) => {
    console.error('Failed to start the Catan server', error);
    process.exitCode = 1;
  });

let closing = false;
async function shutdown(): Promise<void> {
  if (closing) return;
  closing = true;
  await server.close();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
