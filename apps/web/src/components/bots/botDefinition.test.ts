import {
  ProjectId,
  ProviderInstanceId,
  ScheduledTaskId,
  ThreadId,
  type ModelSelection,
  type ScheduledTask,
} from "@t3tools/contracts";
import { describe, expect, it } from "@effect/vitest";
import {
  botForGit,
  formatBotModel,
  needsSecret,
  resolveImportedBotModel,
  scheduleForTask,
  tasksForRoutines,
} from "./botDefinition";

const signature = { header: "x-hub-signature-256", encoding: "hex", prefix: "sha256=" } as const;
const task = (id: string, extra: Partial<ScheduledTask> = {}): ScheduledTask =>
  ({
    id: ScheduledTaskId.make(id),
    title: "Monitor",
    prompt: "monitor\n{{body}}",
    enabled: true,
    schedule: {
      type: "webhook",
      signature,
      maxDeliveryAgeMinutes: 5,
      dedupe: { replayKey: "{{body.id}}" },
    },
    projectId: ProjectId.make("project"),
    threadId: ThreadId.make("thread"),
    threadMode: "fresh_session",
    webhook: { path: "/api/hooks/a/private-token", url: null, hasSecret: true },
    ...extra,
  }) as ScheduledTask;
const profile = { avatar: 2, paused: false, instructions: "Watch.", memories: [] } as const;
const definitionFor = (tasks: ScheduledTask[]) =>
  botForGit({
    id: "ops",
    name: "Ops",
    profile,
    selectedMemories: new Set(),
    tasks,
    timezone: "UTC",
  }).definition;

describe("Bot routines in Git", () => {
  it("shares webhook settings without the URL token and leaves one-time tasks out", () => {
    const { routines } = definitionFor([
      task("a"),
      task("b", { schedule: { type: "once", runAt: "2027-01-01T00:00:00Z" } }),
    ]);
    expect(routines).toEqual([
      {
        id: "monitor",
        name: "Monitor",
        prompt: "monitor\n{{body}}",
        session: "fresh",
        schedule: {
          type: "webhook",
          signature,
          maxDeliveryAgeMinutes: 5,
          dedupe: { replayKey: "{{body.id}}" },
        },
      },
    ]);
    expect(JSON.stringify(routines)).not.toContain("private-token");
  });

  it("updates a live task once and leaves different triggers alone", () => {
    const [routine] = definitionFor([task("a")]).routines;
    const live = [task("timer", { schedule: { type: "interval", everyMs: 60000 } }), task("a")];
    const matches = tasksForRoutines([routine!, { ...routine!, id: "copy" }], undefined, live);
    expect([...matches].map(([id, match]) => [id, match.id])).toEqual([["monitor", "a"]]);
  });

  it("asks for a secret only when the server has none", () => {
    const [routine] = definitionFor([task("a")]).routines;
    expect(needsSecret(routine!, task("a"))).toBe(false);
    expect(needsSecret(routine!, undefined)).toBe(true);
  });

  it("keeps a routine's own time zone in both directions", () => {
    const schedule = {
      type: "fixed_time",
      timeOfDay: "06:00",
      timezone: "America/Los_Angeles",
    } as const;
    expect(scheduleForTask(schedule, undefined)).toEqual(schedule);
    const zones = definitionFor([
      task("own", { schedule }),
      task("server", { title: "Server", schedule: { type: "fixed_time", timeOfDay: "06:00" } }),
    ]).routines.map((r) => r.schedule.type === "fixed_time" && r.schedule.timezone);
    expect(zones).toEqual(["America/Los_Angeles", "UTC"]);
  });

  it("keeps cron schedules and their time zones in both directions", () => {
    const schedule = {
      type: "cron",
      expression: "0 6-16/2 * * 1-5",
      timezone: "America/Los_Angeles",
    } as const;
    expect(scheduleForTask(schedule, undefined)).toEqual(schedule);
    expect(
      definitionFor([
        task("own", { schedule }),
        task("server", {
          title: "Server",
          schedule: { type: "cron", expression: "*/30 * * * *" },
        }),
      ]).routines.map((r) => r.schedule),
    ).toEqual([schedule, { type: "cron", expression: "*/30 * * * *", timezone: "UTC" }]);

    // Unlinked task switching from fixed_time to cron still matches by name instead of duplicating.
    const existing = task("queue", {
      title: "Handoff queue",
      schedule: { type: "fixed_time", timeOfDay: "09:00", timezone: "America/Los_Angeles" },
    });
    const matched = tasksForRoutines(
      [
        {
          id: "handoff-queue",
          name: "Handoff queue",
          prompt: "Run",
          schedule: {
            type: "cron",
            expression: "0 8,11,14,17 * * 1-5",
            timezone: "America/Los_Angeles",
          },
        },
      ],
      undefined,
      [existing],
    );
    expect(matched.get("handoff-queue")?.id).toBe(existing.id);
  });

  it("clears webhook settings that were removed from the file", () => {
    expect(scheduleForTask({ type: "webhook", signature }, undefined)).toEqual({
      type: "webhook",
      signature,
      dedupe: {},
      filters: [],
    });
  });

  it("publishes canonicalized model selection and omits empty options", () => {
    const withOptions = botForGit({
      id: "poseidon",
      name: "Poseidon",
      profile,
      modelSelection: {
        instanceId: ProviderInstanceId.make("cursor"),
        model: "grok-4.7",
        options: [
          { id: "reasoning_effort", value: "xhigh" },
          { id: "fastMode", value: true },
          { id: "contextWindow", value: "256k" },
        ],
      },
      selectedMemories: new Set(),
      tasks: [],
      timezone: "UTC",
    }).definition;
    expect(withOptions.model).toEqual({
      instanceId: "cursor",
      model: "grok-4.7",
      options: [
        { id: "contextWindow", value: "256k" },
        { id: "fastMode", value: true },
        { id: "reasoning_effort", value: "xhigh" },
      ],
    });
    expect(formatBotModel(withOptions.model!)).toBe(
      "cursor · grok-4.7 · contextWindow: 256k, fastMode: true, reasoning_effort: xhigh",
    );

    const withoutOptions = botForGit({
      id: "devops",
      name: "DevOps",
      profile,
      modelSelection: {
        instanceId: ProviderInstanceId.make("codex_devops"),
        model: "gpt-6.3-astra",
        options: [],
      },
      selectedMemories: new Set(),
      tasks: [],
      timezone: "UTC",
    }).definition;
    expect(withoutOptions.model).toEqual({
      instanceId: "codex_devops",
      model: "gpt-6.3-astra",
    });
    expect(formatBotModel(withoutOptions.model!)).toBe("codex_devops · gpt-6.3-astra");
  });

  it("resolves imported bot model against enabled providers on the target host", () => {
    const remote: ModelSelection = {
      instanceId: ProviderInstanceId.make("cursor"),
      model: "grok-4.7",
      options: [{ id: "fastMode", value: true }],
    };
    const current: ModelSelection = {
      instanceId: ProviderInstanceId.make("codex"),
      model: "gpt-6.3-astra",
    };
    const fallback: ModelSelection = {
      instanceId: ProviderInstanceId.make("claudeAgent"),
      model: "claude-opus-5-6",
    };

    expect(
      resolveImportedBotModel({
        definitionModel: remote,
        currentModel: current,
        fallbackModel: fallback,
        availableInstanceIds: new Set(["codex", "cursor"]),
      }),
    ).toEqual({ selection: remote, missingProvider: null });

    expect(
      resolveImportedBotModel({
        definitionModel: remote,
        currentModel: current,
        fallbackModel: fallback,
        availableInstanceIds: new Set(["codex"]),
      }),
    ).toEqual({ selection: current, missingProvider: "cursor" });

    expect(
      resolveImportedBotModel({
        definitionModel: undefined,
        currentModel: undefined,
        fallbackModel: fallback,
        availableInstanceIds: new Set(["claudeAgent"]),
      }),
    ).toEqual({ selection: fallback, missingProvider: null });
  });

  it("includes parent in the Git definition when set and omits self or absent parent", () => {
    expect(
      botForGit({
        id: "ops",
        parent: "portfolio-manager",
        name: "Ops",
        profile,
        selectedMemories: new Set(),
        tasks: [],
        timezone: "UTC",
      }).definition.parent,
    ).toBe("portfolio-manager");

    expect(
      botForGit({
        id: "ops",
        parent: "ops",
        name: "Ops",
        profile,
        selectedMemories: new Set(),
        tasks: [],
        timezone: "UTC",
      }).definition.parent,
    ).toBeUndefined();
  });
});
