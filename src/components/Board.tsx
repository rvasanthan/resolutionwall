import { useRef, useState, type CSSProperties } from 'react';
import { api } from '../lib/api';
import { useStore } from '../lib/store';
import { heatOf, countdown, shortDate } from '../lib/time';
import { HEAT_LABEL, stickerById } from '../lib/fun';
import type { Task, Wall } from '../lib/types';
import { StickyNote } from './StickyNote';

interface Props {
  wall: Wall;
  peeling: string | null;
  onOpen: (taskId: string) => void;
  onCompose: () => void;
  onJar: () => void;
}

export function Board({ wall, peeling, onOpen, onCompose, onJar }: Props) {
  const { snap, me, now, profileById, run } = useStore();
  const boardRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ id: string; pinned: boolean } | null>(null);

  const tasks = snap.tasks.filter((t) => t.wall_id === wall.id && (t.status !== 'closed' || t.id === peeling));
  const closedCount = snap.tasks.filter((t) => t.wall_id === wall.id && t.status === 'closed').length;
  const owner = profileById(wall.owner_id);

  const onInfo = (id: string) => (hover: boolean | 'toggle') => {
    if (hover === 'toggle') setTip((t) => (t?.id === id && t.pinned ? null : { id, pinned: true }));
    else if (hover) setTip((t) => (t?.pinned ? t : { id, pinned: false }));
    else setTip((t) => (t?.pinned ? t : null));
  };

  const tipTask = tip ? tasks.find((t) => t.id === tip.id) : undefined;

  return (
    <div className="board-scroll">
      <div className="board cork" ref={boardRef} onClick={(e) => { if (e.target === e.currentTarget) setTip(null); }}>
        <div className="wall-card">
          {wall.emoji} {wall.name}
          <small>started by {owner?.display_name ?? 'someone'} · {tasks.filter((t) => t.status === 'active').length} notes up</small>
        </div>

        {tasks.length === 0 && (
          <div className="empty-hint">
            This wall is suspiciously clean. 🧐<br />Grab a note from the pad →
          </div>
        )}

        {tasks.map((t) => (
          <StickyNote
            key={t.id}
            task={t}
            owner={profileById(t.owner_id)}
            heat={heatOf(t, now)}
            now={now}
            comments={snap.comments.filter((c) => c.task_id === t.id)}
            pendingComplete={snap.requests.some((r) => r.task_id === t.id && r.kind === 'complete' && r.status === 'pending')}
            boardRef={boardRef}
            onOpen={() => { setTip(null); onOpen(t.id); }}
            onInfo={onInfo(t.id)}
            onMove={(x, y) => run(() => api.moveTask(t.id, x, y, t.tilt))}
            peeling={peeling === t.id}
          />
        ))}

        {tipTask && <NoteTip task={tipTask} onClose={() => setTip(null)} />}

        <button className="pad" onClick={onCompose} style={{ '--c': me.note_color } as CSSProperties} aria-label="Write a new sticky note">
          <div className="sheet" />
          <div className="sheet" />
          <div className="sheet" />
          <div className="sheet"><div><span>✍️</span>New note</div></div>
        </button>

        <button className="jar-btn" onClick={onJar} aria-label="Jar of finished notes" title="Jar of finished notes">
          🫙{closedCount > 0 && <span className="badge">{closedCount}</span>}
        </button>
      </div>
    </div>
  );
}

function NoteTip({ task, onClose }: { task: Task; onClose: () => void }) {
  const { snap, now, profileById } = useStore();
  const comments = snap.comments.filter((c) => c.task_id === task.id);
  const remarks = comments.filter((c) => c.kind !== 'roast');
  const roasts = comments.filter((c) => c.kind === 'roast');
  const below = task.y < 55;
  const style: CSSProperties = {
    left: `${Math.min(80, Math.max(20, task.x))}%`,
    top: below ? `calc(${task.y}% + 105px)` : `calc(${task.y}% - 105px)`,
    transform: below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
  };
  const line = (c: (typeof comments)[number]) => (
    <div key={c.id} className={`c ${c.kind}`}>
      {stickerById(c.sticker)?.emoji} <b>{profileById(c.author_id)?.display_name ?? '?'}:</b> {c.body || (c.gif_url ? '[GIF]' : '')}
    </div>
  );
  return (
    <div className="tip paper" style={style} onClick={(e) => e.stopPropagation()} onMouseLeave={onClose}>
      <h4>📝 Description</h4>
      <p>{task.description || <i className="muted">No description. Mysterious.</i>}</p>
      <p className="muted">
        ⏰ {shortDate(task.deadline)} ({countdown(task.deadline, now)}) · 🔒 close by {shortDate(task.close_by)}
        {task.status === 'active' && <> · {HEAT_LABEL[heatOf(task, now)]}</>}
      </p>
      <h4>💬 Comments ({remarks.length})</h4>
      {remarks.length ? remarks.slice(-5).map(line) : <p className="muted">Nothing yet.</p>}
      <h4>🍅 Criticism ({roasts.length})</h4>
      {roasts.length ? roasts.slice(-5).map(line) : <p className="muted">No roasts. Yet.</p>}
    </div>
  );
}
