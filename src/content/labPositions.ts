/** Quick test positions for the free board ("לוח חופשי"), each demonstrating a rule. */
export interface LabPosition { id: string; title: string; fen: string; hint: string }

export const LAB_POSITIONS: LabPosition[] = [
  { id: 'start', title: 'עמדת הפתיחה', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', hint: 'העמדה שבה מתחיל כל משחק.' },
  { id: 'castle', title: 'הצרחה', fen: 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 6 8', hint: 'גרור את המלך שתי משבצות לכיוון הצריח: הצרחה קצרה ל-{g1} או ארוכה ל-{c1}.' },
  { id: 'ep', title: 'הכאה דרך הילוכו', fen: 'rnbqkbnr/1pp1pppp/p7/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3', hint: 'הרגלי השחור קפץ עכשיו שתי משבצות, מ-{d7} ל-{d5}. הרגלי הלבן ב-{e5} יכול לאכול אותו "בדרך" ולעבור ל-{d6}.' },
  { id: 'promo', title: 'קידום רגלי', fen: '8/P5k1/8/8/8/8/6K1/8 w - - 0 1', hint: 'הזז את הרגלי ל-{a8} ובחר לאיזה כלי הוא יהפוך.' },
  { id: 'mate1', title: 'מט במהלך אחד', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', hint: 'הרגלים השחורים חוסמים את המלך שלהם. איזה מהלך של הצריח נותן מט?' },
  { id: 'stalemate', title: 'מלכודת פט', fen: '7k/8/5QK1/8/8/8/8/8 w - - 0 1', hint: 'נסה את {w:Qf7}, ותראה פט: תיקו. אחר כך חזור מהלך אחורה ונסה {w:Qf8}: זה מט!' },
  { id: 'insufficient', title: 'חומר לא מספיק', fen: '8/8/4k3/3n4/2B5/8/8/4K3 w - - 0 1', hint: 'אכול את הפרש ב-{d5}. אחרי שהמלך השחור יאכל את הרץ, נשארים רק שני מלכים.' },
  { id: 'threefold', title: 'חזרה משולשת', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', hint: 'שחק {w:Nf3}, {b:Nf6}, {w:Ng1}, {b:Ng8}, ושוב פעם. בפעם השלישית שאותה עמדה חוזרת, המשחק נגמר בתיקו.' },
];
