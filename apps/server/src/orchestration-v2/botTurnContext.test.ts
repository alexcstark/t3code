import { ScheduledTaskId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { shouldHintQuietBotReply } from "./botTurnContext.ts";

describe("shouldHintQuietBotReply", () => {
  it("hints quiet NO_REPLY for autonomous bot wakes, not direct user messages", () => {
    expect(shouldHintQuietBotReply({ createdBy: "user" })).toBe(false);
    expect(
      shouldHintQuietBotReply({
        createdBy: "user",
        scheduledTaskId: ScheduledTaskId.make("task:audit"),
      }),
    ).toBe(true);
    expect(shouldHintQuietBotReply({ createdBy: "system" })).toBe(true);
    expect(
      shouldHintQuietBotReply({
        createdBy: "user",
        senderThreadId: ThreadId.make("thread:peer"),
      }),
    ).toBe(true);
  });
});
