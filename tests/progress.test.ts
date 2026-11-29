import { beforeEach, describe, expect, it } from 'vitest';
import { COURSES } from '../src/content/registry';
import { PLACEMENT, placementLevel } from '../src/content/placement';
import { ACHIEVEMENTS, dailyChallenge, dailyPool, lessonsForTopic, newlyEarned, nextRecommended, rankOf, weakTopics } from '../src/core/progress/achievements';
import { exportProgress, newProfile, todayKey, useProgress } from '../src/core/progress/store';

describe('ranks', () => {
  it('maps points to ranks with progress toward the next', () => {
    expect(rankOf(0).rank.id).toBe('pawn');
    expect(rankOf(99).rank.id).toBe('pawn');
    expect(rankOf(100).rank.id).toBe('knight');
    expect(rankOf(175).progress).toBeCloseTo(0.5);
    expect(rankOf(5000).rank.id).toBe('king');
    expect(rankOf(5000).next).toBeUndefined();
  });
});

describe('achievements and recommendations', () => {
  it('nothing is earned by a new profile; first lesson earns "first-lesson"', () => {
    const p = newProfile('x', 'x');
    expect(newlyEarned(p, COURSES)).toEqual([]);
    p.lessons['basics.board'] = { completed: true, stars: 3, bestMistakes: 0, attempts: 1, lastStep: 0, updatedAt: 0 };
    expect(newlyEarned(p, COURSES).map(a => a.id)).toEqual(['first-lesson']);
  });
  it('achievement ids are unique', () => {
    expect(new Set(ACHIEVEMENTS.map(a => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
  it('recommends the first unfinished lesson for the level, and lessons for weak topics', () => {
    const p = newProfile('x', 'x');
    expect(nextRecommended(p, COURSES)?.id).toBe('basics.board');
    p.topicMistakes = { tactics: 5, board: 1 };
    expect(weakTopics(p).map(w => w.topic)).toEqual(['tactics']);
    p.level = 3;
    expect(lessonsForTopic(p, COURSES, 'tactics').length).toBeGreaterThan(0);
  });
});

describe('daily challenge', () => {
  it('is deterministic per day and level, and drawn from validated move exercises', () => {
    const a = dailyChallenge(COURSES, 2, '2026-11-29')!;
    const b = dailyChallenge(COURSES, 2, '2026-11-29')!;
    expect(a).toEqual(b);
    expect(a.steps).toHaveLength(1);
    expect(a.steps[0].type).toBe('moves');
    expect(dailyPool(COURSES, 1).length).toBeGreaterThan(5);
    const days = new Set(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'].map(d => JSON.stringify(dailyChallenge(COURSES, 3, d)!.steps[0])));
    expect(days.size).toBeGreaterThan(1);
  });
});

describe('placement', () => {
  it('has two questions per level, all resolvable', () => {
    for (let L = 1; L <= 6; L++) expect(PLACEMENT.filter(q => q.level === L)).toHaveLength(2);
    for (const q of PLACEMENT) expect(['choice', 'moves', 'squares']).toContain(q.step.type);
  });
  it('recommends the highest level with a continuous run of correct answers', () => {
    const r = (pairs: [number, boolean][]) => pairs.map(([level, correct]) => ({ level: level as 1, correct }));
    expect(placementLevel(r([[1, false], [1, false], [2, true]]))).toBe(1);
    expect(placementLevel(r([[1, true], [1, false], [2, true], [2, false], [3, false], [3, false], [4, true]]))).toBe(2);
    expect(placementLevel(r([1, 2, 3, 4, 5, 6].flatMap(l => [[l, true], [l, true]] as [number, boolean][])))).toBe(6);
  });
});

describe('progress store', () => {
  beforeEach(() => useProgress.setState({ activeId: 'default', profiles: { default: newProfile('default', 'אני') } }));
  it('records lessons, games and the daily streak', () => {
    const s = useProgress.getState();
    s.completeLesson('basics.board', 3, 0, ['board'], 40);
    s.completeLesson('basics.board', 2, 3, ['board'], 40); // repeating does not reduce stars or re-award points
    s.recordGame('won', 3);
    s.completeLesson(`daily.${todayKey()}`, 3, 0, [], 0);
    s.completeLesson(`daily.${todayKey()}`, 3, 0, [], 0); // same day counted once
    const p = useProgress.getState().profiles.default;
    expect(p.lessons['basics.board'].stars).toBe(3);
    expect(p.points).toBe(40 + 25 + 15);
    expect(p.games).toMatchObject({ played: 1, won: 1, bestWinLevel: 3 });
    expect(p.daily).toMatchObject({ streak: 1, total: 1 });
  });
  it('manages several profiles and round-trips a backup', () => {
    const s = useProgress.getState();
    const id = s.addProfile('לומד שני');
    expect(useProgress.getState().activeId).toBe(id);
    useProgress.getState().completeLesson('basics.rook', 3, 0, [], 30);
    const backup = exportProgress();
    useProgress.setState({ activeId: 'default', profiles: { default: newProfile('default', 'אני') } });
    expect(useProgress.getState().importProfiles(JSON.parse(backup))).toBe(true);
    const restored = Object.values(useProgress.getState().profiles).find(p => p.name === 'לומד שני')!;
    expect(restored.lessons['basics.rook'].completed).toBe(true);
    expect(useProgress.getState().importProfiles({ hello: 1 })).toBe(false);
    useProgress.getState().deleteProfile(restored.id);
    expect(Object.values(useProgress.getState().profiles).some(p => p.name === 'לומד שני')).toBe(false);
  });
});
