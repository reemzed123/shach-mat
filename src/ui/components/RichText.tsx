/**
 * Renders content text with chess markup, so lesson authors write standard notation and
 * the learner always sees Hebrew:
 *   {e4}          → square "ה4"
 *   {w:Nf3}/{b:Nf6} → move in figurine notation for White/Black
 *   **bold**      → emphasis (may contain squares and moves: **{e4}** is a bold "ה4")
 */
import { Fragment, type ReactNode } from 'react';
import { MoveText, Sq } from './Notation';

const TOKEN = /\{([wb]):([^}]+)\}|\{([a-h][1-8])\}|\*\*([^*]+)\*\*/g;

export function RichText({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<MoveText key={m.index} san={m[2]} color={m[1] as 'w' | 'b'} />);
    else if (m[3]) out.push(<Sq key={m.index} sq={m[3]} />);
    else out.push(<strong key={m.index}><RichText text={m[4]} /></strong>);
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out.map((n, i) => <Fragment key={i}>{n}</Fragment>)}</>;
}
