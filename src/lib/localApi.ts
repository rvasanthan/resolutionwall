/**
 * Demo backend: everything lives in this browser's localStorage.
 * Lets anyone try the app with zero setup. Multiple tabs stay in sync.
 * Not secure (passwords are stored in plain text) — use Firebase for real users.
 */
import type { Api } from './api';
import type { Profile, Snapshot, Task, TaskComment, TaskRequest, Wall } from './types';
import { canDecide, uid } from './rules';

interface DemoDb extends Snapshot {
  passwords: Record<string, string>; // email -> password
}

const KEY = 'resolution-wall-demo-v1';
const SESSION = 'resolution-wall-demo-session';

const now = () => new Date().toISOString();
const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

function seed(): DemoDb {
  const mk = (name: string, color: string, style: Profile['watermark_style'], approver = false): Profile => ({
    id: uid(),
    email: `${name.toLowerCase().replace(/\W+/g, '.')}@demo.wall`,
    display_name: name,
    note_color: color,
    watermark: name,
    watermark_style: style,
    is_admin: false,
    is_approver: approver,
    created_at: now(),
  });
  const sam = mk('Sloth Sam', '#b8f2a0', 'signature');
  const pria = mk('Priya', '#ffb3d1', 'diagonal', true);
  const max = mk('Max', '#9fd8ff', 'stamp');
  const wall: Wall = { id: uid(), name: 'New Year Resolutions', emoji: '🎯', owner_id: pria.id, created_at: now() };
  const t = (owner: Profile, brief: string, description: string, deadlineH: number, x: number, y: number, tilt: number, ext = 0): Task => ({
    id: uid(),
    wall_id: wall.id,
    owner_id: owner.id,
    brief,
    description,
    deadline: inHours(deadlineH),
    close_by: inHours(deadlineH + 48),
    status: 'active',
    x,
    y,
    tilt,
    extensions: ext,
    created_at: inHours(-72),
    closed_at: null,
  });
  const tasks = [
    t(sam, 'Go to the gym', 'Actually go inside this time. Not just drive past it.', -20, 16, 42, -4, 2),
    t(pria, 'Read 2 books', 'Finish "Atomic Habits" and one novel that is not on my phone.', 10, 42, 30, 3),
    t(max, 'Learn to juggle', 'Three balls, ten catches, no broken lamps.', 24 * 9, 70, 34, -2),
    t(sam, 'Drink more water', '8 glasses a day. Coffee does not count, Sam.', 30, 34, 72, 5),
  ];
  const comments: TaskComment[] = [
    { id: uid(), task_id: tasks[0].id, author_id: max.id, kind: 'roast', body: 'The gym called. It forgot what you look like.', sticker: 'tomato', gif_url: null, created_at: inHours(-5) },
    { id: uid(), task_id: tasks[0].id, author_id: pria.id, kind: 'roast', body: 'Two extensions?? Bold.', sticker: 'snail', gif_url: null, created_at: inHours(-2) },
    { id: uid(), task_id: tasks[1].id, author_id: max.id, kind: 'cheer', body: 'You got this!', sticker: 'trophy', gif_url: null, created_at: inHours(-1) },
  ];
  return {
    settings: { signup_open: true },
    profiles: [sam, pria, max],
    walls: [wall],
    tasks,
    requests: [],
    comments,
    passwords: {},
  };
}

export function createLocalApi(adminEmail: string): Api {
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(KEY) : null;
  const listeners = new Set<() => void>();
  const authListeners = new Set<(p: Profile | null) => void>();

  const read = (): DemoDb => {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DemoDb;
    const db = seed();
    localStorage.setItem(KEY, JSON.stringify(db));
    return db;
  };
  const write = (db: DemoDb) => {
    localStorage.setItem(KEY, JSON.stringify(db));
    listeners.forEach((l) => l());
    channel?.postMessage('changed');
  };
  channel?.addEventListener('message', () => listeners.forEach((l) => l()));

  const me = (db = read()): Profile | null => {
    const id = localStorage.getItem(SESSION);
    return db.profiles.find((p) => p.id === id) ?? null;
  };
  const requireMe = (db: DemoDb): Profile => {
    const p = me(db);
    if (!p) throw new Error('Please sign in first.');
    return p;
  };
  const setSession = (p: Profile | null) => {
    if (p) localStorage.setItem(SESSION, p.id);
    else localStorage.removeItem(SESSION);
    authListeners.forEach((l) => l(p));
  };
  const task = (db: DemoDb, id: string) => {
    const t = db.tasks.find((x) => x.id === id);
    if (!t) throw new Error('That sticky note fell off the wall.');
    return t;
  };
  const delay = () => new Promise((r) => setTimeout(r, 120));

  return {
    mode: 'demo',
    async currentUser() {
      return me();
    },
    onAuthChange(cb) {
      authListeners.add(cb);
      return () => authListeners.delete(cb);
    },
    async isSignupOpen() {
      return read().settings.signup_open;
    },
    async signUp(input) {
      await delay();
      const db = read();
      const email = input.email.trim().toLowerCase();
      const isAdmin = adminEmail ? email === adminEmail : !db.profiles.some((p) => p.is_admin);
      if (!db.settings.signup_open && !isAdmin) throw new Error('The sign-up window is closed. Ask the admin to open it.');
      if (db.profiles.some((p) => p.email === email)) throw new Error('That email already has a note pad. Try signing in.');
      if (input.password.length < 6) throw new Error('Password needs at least 6 characters.');
      const p: Profile = {
        id: uid(),
        email,
        display_name: input.display_name.trim(),
        note_color: input.note_color,
        watermark: input.watermark.trim() || input.display_name.trim(),
        watermark_style: input.watermark_style,
        is_admin: isAdmin,
        is_approver: isAdmin,
        created_at: now(),
      };
      db.profiles.push(p);
      db.passwords[email] = input.password;
      write(db);
      setSession(p);
      return p;
    },
    async signIn(email, password) {
      await delay();
      const db = read();
      const e = email.trim().toLowerCase();
      const p = db.profiles.find((x) => x.email === e);
      if (!p || db.passwords[e] !== password) throw new Error('Wrong email or password.');
      setSession(p);
      return p;
    },
    async signOut() {
      setSession(null);
    },
    googleAvailable: false,
    async signInWithGoogle() {
      throw new Error('Google sign-in needs Firebase (not available in Demo mode).');
    },
    async finishSignUp() {
      throw new Error('Google sign-in needs Firebase (not available in Demo mode).');
    },
    async cancelSignUp() {},
    async load() {
      const { passwords: _pw, ...snap } = read();
      void _pw;
      return structuredClone(snap);
    },
    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    async updateProfile(patch) {
      const db = read();
      const p = requireMe(db);
      Object.assign(db.profiles.find((x) => x.id === p.id)!, patch);
      write(db);
      authListeners.forEach((l) => l(me(db)));
    },
    async setSignupOpen(open) {
      const db = read();
      if (!requireMe(db).is_admin) throw new Error('Only the admin can do that.');
      db.settings.signup_open = open;
      write(db);
    },
    async setApprover(userId, approver) {
      const db = read();
      if (!requireMe(db).is_admin) throw new Error('Only the admin can do that.');
      db.profiles.find((p) => p.id === userId)!.is_approver = approver;
      write(db);
    },
    async createWall(name, emoji) {
      const db = read();
      const w: Wall = { id: uid(), name, emoji, owner_id: requireMe(db).id, created_at: now() };
      db.walls.push(w);
      write(db);
      return w.id;
    },
    async createTask(n) {
      const db = read();
      const t: Task = {
        ...n,
        id: uid(),
        owner_id: requireMe(db).id,
        status: 'active',
        extensions: 0,
        created_at: now(),
        closed_at: null,
      };
      db.tasks.push(t);
      write(db);
      return t.id;
    },
    async moveTask(id, x, y, tilt) {
      const db = read();
      requireMe(db);
      Object.assign(task(db, id), { x, y, tilt });
      write(db);
    },
    async requestCompletion(taskId, note) {
      const db = read();
      const p = requireMe(db);
      const t = task(db, taskId);
      if (t.owner_id !== p.id) throw new Error('Only the owner can say it is done.');
      if (db.requests.some((r) => r.task_id === taskId && r.status === 'pending' && r.kind === 'complete'))
        throw new Error('Already waiting for an approver.');
      db.requests.push(req(taskId, 'complete', p.id, null, note));
      write(db);
    },
    async requestExtension(taskId, newDeadline, note) {
      const db = read();
      const p = requireMe(db);
      const t = task(db, taskId);
      if (t.owner_id !== p.id) throw new Error('Only the owner can ask for more time.');
      if (newDeadline <= t.deadline) throw new Error('The new deadline must be later than the current one.');
      if (db.requests.some((r) => r.task_id === taskId && r.status === 'pending' && r.kind === 'extend'))
        throw new Error('You already begged for more time. Wait for the verdict.');
      db.requests.push(req(taskId, 'extend', p.id, newDeadline, note));
      write(db);
    },
    async decideRequest(requestId, approve, note) {
      const db = read();
      const p = requireMe(db);
      const r = db.requests.find((x) => x.id === requestId);
      if (!r || r.status !== 'pending') throw new Error('That request was already decided.');
      const t = task(db, r.task_id);
      if (!canDecide(p, t)) throw new Error('Only an approver (not the owner) can decide this.');
      r.status = approve ? 'approved' : 'rejected';
      r.decided_by = p.id;
      r.decision_note = note;
      r.decided_at = now();
      if (approve && r.kind === 'complete') t.status = 'approved';
      if (approve && r.kind === 'extend' && r.new_deadline) {
        t.deadline = r.new_deadline;
        if (t.close_by < r.new_deadline) t.close_by = r.new_deadline;
        t.extensions += 1;
      }
      write(db);
    },
    async peelTask(taskId) {
      const db = read();
      const p = requireMe(db);
      const t = task(db, taskId);
      if (t.owner_id !== p.id && !p.is_admin) throw new Error('Only the owner can peel this note.');
      if (t.status !== 'approved') throw new Error('An approver has to sign it off first.');
      t.status = 'closed';
      t.closed_at = now();
      write(db);
    },
    async addComment(taskId, kind, body, sticker, gifUrl) {
      const db = read();
      const p = requireMe(db);
      task(db, taskId);
      db.comments.push({ id: uid(), task_id: taskId, author_id: p.id, kind, body, sticker, gif_url: gifUrl, created_at: now() });
      write(db);
    },
  };
}

function req(task_id: string, kind: TaskRequest['kind'], by: string, newDeadline: string | null, note: string): TaskRequest {
  return {
    id: uid(),
    task_id,
    kind,
    requested_by: by,
    new_deadline: newDeadline,
    note,
    status: 'pending',
    decided_by: null,
    decision_note: '',
    created_at: new Date().toISOString(),
    decided_at: null,
  };
}
