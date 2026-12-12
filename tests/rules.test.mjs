// Firestore security rules tests. Run: npm run test:rules  (starts the emulator, needs Java 21+)
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, writeBatch } from 'firebase/firestore';

const ADMIN = 'boss@example.com';
const iso = (h) => new Date(Date.now() + h * 3600_000).toISOString();
let env;

const profile = (email, extra = {}) => ({
  email, display_name: email.split('@')[0], note_color: '#ffe66d', watermark: 'X', watermark_style: 'diagonal',
  is_admin: false, is_approver: false, created_at: iso(0), ...extra,
});
const task = (owner, extra = {}) => ({
  wall_id: 'w1', owner_id: owner, brief: 'Run', description: '', deadline: iso(24), close_by: iso(48),
  status: 'active', x: 50, y: 50, tilt: 0, extensions: 0, created_at: iso(0), closed_at: null, ...extra,
});
const req = (taskId, by, kind, newDeadline = null) => ({
  task_id: taskId, kind, requested_by: by, new_deadline: newDeadline, note: '', status: 'pending',
  decided_by: null, decision_note: '', created_at: iso(0), decided_at: null,
});
const as = (uid, email) => env.authenticatedContext(uid, { email }).firestore();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-great-wall',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
after(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'private/admin'), { email: ADMIN });
    await setDoc(doc(db, 'config/settings'), { signup_open: true });
    await setDoc(doc(db, 'profiles/admin'), profile(ADMIN, { is_admin: true, is_approver: true }));
    await setDoc(doc(db, 'profiles/alice'), profile('alice@x.com'));
    await setDoc(doc(db, 'profiles/judy'), profile('judy@x.com', { is_approver: true }));
    await setDoc(doc(db, 'walls/w1'), { name: 'W', emoji: '🎯', owner_id: 'alice', created_at: iso(0) });
    await setDoc(doc(db, 'tasks/t1'), task('alice'));
    await setDoc(doc(db, 'tasks/tj'), task('judy'));
  });
});

describe('sign-up window', () => {
  it('lets a new person sign up while open', async () => {
    await assertSucceeds(setDoc(doc(as('bob', 'bob@x.com'), 'profiles/bob'), profile('bob@x.com')));
  });
  it('blocks sign-up once the admin closes it', async () => {
    await assertSucceeds(updateDoc(doc(as('admin', ADMIN), 'config/settings'), { signup_open: false }));
    await assertFails(setDoc(doc(as('bob', 'bob@x.com'), 'profiles/bob'), profile('bob@x.com')));
  });
  it('still lets the admin sign up when closed', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'config/settings'), { signup_open: false });
    });
    await assertSucceeds(setDoc(doc(as('admin2', ADMIN), 'profiles/admin2'), profile(ADMIN, { is_admin: true, is_approver: true })));
  });
  it('stops people making themselves admin or approver', async () => {
    await assertFails(setDoc(doc(as('bob', 'bob@x.com'), 'profiles/bob'), profile('bob@x.com', { is_admin: true, is_approver: true })));
    await assertFails(setDoc(doc(as('bob', 'bob@x.com'), 'profiles/bob'), profile('bob@x.com', { is_approver: true })));
    await assertFails(updateDoc(doc(as('alice', 'alice@x.com'), 'profiles/alice'), { is_approver: true }));
  });
  it('only the admin toggles the window and approvers', async () => {
    await assertFails(updateDoc(doc(as('alice', 'alice@x.com'), 'config/settings'), { signup_open: false }));
    await assertSucceeds(updateDoc(doc(as('admin', ADMIN), 'profiles/alice'), { is_approver: true }));
  });
  it('hides everything from logins without a profile and keeps the admin email private', async () => {
    await assertFails(getDoc(doc(as('ghost', 'ghost@x.com'), 'tasks/t1')));
    await assertFails(getDoc(doc(as('admin', ADMIN), 'private/admin')));
    await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), 'config/settings')));
  });
});

describe('notes', () => {
  it('anyone can move a note, nobody can edit its deadline or status directly', async () => {
    const db = as('judy', 'judy@x.com');
    await assertSucceeds(updateDoc(doc(db, 'tasks/t1'), { x: 10, y: 20, tilt: 3 }));
    await assertFails(updateDoc(doc(as('alice', 'alice@x.com'), 'tasks/t1'), { deadline: iso(500) }));
    await assertFails(updateDoc(doc(as('alice', 'alice@x.com'), 'tasks/t1'), { status: 'approved' }));
  });
  it('only the owner asks to complete or extend', async () => {
    await assertSucceeds(setDoc(doc(as('alice', 'alice@x.com'), 'task_requests/r1'), req('t1', 'alice', 'complete')));
    await assertFails(setDoc(doc(as('judy', 'judy@x.com'), 'task_requests/r2'), req('t1', 'judy', 'complete')));
    await assertFails(setDoc(doc(as('alice', 'alice@x.com'), 'task_requests/r3'), req('t1', 'alice', 'extend', iso(1))));
  });
});

async function verdict(db, rid, taskId, by, taskPatch) {
  const b = writeBatch(db);
  b.update(doc(db, 'task_requests', rid), { status: 'approved', decided_by: by, decision_note: 'ok', decided_at: iso(0) });
  if (taskPatch) b.update(doc(db, 'tasks', taskId), { ...taskPatch, decided_request: rid });
  return b.commit();
}

describe('approvals', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'task_requests/rc'), req('t1', 'alice', 'complete'));
      await setDoc(doc(c.firestore(), 'task_requests/re'), req('t1', 'alice', 'extend', iso(100)));
      await setDoc(doc(c.firestore(), 'task_requests/rj'), req('tj', 'judy', 'complete'));
    });
  });
  it('an approver signs off a completion, then the owner peels it', async () => {
    await assertSucceeds(verdict(as('judy', 'judy@x.com'), 'rc', 't1', 'judy', { status: 'approved' }));
    await assertFails(updateDoc(doc(as('judy', 'judy@x.com'), 'tasks/t1'), { status: 'closed', closed_at: iso(0) }));
    await assertSucceeds(updateDoc(doc(as('alice', 'alice@x.com'), 'tasks/t1'), { status: 'closed', closed_at: iso(0) }));
  });
  it('a non-approver cannot approve', async () => {
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'profiles/bob'), profile('bob@x.com')));
    await assertFails(verdict(as('bob', 'bob@x.com'), 'rc', 't1', 'bob', { status: 'approved' }));
  });
  it('an approver cannot approve their own note, the admin can', async () => {
    await assertFails(verdict(as('judy', 'judy@x.com'), 'rj', 'tj', 'judy', { status: 'approved' }));
    await assertSucceeds(verdict(as('admin', ADMIN), 'rj', 'tj', 'admin', { status: 'approved' }));
  });
  it('an extension moves the deadline exactly as requested, once', async () => {
    const db = as('judy', 'judy@x.com');
    await assertFails(verdict(db, 're', 't1', 'judy', { deadline: iso(900), close_by: iso(900), extensions: 1 }));
    let t, r;
    await env.withSecurityRulesDisabled(async (c) => {
      t = (await getDoc(doc(c.firestore(), 'tasks/t1'))).data();
      r = (await getDoc(doc(c.firestore(), 'task_requests/re'))).data();
    });
    await assertSucceeds(verdict(db, 're', 't1', 'judy', { deadline: r.new_deadline, close_by: r.new_deadline > t.close_by ? r.new_deadline : t.close_by, extensions: 1 }));
    // replaying the same approved request is refused
    await assertFails(updateDoc(doc(db, 'tasks/t1'), { deadline: iso(2000), close_by: iso(2000), extensions: 2, decided_request: 're' }));
  });
  it('the owner cannot sign off their own note by faking a verdict', async () => {
    await assertFails(verdict(as('alice', 'alice@x.com'), 'rc', 't1', 'alice', { status: 'approved' }));
  });
});

describe('comments', () => {
  it('members comment as themselves only', async () => {
    const c = { task_id: 't1', author_id: 'judy', kind: 'roast', body: '🍅', sticker: 'tomato', gif_url: null, created_at: iso(0) };
    await assertSucceeds(setDoc(doc(as('judy', 'judy@x.com'), 'comments/c1'), c));
    await assertFails(setDoc(doc(as('alice', 'alice@x.com'), 'comments/c2'), c));
    await assertFails(setDoc(doc(as('judy', 'judy@x.com'), 'comments/c3'), { ...c, gif_url: 'javascript:alert(1)' }));
  });
});
