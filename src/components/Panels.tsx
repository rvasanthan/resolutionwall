import { useState, type CSSProperties, type ReactNode } from 'react';
import { api } from '../lib/api';
import { useStore } from '../lib/store';
import { canDecide } from '../lib/rules';
import { ago, shortDate } from '../lib/time';
import { WALL_EMOJIS, scoreboard } from '../lib/fun';
import { StickyNote } from './StickyNote';
import { LookPicker } from './AuthScreen';

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal paper" style={wide ? { width: 'min(900px, 100%)' } : undefined} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <button className="close" onClick={onClose} aria-label="Close">×</button>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function AdminPanel({ onClose }: { onClose: () => void }) {
  const { snap, me, run } = useStore();
  const open = snap.settings.signup_open;
  return (
    <Modal title="🛠️ Admin desk" onClose={onClose}>
      <div className="hanging-sign">
        <div className="strings" />
        <button className={open ? 'open' : 'closed'} onClick={() => run(() => api.setSignupOpen(!open), open ? 'Sign-up window CLOSED. 🔒 Members only now.' : 'Sign-up window OPEN! 🚪 Tell everyone to join.')}>
          SIGN-UPS {open ? 'OPEN' : 'CLOSED'}
        </button>
        <p className="muted" style={{ marginTop: '.8rem' }}>
          {open ? 'Anyone can sign up right now. Flip the sign to close the window.' : 'Nobody new can sign up. Existing members can still sign in.'}
        </p>
      </div>
      <div className="section-title">Approvers</div>
      <p className="muted" style={{ marginTop: 0 }}>Approvers check that a task is really done before its owner can peel it, and decide on extension requests. They can't approve their own notes.</p>
      {snap.profiles.map((p) => (
        <div key={p.id} className="user-row">
          <i style={{ '--c': p.note_color } as CSSProperties} />
          <div className="who">
            <b>{p.display_name}</b> {p.is_admin && <span className="chip">admin</span>}
            <div className="muted" style={{ fontSize: '.85rem' }}>{p.email}</div>
          </div>
          <label className="toggle">
            <input type="checkbox" checked={p.is_approver} disabled={p.id === me.id && p.is_admin} onChange={(e) => run(() => api.setApprover(p.id, e.target.checked), e.target.checked ? `${p.display_name} is now an approver 🧑‍⚖️` : `${p.display_name} is no longer an approver`)} />
            Approver
          </label>
        </div>
      ))}
    </Modal>
  );
}

export function Inbox({ onClose, onOpen }: { onClose: () => void; onOpen: (taskId: string) => void }) {
  const { snap, me, now, profileById } = useStore();
  const items = snap.requests.filter((r) => r.status === 'pending' && canDecide(me, snap.tasks.find((t) => t.id === r.task_id)));
  return (
    <Modal title="🧑‍⚖️ Waiting for your verdict" onClose={onClose}>
      {items.length === 0 && <p>All clear. Nothing to judge. Go grab a coffee. ☕</p>}
      {items.map((r) => {
        const t = snap.tasks.find((x) => x.id === r.task_id)!;
        return (
          <div key={r.id} className="req">
            <b>{t.brief}</b> <span className="muted">· {profileById(t.owner_id)?.display_name} · {ago(r.created_at, now)}</span>
            <div>{r.kind === 'complete' ? '✅ Says it is done' : `🙏 Wants more time until ${shortDate(r.new_deadline!)}`}{r.note && <> — “{r.note}”</>}</div>
            <button className="btn" style={{ marginTop: '.3rem' }} onClick={() => onOpen(t.id)}>Inspect the note →</button>
          </div>
        );
      })}
    </Modal>
  );
}

export function Leaderboard({ onClose }: { onClose: () => void }) {
  const { snap, now } = useStore();
  const rows = scoreboard(snap.profiles, snap.tasks, snap.comments, now);
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="chalk" onClick={(e) => e.stopPropagation()}>
        <button className="close" style={{ position: 'absolute', top: 6, right: 10, border: 0, background: 'none', fontSize: '1.6rem', color: '#fff' }} onClick={onClose} aria-label="Close">×</button>
        <h2>🏆 Hall of Fame (and Shame)</h2>
        <table>
          <thead>
            <tr><th>#</th><th>Who</th><th className="num">Done</th><th className="num">🔥</th><th className="num">🩹</th><th className="num">🍅 thrown</th><th className="num">Pts</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.profile.id}>
                <td>{i === 0 ? '👑' : i + 1}</td>
                <td>{r.profile.display_name}<div style={{ fontSize: '1rem', opacity: .8 }}>{r.title}</div></td>
                <td className="num">{r.done}</td>
                <td className="num">{r.burning}</td>
                <td className="num">{r.extensions}</td>
                <td className="num">{r.roastsGiven}</td>
                <td className="num"><b>{r.points}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ fontSize: '1rem', opacity: .75, marginBottom: 0 }}>+10 per finished note, +5 if on time, −5 per note on fire, −2 per extension, +1 per roast (max 10).</p>
      </div>
    </div>
  );
}

export function NewWall({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { run } = useStore();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState(WALL_EMOJIS[0]);
  return (
    <Modal title="🧱 Build a new wall" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          let id = '';
          if (await run(async () => { id = await api.createWall(name.trim(), emoji); }, 'Fresh wall built! 🧱')) onCreated(id);
        }}
      >
        <label className="field">
          <span>Wall name</span>
          <input className="input" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Fitness 2027, House chores, Side hustles" autoFocus />
        </label>
        <div className="field">
          <span>Pick an icon</span>
          <div className="sticker-grid">
            {WALL_EMOJIS.map((e) => (
              <button type="button" key={e} className={emoji === e ? 'on' : ''} onClick={() => setEmoji(e)}>{e}</button>
            ))}
          </div>
        </div>
        <div className="row"><span className="spacer" /><button className="btn primary">Build it</button></div>
      </form>
    </Modal>
  );
}

export function ProfileEdit({ onClose }: { onClose: () => void }) {
  const { me, run } = useStore();
  const [name, setName] = useState(me.display_name);
  const [color, setColor] = useState(me.note_color);
  const [watermark, setWatermark] = useState(me.watermark);
  const [style, setStyle] = useState(me.watermark_style);
  return (
    <Modal title="🎨 Your look" onClose={onClose}>
      <label className="field">
        <span>Display name</span>
        <input className="input" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <LookPicker name={name} color={color} watermark={watermark} style={style} onChange={(p) => { if (p.color) setColor(p.color); if (p.watermark !== undefined) setWatermark(p.watermark); if (p.style) setStyle(p.style); }} />
      <div className="row">
        <span className="muted">{me.is_admin ? '👑 Admin' : me.is_approver ? '🧑‍⚖️ Approver' : '📌 Member'}</span>
        <span className="spacer" />
        <button className="btn primary" onClick={async () => { if (await run(() => api.updateProfile({ display_name: name.trim() || me.display_name, note_color: color, watermark: watermark.trim(), watermark_style: style }), 'Looking sharp! ✨')) onClose(); }}>
          Save
        </button>
      </div>
    </Modal>
  );
}

export function Jar({ wallId, onClose }: { wallId: string; onClose: () => void }) {
  const { snap, now, profileById } = useStore();
  const done = snap.tasks.filter((t) => t.wall_id === wallId && t.status === 'closed').sort((a, b) => (b.closed_at ?? '').localeCompare(a.closed_at ?? ''));
  return (
    <Modal title="🫙 The jar of finished notes" onClose={onClose} wide>
      {done.length === 0 && <p>Empty jar. Finish something and peel it off the wall to fill it up!</p>}
      <div className="jar-list">
        {done.map((t) => (
          <div key={t.id} style={{ position: 'relative', height: 160 }}>
            <StickyNote task={t} owner={profileById(t.owner_id)} heat="calm" now={now} static style={{ left: '50%', top: '50%', '--size': '150px', cursor: 'default' } as CSSProperties} />
          </div>
        ))}
      </div>
    </Modal>
  );
}
