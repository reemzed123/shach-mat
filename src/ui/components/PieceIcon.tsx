import type { PieceSymbol } from 'chess.js';
import { PIECE_IMG } from '../board/pieceImages';
import { PIECE_NAME_HE } from '../../core/chess/notation';

/** A small inline piece image – used for figurine notation. Has a Hebrew text alternative. */
export function PieceIcon({ piece, color, size = '1.25em' }: { piece: PieceSymbol; color: 'w' | 'b'; size?: string }) {
  return <img className="piece-icon" src={PIECE_IMG[color + piece]} alt={PIECE_NAME_HE[piece]} title={PIECE_NAME_HE[piece]} style={{ width: size, height: size }} />;
}
