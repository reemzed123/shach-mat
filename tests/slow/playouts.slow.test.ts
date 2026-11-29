/**
 * Engine verification of every playout goal (run: npm run verify:engine).
 * A goal must be achievable with correct play by the learner:
 *  mate / promote / win-material → the learner is clearly winning;
 *  survive / draw → the learner is not losing.
 */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { ALL_LESSONS } from '../../src/content/registry';
import type { PlayoutStep } from '../../src/core/lessons/types';

const require = createRequire(import.meta.url);
const { Engine } = require('../../tools/engine-experiment/uci.cjs');

const playouts = ALL_LESSONS.flatMap(l => l.steps.filter((s): s is PlayoutStep => s.type === 'playout').map(s => [l.id, s] as const));

describe('playout goals are achievable', async () => {
  const engine = new Engine();
  await engine.init({ Hash: 64 });
  it.each(playouts)('%s', async (_id, s) => {
    const { out } = await engine.go(s.fen, 'depth 20');
    const m = out.filter((l: string) => / score /.test(l)).at(-1).match(/score (cp|mate) (-?\d+)/);
    const kind = m[1], v = Number(m[2]);
    const cp = kind === 'mate' ? (v > 0 ? 10000 : -10000) : v; // learner = side to move
    switch (s.goal.kind) {
      case 'mate': case 'promote': expect(cp, 'learner must be clearly winning').toBeGreaterThanOrEqual(500); break;
      case 'win-material': expect(cp).toBeGreaterThanOrEqual(250); break;
      case 'survive': case 'draw': expect(cp, 'learner must not be losing').toBeGreaterThanOrEqual(-80); break;
    }
  }, 60000);
});
