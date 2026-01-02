import type { Adventure } from "../types";

const KEY = "adventure-map/draft";

export function loadDraft(): Adventure | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    console.warn("Failed to load draft", e);
    return null;
  }
}

export function saveDraft(doc: Adventure): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(doc));
  } catch (e) {
    console.warn("Failed to save draft", e);
  }
}

export function clearDraft(): void {
  localStorage.removeItem(KEY);
}
