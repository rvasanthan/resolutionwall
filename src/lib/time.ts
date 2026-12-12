import type { Task } from './types';

export type Heat = 'calm' | 'soon' | 'urgent' | 'burning' | 'inferno';

const H = 3600_000;

export function heatOf(t: Task, now = Date.now()): Heat {
  const dl = Date.parse(t.deadline);
  const close = Date.parse(t.close_by);
  if (now >= close && now >= dl) return 'inferno';
  if (now >= dl) return 'burning';
  const left = dl - now;
  const total = Math.max(dl - Date.parse(t.created_at), H);
  if (left <= 12 * H || left / total <= 0.1) return 'urgent';
  if (left <= 48 * H || left / total <= 0.3) return 'soon';
  return 'calm';
}

export function countdown(iso: string, now = Date.now()): string {
  const diff = Date.parse(iso) - now;
  const abs = Math.abs(diff);
  const d = Math.floor(abs / (24 * H));
  const h = Math.floor((abs % (24 * H)) / H);
  const m = Math.floor((abs % H) / 60_000);
  const s = d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
  return diff >= 0 ? `${s} left` : `${s} overdue`;
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function ago(iso: string, now = Date.now()): string {
  const s = Math.round((now - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/** Value for <input type="datetime-local"> */
export function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function fromLocalInput(v: string): string {
  return new Date(v).toISOString();
}
