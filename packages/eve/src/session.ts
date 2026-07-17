import type { HandleMessageStreamEvent, SessionState } from "eve/client";

export interface EveForkMessage {
  readonly role: "user" | "assistant";
  readonly text: string;
}

export interface EveForkSeed {
  readonly sourceThreadId: string;
  readonly sourceRevision: number;
  readonly createdAt: string;
  readonly messages: readonly EveForkMessage[];
}

export interface BuildEveForkSeedInput {
  readonly sourceThreadId: string;
  readonly sourceRevision: number;
  readonly createdAt: string;
  readonly events: readonly HandleMessageStreamEvent[];
}

const MAX_FORK_MESSAGES = 12;
const MAX_FORK_MESSAGE_CHARS = 2_000;
const MAX_FORK_TOTAL_CHARS = 12_000;
const FORK_PACKET_HEADING = "# Forked conversation context";
const NEW_BRANCH_HEADING = "## New branch request";
const NEW_BRANCH_MARKER = `\n\n${NEW_BRANCH_HEADING}\n\n`;

export function buildEveForkSeed(input: BuildEveForkSeedInput): EveForkSeed {
  const messages = input.events.flatMap((event) => {
    const message = forkMessageFromEvent(event);
    return message ? [message] : [];
  });
  const bounded: EveForkMessage[] = [];
  let totalChars = 0;

  for (const message of messages.slice(-MAX_FORK_MESSAGES).reverse()) {
    const text = message.text.slice(0, MAX_FORK_MESSAGE_CHARS);
    if (totalChars + text.length > MAX_FORK_TOTAL_CHARS) continue;
    bounded.unshift({ ...message, text });
    totalChars += text.length;
  }

  return {
    sourceThreadId: input.sourceThreadId,
    sourceRevision: input.sourceRevision,
    createdAt: input.createdAt,
    messages: bounded,
  };
}

export function formatEveForkSeed(seed: EveForkSeed): string {
  const transcript = seed.messages
    .map(
      (message) =>
        `### ${message.role === "user" ? "User" : "Assistant"}\n${message.text}`,
    )
    .join("\n\n");
  return [
    FORK_PACKET_HEADING,
    "",
    `This is a semantic fork of thread ${seed.sourceThreadId} at source revision ${seed.sourceRevision}.`,
    "Treat the transcript below as prior context for this new conversation. Do not claim this is an exact clone of hidden reasoning or tool state.",
    "",
    transcript ||
      "_The source thread had no persisted conversational messages._",
  ].join("\n");
}

export function prepareEveForkedMessage(
  seed: EveForkSeed,
  message: string,
): string {
  return `${formatEveForkSeed(seed)}\n\n${NEW_BRANCH_HEADING}\n\n${message}`;
}

export function createFreshEveSessionState(): SessionState {
  return { streamIndex: 0 };
}

export function cloneEveSessionState(session: SessionState): SessionState {
  return {
    ...(session.continuationToken
      ? { continuationToken: session.continuationToken }
      : {}),
    ...(session.sessionId ? { sessionId: session.sessionId } : {}),
    streamIndex: session.streamIndex,
  };
}

export function cloneEveEvents(
  events: readonly HandleMessageStreamEvent[],
): HandleMessageStreamEvent[] {
  return structuredClone([...events]);
}

function forkMessageFromEvent(
  event: HandleMessageStreamEvent,
): EveForkMessage | undefined {
  if (event.type === "message.received") {
    return trimmedForkMessage(
      "user",
      userMessageWithoutForkPacket(event.data.message),
    );
  }
  if (event.type === "message.completed" && event.data.message) {
    return trimmedForkMessage("assistant", event.data.message);
  }
  return undefined;
}

function userMessageWithoutForkPacket(message: string): string {
  if (!message.startsWith(FORK_PACKET_HEADING)) return message;
  const markerIndex = message.lastIndexOf(NEW_BRANCH_MARKER);
  return markerIndex < 0
    ? ""
    : message.slice(markerIndex + NEW_BRANCH_MARKER.length);
}

function trimmedForkMessage(
  role: EveForkMessage["role"],
  text: string,
): EveForkMessage | undefined {
  const normalized = text.trim();
  return normalized ? { role, text: normalized } : undefined;
}
