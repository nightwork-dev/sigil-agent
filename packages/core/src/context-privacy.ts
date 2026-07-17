import { useSyncExternalStore } from "react";
import type { StandardSchemaV1 } from "@standard-schema/spec";

export type AttentionPrivacyLevel = "minimal" | "focused" | "expanded";

export const ATTENTION_PRIVACY_STORAGE_KEY = "sigil-agent:attention-privacy";

const listeners = new Set<() => void>();
let cachedLevel: AttentionPrivacyLevel | undefined;
let listeningForStorage = false;

export const AttentionPrivacyLevelSchema: StandardSchemaV1<
  unknown,
  AttentionPrivacyLevel
> = {
  "~standard": {
    version: 1,
    vendor: "sigil-agent",
    validate(value) {
      return isAttentionPrivacyLevel(value)
        ? { value }
        : { issues: [{ message: "Expected minimal, focused, or expanded" }] };
    },
  },
};

export function getAttentionPrivacyLevel(): AttentionPrivacyLevel {
  if (typeof window === "undefined") return "focused";
  if (cachedLevel === undefined)
    cachedLevel = parseAttentionPrivacyLevel(
      window.localStorage.getItem(ATTENTION_PRIVACY_STORAGE_KEY),
    );
  return cachedLevel;
}

export function setAttentionPrivacyLevel(level: AttentionPrivacyLevel): void {
  cachedLevel = level;
  if (typeof window !== "undefined")
    window.localStorage.setItem(ATTENTION_PRIVACY_STORAGE_KEY, level);
  emitChange();
}

export function useAttentionPrivacyLevel(): AttentionPrivacyLevel {
  return useSyncExternalStore(
    subscribeAttentionPrivacyLevel,
    getAttentionPrivacyLevel,
    () => "focused",
  );
}

export function subscribeAttentionPrivacyLevel(
  listener: () => void,
): () => void {
  listeners.add(listener);
  if (typeof window !== "undefined" && !listeningForStorage) {
    window.addEventListener("storage", handleStorage);
    listeningForStorage = true;
  }
  return () => {
    listeners.delete(listener);
    if (
      typeof window !== "undefined" &&
      listeningForStorage &&
      listeners.size === 0
    ) {
      window.removeEventListener("storage", handleStorage);
      listeningForStorage = false;
    }
  };
}

export function parseAttentionPrivacyLevel(
  value: unknown,
): AttentionPrivacyLevel {
  return value === "minimal" || value === "expanded" ? value : "focused";
}

export function resetAttentionPrivacyForTests(): void {
  cachedLevel = undefined;
  listeners.clear();
  if (typeof window !== "undefined" && listeningForStorage)
    window.removeEventListener("storage", handleStorage);
  listeningForStorage = false;
}

function handleStorage(event: StorageEvent): void {
  if (event.key !== ATTENTION_PRIVACY_STORAGE_KEY) return;
  cachedLevel = parseAttentionPrivacyLevel(event.newValue);
  emitChange();
}

function isAttentionPrivacyLevel(
  value: unknown,
): value is AttentionPrivacyLevel {
  return value === "minimal" || value === "focused" || value === "expanded";
}

function emitChange(): void {
  listeners.forEach((listener) => listener());
}
