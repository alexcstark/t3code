import { expect } from "e2e";
import { test, WEB } from "./t3.ts";

test(
  "A bot keeps its instructions, memory and routines when reopened",
  WEB,
  async ({ t3, app, browser, screen }) => {
    await browser.emulateMedia({ colorScheme: "dark" });
    const project = await t3.project("DataCore");
    const original = await t3.thread({
      project,
      title: "Review connection recovery",
      messages: ["Check the reconnect tests."],
    });
    await t3.open(original);
    await screen.getByRole("button", "New bot").tap();
    await screen.getByRole("button", "Avatar 1").tap();
    await screen.getByRole("textbox", "Name").fill("Chief of Staff");
    await screen
      .getByRole("textbox", "Instructions")
      .fill("Summarize decisions and follow up on blockers.");
    await screen.getByRole("button", "Create bot", { exact: true }).tap();
    await expect(screen.getByRole("button", "Chief of Staff Idle", { exact: true })).toBeVisible();
    await screen.getByRole("button", "New bot").tap();
    await screen.getByRole("textbox", "Name").fill("DataCore Engineer");
    await screen
      .getByRole("textbox", "Instructions")
      .fill("Review pull requests, investigate CI failures, and flag decisions for me.");
    await app.screenshot("new-bot");
    await screen.getByRole("button", "Create bot", { exact: true }).tap();
    const row = screen.getByRole("button", "DataCore Engineer Idle", { exact: true });
    await expect(row).toBeVisible();
    await expect(screen.getByRole("button", "Thread actions for DataCore Engineer")).toBeVisible();
    const path = await browser.evaluate(() => location.pathname);
    const memory = screen.getByRole("button", "Add memory");
    if (!(await browser.locator("[data-thread-details-card]").isVisible())) {
      await screen.getByRole("button", "Toggle thread details panel").tap();
    }
    await memory.tap();
    await screen.getByRole("textbox", "Memory").fill("Never merge without my approval.");
    await screen.getByRole("button", "Save", { exact: true }).tap();
    await screen.getByRole("button", "Add routine").tap();
    await screen.getByRole("textbox", "Name").fill("Morning PR review");
    await screen
      .getByRole("textbox", "Prompt")
      .fill("Review open pull requests and summarize any failures.");
    await screen.getByRole("button", "Create task").tap();
    await expect(screen.getByRole("switch", "Morning PR review")).toBeVisible();
    await screen.getByRole("button", "Chief of Staff Idle", { exact: true }).tap();
    await expect(screen.getByText("Summarize decisions and follow up on blockers.")).toBeVisible();
    await expect(screen.getByRole("button", "Never merge without my approval.")).not.toBeVisible();
    await t3.open(path);
    await expect(screen.getByText("Never merge without my approval.")).toBeVisible();
    await expect(screen.getByRole("switch", "Morning PR review")).toBeVisible();
    await screen.getByRole("button", "Expand DataCore Engineer").tap();
    await expect(screen.getByRole("dialog", "DataCore Engineer")).toBeVisible();
    await app.screenshot("bot-workspace");
    await screen
      .getByRole("dialog", "DataCore Engineer")
      .getByRole("button", "Close", { exact: true })
      .tap();
    const composer = screen.getByRole("textbox");
    await composer.fill("Remember to use a separate worktree for each fix.");
    await composer.press("Enter");
    await expect(
      screen.getByText("to use a separate worktree for each fix.", { exact: true }),
    ).toBeVisible();
    await expect(
      screen.getByRole("button", "DataCore Engineer Needs you", { exact: true }),
    ).toBeVisible();
    await app.screenshot("bot-reply");
    await screen.getByRole("button", "Pause routines").tap();
    await expect(screen.getByRole("button", "Resume routines")).toBeVisible();
    await screen.getByRole("button", "Resume routines").tap();
    await expect(screen.getByRole("button", "Pause routines")).toBeVisible();
  },
);

test(
  "A conversation can become a bot and return to the same thread",
  WEB,
  async ({ t3, app, screen, browser }) => {
    const project = await t3.project("DataCore");
    const original = await t3.thread({
      project,
      title: "PR Reviewer",
      messages: ["Review the reconnect changes."],
    });
    await t3.open(original);
    await screen.getByRole("button", "Thread actions for PR Reviewer").tap();
    await screen.getByRole("menuitem", "Convert to bot").tap();
    await screen.getByRole("button", "Avatar 3").tap();
    await screen.getByRole("textbox", "Instructions").fill("Review recent changes.");
    await screen.getByRole("button", "Convert to bot", { exact: true }).tap();
    await expect(screen.getByRole("button", "Edit bot")).toBeVisible();
    await expect(browser).toHaveURL(new RegExp(original.threadId));
    await expect(screen.getByText("Review the reconnect changes.", { exact: true })).toBeVisible();
    await app.screenshot("converted");
    await screen.getByRole("button", "Add memory").tap();
    await screen.getByRole("textbox", "Memory").fill("Check CI before leaving a review.");
    await screen.getByRole("button", "Save", { exact: true }).tap();
    await screen.getByRole("button", "Check CI before leaving a review.").tap();
    await screen.getByRole("button", "Delete memory").tap();
    await expect(screen.getByRole("dialog", "Edit memory")).not.toBeVisible();
    await expect(screen.getByRole("button", "Check CI before leaving a review.")).not.toBeVisible();
    await screen.getByRole("button", "Edit bot").tap();
    await screen.getByRole("button", "Convert to regular thread").tap();
    await screen
      .getByRole("dialog", "Convert to regular thread?")
      .getByRole("button", "Convert to regular thread")
      .tap();
    await expect(screen.getByRole("dialog", "Convert to regular thread?")).not.toBeVisible();
    await expect(screen.getByRole("button", "Edit bot")).not.toBeVisible();
    await expect(browser).toHaveURL(new RegExp(original.threadId));
    await expect(screen.getByText("Review the reconnect changes.", { exact: true })).toBeVisible();
  },
);
