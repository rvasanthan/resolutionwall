import { useEffect, useState, type CSSProperties } from 'react';
import { api } from '../lib/api';
import { NOTE_COLORS } from '../lib/fun';
import type { Profile, Task, WatermarkStyle } from '../lib/types';
import { StickyNote } from './StickyNote';

export const APP_TITLE = 'The Great Wall of Vinaygam Brothers';

export function LookPicker(props: {
  name: string;
  color: string;
  watermark: string;
  style: WatermarkStyle;
  onChange: (patch: { color?: string; watermark?: string; style?: WatermarkStyle }) => void;
}) {
  const fake: Task = {
    id: 'preview', wall_id: '', owner_id: 'preview', brief: 'Your note looks like this',
    description: 'Your watermark goes on every note you stick up.', deadline: new Date(Date.now() + 5 * 86400_000).toISOString(),
    close_by: new Date(Date.now() + 6 * 86400_000).toISOString(), status: 'active', x: 50, y: 50, tilt: -3,
    extensions: 0, created_at: new Date().toISOString(), closed_at: null,
  };
  const owner = {
    note_color: props.color,
    watermark: props.watermark || props.name,
    watermark_style: props.style,
    display_name: props.name,
  } as Profile;
  return (
    <>
      <div className="preview-note">
        <StickyNote task={fake} owner={owner} heat="calm" now={Date.now()} static />
      </div>
      <div className="field">
        <span>Your sticky-note colour</span>
        <div className="swatches">
          {NOTE_COLORS.map((c) => (
            <button
              type="button"
              key={c.hex}
              title={c.name}
              aria-label={c.name}
              className={`swatch${props.color === c.hex ? ' on' : ''}`}
              style={{ '--c': c.hex } as CSSProperties}
              onClick={() => props.onChange({ color: c.hex })}
            />
          ))}
        </div>
      </div>
      <div className="field">
        <span>Your name watermark</span>
        <input className="input" aria-label="Your name watermark" maxLength={24} value={props.watermark} placeholder={props.name || 'e.g. Vasanth'} onChange={(e) => props.onChange({ watermark: e.target.value })} />
        <div className="chips">
          {(['diagonal', 'stamp', 'signature'] as const).map((s) => (
            <button type="button" key={s} className={`chip${props.style === s ? ' on' : ''}`} onClick={() => props.onChange({ style: s })}>
              {s === 'diagonal' ? '↗ Repeating' : s === 'stamp' ? '🔴 Rubber stamp' : '✍️ Signature'}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

export function AuthScreen({ onAuthed }: { onAuthed: (p: Profile) => void }) {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [open, setOpen] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [color, setColor] = useState(NOTE_COLORS[0].hex);
  const [watermark, setWatermark] = useState('');
  const [style, setStyle] = useState<WatermarkStyle>('diagonal');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    api.isSignupOpen().then(setOpen).catch(() => setOpen(false));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const p =
        mode === 'in'
          ? await api.signIn(email, password)
          : await api.signUp({ email, password, display_name: name, note_color: color, watermark: watermark || name, watermark_style: style });
      onAuthed(p);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth cork">
      <span className="deco" style={{ left: '6%', top: '12%', fontSize: '3rem', rotate: '-14deg' }}>📌</span>
      <span className="deco" style={{ right: '8%', bottom: '10%', fontSize: '3.5rem', rotate: '12deg' }}>🔥</span>
      <div>
        <div className="title">
          {APP_TITLE}
          <small>Stick it. Do it. Or get roasted. 🍅</small>
        </div>
        <form className="auth-card paper" onSubmit={submit}>
          <div className="switcher">
            <button type="button" className={`btn${mode === 'in' ? ' primary' : ''}`} onClick={() => setMode('in')}>Sign in</button>
            <button type="button" className={`btn${mode === 'up' ? ' primary' : ''}`} onClick={() => setMode('up')}>Sign up</button>
          </div>

          {mode === 'up' && (
            <p style={{ margin: '0 0 .8rem' }}>
              Sign-up window:{' '}
              {open === null ? '…' : <span className={`sign ${open ? 'open' : 'closed'}`}>{open ? 'OPEN' : 'CLOSED'}</span>}
              {open === false && <><br /><small className="muted">The admin has closed sign-ups. Only existing members can sign in.</small></>}
            </p>
          )}

          {mode === 'up' && (
            <label className="field">
              <span>Your name</span>
              <input className="input" required maxLength={24} value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
            </label>
          )}
          <label className="field">
            <span>Email</span>
            <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </label>
          <label className="field">
            <span>Password</span>
            <input className="input" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
          </label>

          {mode === 'up' && (
            <LookPicker
              name={name}
              color={color}
              watermark={watermark}
              style={style}
              onChange={(p) => {
                if (p.color) setColor(p.color);
                if (p.watermark !== undefined) setWatermark(p.watermark);
                if (p.style) setStyle(p.style);
              }}
            />
          )}

          {err && <p className="error">{err}</p>}
          <button className="btn primary" style={{ width: '100%', fontSize: '1.4rem' }} disabled={busy}>
            {busy ? 'Sticking…' : mode === 'in' ? 'Enter the wall →' : 'Join the wall →'}
          </button>
          {api.mode === 'demo' && (
            <p className="muted" style={{ fontSize: '.9rem', marginBottom: 0 }}>
              Demo mode: everything is saved in this browser only. Connect Supabase to share the wall with everyone.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
