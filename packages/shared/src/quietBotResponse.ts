import type { OrchestrationV2TurnItem } from "@t3tools/contracts";

import {
  htmlRenderFromToolItem,
  mcpAppFromToolItem,
  sentMessageFromToolItem,
} from "./toolOutput.ts";

/** Exact reply token a bot can emit to finish a routine run quietly without notifying the user. */
export const QUIET_BOT_REPLY_TOKEN = "NO_REPLY";

/** Markdown/punctuation wrappers LLMs sometimes place around a bare NO_REPLY token. */
export const QUIET_BOT_REPLY_DECORATION_CHARS = "`*_\"'.,";

const QUIET_BOT_LEADING_DECORATION = /^[\s`*_"'.,]+/;
const QUIET_BOT_TRAILING_DECORATION = /[\s`*_"'.,]+$/;

/** Whether an assistant message's text conveys nothing to show or notify on a bot thread. */
export function isQuietBotResponseText(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed === QUIET_BOT_REPLY_TOKEN) return true;
  const unwrapped = trimmed
    .replace(QUIET_BOT_LEADING_DECORATION, "")
    .replace(QUIET_BOT_TRAILING_DECORATION, "");
  return unwrapped === QUIET_BOT_REPLY_TOKEN;
}

/**
 * Whether streaming bot output could still be building a bare `NO_REPLY` token.
 * Case-sensitive so normal prose like "No new risk" or "Note:" streams immediately.
 */
export function isQuietBotResponseStreamingPrefix(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0) return true;
  const unwrapped = trimmed
    .replace(QUIET_BOT_LEADING_DECORATION, "")
    .replace(QUIET_BOT_TRAILING_DECORATION, "");
  if (unwrapped.length === 0) return true;
  return QUIET_BOT_REPLY_TOKEN.startsWith(unwrapped);
}

/** Whether a non-message turn item on a bot run represents user-facing output that keeps the run loud. */
function turnItemCountsAsBotNonMessageOutput(
  item: Pick<OrchestrationV2TurnItem, "type"> & {
    readonly toolName?: string | null;
    readonly output?: unknown;
  },
): boolean {
  switch (item.type) {
    case "proposed_plan":
    case "error":
    case "approval_request":
    case "user_input_request":
    case "secret_request":
    case "link_request":
      return true;
    case "dynamic_tool":
      return (
        sentMessageFromToolItem({ toolName: item.toolName, output: item.output }) !== undefined ||
        htmlRenderFromToolItem({ toolName: item.toolName, output: item.output }) !== undefined ||
        mcpAppFromToolItem({ toolName: item.toolName, output: item.output }) !== undefined
      );
    default:
      return false;
  }
}

interface BotAssistantTurnItemLike {
  readonly id: string;
  readonly ordinal: number;
  readonly type: "assistant_message";
  readonly phase?: "commentary" | "partial_answer" | "final_answer" | undefined;
  readonly delivery?: "async" | undefined;
  readonly text: string;
  readonly attachments?: ReadonlyArray<unknown> | undefined;
}

interface BotAssistantMessageLike {
  readonly id: string;
  readonly role: string;
  readonly text: string;
  readonly attachments?: ReadonlyArray<unknown> | undefined;
  readonly createdAt: { readonly epochMilliseconds: number };
}

function isLoudAssistantPayload(input: {
  readonly text: string;
  readonly attachments?: ReadonlyArray<unknown> | undefined;
}): boolean {
  return (input.attachments?.length ?? 0) > 0 || !isQuietBotResponseText(input.text);
}

/**
 * Whether a completed bot run produced user-facing output.
 * Intermediate working commentary before tool calls stays quiet when the final reply is empty/NO_REPLY
 * (or when only `phase: "commentary"` messages were emitted with a suppressed empty final answer).
 */
export function botRunHasUserFacingOutput(input: {
  readonly messages: ReadonlyArray<BotAssistantMessageLike>;
  readonly turnItems: ReadonlyArray<
    | BotAssistantTurnItemLike
    | (Pick<OrchestrationV2TurnItem, "type"> & {
        readonly toolName?: string | null;
        readonly output?: unknown;
      })
  >;
}): boolean {
  let lastAssistantItem: BotAssistantTurnItemLike | null = null;
  for (const item of input.turnItems) {
    if (item.type === "assistant_message") {
      const assistantItem = item as BotAssistantTurnItemLike;
      if (
        (assistantItem.phase === "final_answer" || assistantItem.delivery === "async") &&
        isLoudAssistantPayload(assistantItem)
      ) {
        return true;
      }
      if (
        lastAssistantItem === null ||
        assistantItem.ordinal > lastAssistantItem.ordinal ||
        (assistantItem.ordinal === lastAssistantItem.ordinal &&
          assistantItem.id > lastAssistantItem.id)
      ) {
        lastAssistantItem = assistantItem;
      }
      continue;
    }
    if (turnItemCountsAsBotNonMessageOutput(item)) return true;
  }

  if (lastAssistantItem !== null) {
    return lastAssistantItem.phase !== "commentary" && isLoudAssistantPayload(lastAssistantItem);
  }

  let lastAssistantMessage: BotAssistantMessageLike | null = null;
  for (const message of input.messages) {
    if (message.role !== "assistant") continue;
    if (
      lastAssistantMessage === null ||
      message.createdAt.epochMilliseconds > lastAssistantMessage.createdAt.epochMilliseconds ||
      (message.createdAt.epochMilliseconds === lastAssistantMessage.createdAt.epochMilliseconds &&
        message.id > lastAssistantMessage.id)
    ) {
      lastAssistantMessage = message;
    }
  }
  return lastAssistantMessage !== null && isLoudAssistantPayload(lastAssistantMessage);
}
