import {
  ProjectSnapshot,
  ProviderInstanceId,
  ThreadId,
  type ScheduledTaskUpsertInput,
} from "@t3tools/contracts";
import { expect } from "e2e";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Stream from "effect/Stream";
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import { T3_HOME } from "../e2e.config.ts";
import { run } from "./shell.ts";
import { makeState, rpcClient, runPromise, test, WEB } from "./t3.ts";

const header = `---
version: 1
id: ops
name: Ops
`;
const routine = `routines:
  - id: monitor
    name: Live monitor
    session: fresh
    webhook:
      signature: { header: x-hub-signature-256, encoding: hex, prefix: sha256= }
      dedupe: { replayKey: "{{body.id}}" }
    prompt: "{{body}}"
`;
const body = `---

Watch the queue.
`;

/** Saves the task the way it looks before the bot file declares it: bound to the bot, not linked. */
const addLiveTask = Effect.fn("scenario.addLiveTask")(
  function* (origin: string, threadId: string) {
    const issued = yield* makeState(T3_HOME).cli(["auth", "session", "issue", "--token-only"]);
    const { projects } = yield* HttpClient.execute(
      HttpClientRequest.get(`${origin}/api/projects`).pipe(
        HttpClientRequest.bearerToken(issued.stdout.trim()),
      ),
    ).pipe(
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.flatMap(HttpClientResponse.schemaBodyJson(ProjectSnapshot)),
    );
    const client = yield* rpcClient(T3_HOME, origin);
    const input: ScheduledTaskUpsertInput = {
      title: "Live monitor",
      prompt: "Old prompt",
      enabled: true,
      schedule: {
        type: "webhook",
        signature: {
          header: "x-hub-signature-256",
          encoding: "hex",
          prefix: "sha256=",
          secret: "live-secret",
        },
      },
      projectId: projects.find((project) => project.title === "Ops project")!.id,
      threadId: ThreadId.make(threadId),
      threadMode: "fresh_session",
      workspaceStrategy: { type: "root" },
      modelSelection: { instanceId: ProviderInstanceId.make("devReplay"), model: "showcase" },
      runtimeMode: "full-access",
      interactionMode: "default",
    };
    return (yield* client["scheduledTasks.upsert"](input)).task;
  },
  Effect.scoped,
  Effect.provide(FetchHttpClient.layer),
);
const tasksFor = Effect.fn("scenario.tasksFor")(
  function* (origin: string, threadId: string) {
    const client = yield* rpcClient(T3_HOME, origin);
    const snapshot = yield* client["scheduledTasks.subscribe"]({}).pipe(
      Stream.runHead,
      Effect.map(Option.getOrThrow),
    );
    return snapshot.tasks.filter((task) => task.threadId === threadId);
  },
  Effect.scoped,
  Effect.provide(FetchHttpClient.layer),
);

test(
  "Importing a routine that already runs updates it without losing its access, URL or secret",
  WEB,
  async ({ t3, app, screen, browser }) => {
    const origin = app.baseUrl ?? "";
    const cwd = await t3.project("t4-bots", { "bots/ops.md": header + body });
    const git = (...args: string[]) => runPromise(run("git", args, { cwd }));
    await git("config", "user.name", "Scenario");
    await git("config", "user.email", "scenario@example.invalid");
    await git("clone", "--bare", ".", "../ops-remote.git");
    await git("remote", "add", "origin", "../ops-remote.git");
    const project = await t3.project("Ops project");
    const original = await t3.thread({ project, title: "Working thread", messages: ["Hello."] });
    await t3.open(original);
    const button = (label: string) => screen.getByRole("button", label, { exact: true });
    await button("New bot").tap();
    await button("Import from Git").tap();
    await button("Load bots").tap();
    await button("Import bot").tap();
    await expect(screen.getByText("Send a message to start the conversation.")).toBeVisible();
    if (await browser.locator('[data-thread-panel-toggle] [aria-pressed="false"]').isVisible()) {
      await button("Toggle thread details panel").tap();
    }
    const threadId = decodeURIComponent(new URL(await browser.url()).pathname.split("/").at(-1)!);
    const live = await runPromise(addLiveTask(origin, threadId));
    await expect(screen.getByRole("switch", "Live monitor")).toBeVisible();

    await runPromise(
      run("sh", ["-c", 'printf %s "$1" > bots/ops.md', "sh", header + routine + body], { cwd }),
    );
    await git("commit", "--all", "--message", "feat: declare the live routine");
    await git("push", "origin", "main");
    await button("Manage in Git").tap();
    await button("Load bots").tap();
    await app.screenshot("import-over-live-routine");
    await button("Import bot").tap();
    await expect(screen.getByRole("dialog", "Manage in Git")).not.toBeVisible();

    const tasks = await runPromise(tasksFor(origin, threadId));
    expect(tasks).toHaveLength(1);
    const [task] = tasks;
    expect(task!.id).toBe(live.id);
    expect(task!.prompt).toBe("{{body}}");
    expect(task!.enabled).toBe(true);
    expect(task!.runtimeMode).toBe("full-access");
    expect(task!.threadMode).toBe("fresh_session");
    expect(task!.modelSelection).toEqual(live.modelSelection);
    expect(task!.webhook).toEqual(live.webhook);
    expect(task!.schedule).toMatchObject({ dedupe: { replayKey: "{{body.id}}" } });
  },
);
