import { writable } from 'svelte/store';

export type AudioDockSession = {
  title: string;
  album?: string;
  cover?: string;
  extensionId?: string;
  coverReferer?: string;
  playing: boolean;
  busy: boolean;
  previous?: () => void;
  next?: () => void;
  toggle: () => void;
  restore: () => void;
  stop: () => void;
};

export const audioDock = writable<AudioDockSession | null>(null);
export const audioDockExpanded = writable(false);
