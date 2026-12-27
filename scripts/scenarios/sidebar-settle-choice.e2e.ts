/// <reference lib="dom" />
import { expect } from "e2e";
import { test, WEB } from "./t3.ts";

test(
  "A sidebar thread stays put on cancel and can be deleted from the settle dialog",
  WEB,
  async ({ t3, app, screen, browser }) => {
    const project = await t3.project("Review");
    const thread = await t3.thread({
      project,
      title: "Review changes",
      messages: ["Ready for review."],
    });
    await t3.open(thread);
    const row = browser.locator(`li[data-thread-item$=":${thread.threadId}"]`);
    const choose = async () => {
      await row.hover();
      await row.getByRole("button", "Settle thread", { exact: true }).tap();
      await expect(screen.getByText("Settle or delete thread?", { exact: true })).toBeVisible();
    };
    await choose();
    await browser.evaluate(async () => {
      const dialog = document.querySelector('[role="alertdialog"]');
      if (!dialog) throw new Error("Expected the settle or delete dialog.");
      await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished));
      return null;
    });
    await app.screenshot("settle-or-delete");
    await screen.getByRole("button", "Cancel", { exact: true }).tap();
    await expect(row).toBeVisible();
    await choose();
    await screen.getByRole("button", "Delete", { exact: true }).tap();
    await expect(row).not.toBeVisible();
  },
);
