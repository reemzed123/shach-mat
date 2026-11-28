# אקדמיית שחמט · Chess Academy

בית ספר אינטראקטיבי ללימוד שחמט בעברית – מכיתה א׳ ועד שחקנים מתקדמים.
פועל כולו בדפדפן, ללא הרשמה וללא שרת, וניתן להתקנה כ-PWA לשימוש ללא אינטרנט.

## הרצה

```bash
npm install
npm run dev        # שרת פיתוח
npm test           # בדיקות יחידה (חוקי משחק, ניווט, תוכן)
npm run build      # בנייה לתיקיית dist (אתר סטטי)
npm run preview    # הצגת הבנייה מקומית
```

## מבנה

```
src/core/      לוגיקה טהורה ללא ממשק (chess, engine, analysis, tutor, lessons…)
src/content/   תוכן כנתונים (שיעורים, תרגילים, עמדות) – מתרחב בלי לשנות קוד
src/ui/        לוח, רכיבים ומסכים
src/platform/  שירותי דפדפן (הקראה קולית)
public/pieces/ ערכות כלים (SVG)
public/engine/ Stockfish WASM – מועתק אוטומטית מ-node_modules לפני dev/build
docs/          מסמכי תכנון ומדידות (למשל engine-strength.md)
tools/         סקריפטים לניסויים (מדידת רמות המנוע)
src/app/       מעטפת, ניתוב והגדרות
tests/         בדיקות Vitest
```

עקרון מרכזי: משחק אינו נשמר כ-FEN בלבד. `GameSession` שומר עמדת התחלה, מהלכי הכנה (אם יש) ואת כל רשימת המהלכים,
כך שחזרה משולשת וחוק 50 המהלכים מזוהים נכון גם בעמדות מוכנות ולאחר ניווט אחורה וקדימה.

## רישיון

GPL-3.0-or-later. ראו `LICENSE` ו-`THIRD_PARTY_LICENSES.md`.
