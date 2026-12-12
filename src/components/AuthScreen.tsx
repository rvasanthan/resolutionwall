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
  const [mode, setMode] = useState<'in' | 'up' | 'google'>('in');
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

  const google = async () => {
    setErr('');
    setBusy(true);
    try {
      const r = await api.signInWithGoogle();
      if (r.profile) return onAuthed(r.profile);
      // New here: pick a colour and watermark before joining.
      setName(r.suggestedName.slice(0, 24));
      setMode('google');
    } catch (e) {
      console.error(e);
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const cancelGoogle = async () => {
    await api.cancelSignUp();
    setMode('up');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const p =
        mode === 'in'
          ? await api.signIn(email, password)
          : mode === 'google'
          ? await api.finishSignUp({ display_name: name, note_color: color, watermark: watermark || name, watermark_style: style })
          : await api.signUp({ email, password, display_name: name, note_color: color, watermark: watermark || name, watermark_style: style });
      onAuthed(p);
    } catch (e) {
      console.error(e);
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
          {mode === 'google' ? (
            <p style={{ margin: '0 0 .8rem', fontFamily: 'var(--hand)', fontSize: '1.3rem', fontWeight: 700 }}>
              Almost in! Pick your note colour and watermark. ✨
            </p>
          ) : (
          <div className="switcher">
            <button type="button" className={`btn${mode === 'in' ? ' primary' : ''}`} onClick={() => setMode('in')}>Sign in</button>
            <button type="button" className={`btn${mode === 'up' ? ' primary' : ''}`} onClick={() => setMode('up')}>Sign up</button>
          </div>
          )}

          {mode !== 'in' && (
            <p style={{ margin: '0 0 .8rem' }}>
              Sign-up window:{' '}
              {open === null ? '…' : <span className={`sign ${open ? 'open' : 'closed'}`}>{open ? 'OPEN' : 'CLOSED'}</span>}
              {open === false && <><br /><small className="muted">The admin has closed sign-ups. Only existing members can sign in.</small></>}
            </p>
          )}

          {mode !== 'in' && (
            <label className="field">
              <span>Your name</span>
              <input className="input" required maxLength={24} value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
            </label>
          )}
          {mode !== 'google' && (<>
          <label className="field">
            <span>Email</span>
            <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </label>
          <label className="field">
            <span>Password</span>
            <input className="input" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
          </label>
          </>)}

          {mode !== 'in' && (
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
          {mode === 'google' && (
            <button type="button" className="btn ghost" style={{ width: '100%', marginTop: '.4rem' }} onClick={cancelGoogle}>
              Cancel
            </button>
          )}
          {mode !== 'google' && api.googleAvailable && (
            <>
              <div className="or"><span>or</span></div>
              <button type="button" className="btn google" style={{ width: '100%' }} onClick={google} disabled={busy}>
                <GoogleG /> {mode === 'in' ? 'Sign in with Google' : 'Sign up with Google'}
              </button>
            </>
          )}
          {api.mode === 'demo' && (
            <p className="muted" style={{ fontSize: '.9rem', marginBottom: 0 }}>
              Demo mode: everything is saved in this browser only. Connect Firebase to share the wall with everyone.
            </p>
          )}
        </form>
        <p style={{ textAlign: 'center', fontSize: '.75rem', color: 'rgba(40,20,5,.55)', marginTop: '.6rem' }}>version {__BUILD__}</p>
      </div>
    </div>
  );
}

function GoogleG() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden style={{ verticalAlign: '-4px', marginRight: '.4rem' }}>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
