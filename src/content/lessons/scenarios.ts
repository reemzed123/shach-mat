/**
 * Prepared positions ("scenarios"): a description, a goal, and play against the engine.
 * Every scenario is verified with Stockfish (tools/verify-scenarios.mjs) to be achievable:
 * wins are winning, draws are drawn, defences hold.
 */
import type { Lesson, PlayoutGoal } from '../../core/lessons/types';
import type { LevelId } from '../../core/engine/strength';

interface Spec {
  id: string; title: string; summary: string; levels: [LevelId, LevelId]; icon: string;
  fen: string; goal: PlayoutGoal; engineLevel?: LevelId;
  situation: { k: string; m: string }; prompt: { k: string; m: string };
  success: string; fail: string;
}

const scenario = (s: Spec): Lesson => ({
  id: `scenarios.${s.id}`,
  course: 'scenarios',
  title: s.title,
  summary: s.summary,
  levels: s.levels,
  topics: ['endgame', 'planning'],
  icon: s.icon,
  steps: [
    { type: 'explain', title: 'המצב', fen: s.fen, text: s.situation },
    { type: 'playout', title: 'המשימה', fen: s.fen, prompt: s.prompt, goal: s.goal, level: s.engineLevel, success: s.success, fail: s.fail },
  ],
});

export const SCENARIOS: Lesson[] = [
  scenario({
    id: 'tactic-fork', title: 'הזדמנות טקטית', summary: 'יש בעמדה מזלג שזוכה בצריח. מצא אותו!', levels: [2, 6], icon: 'wN',
    fen: '2r3k1/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1', goal: { kind: 'win-material', amount: 3, within: 3 }, engineLevel: 6,
    situation: { k: 'החומר שווה: לך יש פרש, ולשחור יש צריח... רגע, צריח שווה יותר! אבל יש לך הזדמנות מיוחדת.', m: 'השחור מוביל בחומר (צריח מול פרש), אבל המלך והצריח השחורים עומדים במקומות מסוכנים.' },
    prompt: { k: 'זכה בצריח השחור בתוך 3 מהלכים!', m: 'זכה בחומר בתוך 3 מהלכים.' },
    success: 'מצאת את המזלג וזכית בצריח!', fail: 'לא הצלחנו לזכות בצריח. רמז: איזו קפיצה של הפרש נותנת שח ותוקפת עוד כלי?',
  }),
  scenario({
    id: 'kq-mate', title: 'מט עם מלכה', summary: 'מלך ומלכה מול מלך: איך מנצחים?', levels: [2, 6], icon: 'wQ',
    fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', goal: { kind: 'mate', within: 20 }, engineLevel: 6,
    situation: { k: 'נשארו רק מלכה ומלך שלך, מול המלך השחור. אתה בטוח מנצח, אבל צריך לדעת איך! **זהירות מפט**.', m: 'מלך ומלכה מול מלך: ניצחון ודאי, אם יודעים את השיטה. דוחקים את המלך לקצה, מביאים את המלך הלבן, ונזהרים מפט.' },
    prompt: { k: 'תן מט בתוך 20 מהלכים. השתמש במלכה כדי "לסגור" את המלך, ותביא את המלך שלך לעזור.', m: 'מט בתוך 20 מהלכים.' },
    success: 'שחמט! זו טכניקה שכל שחקן צריך לדעת.', fail: 'לא הספקנו, או שהיה פט. נסה שוב: המלכה צמצמת את המלך צעד אחר צעד, אבל תמיד משאירה לו משבצת.',
  }),
  scenario({
    id: 'kp-win', title: 'רגלי ומלך: לנצח', summary: 'המלך מוביל את הרגלי להכתרה.', levels: [3, 6], icon: 'wP',
    fen: '4k3/8/3K4/4P3/8/8/8/8 w - - 0 1', goal: { kind: 'promote' }, engineLevel: 6,
    situation: { k: 'יש לך רגלי אחד, והמלך שלך כבר עומד לפניו. המלך השחור ינסה לחסום.', m: 'סוף משחק מלך ורגלי מול מלך. המלך הלבן כבר עומד על "משבצת מפתח" לפני הרגלי, ולכן הלבן מנצח במשחק נכון.' },
    prompt: { k: 'הכתר את הרגלי! תן למלך שלך לפנות לו את הדרך.', m: 'הכתר את הרגלי. היזהר מפט.' },
    success: 'הרגלי הוכתר! המלך פינה לו דרך.', fail: 'הפעם זה נגמר בתיקו. המלך הלבן צריך להוביל, והרגלי ילך אחריו. היזהר מפט.',
  }),
  scenario({
    id: 'hold-draw', title: 'להחזיק תיקו', summary: 'אתה בלי רגלים. האם תצליח לעצור את הרגלי הלבן?', levels: [3, 6], icon: 'bK',
    fen: '8/4k3/8/8/4K3/4P3/8/8 b - - 0 1', goal: { kind: 'survive', moves: 12 },
    situation: { k: 'אתה משחק בשחור. ללבן יש רגלי אחד יותר. אם תשמור על המלך שלך **מול** המלך הלבן, הרגלי לא יעבור!', m: 'אתה בשחור, ברגלי פחות. העמדה תיקו, אם תתפוס את "האופוזיציה": המלכים עומדים זה מול זה, עם משבצת אחת ביניהם, והלבן הוא שצריך לזוז.' },
    prompt: { k: 'החזק 12 מהלכים בלי שהרגלי הלבן יגיע לסוף.', m: 'החזק 12 מהלכים בלי לאפשר הכתרה.' },
    success: 'החזקת! זו האופוזיציה: המלך שלך עמד מול המלך הלבן וחסם אותו.', fail: 'הרגלי עבר. נסה שוב: שים את המלך שלך ישר מול המלך הלבן, עם משבצת אחת ביניהם.',
  }),
  scenario({
    id: 'defend', title: 'הגנה מפני התקפה', summary: 'המלכה הלבנה יצאה מוקדם ומאיימת. הגן והתפתח.', levels: [2, 6], icon: 'bN',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', goal: { kind: 'survive', moves: 10 },
    situation: { k: 'אתה בשחור. המלכה והרץ הלבנים מכוונים אל {f7} ומאיימים במט!', m: 'אתה בשחור מול התקפה מוקדמת: {w:Qxf7#} מאוים. צריך להגן ולהשלים פיתוח.' },
    prompt: { k: 'הגן על המלך שלך והחזק 10 מהלכים בלי לאבד כלים.', m: 'שרוד 10 מהלכים בלי להפסיד חומר או לקבל מט.' },
    success: 'הגנה מצוינת! עצרת את ההתקפה ופיתחת את הכלים.', fail: 'הפעם ההתקפה הצליחה. לפני כל מהלך, שאל: מה הלבן מאיים?',
  }),
  scenario({
    id: 'kr-mate', title: 'יתרון של צריח', summary: 'מלך וצריח מול מלך: שיטת "הקופסה".', levels: [3, 6], icon: 'wR',
    fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', goal: { kind: 'mate', within: 35 }, engineLevel: 6,
    situation: { k: 'יש לך צריח יותר, וזה מספיק כדי לנצח! הצריח יוצר "קופסה" סביב המלך השחור, והופך אותה לקטנה יותר ויותר.', m: 'מלך וצריח מול מלך: הצריח מגביל את המלך ל"קופסה", והמלך הלבן מתקרב כדי לצמצם אותה, עד מט בקצה.' },
    prompt: { k: 'תן מט בתוך 35 מהלכים.', m: 'מט בתוך 35 מהלכים.' },
    success: 'מט! שלטת בטכניקה של מלך וצריח.', fail: 'לא הספקנו. נסה שוב: הצריח סוגר שורה או טור, והמלך הלבן מתקרב כדי לדחוק את המלך השחור.',
  }),
  scenario({
    id: 'attack', title: 'התקפה על המלך', summary: 'מלכה ורץ נגד מלך שמסתתר מאחורי רגלים.', levels: [3, 6], icon: 'wQ',
    fen: '6k1/5ppp/8/8/8/3B4/5PPP/3Q2K1 w - - 0 1', goal: { kind: 'mate', within: 12 }, engineLevel: 6,
    situation: { k: 'ללבן יש מלכה ורץ, ולשחור רק רגלים ליד המלך. הגיע הזמן לתקוף!', m: 'יתרון חומרי גדול. המשימה: להמיר אותו למט, בלי לתת לשחור לברוח ובלי פט.' },
    prompt: { k: 'תן מט בתוך 12 מהלכים.', m: 'מט בתוך 12 מהלכים.' },
    success: 'מט! המלכה והרץ עבדו ביחד.', fail: 'לא הספקנו. חפש איך המלכה והרץ יכולים לתקוף את אותה משבצת ליד המלך.',
  }),
  scenario({
    id: 'middlegame', title: 'עמדה מורכבת באמצע המשחק', summary: 'מתוך הפתיחה האיטלקית: מרכז, הצרחה ותוכנית.', levels: [4, 6], icon: 'wB',
    fen: 'r1bqk2r/ppp2ppp/2n2n2/3p4/2BPP3/5N2/PP1N1PPP/R2QK2R w KQkq - 0 9', goal: { kind: 'survive', moves: 12 },
    situation: { k: 'העמדה שקולה. לשני הצדדים יש פיתוח טוב. השחור תוקף את המרכז שלך עם {b:d5}.', m: 'עמדה מהאיטלקית אחרי {b:d5}: השחור מאתגר את המרכז. החלטות: לאכול ב-{d5}? להצריח קודם? איך מטפלים ברגלי המבודד שעשוי להיווצר?' },
    prompt: { k: 'שחק 12 מהלכים בלי להפסיד חומר.', m: 'שחק 12 מהלכים בלי להפסיד חומר. השתמש ב"מה קורה בעמדה" אם צריך.' },
    success: 'כל הכבוד! ניווטת בעמדה מורכבת בלי לאבד חומר.', fail: 'הפסדת חומר. נסה שוב ובדוק לפני כל מהלך את האיומים של השחור.',
  }),
];
