import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as FileSystem from "effect/FileSystem";

import * as ServerConfig from "../config.ts";
import * as VcsProcess from "../vcs/VcsProcess.ts";
import * as GitManager from "./GitManager.ts";
import * as GitWorkflowService from "./GitWorkflowService.ts";
import * as GitVcsDriver from "../vcs/GitVcsDriver.ts";
import * as VcsDriverRegistry from "../vcs/VcsDriverRegistry.ts";

const workflowTestLayer = GitWorkflowService.layer.pipe(
  Layer.provide(
    Layer.mock(VcsDriverRegistry.VcsDriverRegistry)({
      resolve: () => Effect.succeed({ kind: "git" } as VcsDriverRegistry.VcsDriverHandle),
    }),
  ),
  Layer.provide(Layer.mock(GitManager.GitManager)({})),
  Layer.provideMerge(GitVcsDriver.layer),
  Layer.provideMerge(VcsProcess.layer),
  Layer.provideMerge(
    ServerConfig.layerTest(process.cwd(), { prefix: "t3-ref-named-" }).pipe(
      Layer.provide(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
    ),
  ),
  Layer.provideMerge(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
);

it.layer(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer))("GitWorkflowService", (it) => {
  it.effect("finds a name among the refs of every namespace", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const cwd = yield* fileSystem.makeTempDirectoryScoped({ prefix: "t3-ref-named-" });
      const workflow = yield* GitWorkflowService.GitWorkflowService;
      const driver = yield* GitVcsDriver.GitVcsDriver;
      for (const args of [
        ["init", "-b", "main"],
        ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "--allow-empty", "-m", "init"],
        ["update-ref", "refs/remotes/upstream/feature/topic", "HEAD"],
        ["symbolic-ref", "refs/remotes/origin/alias", "refs/heads/main"],
        ["update-ref", "refs/mirror/origin/mirrored", "HEAD"],
      ]) {
        yield* driver.execute({ operation: "test.setupRepo", cwd, args });
      }
      const found = yield* Effect.forEach(
        ["main", "feature/topic", "alias", "mirrored", "t3/renamed", "feature/*"],
        (refName) => workflow.hasRefNamed({ cwd, refName }),
      );
      assert.deepEqual(found, [true, true, true, true, false, false]);
    }).pipe(Effect.scoped, Effect.provide(workflowTestLayer)),
  );

  it.effect(
    "imports Markdown, publishes only the chosen bot on a separate branch and rejects stale edits",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const dir = yield* fs.makeTempDirectoryScoped({ prefix: "t4-bot-repo-" });
        const workflow = yield* GitWorkflowService.GitWorkflowService;
        const driver = yield* GitVcsDriver.GitVcsDriver;
        const cwd = dir + "/local";
        const git = (path: string, ...args: string[]) =>
          driver
            .execute({ operation: "test.botGit", cwd: path, args })
            .pipe(Effect.map((r) => r.stdout.trim()));
        yield* git(dir, "init", "-b", "main", "origin");
        const remote = dir + "/origin";
        yield* fs.makeDirectory(remote + "/bots");
        yield* fs.writeFileString(
          remote + "/bots/pr-reviewer.md",
          `---
version: 1
id: pr-reviewer
name: PR Reviewer
avatar: 10
memories:
  - Check failing tests first.
routines:
  - id: morning-review
    name: Morning review
    cron: "0 9 * * 1-5"
    timezone: America/Los_Angeles
    prompt: Review open pull requests and flag anything blocked.
---

Look for regressions in open pull requests.

Never merge without approval.
`,
        );
        yield* git(remote, "add", "bots");
        yield* git(
          remote,
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@example.test",
          "commit",
          "-m",
          "feat: add a reviewer",
        );
        yield* git(dir, "clone", remote, "local");
        yield* git(cwd, "config", "user.name", "Test");
        yield* git(cwd, "config", "user.email", "test@example.test");
        yield* fs.writeFileString(cwd + "/unrelated", "private");
        yield* git(cwd, "add", "unrelated");
        yield* fs.writeFileString(cwd + "/bots/pr-reviewer.md", "local edit");
        const input = { cwd, branch: "stark/bots" };
        const { base, origin, entries, branchExists } = yield* workflow.listBotDefinitions(input);
        assert.isFalse(branchExists);
        assert.equal(entries.length, 1);
        const entry = entries[0]!;
        assert.equal(entry.definition.avatar, 10);
        assert.equal(entry.definition.routines[0]?.name, "Morning review");
        assert.include(entry.definition.instructions, "Never merge");
        assert.deepEqual(entry.definition.memories, ["Check failing tests first."]);
        const request = {
          ...input,
          origin,
          base,
          blob: entry.blob,
          definition: { ...entry.definition, name: "Reviewer 2" },
        };
        assert.include(
          (yield* Effect.flip(workflow.publishBotDefinition({ ...request, branch: "main" })))
            .message,
          "separate branch",
        );
        assert.include(
          (yield* Effect.flip(workflow.publishBotDefinition({ ...request, blob: null }))).message,
          "changed",
        );
        const result = yield* workflow.publishBotDefinition(request);
        const after = yield* workflow.listBotDefinitions(input);
        assert.equal(after.base, result.commit);
        assert.isTrue(after.branchExists);
        assert.deepEqual(after.entries[0]?.definition, request.definition);
        assert.equal(
          yield* git(remote, "diff", "--name-only", "main", "stark/bots"),
          "bots/pr-reviewer.md",
        );
        assert.equal(yield* git(cwd, "diff", "--cached", "--name-only"), "unrelated");
        assert.equal(yield* fs.readFileString(cwd + "/bots/pr-reviewer.md"), "local edit");
        assert.equal(yield* git(cwd, "branch", "--show-current"), "main");
        assert.isTrue(
          yield* Effect.flip(workflow.publishBotDefinition(request)).pipe(
            Effect.map((error) => error.message.includes("changed")),
          ),
        );
        const second = {
          ...request,
          base: after.base,
          blob: null,
          definition: { ...entry.definition, id: "release-notes", routines: [] },
        };
        yield* workflow.publishBotDefinition(second);
        assert.equal((yield* workflow.listBotDefinitions(input)).entries.length, 2);
      }).pipe(Effect.scoped, Effect.provide(workflowTestLayer)),
  );

  it.effect("reads no HEAD path from a removed worktree without spawning Git", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const parent = yield* fileSystem.makeTempDirectoryScoped({ prefix: "t3-removed-wt-" });
      const removed = `${parent}/removed`;
      const workflow = yield* GitWorkflowService.GitWorkflowService;
      assert.strictEqual(yield* workflow.headPath(removed), null);
    }).pipe(
      Effect.scoped,
      Effect.provide(
        GitWorkflowService.layer.pipe(
          Layer.provide(Layer.mock(VcsDriverRegistry.VcsDriverRegistry)({})),
          Layer.provide(Layer.mock(GitManager.GitManager)({})),
          Layer.provide(
            Layer.mock(GitVcsDriver.GitVcsDriver)({
              execute: (input) => Effect.die(`spawned Git in ${input.cwd}`),
            }),
          ),
        ),
      ),
    ),
  );
});
