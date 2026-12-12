import { useRef, useState, type CSSProperties, type RefObject } from 'react';
import type { Heat } from '../lib/time';
import { countdown, shortDate } from '../lib/time';
import { stickerById } from '../lib/fun';
import type { Profile, Task, TaskComment } from '../lib/types';

const PIN_COLORS = ['#e63946', '#2a6fdb', '#2a9d5c', '#f4a261', '#8e44ad', '#111'];

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function Watermark({ text, style }: { text: string; style: Profile['watermark_style'] }) {
  if (!text) return null;
  if (style === 'stamp') return <div className="wm stamp" aria-hidden>{text}</div>;
  if (style === 'signature') return <div className="wm signature" aria-hidden>{text}</div>;
  const line = `${text} · `.repeat(6);
  return (
    <div className="wm diagonal" aria-hidden>
      {[-10, 18, 46, 74, 102].map((top) => (
        <span key={top} style={{ top: `${top}%` }}>{line}</span>
      ))}
    </div>
  );
}

function Fire({ big }: { big: boolean }) {
  const embers = big ? 14 : 8;
  return (
    <>
      <div className="smoke" aria-hidden>
        {[0, 1.2, 2.4].map((d, i) => (
          <i key={i} style={{ '--delay': `${d}s`, '--dx': `${(i - 1) * 25}px` } as CSSProperties} />
        ))}
      </div>
      <div className="fire" aria-hidden>
        {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="flame" />)}
      </div>
      <div className="embers" aria-hidden>
        {Array.from({ length: embers }, (_, i) => (
          <span
            key={i}
            className="ember"
            style={{
              left: `${(i * 37) % 100}%`,
              '--d': `${1.6 + ((i * 7) % 10) / 6}s`,
              '--delay': `${(i * 0.37) % 2.4}s`,
              '--dx': `${((i * 13) % 40) - 20}px`,
            } as CSSProperties}
          />
        ))}
      </div>
    </>
  );
}

interface Props {
  task: Task;
  owner: Profile | undefined;
  heat: Heat;
  now: number;
  comments?: TaskComment[];
  pendingComplete?: boolean;
  boardRef?: RefObject<HTMLDivElement | null>;
  onOpen?: () => void;
  onInfo?: (hover: boolean | 'toggle') => void;
  onMove?: (x: number, y: number) => void;
  peeling?: boolean;
  static?: boolean;
  style?: CSSProperties;
}

export function StickyNote(p: Props) {
  const { task, owner, heat, now } = p;
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ px: number; py: number; moved: boolean } | null>(null);

  const color = owner?.note_color ?? '#ffe66d';
  const pin = PIN_COLORS[hash(task.owner_id) % PIN_COLORS.length];
  const x = drag?.x ?? task.x;
  const y = drag?.y ?? task.y;

  const onPointerDown = (e: React.PointerEvent) => {
    if (p.static || e.button !== 0) return;
    start.current = { px: e.clientX, py: e.clientY, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s || !p.boardRef?.current) return;
    if (!s.moved && Math.hypot(e.clientX - s.px, e.clientY - s.py) < 6) return;
    s.moved = true;
    const r = p.boardRef.current.getBoundingClientRect();
    setDrag({
      x: Math.min(96, Math.max(4, ((e.clientX - r.left) / r.width) * 100)),
      y: Math.min(94, Math.max(6, ((e.clientY - r.top) / r.height) * 100)),
    });
  };
  const onPointerUp = () => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if (s.moved && drag) {
      p.onMove?.(drag.x, drag.y);
      // keep showing the dropped spot until fresh data arrives
      setTimeout(() => setDrag(null), 900);
    } else {
      p.onOpen?.();
    }
  };

  const stuck = (p.comments ?? []).filter((c) => c.sticker).slice(-6);
  const cls = [
    'note-wrap',
    task.status === 'active' ? `heat-${heat}` : `status-${task.status}`,
    drag ? 'dragging' : '',
    p.peeling ? 'peeling' : '',
  ].join(' ');
  const burning = task.status === 'active' && (heat === 'burning' || heat === 'inferno');

  return (
    <div
      className={cls}
      data-task={task.id}
      style={{ left: `${x}%`, top: `${y}%`, '--c': color, '--tilt': `${task.tilt}deg`, '--pin': pin, ...p.style } as CSSProperties}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { start.current = null; setDrag(null); }}
      role={p.static ? undefined : 'button'}
      aria-label={`${task.brief} by ${owner?.display_name ?? 'someone'}`}
      tabIndex={p.static ? undefined : 0}
      onKeyDown={(e) => { if (e.key === 'Enter') p.onOpen?.(); }}
    >
      <div className="pin" />
      <div className="note">
        <Watermark text={owner?.watermark || owner?.display_name || ''} style={owner?.watermark_style ?? 'diagonal'} />
        {p.onInfo && (
          <button
            className="info"
            aria-label="Details, comments and roasts"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); p.onInfo?.('toggle'); }}
            onMouseEnter={() => p.onInfo?.(true)}
            onMouseLeave={() => p.onInfo?.(false)}
          >
            i
          </button>
        )}
        <h3 className="brief">{task.brief}</h3>
        <p className="desc">{task.description}</p>
        <div className="due">
          <span>⏰ {shortDate(task.deadline)}</span>
          {task.status === 'active' && <b>{countdown(task.deadline, now)}</b>}
        </div>
        {task.status === 'active' && p.pendingComplete && <div className="stamp review">UNDER REVIEW 🔍</div>}
        {task.status === 'approved' && <div className="stamp approved">APPROVED ✓<br />peel me!</div>}
        {task.status === 'closed' && <div className="stamp approved">DONE ✓</div>}
      </div>
      {Array.from({ length: Math.min(task.extensions, 3) }, (_, i) => (
        <div key={i} className="bandaid" style={{ top: `${22 + i * 22}%`, rotate: `${-30 + i * 25}deg` }} title="Extension" />
      ))}
      {stuck.map((c) => {
        const h = hash(c.id);
        return (
          <span key={c.id} className="stuck" style={{ left: `${8 + (h % 78)}%`, top: `${12 + ((h >> 8) % 70)}%`, rotate: `${(h % 50) - 25}deg` }}>
            {stickerById(c.sticker)?.emoji}
          </span>
        );
      })}
      {burning && <Fire big={heat === 'inferno'} />}
    </div>
  );
}
