import type { Profile, Task } from './types';

/** Approvers verify other people's tasks. Admins may verify anything (so a lone admin is never stuck). */
export function canDecide(user: Profile | null, task: Task | undefined): boolean {
  if (!user || !task) return false;
  if (user.is_admin) return true;
  return user.is_approver && task.owner_id !== user.id;
}

export function isOwner(user: Profile | null, task: Task | undefined): boolean {
  return !!user && !!task && user.id === task.owner_id;
}

export function uid(): string {
  return crypto.randomUUID();
}
