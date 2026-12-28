import { describe, expect, it } from "@effect/vitest";
import { parseBotMarkdown, renderBotMarkdown } from "./botMarkdown.ts";

const file = (extra: string) =>
  "---\nversion: 1\nid: reviewer\nname: Reviewer\n" + extra + "\n---\n\nReview.\n";

describe("Bot definition files", () => {
  it("round trips Markdown, memories and both routine schedules", () => {
    const definition = parseBotMarkdown(
      file(`memories:
  - "Keep releases small: one change at a time"
routines:
  - id: pulse
    name: Pulse
    everyMinutes: 90
    prompt: Check the queue.
  - id: summary
    name: Summary
    cron: "5 9 * * 1-3,5"
    timezone: America/Los_Angeles
    prompt: |
      Look for regressions.
      Report findings.`),
      "reviewer.md",
    );
    expect(definition.routines.map((r) => r.schedule)).toEqual([
      { type: "interval", everyMs: 5400000 },
      {
        type: "fixed_time",
        timeOfDay: "09:05",
        weekdays: [1, 2, 3, 5],
        timezone: "America/Los_Angeles",
      },
    ]);
    expect(parseBotMarkdown(renderBotMarkdown(definition), "reviewer.md")).toEqual(definition);
  });

  it("requires a matching file name", () => {
    expect(() => parseBotMarkdown(file(""), "other.md")).toThrow();
  });

  it.each([
    "runtimeMode: full-access",
    "name: Duplicate",
    "memories: [&one Test, *one]",
    "memories: [a, a]",
    "routines: [{id: x, name: X, prompt: Run, everyMinutes: 0}]",
    "routines: [{id: x, name: X, prompt: Run, cron: '0 25 * * *', timezone: UTC}]",
    "routines: [{id: x, name: X, prompt: Run, cron: '0 9 * * 5-1', timezone: UTC}]",
    "routines: [{id: x, name: X, prompt: Run, everyMinutes: 60, webhook: secret}]",
    "routines: [{id: x, name: X, prompt: Run, everyMinutes: 60}, {id: x, name: Y, prompt: Run, everyMinutes: 60}]",
  ])("rejects unsafe or ambiguous front matter %s", (header) => {
    expect(() => parseBotMarkdown(file(header), "reviewer.md")).toThrow();
  });
});
