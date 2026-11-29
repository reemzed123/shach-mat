/** The last finished game, kept on this device for post-game analysis. */
import type { Color } from 'chess.js';
import type { LevelId } from '../engine/strength';

export interface SavedGame { startFen: string; moves: string[]; color: Color; level: LevelId; result: string }
const KEY = 'chess-academy.last-game';

export function saveLastGame(g: SavedGame) { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch { /* storage unavailable */ } }
export function loadLastGame(): SavedGame | null { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } }
