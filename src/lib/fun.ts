import type { Heat } from './time';
import type { Profile, Task, TaskComment } from './types';

export const NOTE_COLORS = [
  { hex: '#ffe66d', name: 'Classic Canary' },
  { hex: '#ffb3d1', name: 'Bubblegum' },
  { hex: '#b8f2a0', name: 'Lime Fizz' },
  { hex: '#9fd8ff', name: 'Pool Party' },
  { hex: '#ffc38a', name: 'Tangerine' },
  { hex: '#d7b8ff', name: 'Grape Soda' },
  { hex: '#a8f0e8', name: 'Mint Julep' },
  { hex: '#fff3c4', name: 'Old Paper' },
];

export const WALL_EMOJIS = ['🎯', '🏋️', '📚', '💸', '🧘', '🏡', '🍳', '✈️', '🎸', '🧠', '💼', '🎉'];

export interface Sticker {
  id: string;
  emoji: string;
  label: string;
  kind: 'roast' | 'cheer';
}

export const STICKERS: Sticker[] = [
  { id: 'tomato', emoji: '🍅', label: 'Throw a tomato', kind: 'roast' },
  { id: 'snail', emoji: '🐌', label: 'Speedy snail', kind: 'roast' },
  { id: 'sloth', emoji: '🦥', label: 'Sloth mode', kind: 'roast' },
  { id: 'clown', emoji: '🤡', label: 'Clown award', kind: 'roast' },
  { id: 'skull', emoji: '💀', label: 'Dead on arrival', kind: 'roast' },
  { id: 'zzz', emoji: '😴', label: 'Wake up!', kind: 'roast' },
  { id: 'eyes', emoji: '👀', label: 'We are watching', kind: 'roast' },
  { id: 'egg', emoji: '🥚', label: 'Egg on face', kind: 'roast' },
  { id: 'trophy', emoji: '🏆', label: 'Champion', kind: 'cheer' },
  { id: 'clap', emoji: '👏', label: 'Applause', kind: 'cheer' },
  { id: 'rocket', emoji: '🚀', label: 'To the moon', kind: 'cheer' },
  { id: 'muscle', emoji: '💪', label: 'Beast mode', kind: 'cheer' },
];

export const stickerById = (id: string | null | undefined) => STICKERS.find((s) => s.id === id);

export const ROAST_PROMPTS = [
  'Your deadline called. It went to voicemail.',
  'Even the snail finished before you. 🐌',
  'This note has been on the wall longer than the paint.',
  'Procrastination level: Legendary.',
  'Did you try turning your motivation off and on again?',
  'The task is not going to do itself. We checked.',
  'Somewhere a calendar is crying.',
  'Bold strategy: ignore it until it bursts into flames.',
];

export const CHEERS = [
  'Look at you, being productive! 🌟',
  'Another one bites the dust! 💥',
  'The wall salutes you. 🫡',
  'Absolute legend behaviour. 🏆',
];

export const HEAT_LABEL: Record<Heat, string> = {
  calm: 'Chilling',
  soon: 'Getting warm',
  urgent: 'Clock is ticking!',
  burning: 'ON FIRE 🔥',
  inferno: 'TOTAL MELTDOWN ☄️',
};

export const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** Points and silly ranks so people keep coming back. */
export interface Score {
  profile: Profile;
  points: number;
  done: number;
  burning: number;
  extensions: number;
  roastsGiven: number;
  title: string;
}

export function scoreboard(profiles: Profile[], tasks: Task[], comments: TaskComment[], now = Date.now()): Score[] {
  return profiles
    .map((p) => {
      const mine = tasks.filter((t) => t.owner_id === p.id);
      const done = mine.filter((t) => t.status !== 'active');
      const onTime = done.filter((t) => Date.parse(t.closed_at ?? t.deadline) <= Date.parse(t.deadline) || t.status === 'approved');
      const burning = mine.filter((t) => t.status === 'active' && Date.parse(t.deadline) < now).length;
      const extensions = mine.reduce((n, t) => n + t.extensions, 0);
      const roastsGiven = comments.filter((c) => c.author_id === p.id && c.kind === 'roast').length;
      const points = done.length * 10 + onTime.length * 5 - burning * 5 - extensions * 2 + Math.min(roastsGiven, 10);
      return { profile: p, points, done: done.length, burning, extensions, roastsGiven, title: titleFor(done.length, burning, extensions, roastsGiven) };
    })
    .sort((a, b) => b.points - a.points);
}

function titleFor(done: number, burning: number, ext: number, roasts: number): string {
  if (burning >= 3) return '🔥 Professional Arsonist';
  if (ext >= 3) return '🩹 Extension Collector';
  if (done >= 10) return '👑 Wall Emperor';
  if (done >= 5) return '🥷 Task Ninja';
  if (roasts >= 10) return '🎤 Roastmaster General';
  if (burning >= 1) return '🧯 Needs a Fire Extinguisher';
  if (done >= 1) return '✅ Getter of Things Done';
  return '🐣 Fresh Recruit';
}
