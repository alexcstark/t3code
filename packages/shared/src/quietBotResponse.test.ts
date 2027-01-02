import { describe, expect, it } from "vite-plus/test";

import { isQuietBotResponseStreamingPrefix, isQuietBotResponseText } from "./quietBotResponse.ts";

describe("isQuietBotResponseText", () => {
  it.each([
    "",
    "   \n\t  ",
    "NO_REPLY",
    "  NO_REPLY\n",
    "`NO_REPLY`",
    "```\nNO_REPLY\n```",
    "**NO_REPLY**",
    "_NO_REPLY_",
    '"NO_REPLY"',
    "'NO_REPLY'",
    "NO_REPLY.",
    "`NO_REPLY`.",
  ])("treats %j as quiet", (text) => {
    expect(isQuietBotResponseText(text)).toBe(true);
  });

  it.each([
    "Verified main.",
    "NO_REPLY — actually found a conflict on #936.",
    "I would normally say NO_REPLY, but there is an alert.",
    ".",
    "***",
    "``",
  ])("treats %j as loud", (text) => {
    expect(isQuietBotResponseText(text)).toBe(false);
  });
});

describe("isQuietBotResponseStreamingPrefix", () => {
  it.each(["", "  ", "`", "N", "NO", "NO_", "NO_REP", "NO_REPLY", "`NO_R", "**NO_REPLY**."])(
    "suppresses streaming prefix %j",
    (text) => {
      expect(isQuietBotResponseStreamingPrefix(text)).toBe(true);
    },
  );

  it.each(["No", "No new risk", "Note:", "NO_REPLY — found a conflict", "Queue empty."])(
    "streams normal text %j immediately",
    (text) => {
      expect(isQuietBotResponseStreamingPrefix(text)).toBe(false);
    },
  );
});
