import { DEFAULT_OPTIONS } from './normalize.js';

export const DEFAULTS = { ...DEFAULT_OPTIONS, paused: false, closedCount: 0, unseenCount: 0 };

export function getSettings() {
  return chrome.storage.local.get(DEFAULTS);
}
