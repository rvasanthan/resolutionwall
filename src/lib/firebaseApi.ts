import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  connectAuthEmulator,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';
import type { Api } from './api';
import type { AppSettings, Profile, SignUpInput, Snapshot, Task, TaskRequest } from './types';

type Coll = 'profiles' | 'walls' | 'tasks' | 'task_requests' | 'comments';
const COLLS: Coll[] = ['profiles', 'walls', 'tasks', 'task_requests', 'comments'];

function friendly(e: unknown): Error {
  const code = (e as { code?: string })?.code ?? '';
  const msg = (e as { message?: string })?.message ?? String(e);
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found')
    return new Error('Wrong email or password.');
  if (code === 'auth/email-already-in-use') return new Error('That email already has a note pad. Try signing in.');
  if (code === 'auth/weak-password') return new Error('Password needs at least 6 characters.');
  if (code === 'auth/invalid-email') return new Error('That email looks wrong.');
  if (code === 'auth/too-many-requests') return new Error('Too many tries. Take a breath and try again in a minute.');
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return new Error('Google sign-in was cancelled.');
  if (code === 'auth/popup-blocked') return new Error('Your browser blocked the Google pop-up. Allow pop-ups for this site and try again.');
  if (code === 'auth/operation-not-allowed') return new Error('Google sign-in is not switched on in Firebase yet.');
  if (code === 'permission-denied') return new Error('Not allowed. Only the right person (owner, approver or admin) can do that.');
  return new Error(msg);
}

const now = () => new Date().toISOString();

export function createFirebaseApi(options: FirebaseOptions): Api {
  const app = initializeApp(options);
  // Inside the iOS/Android shell the default auth setup waits on popup/redirect helpers that a WebView lacks.
  const auth: Auth = Capacitor.isNativePlatform() ? initializeAuth(app, { persistence: indexedDBLocalPersistence }) : getAuth(app);
  const db = getFirestore(app);

  const emu = import.meta.env.VITE_FIREBASE_EMULATOR_HOST as string | undefined;
  if (emu) {
    connectAuthEmulator(auth, `http://${emu}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, emu, 8080);
  }

  const settingsRef = doc(db, 'config', 'settings');
  const profileRef = (uid: string) => doc(db, 'profiles', uid);

  // Live cache fed by Firestore listeners: only changed documents are billed as reads.
  const cache: Record<Coll, Map<string, Record<string, unknown>>> = {
    profiles: new Map(), walls: new Map(), tasks: new Map(), task_requests: new Map(), comments: new Map(),
  };
  let settings: AppSettings = { signup_open: true };
  const listeners = new Set<() => void>();
  let unsubs: Unsubscribe[] = [];
  let ready: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const bump = () => {
    clearTimeout(timer);
    timer = setTimeout(() => listeners.forEach((l) => l()), 60);
  };

  const startSync = () => {
    if (ready) return ready;
    ready = new Promise<void>((resolve) => {
      let pending = COLLS.length + 1;
      const first = () => { if (--pending === 0) resolve(); };
      const seen = new Set<string>();
      const once = (k: string) => { if (!seen.has(k)) { seen.add(k); first(); } };
      unsubs = COLLS.map((c) =>
        onSnapshot(
          collection(db, c),
          (snap) => {
            snap.docChanges().forEach((ch) => {
              if (ch.type === 'removed') cache[c].delete(ch.doc.id);
              else cache[c].set(ch.doc.id, { ...ch.doc.data(), id: ch.doc.id });
            });
            once(c);
            bump();
          },
          (err) => { console.error(c, err); once(c); },
        ),
      );
      unsubs.push(
        onSnapshot(
          settingsRef,
          (s) => { settings = { signup_open: (s.data()?.signup_open as boolean | undefined) ?? true }; once('settings'); bump(); },
          () => once('settings'),
        ),
      );
    });
    return ready;
  };
  const stopSync = () => {
    unsubs.forEach((u) => u());
    unsubs = [];
    ready = null;
    COLLS.forEach((c) => cache[c].clear());
  };

  const loadProfile = async (u: User | null): Promise<Profile | null> => {
    if (!u) return null;
    try {
      const s = await getDoc(profileRef(u.uid));
      return s.exists() ? ({ ...s.data(), id: s.id } as Profile) : null;
    } catch (e) {
      // Only members may read profiles, so a login that has not joined yet is refused: that means "no profile".
      if ((e as { code?: string }).code === 'permission-denied') return null;
      throw friendly(e);
    }
  };

  const uid = () => {
    const u = auth.currentUser;
    if (!u) throw new Error('Please sign in first.');
    return u.uid;
  };
  const wrap = async <T,>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      throw friendly(e);
    }
  };
  const list = <T,>(c: Coll) => [...cache[c].values()] as unknown as T[];
  const byCreated = <T extends { created_at: string }>(a: T[]) => a.sort((x, y) => x.created_at.localeCompare(y.created_at));

  type Look = Pick<SignUpInput, 'display_name' | 'note_color' | 'watermark' | 'watermark_style'>;
  /** Creates the member's profile. The security rules reject it while the sign-up window is closed. */
  const createProfile = async (user: User, look: Look): Promise<Profile> => {
    const profile = {
      email: (user.email ?? '').toLowerCase(),
      display_name: look.display_name.trim().slice(0, 24),
      note_color: look.note_color,
      watermark: (look.watermark.trim() || look.display_name.trim()).slice(0, 24),
      watermark_style: look.watermark_style,
      is_admin: false,
      is_approver: false,
      created_at: now(),
    };
    // Try as admin first (rules only accept it for the admin email), then as a regular member.
    try {
      await setDoc(profileRef(user.uid), { ...profile, is_admin: true, is_approver: true });
      await setDoc(settingsRef, { signup_open: true }, { merge: true }).catch(() => {});
    } catch {
      try {
        await setDoc(profileRef(user.uid), profile);
      } catch (e) {
        // Sign-up window closed: remove the half-made login so the email stays free.
        await user.delete().catch(() => signOut(auth));
        if ((e as { code?: string }).code === 'permission-denied')
          throw new Error('The sign-up window is closed. Ask the admin to open it.');
        throw friendly(e);
      }
    }
    const p = await loadProfile(user);
    if (!p) throw new Error('Your profile could not be created.');
    return p;
  };

  const authReady = new Promise<void>((r) => { const off = onAuthStateChanged(auth, () => { off(); r(); }); });

  return {
    mode: 'firebase',
    async currentUser() {
      await authReady;
      return loadProfile(auth.currentUser);
    },
    onAuthChange(cb) {
      return onAuthStateChanged(auth, async (u) => {
        if (!u) stopSync();
        cb(await loadProfile(u).catch(() => null));
      });
    },
    async isSignupOpen() {
      try {
        const s = await getDoc(settingsRef);
        return (s.data()?.signup_open as boolean | undefined) ?? true;
      } catch {
        return false;
      }
    },
    async signUp(input) {
      const cred = await wrap(() => createUserWithEmailAndPassword(auth, input.email.trim(), input.password));
      return createProfile(cred.user, input);
    },
    googleAvailable: !Capacitor.isNativePlatform(), // Google blocks sign-in inside app WebViews
    async signInWithGoogle() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await wrap(() => signInWithPopup(auth, provider));
      return { profile: await loadProfile(cred.user), suggestedName: cred.user.displayName ?? cred.user.email?.split('@')[0] ?? '' };
    },
    async finishSignUp(look) {
      const u = auth.currentUser;
      if (!u) throw new Error('Please sign in with Google again.');
      return createProfile(u, look);
    },
    async cancelSignUp() {
      const u = auth.currentUser;
      if (u && !(await loadProfile(u))) await u.delete().catch(() => {});
      await signOut(auth).catch(() => {});
    },
    async signIn(email, password) {
      const cred = await wrap(() => signInWithEmailAndPassword(auth, email.trim(), password));
      const p = await loadProfile(cred.user);
      if (!p) {
        await signOut(auth);
        throw new Error('This login has no profile on the wall. Ask the admin to open sign-ups and sign up again.');
      }
      return p;
    },
    async signOut() {
      stopSync();
      await signOut(auth);
    },
    async load(): Promise<Snapshot> {
      await startSync();
      return {
        settings: { ...settings },
        profiles: byCreated(list<Profile>('profiles')),
        walls: byCreated(list('walls')),
        tasks: byCreated(list<Task>('tasks')),
        requests: byCreated(list<TaskRequest>('task_requests')),
        comments: byCreated(list('comments')),
      };
    },
    subscribe(cb) {
      listeners.add(cb);
      void startSync();
      return () => listeners.delete(cb);
    },
    updateProfile: (patch) => wrap(() => updateDoc(profileRef(uid()), patch)),
    setSignupOpen: (open) => wrap(() => setDoc(settingsRef, { signup_open: open }, { merge: true })),
    setApprover: (userId, approver) => wrap(() => updateDoc(profileRef(userId), { is_approver: approver })),
    createWall: (name, emoji) =>
      wrap(async () => (await addDoc(collection(db, 'walls'), { name, emoji, owner_id: uid(), created_at: now() })).id),
    createTask: (t) =>
      wrap(async () =>
        (await addDoc(collection(db, 'tasks'), {
          ...t,
          owner_id: uid(),
          status: 'active',
          extensions: 0,
          created_at: now(),
          closed_at: null,
        })).id,
      ),
    moveTask: (id, x, y, tilt) => wrap(() => updateDoc(doc(db, 'tasks', id), { x, y, tilt })),
    async requestCompletion(taskId, note) {
      if (list<TaskRequest>('task_requests').some((r) => r.task_id === taskId && r.kind === 'complete' && r.status === 'pending'))
        throw new Error('Already waiting for an approver.');
      await wrap(() => addDoc(collection(db, 'task_requests'), newRequest(taskId, 'complete', uid(), null, note)));
    },
    async requestExtension(taskId, newDeadline, note) {
      const t = cache.tasks.get(taskId) as unknown as Task | undefined;
      if (t && newDeadline <= t.deadline) throw new Error('The new deadline must be later than the current one.');
      if (list<TaskRequest>('task_requests').some((r) => r.task_id === taskId && r.kind === 'extend' && r.status === 'pending'))
        throw new Error('You already begged for more time. Wait for the verdict.');
      await wrap(() => addDoc(collection(db, 'task_requests'), newRequest(taskId, 'extend', uid(), newDeadline, note)));
    },
    async decideRequest(requestId, approve, note) {
      const r = cache.task_requests.get(requestId) as unknown as TaskRequest | undefined;
      const t = r && (cache.tasks.get(r.task_id) as unknown as Task | undefined);
      if (!r || !t) throw new Error('That request was already decided.');
      const b = writeBatch(db);
      b.update(doc(db, 'task_requests', requestId), {
        status: approve ? 'approved' : 'rejected',
        decided_by: uid(),
        decision_note: note.slice(0, 500),
        decided_at: now(),
      });
      if (approve && r.kind === 'complete') b.update(doc(db, 'tasks', t.id), { status: 'approved', decided_request: requestId });
      if (approve && r.kind === 'extend' && r.new_deadline)
        b.update(doc(db, 'tasks', t.id), {
          deadline: r.new_deadline,
          close_by: t.close_by < r.new_deadline ? r.new_deadline : t.close_by,
          extensions: t.extensions + 1,
          decided_request: requestId,
        });
      await wrap(() => b.commit());
    },
    peelTask: (taskId) => wrap(() => updateDoc(doc(db, 'tasks', taskId), { status: 'closed', closed_at: now() })),
    addComment: (task_id, kind, body, sticker, gif_url) =>
      wrap(async () => {
        await addDoc(collection(db, 'comments'), { task_id, author_id: uid(), kind, body, sticker, gif_url, created_at: now() });
      }),
  };
}

function newRequest(task_id: string, kind: TaskRequest['kind'], by: string, newDeadline: string | null, note: string) {
  return {
    task_id,
    kind,
    requested_by: by,
    new_deadline: newDeadline,
    note: note.slice(0, 500),
    status: 'pending',
    decided_by: null,
    decision_note: '',
    created_at: now(),
    decided_at: null,
  };
}
