import { expect } from "e2e";

import { test, WEB } from "./t3.ts";

test("A new draft can save a working plan before its first turn", WEB, async ({ t3, screen }) => {
  await t3.project("demo");
  await t3.open();
  await screen.getByRole("button", "Toggle right panel").tap();
  await screen.getByText("Working Plan", { exact: true }).tap();
  await screen.getByRole("button", "Create working plan").tap();
  await expect(screen.getByText("Saved to this thread")).toBeVisible();
  await screen.getByRole("textbox", "Goal").fill("Decide what to build");
  await expect(screen.getByText("Saved to this thread")).toBeVisible();
  await expect(screen.getByRole("button", "Stop generation")).not.toBeVisible();
});
