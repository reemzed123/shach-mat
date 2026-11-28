import { href } from '../../app/router';
import { pieceUrl } from '../board/pieceSets';
import { useSettings } from '../../app/settings';
import type { PieceSymbol } from 'chess.js';

interface Area { id: string; title: string; desc: string; piece: string; to?: string; phase?: string }

const AREAS: Area[] = [
  { id: 'basics', title: 'יסודות השחמט', desc: 'איך זז כל כלי, אכילה והגנה, שח ומט, הצרחה ועוד – צעד אחר צעד.', piece: 'wp', phase: 'שלב 3' },
  { id: 'thinking', title: 'חשיבה ותכנון', desc: 'מה מאוים? מה היריב רוצה? איך בוחרים תוכנית לכמה מהלכים קדימה.', piece: 'wn', phase: 'שלב 3' },
  { id: 'tactics', title: 'טקטיקות', desc: 'מזלג, ריתוק, נעיצה, גילוי התקפה, מט בשניים – ועוד.', piece: 'wb', phase: 'שלב 3' },
  { id: 'scenarios', title: 'תרחישים ועמדות', desc: 'התקפה, הגנה, ניצול יתרון והצלת עמדה קשה – מתוך עמדות אמיתיות.', piece: 'wr', phase: 'שלב 5' },
  { id: 'openings', title: 'פתיחות', desc: 'הרעיונות שמאחורי המהלכים – מתחילים בפתיחה האיטלקית.', piece: 'wq', phase: 'שלב 5' },
  { id: 'play', title: 'משחק מול המחשב', desc: 'שש רמות, רמזים והסברים – או משחק חופשי בלי מורה.', piece: 'wk', to: href('play') },
  { id: 'board', title: 'לוח חופשי', desc: 'לוח לשני שחקנים, עמדות לתרגול חוקים מיוחדים, טעינת FEN ו-PGN.', piece: 'bn', to: href('board') },
];

export function Home() {
  const set = useSettings(s => s.pieceSet);
  const icon = (code: string) => pieceUrl(set, code[0] as 'w' | 'b', code[1] as PieceSymbol);
  return (
    <div className="home">
      <section className="hero">
        <h1>ברוכים הבאים לאקדמיית השחמט</h1>
        <p>כאן לומדים לחשוב כמו שחקן שחמט: להבין את העמדה, לזהות איומים ולתכנן קדימה.</p>
      </section>
      <ul className="area-grid">
        {AREAS.map(a => (
          <li key={a.id}>
            {a.to ? (
              <a className="area-card" href={a.to}>
                <img src={icon(a.piece)} alt="" className="area-icon" />
                <h2>{a.title}</h2>
                <p>{a.desc}</p>
                <span className="badge badge-ok">זמין</span>
              </a>
            ) : (
              <div className="area-card disabled" aria-disabled="true">
                <img src={icon(a.piece)} alt="" className="area-icon" />
                <h2>{a.title}</h2>
                <p>{a.desc}</p>
                <span className="badge">בפיתוח · {a.phase}</span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
