import { useEffect } from 'react';
import { href, useRoute } from './router';
import { useSettings } from './settings';
import { Home } from '../ui/screens/Home';
import { BoardLab } from '../ui/screens/BoardLab';
import { Settings } from '../ui/screens/Settings';
import { About } from '../ui/screens/About';
import { Icon } from '../ui/components/Icon';
import { PIECE_IMG } from '../ui/board/pieceImages';

export function App() {
  const route = useRoute();
  const scheme = useSettings(s => s.colorScheme);
  useEffect(() => {
    if (scheme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', scheme);
  }, [scheme]);
  useEffect(() => { window.scrollTo(0, 0); }, [route.name]);

  return (
    <div className="app">
      <header className="topbar">
        <a href={href('home')} className="brand" aria-label="אקדמיית שחמט – מסך הבית">
          <img src={PIECE_IMG.wn} alt="" width={32} height={32} />
          <span>אקדמיית שחמט</span>
        </a>
        <nav className="topnav" aria-label="ניווט ראשי">
          <a href={href('home')} aria-current={route.name === 'home' ? 'page' : undefined}><Icon name="home" /><span>בית</span></a>
          <a href={href('settings')} aria-current={route.name === 'settings' ? 'page' : undefined}><Icon name="gear" /><span>הגדרות</span></a>
          <a href={href('about')} aria-current={route.name === 'about' ? 'page' : undefined}><Icon name="info" /><span>אודות</span></a>
        </nav>
      </header>
      <main className="main">
        {route.name === 'home' && <Home />}
        {route.name === 'board' && <BoardLab />}
        {route.name === 'settings' && <Settings />}
        {route.name === 'about' && <About />}
      </main>
    </div>
  );
}
