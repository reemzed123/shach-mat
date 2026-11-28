/** Visual marks on the board – semantic, so lessons can describe them as data. */
export type MarkColor = 'green' | 'red' | 'blue' | 'yellow';

export interface BoardMarks {
  arrows?: { from: string; to: string; color?: MarkColor }[];
  circles?: { square: string; color?: MarkColor }[];
  /** Square highlights: 'threat' (red), 'target' (green), 'info' (blue), 'focus' (yellow). */
  squares?: { square: string; kind: 'threat' | 'target' | 'info' | 'focus' }[];
  /** Star markers on squares (mini-games: squares still to collect). */
  stars?: string[];
}
