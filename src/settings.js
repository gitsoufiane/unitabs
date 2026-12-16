import { DEFAULT_OPTIONS } from './normalize.js';

export const DEFAULTS = { ...DEFAULT_OPTIONS, paused: false, colorDuplicates: true, closedCount: 0 };

export function getSettings() {
  return chrome.storage.local.get(DEFAULTS);
}
