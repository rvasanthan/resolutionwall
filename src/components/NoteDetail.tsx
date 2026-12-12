import { useRef, useState } from 'react';
import { api } from '../lib/api';
import { useStore } from '../lib/store';
import { canDecide, isOwner } from '../lib/rules';
import { ago, countdown, fromLocalInput, heatOf, shortDate, toLocalInput } from '../lib/time';
import { CHEERS, HEAT_LABEL, ROAST_PROMPTS, STICKERS, pick, stickerById } from '../lib/fun';
import { buzz, throwAt } from '../lib/fx';
import type { CommentKind, TaskRequest } from '../lib/types';
import { StickyNote } from './StickyNote';
import { GifPicker } from './GifPicker';

export function NoteDetail({ taskId, onClose, onPeel }: { taskId: string; onClose: () => void; onPeel: (id: string) => void }) {
  const { snap, me, now, profileById, run } = useStore();
  const task = snap.tasks.find((t) => t.id === taskId);
  const noteRef = useRef<HTMLDivElement>(null);

  const [doneNote, setDoneNote] = useState('');
  const [extendTo, setExtendTo] = useState('');
  const [extendWhy, setExtendWhy] = useState('');
  const [showExtend, setShowExtend] = useState(false);
  const [kind, setKind] = useState<CommentKind>('comment');
  const [body, setBody] = useState('');
  const [sticker, setSticker] = useState<string | null>(null);
  const [gif, setGif] = useState<string | null>(null);
  const [decisionNote, setDecisionNote] = useState<Record<string, string>>({});
  const [cheerHint] = useState(() => pick(CHEERS));

  if (!task) return null;
  const owner = profileById(task.owner_id);
  const heat = heatOf(task, now);
  const mine = isOwner(me, task);
  const judge = canDecide(me, task);
  const requests = snap.requests.filter((r) => r.task_id === task.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const pending = requests.filter((r) => r.status === 'pending');
  const comments = snap.comments.filter((c) => c.task_id === task.id);
  const struggling = task.status === 'active' && (heat === 'burning' || heat === 'inferno' || task.extensions > 0);
  const canRoast = !mine && struggling;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim() && !sticker && !gif) return;
    const s = stickerById(sticker);
    const ok = await run(() => api.addComment(task.id, kind, body.trim(), sticker, gif));
    if (ok) {
      if (s) throwAt(noteRef.current?.querySelector('.note') ?? null, s.emoji);
      setBody('');
      setSticker(null);
      setGif(null);
    }
  };

  const decide = (r: TaskRequest, approve: boolean) =>
    run(
      () => api.decideRequest(r.id, approve, decisionNote[r.id] ?? ''),
      approve ? (r.kind === 'complete' ? 'Signed off! The owner can peel it now. ✅' : 'Extension granted. 🩹') : 'Rejected. Back to work! 🙅',
    );

  const reqLine = (r: TaskRequest) => (
    <div key={r.id} className={`req ${r.status}`}>
      <b>{r.kind === 'complete' ? '✅ Says it is done' : `🙏 Wants more time until ${shortDate(r.new_deadline!)}`}</b>
      <span className="muted"> · {profileById(r.requested_by)?.display_name} · {ago(r.created_at, now)}</span>
      {r.note && <div>“{r.note}”</div>}
      {r.status !== 'pending' && (
        <div className="muted">
          {r.status === 'approved' ? 'Approved' : 'Rejected'} by {profileById(r.decided_by ?? '')?.display_name ?? '?'}
          {r.decision_note && <> — “{r.decision_note}”</>}
        </div>
      )}
      {r.status === 'pending' && judge && (
        <div className="row" style={{ marginTop: '.4rem' }}>
          <input
            className="input"
            style={{ flex: 1, minWidth: 140, fontSize: '1.1rem' }}
            placeholder="Verdict note (optional)"
            value={decisionNote[r.id] ?? ''}
            onChange={(e) => setDecisionNote((d) => ({ ...d, [r.id]: e.target.value }))}
          />
          <button className="btn good" onClick={() => decide(r, true)}>Approve</button>
          <button className="btn danger" onClick={() => decide(r, false)}>Reject</button>
        </div>
      )}
      {r.status === 'pending' && !judge && <div className="muted">Waiting for an approver…</div>}
    </div>
  );

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal paper detail" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={onClose} aria-label="Close">×</button>
        <div className="big-note" ref={noteRef}>
          <StickyNote task={{ ...task, x: 50, y: 50 }} owner={owner} heat={heat} now={now} comments={comments} pendingComplete={pending.some((r) => r.kind === 'complete')} static />
        </div>

        <div>
          <h2 style={{ marginTop: 0 }}>{task.brief}</h2>
          <dl className="facts">
            <dt>Owner</dt><dd>{owner?.display_name ?? '?'}</dd>
            <dt>Deadline</dt><dd>{shortDate(task.deadline)} · <b>{countdown(task.deadline, now)}</b></dd>
            <dt>Close by</dt><dd>{shortDate(task.close_by)}</dd>
            <dt>Status</dt>
            <dd>{task.status === 'approved' ? 'Signed off ✅' : task.status === 'closed' ? 'Peeled off 🎉' : HEAT_LABEL[heat]}</dd>
            {task.extensions > 0 && (<><dt>Extensions</dt><dd>{'🩹'.repeat(Math.min(task.extensions, 5))} ×{task.extensions}</dd></>)}
          </dl>
          {task.description && <p style={{ whiteSpace: 'pre-wrap', fontFamily: 'var(--hand)', fontSize: '1.3rem', lineHeight: 1.2 }}>{task.description}</p>}

          {mine && task.status === 'active' && (
            <>
              <div className="section-title">Your move</div>
              {!pending.some((r) => r.kind === 'complete') ? (
                <div className="row">
                  <input className="input" style={{ flex: 1, minWidth: 160, fontSize: '1.1rem' }} placeholder="Proof / note for the approver" value={doneNote} onChange={(e) => setDoneNote(e.target.value)} />
                  <button className="btn good" onClick={() => run(() => api.requestCompletion(task.id, doneNote), 'Sent to the approvers for inspection 🔍').then((ok) => ok && setDoneNote(''))}>
                    I did it! ✅
                  </button>
                </div>
              ) : (
                <p className="muted">An approver is checking your work… 🔍</p>
              )}
              {!pending.some((r) => r.kind === 'extend') && (
                <div style={{ marginTop: '.6rem' }}>
                  {!showExtend ? (
                    <button className="btn" onClick={() => { setShowExtend(true); setExtendTo(toLocalInput(new Date(Math.max(Date.parse(task.deadline), now) + 3 * 86400_000))); }}>
                      Beg for more time 🙏
                    </button>
                  ) : (
                    <div className="row">
                      <input className="input" type="datetime-local" style={{ width: 'auto' }} value={extendTo} onChange={(e) => setExtendTo(e.target.value)} aria-label="New deadline" />
                      <input className="input" style={{ flex: 1, minWidth: 160, fontSize: '1.1rem' }} placeholder="Your best excuse" value={extendWhy} onChange={(e) => setExtendWhy(e.target.value)} />
                      <button
                        className="btn primary"
                        onClick={() =>
                          run(() => api.requestExtension(task.id, fromLocalInput(extendTo), extendWhy), 'Extension request sent. Fingers crossed 🤞').then((ok) => ok && setShowExtend(false))
                        }
                      >
                        Ask approver
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {(mine || me.is_admin) && task.status === 'approved' && (
            <div className="row" style={{ marginTop: '.6rem' }}>
              <button className="btn good" style={{ fontSize: '1.4rem' }} onClick={() => { buzz(true); onPeel(task.id); }}>
                Peel it off the wall! 🎉
              </button>
            </div>
          )}

          {requests.length > 0 && (
            <>
              <div className="section-title">Approvals {pending.length > 0 && <span className="badge">{pending.length}</span>}</div>
              {requests.slice(0, 6).map(reqLine)}
            </>
          )}

          <div className="section-title">Comments & criticism</div>
          {comments.length === 0 && <p className="muted">Crickets. 🦗 Be the first.</p>}
          {comments.map((c) => {
            const a = profileById(c.author_id);
            const s = stickerById(c.sticker);
            return (
              <div key={c.id} className={`comment ${c.kind}`}>
                <div className="who" style={{ '--c': a?.note_color } as React.CSSProperties}>{a?.display_name?.[0] ?? '?'}</div>
                <div className="body">
                  <div className="meta">{a?.display_name} · {c.kind === 'roast' ? '🍅 roast' : c.kind === 'cheer' ? '🎉 cheer' : 'comment'} · {ago(c.created_at, now)}</div>
                  {s && <span className="stk" title={s.label}>{s.emoji}</span>}
                  {c.body}
                  {c.gif_url && <img src={c.gif_url} alt="GIF" loading="lazy" referrerPolicy="no-referrer" />}
                </div>
              </div>
            );
          })}

          {task.status !== 'closed' && (
            <form onSubmit={send} style={{ marginTop: '.6rem' }}>
              <div className="composer-kinds">
                <button type="button" className={`chip${kind === 'comment' ? ' on' : ''}`} onClick={() => { setKind('comment'); setSticker(null); }}>💬 Comment</button>
                <button type="button" className={`chip${kind === 'cheer' ? ' on' : ''}`} onClick={() => { setKind('cheer'); setSticker(null); }}>🎉 Cheer</button>
                <button
                  type="button"
                  className={`chip${kind === 'roast' ? ' on' : ''}`}
                  disabled={!canRoast}
                  title={canRoast ? '' : mine ? 'You cannot roast yourself (nice try)' : 'Roasting unlocks when the note catches fire or gets extended 🔥'}
                  onClick={() => { setKind('roast'); setBody(pick(ROAST_PROMPTS)); setSticker('tomato'); }}
                >
                  🍅 Roast {canRoast ? '' : '🔒'}
                </button>
              </div>
              {kind !== 'comment' && (
                <div className="sticker-grid">
                  {STICKERS.filter((s) => s.kind === kind).map((s) => (
                    <button type="button" key={s.id} className={sticker === s.id ? 'on' : ''} title={s.label} onClick={() => setSticker(sticker === s.id ? null : s.id)}>
                      {s.emoji}
                    </button>
                  ))}
                </div>
              )}
              <textarea
                className="input"
                maxLength={500}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={kind === 'roast' ? 'Roast them (kindly-ish)…' : kind === 'cheer' ? cheerHint : 'Say something nice, useful or both'}
                style={{ minHeight: '3.6rem' }}
              />
              {kind !== 'comment' && <GifPicker value={gif} onChange={setGif} seed={kind === 'roast' ? 'fail' : 'celebrate'} />}
              <div className="row" style={{ marginTop: '.4rem' }}>
                <span className="spacer" />
                <button className="btn primary">{kind === 'roast' ? 'Throw it! 🍅' : kind === 'cheer' ? 'Cheer! 🎉' : 'Post 💬'}</button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
