import { useEffect, useState, type CSSProperties } from 'react';
import { api } from './lib/api';
import { StoreProvider, useStore } from './lib/store';
import { canDecide } from './lib/rules';
import { heatOf } from './lib/time';
import { NOTE_COLORS, CHEERS, pick } from './lib/fun';
import { confetti } from './lib/fx';
import type { Profile } from './lib/types';
import { APP_TITLE, AuthScreen } from './components/AuthScreen';
import { Board } from './components/Board';
import { Composer } from './components/Composer';
import { NoteDetail } from './components/NoteDetail';
import { AdminPanel, Inbox, Jar, Leaderboard, NewWall, ProfileEdit } from './components/Panels';

export default function App() {
  const [me, setMe] = useState<Profile | null | undefined>(undefined);

  useEffect(() => {
    api.currentUser().then(setMe).catch(() => setMe(null));
    return api.onAuthChange(setMe);
  }, []);

  if (me === undefined) return <div className="auth cork" />;
  if (!me) return <AuthScreen onAuthed={setMe} />;
  return (
    <StoreProvider me={me}>
      <Main />
    </StoreProvider>
  );
}

type Panel = null | 'compose' | 'admin' | 'inbox' | 'leaders' | 'newWall' | 'profile' | 'jar';

function Main() {
  const { snap, me, now, run } = useStore();
  const [wallId, setWallId] = useState<string | null>(() => localStorage.getItem('rw-last-wall'));
  const [panel, setPanel] = useState<Panel>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [peeling, setPeeling] = useState<string | null>(null);

  const wall = snap.walls.find((w) => w.id === wallId) ?? snap.walls[0];
  useEffect(() => {
    if (wall) localStorage.setItem('rw-last-wall', wall.id);
  }, [wall]);

  const inboxCount = snap.requests.filter((r) => r.status === 'pending' && canDecide(me, snap.tasks.find((t) => t.id === r.task_id))).length;
  const myFires = snap.tasks.filter((t) => t.owner_id === me.id && t.status === 'active' && ['burning', 'inferno'].includes(heatOf(t, now))).length;

  const peel = async (id: string) => {
    setDetail(null);
    setPeeling(id);
    confetti(NOTE_COLORS.map((c) => c.hex));
    await new Promise((r) => setTimeout(r, 1300));
    await run(() => api.peelTask(id), pick(CHEERS));
    setPeeling(null);
  };

  return (
    <div className="app">
      <header className="plank wood">
        <h1>
          {APP_TITLE}
          <small>{myFires > 0 ? `🔥 ${myFires} of your notes ${myFires === 1 ? 'is' : 'are'} on fire. Just saying.` : 'Stick it. Do it. Or get roasted. 🍅'}</small>
        </h1>
        <div className="tools">
          {api.mode === 'demo' && <span className="demo-ribbon">Demo mode</span>}
          {(me.is_approver || me.is_admin) && (
            <button className="btn" onClick={() => setPanel('inbox')}>
              🧑‍⚖️<span className="lbl"> Verdicts</span>{inboxCount > 0 && <span className="badge">{inboxCount}</span>}
            </button>
          )}
          <button className="btn" onClick={() => setPanel('leaders')}>🏆<span className="lbl"> Fame & Shame</span></button>
          {me.is_admin && <button className="btn" onClick={() => setPanel('admin')}>🛠️<span className="lbl"> Admin</span></button>}
          <button className="me-chip" onClick={() => setPanel('profile')} style={{ '--c': me.note_color } as CSSProperties}>
            <i /> {me.display_name}
          </button>
          <button className="btn ghost" onClick={() => api.signOut()} title="Sign out">🚪</button>
        </div>
      </header>

      <nav className="tabs" aria-label="Walls">
        {snap.walls.map((w) => (
          <button key={w.id} className={`tab${w.id === wall?.id ? ' on' : ''}`} onClick={() => setWallId(w.id)}>
            {w.emoji} {w.name}
            <span className="cnt">{snap.tasks.filter((t) => t.wall_id === w.id && t.status !== 'closed').length}</span>
          </button>
        ))}
        <button className="tab add" onClick={() => setPanel('newWall')}>＋ New wall</button>
      </nav>

      <main className="frame wood">
        {wall ? (
          <Board
            wall={wall}
            peeling={peeling}
            onOpen={setDetail}
            onCompose={() => setPanel('compose')}
            onJar={() => setPanel('jar')}
          />
        ) : (
          <div className="board-scroll">
            <div className="board cork">
              <div className="empty-hint" style={{ pointerEvents: 'auto' }}>
                No walls yet. Every great wall starts with one brick. 🧱
                <br />
                <button className="btn primary" style={{ marginTop: '1rem' }} onClick={() => setPanel('newWall')}>Build the first wall</button>
              </div>
            </div>
          </div>
        )}
      </main>

      {panel === 'compose' && wall && (
        <Composer
          wallId={wall.id}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'admin' && <AdminPanel onClose={() => setPanel(null)} />}
      {panel === 'inbox' && <Inbox onClose={() => setPanel(null)} onOpen={(id) => { setPanel(null); const t = snap.tasks.find((x) => x.id === id); if (t) setWallId(t.wall_id); setDetail(id); }} />}
      {panel === 'leaders' && <Leaderboard onClose={() => setPanel(null)} />}
      {panel === 'newWall' && <NewWall onClose={() => setPanel(null)} onCreated={(id) => { setWallId(id); setPanel(null); }} />}
      {panel === 'profile' && <ProfileEdit onClose={() => setPanel(null)} />}
      {panel === 'jar' && wall && <Jar wallId={wall.id} onClose={() => setPanel(null)} />}
      {detail && <NoteDetail taskId={detail} onClose={() => setDetail(null)} onPeel={(id) => { void peel(id); }} />}
    </div>
  );
}
