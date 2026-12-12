import { createClient } from '@supabase/supabase-js';
import type { Api } from './api';
import type { Profile, Snapshot } from './types';

function friendly(e: unknown): Error {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (/SIGNUP_CLOSED|Database error saving new user/i.test(msg))
    return new Error('The sign-up window is closed. Ask the admin to open it.');
  if (/Invalid login credentials/i.test(msg)) return new Error('Wrong email or password.');
  if (/already registered/i.test(msg)) return new Error('That email already has a note pad. Try signing in.');
  return new Error(msg);
}

export function createSupabaseApi(url: string, key: string): Api {
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });

  const must = <T>(r: { data: T; error: unknown }): T => {
    if (r.error) throw friendly(r.error);
    return r.data;
  };

  const profileFor = async (id: string): Promise<Profile | null> => {
    const { data } = await sb.from('profiles').select('*').eq('id', id).maybeSingle();
    return (data as Profile) ?? null;
  };

  const rpc = async (fn: string, args: Record<string, unknown>) => {
    must(await sb.rpc(fn, args));
  };

  return {
    mode: 'supabase',
    async currentUser() {
      const { data } = await sb.auth.getSession();
      const id = data.session?.user.id;
      return id ? profileFor(id) : null;
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_evt, session) => {
        // Defer: calling Supabase inside this callback can deadlock the auth lock.
        setTimeout(async () => cb(session ? await profileFor(session.user.id) : null), 0);
      });
      return () => data.subscription.unsubscribe();
    },
    async isSignupOpen() {
      const r = await sb.from('app_settings').select('signup_open').eq('id', 1).maybeSingle();
      return (r.data as { signup_open: boolean } | null)?.signup_open ?? false;
    },
    async signUp(input) {
      const r = await sb.auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: {
          data: {
            display_name: input.display_name.trim(),
            note_color: input.note_color,
            watermark: input.watermark.trim(),
            watermark_style: input.watermark_style,
          },
        },
      });
      if (r.error) throw friendly(r.error);
      if (!r.data.session) throw new Error('Almost there! Check your email to confirm, then sign in.');
      const p = await profileFor(r.data.session.user.id);
      if (!p) throw new Error('Your profile could not be created.');
      return p;
    },
    async signIn(email, password) {
      const r = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (r.error) throw friendly(r.error);
      const p = await profileFor(r.data.user.id);
      if (!p) throw new Error('No profile found for this account.');
      return p;
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async load(): Promise<Snapshot> {
      const [settings, profiles, walls, tasks, requests, comments] = await Promise.all([
        sb.from('app_settings').select('signup_open').eq('id', 1).single(),
        sb.from('profiles').select('*').order('created_at'),
        sb.from('walls').select('*').order('created_at'),
        sb.from('tasks').select('*').order('created_at'),
        sb.from('task_requests').select('*').order('created_at'),
        sb.from('comments').select('*').order('created_at'),
      ]);
      return {
        settings: must(settings) as Snapshot['settings'],
        profiles: must(profiles) as Snapshot['profiles'],
        walls: must(walls) as Snapshot['walls'],
        tasks: must(tasks) as Snapshot['tasks'],
        requests: must(requests) as Snapshot['requests'],
        comments: must(comments) as Snapshot['comments'],
      };
    },
    subscribe(cb) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const bump = () => {
        clearTimeout(timer);
        timer = setTimeout(cb, 150);
      };
      const ch = sb
        .channel('wall-changes')
        .on('postgres_changes', { event: '*', schema: 'public' }, bump)
        .subscribe();
      return () => {
        clearTimeout(timer);
        sb.removeChannel(ch);
      };
    },
    async updateProfile(patch) {
      const { data } = await sb.auth.getSession();
      must(await sb.from('profiles').update(patch).eq('id', data.session!.user.id));
    },
    setSignupOpen: (open) => rpc('set_signup_open', { open }),
    setApprover: (user_id, approver) => rpc('set_approver', { user_id, approver }),
    async createWall(name, emoji) {
      const r = must(await sb.from('walls').insert({ name, emoji }).select('id').single());
      return (r as { id: string }).id;
    },
    async createTask(t) {
      const r = must(await sb.from('tasks').insert(t).select('id').single());
      return (r as { id: string }).id;
    },
    async moveTask(id, x, y, tilt) {
      must(await sb.from('tasks').update({ x, y, tilt }).eq('id', id));
    },
    requestCompletion: (taskId, note) =>
      rpc('request_task', { p_task: taskId, p_kind: 'complete', p_new_deadline: null, p_note: note }),
    requestExtension: (taskId, newDeadline, note) =>
      rpc('request_task', { p_task: taskId, p_kind: 'extend', p_new_deadline: newDeadline, p_note: note }),
    decideRequest: (id, approve, note) => rpc('decide_request', { p_request: id, p_approve: approve, p_note: note }),
    peelTask: (taskId) => rpc('peel_task', { p_task: taskId }),
    async addComment(task_id, kind, body, sticker, gif_url) {
      must(await sb.from('comments').insert({ task_id, kind, body, sticker, gif_url }));
    },
  };
}
