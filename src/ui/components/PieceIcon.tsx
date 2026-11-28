import type { PieceSymbol } from 'chess.js';
import { PIECE_NAME_HE } from '../../core/chess/notation';
import { pieceUrl } from '../board/pieceSets';
import { useSettings } from '../../app/settings';

/** A small inline piece image (figurine notation) in the user's piece set, with a Hebrew text alternative. */
export function PieceIcon({ piece, color, size = '1.3em' }: { piece: PieceSymbol; color: 'w' | 'b'; size?: string }) {
  const set = useSettings(s => s.pieceSet);
  return <img className="piece-icon" src={pieceUrl(set, color, piece)} alt={PIECE_NAME_HE[piece]} title={PIECE_NAME_HE[piece]} style={{ width: size, height: size }} />;
}
