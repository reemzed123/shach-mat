/**
 * Renders every text of every lesson exactly as the learner sees it, and fails if any raw
 * markup ({e4}, {w:Nf3}, **) survives – the bug class where markup is shown instead of Hebrew.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RichText } from '../src/ui/components/RichText';
import { ALL_LESSONS } from '../src/content/registry';
import { PLACEMENT } from '../src/content/placement';

const render = (t: string) => renderToStaticMarkup(<RichText text={t} />).replace(/<[^>]+>/g, '');

function allStrings(o: unknown, out: string[] = []): string[] {
  if (typeof o === 'string') out.push(o);
  else if (Array.isArray(o)) o.forEach(x => allStrings(x, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!['fen', 'san', 'id', 'type', 'accept', 'reply', 'line', 'answer', 'icon', 'course', 'topics', 'prerequisites', 'square', 'from', 'to', 'targets', 'verdict', 'kind', 'color', 'acceptAny', 'orientation'].includes(k)) allStrings(v, out);
  return out;
}

describe('RichText', () => {
  it('renders squares and moves inside bold text', () => {
    const html = renderToStaticMarkup(<RichText text="לחץ על **{a1}** ו-**{h8}**, ואז **{w:Nf3}**." />);
    expect(html).toContain('<strong><bdi class="sq" dir="rtl">א1</bdi></strong>');
    expect(html).toContain('ח8');
    expect(html).not.toMatch(/[{}]|\*\*/);
  });

  it('no lesson text shows raw markup', () => {
    const offenders: string[] = [];
    for (const l of ALL_LESSONS) {
      for (const s of allStrings(l.steps)) {
        const shown = render(s);
        if (/[{}]|\*\*/.test(shown)) offenders.push(`${l.id}: ${shown.slice(0, 60)}`);
      }
      for (const t of [l.title, l.summary]) if (/[{}]|\*\*/.test(t)) offenders.push(`${l.id} (title/summary, shown as plain text): ${t}`);
    }
    for (const q of PLACEMENT) for (const s of allStrings(q.step)) if (/[{}]|\*\*/.test(render(s))) offenders.push(`placement: ${s}`);
    expect(offenders).toEqual([]);
  });
});
