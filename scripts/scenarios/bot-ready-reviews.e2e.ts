import { CommandId, MessageId, ThreadId } from "@t3tools/contracts";
import { expect } from "e2e";
import * as Effect from "effect/Effect";

import { T3_HOME } from "../e2e.config.ts";
import { environmentId, rpcClient, runPromise, test, WEB } from "./t3.ts";

const reviews = Effect.fn("scenario.botReviews")(function* (
  origin: string,
  id: string,
  merged = false,
) {
  const client = yield* rpcClient(T3_HOME, origin);
  const threadId = ThreadId.make(id);
  if (!merged) {
    yield* client["orchestration.dispatchCommand"]({
      type: "thread.metadata.update",
      commandId: CommandId.make(id + "-bot"),
      threadId,
      botUpdate: {
        expectedRevision: null,
        profile: { instructions: "", paused: false, avatar: 0, memories: [] },
      },
    });
  }
  for (const number of merged ? [41] : [41, 42, 43]) {
    const key = { threadId, host: "github.com", repository: "example/portal", number };
    if (!merged) {
      yield* client["orchestration.dispatchCommand"]({
        type: "thread.pull-request.link",
        commandId: CommandId.make(id + "-link-" + number),
        ...key,
        url: `https://github.com/example/portal/pull/${number}`,
        source: "created",
      });
    }
    yield* client["orchestration.dispatchCommand"]({
      type: "thread.pull-request-link.sync",
      commandId: CommandId.make(id + "-sync-" + number + merged),
      ...key,
      stack: null,
      snapshot: {
        state: merged ? "merged" : "open",
        isDraft: false,
        updatedAt: null,
        syncedAt: merged ? "2026-01-02T00:00:00.000Z" : "2026-01-01T00:00:00.000Z",
        title: number === 41 ? "Restore the saved filter" : "Refresh the project list",
        baseBranch: "main",
        headBranch: "fix-" + number,
        mergeability: "mergeable",
        checksState: number === 43 ? "pending" : "passing",
      },
    });
  }
}, Effect.scoped);

const newSession = Effect.fn("scenario.newSession")(function* (origin: string, id: string) {
  const client = yield* rpcClient(T3_HOME, origin);
  yield* client["orchestration.dispatchCommand"]({
    type: "message.dispatch",
    commandId: CommandId.make(id + "-next"),
    threadId: ThreadId.make(id),
    messageId: MessageId.make(id + "-next"),
    text: "Check the next issue",
    attachments: [],
    freshContext: true,
    createdBy: "user",
    creationSource: "web",
    dispatchMode: { type: "start_immediately" },
  });
}, Effect.scoped);

test(
  "Ready reviews stay visible across bot runs until merged",
  WEB,
  async ({ t3, app, browser, screen }) => {
    const project = await t3.project("Portal", {
      ".git/config": '[remote "origin"]\n    url = https://github.com/example/portal.git\n',
    });
    const bot = await t3.thread({
      project,
      title: "Build Bot",
      messages: ["Check the queue"],
    });
    const other = await t3.thread({
      project: await t3.project("Mobile App"),
      title: "Other work",
      messages: ["Hello"],
    });
    const origin = app.baseUrl ?? "";
    await runPromise(reviews(origin, bot.threadId));
    await browser.setViewport({ width: 1720, height: 900 });
    await browser.emulateMedia({ colorScheme: "dark" });
    await t3.open(bot);
    await expect(screen.getByRole("button", /Build Bot/).first()).toBeVisible();
    await runPromise(newSession(origin, bot.threadId));
    await expect(screen.getByText("New session")).toBeVisible();
    await expect(screen.getByText("Check the next issue")).toBeVisible();
    const panel = browser.locator('[data-thread-details-panel="inline"]');
    const ready = screen.getByRole("region", "Ready for review");
    const link = (number: number) => ready.getByRole("link", new RegExp("#" + number));
    await expect(panel.getByRole("region", "Ready for review")).toBeVisible();
    await expect(link(41)).toBeVisible();
    await expect(link(42)).toBeVisible();
    await expect(link(43)).toBeHidden();
    await app.screenshot("bot-reviews");
    const url = "https://github.com/example/portal/pull/41";
    await expect(
      browser.locator(`section[aria-label="Ready for review"] a[href="${url}"]`),
    ).toBeVisible();
    await app.open(`/${await runPromise(environmentId(origin))}/${other.threadId}`);
    await screen.getByRole("button", "Bots", { exact: true }).tap();
    await expect(link(41)).toBeVisible();
    const projects = screen.getByRole("combobox", "Projects", { exact: false });
    await projects.tap();
    await screen.getByRole("option", "Mobile App").tap();
    await expect(ready).toBeHidden();
    await projects.tap();
    await screen.getByRole("option", "All projects").tap();
    await expect(link(41)).toBeVisible();
    await runPromise(reviews(origin, bot.threadId, true));
    await expect(link(41)).toBeHidden();
    await app.screenshot("after-merge");
    await expect(link(42)).toBeVisible();
    const toggle = screen.getByRole("button", "Toggle thread details panel");
    await toggle.tap();
    await expect(ready).toBeHidden();
    await expect(toggle).toHaveText("1");
    await toggle.tap();
    await expect(link(42)).toBeVisible();
    await browser.setViewport({ width: 1024, height: 760 });
    await expect(ready).toBeHidden();
    await expect(toggle).toHaveText("1");
    await app.screenshot("panel-closed");
    await toggle.tap();
    await expect(link(42)).toBeVisible();
    await expect(browser.locator('[data-thread-details-panel="popover"]')).toBeVisible();
    // Wait for the details popover to finish opening before capturing the list.
    await browser.evaluate(() => {
      const popup = document
        .querySelector('[data-thread-details-panel="popover"]')
        ?.closest('[role="dialog"]');
      for (const animation of popup?.getAnimations() ?? []) animation.finish();
      return null;
    });
    await app.screenshot("narrow");
    await link(42).tap();
    await expect(browser).toHaveURL(new RegExp(encodeURIComponent(bot.threadId)));
    await expect(screen.getByRole("region", "Workspace panel: #42")).toBeVisible();
  },
);
