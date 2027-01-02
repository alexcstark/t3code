import { describe, expect, it } from "@effect/vitest";
import { parseBotMarkdown, renderBotMarkdown } from "./botMarkdown.ts";

const file = (extra: string) =>
  "---\nversion: 1\nid: reviewer\nname: Reviewer\n" + extra + "\n---\n\nReview.\n";

describe("Bot definition files", () => {
  it("round trips the ordered list of required Git instructions", () => {
    const definition = parseBotMarkdown(
      file("instructionsFromGit: [team.md, guides/review.md]"),
      "reviewer.md",
    );
    expect(definition.instructionsFromGit).toEqual(["team.md", "guides/review.md"]);
    expect(parseBotMarkdown(renderBotMarkdown(definition), "reviewer.md")).toEqual(definition);
  });

  it.each(["../team.md", "/team.md", "a/../team.md", "team.*", "https://host/a.md", "a.md, a.md"])(
    "rejects unsafe or duplicate paths %s",
    (paths) => {
      expect(() =>
        parseBotMarkdown(file(`instructionsFromGit: [${paths}]`), "reviewer.md"),
      ).toThrow();
    },
  );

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

  it("round trips full 5-field cron routines while preserving fixed_time for simple single-time crons", () => {
    const definition = parseBotMarkdown(
      file(`routines:
  - id: simple
    name: Simple
    cron: "5 9 * * 1-5"
    timezone: America/Los_Angeles
    prompt: Morning check.
  - id: multi-hour
    name: Multi Hour
    cron: "0 6-16/2 * * 1-5"
    timezone: America/Los_Angeles
    prompt: Active hours sweep.
  - id: monthly
    name: Monthly
    cron: "*/15 8,12 1,15 JAN-MAR MON-FRI"
    timezone: UTC
    prompt: Full 5-field cron.`),
      "reviewer.md",
    );
    expect(definition.routines.map((r) => r.schedule)).toEqual([
      {
        type: "fixed_time",
        timeOfDay: "09:05",
        weekdays: [1, 2, 3, 4, 5],
        timezone: "America/Los_Angeles",
      },
      {
        type: "cron",
        expression: "0 6-16/2 * * 1-5",
        timezone: "America/Los_Angeles",
      },
      {
        type: "cron",
        expression: "*/15 8,12 1,15 JAN-MAR MON-FRI",
        timezone: "UTC",
      },
    ]);
    const rendered = renderBotMarkdown(definition);
    expect(rendered).toContain("cron: 0 6-16/2 * * 1-5");
    expect(parseBotMarkdown(rendered, "reviewer.md")).toEqual(definition);
  });

  it("round trips webhook routines and fresh sessions", () => {
    const definition = parseBotMarkdown(
      file(`routines:
  - id: monitor
    name: Monitor
    session: fresh
    webhook:
      signature: { header: x-hub-signature-256, encoding: hex, prefix: sha256= }
      maxDeliveryAgeMinutes: 5
      dedupe: { replayKey: "{{body.id}}" }
      filters:
        - { path: body.action, op: equals, value: opened }
    prompt: |-
      monitor
      {{body}}
  - id: ping
    name: Ping
    webhook: {}
    prompt: Ping.`),
      "reviewer.md",
    );
    expect(definition.routines).toEqual([
      {
        id: "monitor",
        name: "Monitor",
        session: "fresh",
        prompt: "monitor\n{{body}}",
        schedule: {
          type: "webhook",
          signature: { header: "x-hub-signature-256", encoding: "hex", prefix: "sha256=" },
          maxDeliveryAgeMinutes: 5,
          dedupe: { replayKey: "{{body.id}}" },
          filters: [{ path: "body.action", op: "equals", value: "opened" }],
        },
      },
      {
        id: "ping",
        name: "Ping",
        prompt: "Ping.",
        schedule: { type: "webhook", signature: null },
      },
    ]);
    expect(parseBotMarkdown(renderBotMarkdown(definition), "reviewer.md")).toEqual(definition);
  });

  it("round trips model selection with and without options", () => {
    const withOptions = parseBotMarkdown(
      file(`model:
  provider: cursor
  model: grok-4.7
  options:
    reasoning_effort: xhigh
    fastMode: true
    contextWindow: 256k`),
      "reviewer.md",
    );
    expect(withOptions.model).toEqual({
      instanceId: "cursor",
      model: "grok-4.7",
      options: [
        { id: "contextWindow", value: "256k" },
        { id: "fastMode", value: true },
        { id: "reasoning_effort", value: "xhigh" },
      ],
    });
    const rendered = renderBotMarkdown(withOptions);
    expect(rendered).toContain(
      "model:\n  provider: cursor\n  model: grok-4.7\n  options:\n    contextWindow: 256k\n    fastMode: true\n    reasoning_effort: xhigh\n",
    );
    expect(parseBotMarkdown(rendered, "reviewer.md")).toEqual(withOptions);

    const withoutOptions = parseBotMarkdown(
      file(`model:
  provider: codex_devops
  model: gpt-6.3-astra`),
      "reviewer.md",
    );
    expect(withoutOptions.model).toEqual({
      instanceId: "codex_devops",
      model: "gpt-6.3-astra",
    });
    const renderedMinimal = renderBotMarkdown(withoutOptions);
    expect(renderedMinimal).not.toContain("options:");
    expect(parseBotMarkdown(renderedMinimal, "reviewer.md")).toEqual(withoutOptions);
  });

  it("round trips the optional parent bot id and rejects self-parenting", () => {
    const definition = parseBotMarkdown(file("parent: portfolio-manager"), "reviewer.md");
    expect(definition.parent).toBe("portfolio-manager");
    const rendered = renderBotMarkdown(definition);
    expect(rendered).toContain("parent: portfolio-manager");
    expect(parseBotMarkdown(rendered, "reviewer.md")).toEqual(definition);

    const topLevel = parseBotMarkdown(file(""), "reviewer.md");
    expect(topLevel.parent).toBeUndefined();
    expect(renderBotMarkdown(topLevel)).not.toContain("parent:");

    expect(() => parseBotMarkdown(file("parent: reviewer"), "reviewer.md")).toThrow();
    expect(() => renderBotMarkdown({ ...topLevel, parent: topLevel.id })).toThrow();
    expect(() => parseBotMarkdown(file("parent: ../lead"), "reviewer.md")).toThrow();
  });

  it("requires a matching file name", () => {
    expect(() => parseBotMarkdown(file(""), "other.md")).toThrow();
  });

  it("accepts non-negative integer avatar indices and rejects negative or non-integer values", () => {
    const maxAvatar = parseBotMarkdown(file("avatar: 16"), "reviewer.md");
    expect(maxAvatar.avatar).toBe(16);
    expect(parseBotMarkdown(renderBotMarkdown(maxAvatar), "reviewer.md")).toEqual(maxAvatar);

    const futureAvatar = parseBotMarkdown(file("avatar: 17"), "reviewer.md");
    expect(futureAvatar.avatar).toBe(17);
    expect(parseBotMarkdown(renderBotMarkdown(futureAvatar), "reviewer.md")).toEqual(futureAvatar);

    expect(() => parseBotMarkdown(file("avatar: -1"), "reviewer.md")).toThrow();
    expect(() => parseBotMarkdown(file("avatar: 1.5"), "reviewer.md")).toThrow();
  });

  it.each([
    "runtimeMode: full-access",
    "model: grok-4.7",
    "model: {provider: cursor}",
    "model: {model: grok-4.7}",
    "model: {provider: '1bad', model: grok-4.7}",
    "model: {provider: ' cursor ', model: grok-4.7}",
    "model: {provider: cursor, model: '   '}",
    "model: {provider: cursor, model: grok-4.7, apiKey: secret}",
    "model: {provider: cursor, model: grok-4.7, options: {bad: 123}}",
    "model: {provider: cursor, model: grok-4.7, options: {bad: ''}}",
    "model: {provider: cursor, model: grok-4.7, options: {bad: null}}",
    "model: {provider: cursor, model: grok-4.7, options: {' fastMode ': true}}",
    "name: Duplicate",
    "memories: [&one Test, *one]",
    "memories: [a, a]",
    "routines: [{id: x, name: X, prompt: Run, everyMinutes: 0}]",
    "routines: [{id: x, name: X, prompt: Run, cron: '0 25 * * *', timezone: UTC}]",
    "routines: [{id: x, name: X, prompt: Run, cron: '0 9 * * 5-1', timezone: UTC}]",
    "routines: [{id: x, name: X, prompt: Run, everyMinutes: 60, webhook: secret}]",
    "routines: [{id: x, name: X, prompt: Run, everyMinutes: 60, webhook: {}}]",
    "routines: [{id: x, name: X, prompt: Run, webhook: {url: 'https://example.com/hook'}}]",
    "routines: [{id: x, name: X, prompt: Run, webhook: {type: interval}}]",
    "routines: [{id: x, name: X, prompt: Run, webhook: {signature: {header: x-sig, encoding: hex, prefix: '', secret: abc}}}]",
    "routines: [{id: x, name: X, prompt: Run, everyMinutes: 60, runtimeMode: full-access}]",
    "routines: [{id: x, name: X, prompt: Run, everyMinutes: 60}, {id: x, name: Y, prompt: Run, everyMinutes: 60}]",
  ])("rejects unsafe or ambiguous front matter %s", (header) => {
    expect(() => parseBotMarkdown(file(header), "reviewer.md")).toThrow();
  });
});
