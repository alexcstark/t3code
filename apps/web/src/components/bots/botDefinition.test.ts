import { ProjectId, ScheduledTaskId, ThreadId, type ScheduledTask } from "@t3tools/contracts";
import { describe, expect, it } from "@effect/vitest";
import { botForGit, needsSecret, scheduleForTask, tasksForRoutines } from "./botDefinition";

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

  it("clears webhook settings that were removed from the file", () => {
    expect(scheduleForTask({ type: "webhook", signature }, undefined)).toEqual({
      type: "webhook",
      signature,
      dedupe: {},
      filters: [],
    });
  });
});
