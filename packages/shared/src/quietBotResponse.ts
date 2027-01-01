import type { OrchestrationV2TurnItem } from "@t3tools/contracts";

import {
  htmlRenderFromToolItem,
  mcpAppFromToolItem,
  sentMessageFromToolItem,
} from "./toolOutput.ts";

/** Exact reply token a bot can emit to finish a routine run quietly without notifying the user. */
export const QUIET_BOT_REPLY_TOKEN = "NO_REPLY";

/** Whether an assistant message's text conveys nothing to show or notify on a bot thread. */
export function isQuietBotResponseText(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length === 0 || trimmed === QUIET_BOT_REPLY_TOKEN;
}

/** Whether a turn item on a bot run represents user-facing output that should keep the run loud. */
export function turnItemCountsAsBotOutput(
  item: Pick<OrchestrationV2TurnItem, "type"> & {
    readonly text?: string;
    readonly toolName?: string | null;
    readonly output?: unknown;
  },
): boolean {
  switch (item.type) {
    case "assistant_message":
      return !isQuietBotResponseText(item.text ?? "");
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
