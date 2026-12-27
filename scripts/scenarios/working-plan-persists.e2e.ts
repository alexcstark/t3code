import { expect } from "e2e";

import { test, WEB } from "./t3.ts";

test(
  "A thread's working plan keeps its edits when reopened",
  WEB,
  async ({ t3, app, screen, browser }) => {
    await t3.project("demo");
    await t3.open();
    const composer = screen.getByRole("textbox");
    await composer.fill("Add a retry action for failed jobs.");
    await composer.press("Enter");
    await expect(screen.getByRole("button", "Stop generation")).toBeVisible();
    await expect(browser).not.toHaveURL(/\/draft\/|\/$/);
    const threadPath = await browser.evaluate(() => location.pathname);
    const rightPanel = screen.getByRole("button", "Toggle right panel");
    await expect(rightPanel).toBeVisible();
    await app.screenshot("before");

    await rightPanel.tap();
    await screen.getByText("Working Plan", { exact: true }).tap();
    await screen.getByRole("button", "Create working plan").tap();
    await expect(screen.getByText("Saved to this thread")).toBeVisible();

    const goal = screen.getByRole("textbox", "Goal");
    await goal.fill("Let users retry a failed job from its detail view.");
    await screen.getByRole("textbox", "Where we left off").fill("Mapped the failure states.");
    const newStep = screen.getByRole("textbox", "New step");
    const addStep = screen.getByRole("button", "Add step");
    await newStep.fill("Map the failure states");
    await addStep.tap();
    await screen.getByRole("checkbox", "Complete step").tap();
    await newStep.fill("Wire the retry action");
    await addStep.tap();
    await screen.getByRole("button", "Start step").tap();
    await newStep.fill("Verify retry on web and mobile");
    await addStep.tap();
    await screen.getByRole("textbox", "Notes").fill("Keep the original job history.");
    await expect(screen.getByText("Saved to this thread")).toBeVisible();

    await t3.open("/settings");
    await t3.open(threadPath);
    await expect(screen.getByRole("textbox", "Goal")).toHaveValue(
      "Let users retry a failed job from its detail view.",
    );
    await expect(screen.getByRole("textbox", "Notes")).toHaveValue(
      "Keep the original job history.",
    );
    await app.screenshot("working-plan");
  },
);
