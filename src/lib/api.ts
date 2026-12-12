import type {
  CommentKind,
  NewTask,
  Profile,
  SignUpInput,
  Snapshot,
} from './types';
import { createLocalApi } from './localApi';
import { createFirebaseApi } from './firebaseApi';

export interface Api {
  mode: 'demo' | 'firebase';
  currentUser(): Promise<Profile | null>;
  onAuthChange(cb: (p: Profile | null) => void): () => void;
  isSignupOpen(): Promise<boolean>;
  signUp(input: SignUpInput): Promise<Profile>;
  signIn(email: string, password: string): Promise<Profile>;
  /** False where Google sign-in can't run (Demo mode, inside the iOS/Android shell). */
  googleAvailable: boolean;
  /** profile is null when this Google account has not joined the wall yet: call finishSignUp next. */
  signInWithGoogle(): Promise<{ profile: Profile | null; suggestedName: string }>;
  finishSignUp(look: Pick<SignUpInput, 'display_name' | 'note_color' | 'watermark' | 'watermark_style'>): Promise<Profile>;
  /** Backs out of a Google sign-in that never got a profile. */
  cancelSignUp(): Promise<void>;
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

const env = import.meta.env;
const firebase = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};

/** Demo mode only. With Firebase the admin email lives in the Firestore doc private/admin. Empty = first sign-up becomes admin. */
export const ADMIN_EMAIL = ((import.meta.env.VITE_ADMIN_EMAIL as string | undefined) ?? '').trim().toLowerCase();

export const api: Api = firebase.apiKey && firebase.projectId ? createFirebaseApi(firebase) : createLocalApi(ADMIN_EMAIL);
