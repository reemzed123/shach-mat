import { useEffect } from 'react';
import { href, useRoute } from './router';
import { useSettings } from './settings';
import { Home } from '../ui/screens/Home';
import { BoardLab } from '../ui/screens/BoardLab';
import { Play } from '../ui/screens/Play';
import { Review } from '../ui/screens/Review';
import { ProgressScreen } from '../ui/screens/ProgressScreen';
import { DailyScreen } from '../ui/screens/DailyScreen';
import { PlacementScreen } from '../ui/screens/PlacementScreen';
import { AchievementToasts } from '../ui/components/AchievementToasts';
import { CourseScreen } from '../ui/screens/CourseScreen';
import { LessonScreen } from '../ui/screens/LessonScreen';
import { Settings } from '../ui/screens/Settings';
import { About } from '../ui/screens/About';
import { Icon } from '../ui/components/Icon';
import { pieceUrl } from '../ui/board/pieceSets';

export function App() {
  const route = useRoute();
  const scheme = useSettings(s => s.colorScheme);
  const pieceSet = useSettings(s => s.pieceSet);
  useEffect(() => {
    if (scheme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', scheme);
  }, [scheme]);
  useEffect(() => { window.scrollTo(0, 0); }, [route.name]);
  const isLesson = route.name === 'lesson' || route.name === 'daily' || route.name === 'placement';

  return (
    <div className="app">
      <header className="topbar">
        <a href={href('home')} className="brand" aria-label="אקדמיית שחמט – מסך הבית">
          <img src={pieceUrl(pieceSet, 'w', 'n')} alt="" width={34} height={34} />
          <span>אקדמיית שחמט</span>
        </a>
        <nav className="topnav" aria-label="ניווט ראשי">
          <a href={href('home')} aria-current={route.name === 'home' ? 'page' : undefined}><Icon name="home" /><span>בית</span></a>
          <a href={href('progress')} aria-current={route.name === 'progress' ? 'page' : undefined}><Icon name="trophy" /><span>התקדמות</span></a>
          <a href={href('settings')} aria-current={route.name === 'settings' ? 'page' : undefined}><Icon name="gear" /><span>הגדרות</span></a>
          <a href={href('about')} aria-current={route.name === 'about' ? 'page' : undefined}><Icon name="info" /><span>אודות</span></a>
        </nav>
      </header>
      <main className={`main${isLesson ? ' main-lesson' : ''}`}>
        {route.name === 'home' && <Home />}
        {route.name === 'board' && <BoardLab />}
        {route.name === 'play' && <Play />}
        {route.name === 'review' && <Review />}
        {route.name === 'progress' && <ProgressScreen />}
        {route.name === 'daily' && <DailyScreen />}
        {route.name === 'placement' && <PlacementScreen />}
        {route.name === 'course' && <CourseScreen id={route.id} />}
        {route.name === 'lesson' && <LessonScreen id={route.id} step={route.step} />}
        {route.name === 'settings' && <Settings />}
        {route.name === 'about' && <About />}
      </main>
      <AchievementToasts />
    </div>
  );
}
