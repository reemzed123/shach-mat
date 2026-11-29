import { Suspense, lazy, useEffect } from 'react';
import { href, useRoute } from './router';
import { useSettings } from './settings';
import { Home } from '../ui/screens/Home';
import { AchievementToasts } from '../ui/components/AchievementToasts';
import { SpeechNotice } from '../ui/components/SpeechNotice';
import { Icon } from '../ui/components/Icon';
import { pieceUrl } from '../ui/board/pieceSets';

// screens are loaded on demand; the home screen ships in the main bundle
const BoardLab = lazy(() => import('../ui/screens/BoardLab').then(m => ({ default: m.BoardLab })));
const Play = lazy(() => import('../ui/screens/Play').then(m => ({ default: m.Play })));
const Review = lazy(() => import('../ui/screens/Review').then(m => ({ default: m.Review })));
const ProgressScreen = lazy(() => import('../ui/screens/ProgressScreen').then(m => ({ default: m.ProgressScreen })));
const DailyScreen = lazy(() => import('../ui/screens/DailyScreen').then(m => ({ default: m.DailyScreen })));
const PlacementScreen = lazy(() => import('../ui/screens/PlacementScreen').then(m => ({ default: m.PlacementScreen })));
const CourseScreen = lazy(() => import('../ui/screens/CourseScreen').then(m => ({ default: m.CourseScreen })));
const LessonScreen = lazy(() => import('../ui/screens/LessonScreen').then(m => ({ default: m.LessonScreen })));
const Settings = lazy(() => import('../ui/screens/Settings').then(m => ({ default: m.Settings })));
const About = lazy(() => import('../ui/screens/About').then(m => ({ default: m.About })));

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
        <Suspense fallback={<p className="muted loading" role="status">טוען…</p>}>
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
        </Suspense>
      </main>
      <AchievementToasts />
      <SpeechNotice />
    </div>
  );
}
