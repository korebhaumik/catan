import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import {
  applyCommand,
  chooseBotCommand,
  createGame,
  createRng,
  nextFloat,
  PORTRAIT_COLORS,
  type GameState,
} from '../src/index';
import { chooseBotCommand as legacyBot } from './legacy-bot';

const seeds = Number(process.env.BOT_BENCH_SEEDS ?? 20);
const maxCommands = 12000;
function actor(state: GameState): string | null {
  if (state.phase.kind === 'gameOver') return null;
  if (state.phase.kind === 'setup') return state.players[state.phase.seatIndex]!.id;
  if (state.phase.kind === 'discard') return Object.keys(state.phase.pending)[0]!;
  return state.phase.playerId;
}
const report = [];
for (const size of [4, 6]) {
  let wins = 0,
    completed = 0;
  const timings: Record<string, number[]> = { improved: [], legacy: [] };
  const games = [];
  for (let seed = 0; seed < seeds; seed += 1) {
    for (let seat = 0; seat < size; seat += 1) {
      let state = createGame({
        seed: `competitive-${size}-${seed}`,
        players: PORTRAIT_COLORS.slice(0, size).map((color, index) => ({
          id: `p${index}`,
          name: color,
          color,
          isBot: true,
        })),
      });
      // Independent seeded decision RNG per seat; all seat rotations share the same world seed.
      const rngs = state.players.map((p) => createRng(`decisions-${seed}-${p.id}`));
      let steps = 0;
      for (; steps < maxCommands; steps += 1) {
        const id = actor(state);
        if (!id) break;
        const index = state.players.findIndex((p) => p.id === id);
        const improved = index === seat;
        const start = performance.now();
        const command = (improved ? chooseBotCommand : legacyBot)(state, id, () =>
          nextFloat(rngs[index]!),
        );
        timings[improved ? 'improved' : 'legacy']!.push(performance.now() - start);
        if (!command) throw new Error(`No command: ${size}/${seed}/${seat}/${state.phase.kind}`);
        const result = applyCommand(state, id, command);
        if (!result.ok)
          throw new Error(`Illegal command: ${JSON.stringify(command)} ${result.error.message}`);
        state = result.state;
      }
      if (state.winnerId) completed += 1;
      if (state.winnerId === `p${seat}`) wins += 1;
      games.push({ seed, seat, winner: state.winnerId, commands: steps });
    }
    console.error(
      `${size} players: ${seed + 1}/${seeds} seeds, ${wins} wins, ${completed} completed`,
    );
  }
  const decisionTimeMs = Object.fromEntries(
    Object.entries(timings).map(([policy, times]) => {
      times.sort((a, b) => a - b);
      return [
        policy,
        {
          count: times.length,
          mean: times.reduce((a, b) => a + b, 0) / times.length,
          p95: times[Math.floor(times.length * 0.95)],
          max: times[times.length - 1],
        },
      ];
    }),
  );
  report.push({
    size,
    seeds,
    games: seeds * size,
    wins,
    winRate: wins / (seeds * size),
    equalShare: 1 / size,
    completed,
    completionRate: completed / (seeds * size),
    maxCommands,
    decisionTimeMs,
    results: games,
  });
}
const output = {
  benchmark: 'CAT-8: one improved bot against frozen pre-change bots',
  report,
};
writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify(output, null, 2) + '\n');
console.log(
  JSON.stringify({ ...output, report: report.map(({ results, ...summary }) => summary) }, null, 2),
);
if (report.some((r) => r.winRate <= r.equalShare || r.completionRate !== 1)) process.exitCode = 1;
