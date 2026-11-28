export function About() {
  return (
    <div className="page-narrow about">
      <h1>אודות ורישיונות</h1>
      <section className="card">
        <p>
          אקדמיית השחמט היא תוכנה חופשית: מותר להשתמש בה, להעתיק אותה, לשנות אותה ולהפיץ אותה
          בתנאי <bdi dir="ltr">GNU General Public License v3.0</bdi> או כל גרסה מאוחרת יותר.
        </p>
        <p>התוכנה פועלת כולה במכשיר שלך. אין הרשמה, אין שרת ואין איסוף נתונים.</p>
        <p>קוד המקור המלא מצורף להפצה (קובץ <bdi dir="ltr">LICENSE</bdi> ותיקיית המקור). נוסח הרישיון המלא: <a href="./LICENSE.txt" dir="ltr">LICENSE.txt</a></p>
      </section>
      <section className="card">
        <h2>רכיבי צד שלישי</h2>
        <ul className="credits" dir="rtl">
          <li><bdi dir="ltr">chess.js</bdi> – חוקי המשחק · <bdi dir="ltr">BSD-2-Clause</bdi> · Jeff Hlywa</li>
          <li><bdi dir="ltr">Chessground</bdi> – לוח השחמט · <bdi dir="ltr">GPL-3.0-or-later</bdi> · lichess.org</li>
          <li>ציורי הכלים <bdi dir="ltr">cburnett</bdi> · <bdi dir="ltr">GPL-2.0-or-later</bdi> · Colin M.L. Burnett</li>
          <li><bdi dir="ltr">Stockfish</bdi> – מנוע השחמט (יתווסף בשלב 2) · <bdi dir="ltr">GPL-3.0</bdi></li>
          <li><bdi dir="ltr">React</bdi>, <bdi dir="ltr">Zustand</bdi> · <bdi dir="ltr">MIT</bdi></li>
          <li>גופן <bdi dir="ltr">Heebo</bdi> · <bdi dir="ltr">SIL Open Font License 1.1</bdi></li>
        </ul>
        <p className="muted">פירוט מלא בקובץ <bdi dir="ltr">THIRD_PARTY_LICENSES.md</bdi>.</p>
      </section>
    </div>
  );
}
