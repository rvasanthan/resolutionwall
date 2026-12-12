import type {
  CommentKind,
  NewTask,
  Profile,
  SignUpInput,
  Snapshot,
} from './types';
import { createLocalApi } from './localApi';
import { createSupabaseApi } from './supabaseApi';

export interface Api {
  mode: 'demo' | 'supabase';
  currentUser(): Promise<Profile | null>;
  onAuthChange(cb: (p: Profile | null) => void): () => void;
  isSignupOpen(): Promise<boolean>;
  signUp(input: SignUpInput): Promise<Profile>;
  signIn(email: string, password: string): Promise<Profile>;
  signOut(): Promise<void>;

  load(): Promise<Snapshot>;
  /** Calls cb whenever anything on the server changes. Returns an unsubscribe fn. */
  subscribe(cb: () => void): () => void;

  updateProfile(patch: Partial<Pick<Profile, 'display_name' | 'note_color' | 'watermark' | 'watermark_style'>>): Promise<void>;

  // admin
  setSignupOpen(open: boolean): Promise<void>;
  setApprover(userId: string, approver: boolean): Promise<void>;

  // walls & tasks
  createWall(name: string, emoji: string): Promise<string>;
  createTask(t: NewTask): Promise<string>;
  moveTask(id: string, x: number, y: number, tilt: number): Promise<void>;
  requestCompletion(taskId: string, note: string): Promise<void>;
  requestExtension(taskId: string, newDeadline: string, note: string): Promise<void>;
  decideRequest(requestId: string, approve: boolean, note: string): Promise<void>;
  peelTask(taskId: string): Promise<void>;

  addComment(taskId: string, kind: CommentKind, body: string, sticker: string | null, gifUrl: string | null): Promise<void>;
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Demo mode only. With Supabase the admin email lives in supabase/schema.sql. Empty = first sign-up becomes admin. */
export const ADMIN_EMAIL = ((import.meta.env.VITE_ADMIN_EMAIL as string | undefined) ?? '').trim().toLowerCase();

export const api: Api = url && key ? createSupabaseApi(url, key) : createLocalApi(ADMIN_EMAIL);
