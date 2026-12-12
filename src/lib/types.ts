export type WatermarkStyle = 'diagonal' | 'stamp' | 'signature';

export interface Profile {
  id: string;
  email: string;
  display_name: string;
  note_color: string;
  watermark: string;
  watermark_style: WatermarkStyle;
  is_admin: boolean;
  is_approver: boolean;
  created_at: string;
}

export interface Wall {
  id: string;
  name: string;
  emoji: string;
  owner_id: string;
  created_at: string;
}

/** active: on the wall · approved: approver signed off, owner may peel it · closed: peeled off */
export type TaskStatus = 'active' | 'approved' | 'closed';

export interface Task {
  id: string;
  wall_id: string;
  owner_id: string;
  brief: string;
  description: string;
  deadline: string;
  close_by: string;
  status: TaskStatus;
  x: number; // 0..100 (% of board width)
  y: number; // 0..100 (% of board height)
  tilt: number; // degrees
  extensions: number;
  created_at: string;
  closed_at: string | null;
}

export type RequestKind = 'complete' | 'extend';
export type RequestStatus = 'pending' | 'approved' | 'rejected';

export interface TaskRequest {
  id: string;
  task_id: string;
  kind: RequestKind;
  requested_by: string;
  new_deadline: string | null;
  note: string;
  status: RequestStatus;
  decided_by: string | null;
  decision_note: string;
  created_at: string;
  decided_at: string | null;
}

export type CommentKind = 'comment' | 'roast' | 'cheer';

export interface TaskComment {
  id: string;
  task_id: string;
  author_id: string;
  kind: CommentKind;
  body: string;
  sticker: string | null; // sticker id from fun.ts
  gif_url: string | null;
  created_at: string;
}

export interface AppSettings {
  signup_open: boolean;
}

export interface NewTask {
  wall_id: string;
  brief: string;
  description: string;
  deadline: string;
  close_by: string;
  x: number;
  y: number;
  tilt: number;
}

export interface SignUpInput {
  email: string;
  password: string;
  display_name: string;
  note_color: string;
  watermark: string;
  watermark_style: WatermarkStyle;
}

export interface Snapshot {
  settings: AppSettings;
  profiles: Profile[];
  walls: Wall[];
  tasks: Task[];
  requests: TaskRequest[];
  comments: TaskComment[];
}
