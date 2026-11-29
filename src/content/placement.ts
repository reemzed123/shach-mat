/**
 * Placement test: 12 questions taken from existing, validated exercises – two per level.
 * Only the first attempt counts. Multi-move exercises are cut to their first move.
 */
import type { Step } from '../core/lessons/types';
import type { LevelId } from '../core/engine/strength';
import { getLesson } from './registry';

export interface PlacementQuestion { level: LevelId; step: Step }

const take = (lessonId: string, index: number, level: LevelId): PlacementQuestion => {
  const s = getLesson(lessonId)?.steps[index];
  if (!s) throw new Error(`placement: missing ${lessonId}[${index}]`);
  const step: Step = s.type === 'moves' ? { ...s, line: [{ ...s.line[0], reply: undefined, afterReply: undefined, hints: [] }] } : s;
  return { level, step };
};

export const PLACEMENT: PlacementQuestion[] = [
  take('basics.board', 4, 1),             // find d5
  take('basics.knight', 4, 1),            // where is the knight stronger?
  take('basics.rook', 6, 2),              // capture the undefended knight
  take('basics.check', 4, 2),             // back-rank mate in one
  take('tactics.fork', 3, 3),             // knight fork
  take('thinking.threats', 4, 3),         // stop Qxf7#
  take('tactics.pin', 2, 4),              // attack the pinned piece
  take('thinking.two-moves', 2, 4),       // skewer
  take('thinking.candidates', 3, 5),      // see the threat, find Qxd8#
  take('tactics.mate2', 1, 5),            // sacrifice for mate in two (first move)
  take('basics.castling', 4, 6),          // castling through an attacked square
  take('tactics.mate2', 2, 6),            // ladder mate in two (first move)
];

/** Recommended level: the highest level L such that every level up to L has ≥ 1 correct answer. */
export function placementLevel(results: { level: LevelId; correct: boolean }[]): LevelId {
  let level: LevelId = 1;
  for (let L = 1 as LevelId; L <= 6; L = (L + 1) as LevelId) {
    if (results.some(r => r.level === L && r.correct)) level = L; else break;
  }
  return level;
}
