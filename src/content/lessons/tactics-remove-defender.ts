import type { Lesson } from '../../core/lessons/types';

// White: Kg1, Qd3, Ng5, Bb2. Black: Kh8, Rf8, Nf6, pawns f7 g7 h7. The knight on f6 guards h7.
// Verified in tests: Bxf6 is the only first move that forces mate in two.
const POS = '5r1k/5ppp/5n2/6N1/8/3Q4/1B6/6K1 w - - 0 1';

export const tacticsRemoveDefender: Lesson = {
  id: 'tactics.remove-defender',
  course: 'tactics',
  title: 'הסרת השומר',
  summary: 'כלי של היריב שומר על משבצת חשובה? אוכלים או מסיטים אותו, והמשבצת נפתחת.',
  levels: [3, 6],
  topics: ['tactics'],
  prerequisites: ['tactics.discovered'],
  icon: 'wQ',
  steps: [
    {
      type: 'explain',
      title: 'מי שומר?',
      fen: POS,
      marks: { arrows: [{ from: 'd3', to: 'h7', color: 'red' }, { from: 'g5', to: 'h7', color: 'red' }, { from: 'f6', to: 'h7', color: 'green' }] },
      text: {
        k: 'המלכה והפרש הלבנים מכוונים אל {h7}. אם המלכה תאכל שם, זה יהיה מט! אבל הפרש השחור ב-{f6} **שומר** על {h7}. מה אם נעלים את השומר?',
        m: 'הסרת השומר: כשכלי יחיד מגן על נקודה קריטית, מחסלים או מסיטים אותו, ואז מנצלים את הנקודה.',
      },
    },
    {
      type: 'moves',
      title: 'הסר את השומר',
      fen: POS,
      prompt: { k: 'מט בשני מהלכים! קודם תעלים את השומר של {h7}.', m: 'מט בשניים: הסר את השומר.' },
      line: [
        {
          accept: ['Bxf6'],
          feedback: { Qxh7: 'הפרש אוכל את המלכה! קודם צריך להעלים את הפרש.' },
          wrong: 'מי שומר על {h7}? אכול אותו.',
          hints: ['הרץ ב-{b2} מכוון לאורך האלכסון הארוך.'],
          after: 'השומר נעלם!',
          reply: 'gxf6',
          afterReply: { k: 'השחור אכל את הרץ. אבל עכשיו אף אחד לא שומר על {h7}...', m: 'הרגלי אכל בחזרה, ו-{h7} נשאר בלי שומר.' },
        },
        { acceptAny: 'mate', wrong: 'עכשיו {h7} פתוח. המלכה...' },
      ],
      success: { k: 'מט! העלמת את השומר, והמלכה נכנסה.', m: 'הסרת השומר ומט. שים לב: הקרבנו רץ, וקיבלנו מט.' },
    },
    {
      type: 'choice',
      title: 'הסטה',
      fen: '3r2k1/5ppp/8/8/8/8/1Q3PPP/3R2K1 w - - 0 1',
      marks: { arrows: [{ from: 'd8', to: 'd1', color: 'red' }] },
      prompt: { k: 'הצריח השחור עושה שתי עבודות: הוא שומר על השורה האחורית שלו, ותוקף את הצריח הלבן. איזה מהלך מנצל את זה?', m: 'הצריח ב-{d8} עמוס בשתי משימות. איזה מהלך מנצל את העומס?' },
      options: [
        { text: '{w:Rxd8}', correct: true, feedback: { k: 'נכון! זה **מט**: הצריח השחור כבר לא שומר על השורה האחורית, כי הוא נאכל.', m: 'נכון: {w:Rxd8#}. כאן ההסטה פשוטה: השומר נאכל, והשורה האחורית נשארת פרוצה.' } },
        { text: '{w:Qb8}', feedback: 'הצריח השחור יאכל את המלכה ב-{b8}. נסה לאכול את השומר עצמו.' },
        { text: '{w:Qe2}', feedback: 'זה מהלך בטוח, אבל לא מנצל את ההזדמנות.' },
      ],
    },
  ],
};
