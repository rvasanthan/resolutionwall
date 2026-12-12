import { useState, type CSSProperties } from 'react';
import { api } from '../lib/api';
import { useStore } from '../lib/store';
import { fromLocalInput, toLocalInput } from '../lib/time';
import type { Task } from '../lib/types';

const DAY = 86400_000;
const QUICK = [
  { label: 'Tomorrow', ms: DAY },
  { label: '3 days', ms: 3 * DAY },
  { label: '1 week', ms: 7 * DAY },
  { label: '2 weeks', ms: 14 * DAY },
  { label: '1 month', ms: 30 * DAY },
  { label: '3 months', ms: 91 * DAY },
];
const GRACE = [
  { label: 'Same as deadline', ms: 0 },
  { label: '+1 day', ms: DAY },
  { label: '+3 days', ms: 3 * DAY },
  { label: '+1 week', ms: 7 * DAY },
];

/** Finds a roomy spot on the board that is not already covered by a note. */
function freeSpot(existing: Task[]): { x: number; y: number } {
  let best = { x: 50, y: 50, d: -1 };
  for (let i = 0; i < 40; i++) {
    const x = 12 + Math.random() * 72;
    const y = 26 + Math.random() * 58;
    const d = Math.min(...existing.map((t) => Math.hypot(t.x - x, (t.y - y) * 1.4)), 999);
    if (d > best.d) best = { x, y, d };
  }
  return best;
}

export function Composer({ wallId, onClose }: { wallId: string; onClose: (createdId?: string) => void }) {
  const { me, snap, run } = useStore();
  const [brief, setBrief] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState(toLocalInput(new Date(Date.now() + 7 * DAY)));
  const [grace, setGrace] = useState(DAY);
  const [closeBy, setCloseBy] = useState<string | null>(null);
  const [err, setErr] = useState('');

  const closeValue = closeBy ?? toLocalInput(new Date(new Date(deadline).getTime() + grace));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const dl = new Date(deadline).getTime();
    const cb = new Date(closeValue).getTime();
    if (!(dl > Date.now())) return setErr('The deadline has to be in the future. No time travel. ⏳');
    if (cb < dl) return setErr('"Close by" cannot be before the deadline.');
    const spot = freeSpot(snap.tasks.filter((t) => t.wall_id === wallId && t.status !== 'closed'));
    let id: string | undefined;
    const ok = await run(async () => {
      id = await api.createTask({
        wall_id: wallId,
        brief: brief.trim(),
        description: description.trim(),
        deadline: fromLocalInput(deadline),
        close_by: fromLocalInput(closeValue),
        x: spot.x,
        y: spot.y,
        tilt: Math.round((Math.random() * 10 - 5) * 10) / 10,
      });
    }, 'Stuck it on the wall! 📌 Now go do it.');
    if (ok) onClose(id);
  };

  return (
    <div className="backdrop" onClick={() => onClose()}>
      <form
        className="modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        style={{
          background: `linear-gradient(180deg, rgba(0,0,0,.06) 0 3.2rem, transparent 3.6rem), repeating-linear-gradient(180deg, transparent 0 1.75rem, rgba(0,0,0,.07) 1.75rem 1.8rem), ${me.note_color}`,
          boxShadow: '0 14px 40px rgba(0,0,0,.5)',
          borderBottomRightRadius: '120px 10px',
        } as CSSProperties}
      >
        <button type="button" className="close" onClick={() => onClose()} aria-label="Close">×</button>
        <h2>✍️ New sticky note</h2>
        <label className="field">
          <span>Brief — what's the task?</span>
          <input className="input" required maxLength={80} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="e.g. Run a 5K" autoFocus />
        </label>
        <label className="field">
          <span>Description</span>
          <textarea className="input" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="The details, the why, the excuses you will not accept from yourself…" />
        </label>
        <div className="field">
          <span>Duration / deadline</span>
          <div className="chips">
            {QUICK.map((q) => (
              <button type="button" key={q.label} className="chip" onClick={() => { setDeadline(toLocalInput(new Date(Date.now() + q.ms))); setCloseBy(null); }}>
                {q.label}
              </button>
            ))}
          </div>
          <input className="input" type="datetime-local" required value={deadline} onChange={(e) => { setDeadline(e.target.value); setCloseBy(null); }} aria-label="Deadline" />
          <small>Before this the note glows. After it, the note catches fire. 🔥</small>
        </div>
        <div className="field">
          <span>When should this task be closed?</span>
          <div className="chips">
            {GRACE.map((g) => (
              <button type="button" key={g.label} className={`chip${closeBy === null && grace === g.ms ? ' on' : ''}`} onClick={() => { setGrace(g.ms); setCloseBy(null); }}>
                {g.label}
              </button>
            ))}
          </div>
          <input className="input" type="datetime-local" required value={closeValue} onChange={(e) => setCloseBy(e.target.value)} aria-label="Close by" />
          <small>The date the note should be signed off and peeled. Miss it and the note goes into total meltdown.</small>
        </div>
        {err && <p className="error">{err}</p>}
        <div className="row">
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={() => onClose()}>Never mind</button>
          <button className="btn primary">Stick it on the wall 📌</button>
        </div>
      </form>
    </div>
  );
}
