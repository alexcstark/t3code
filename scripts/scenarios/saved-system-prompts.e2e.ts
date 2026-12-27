import { expect } from "e2e";
import { test, WEB } from "./t3.ts";

test(
  "A saved system prompt can be selected for a draft and removed from the library",
  WEB,
  async ({ t3, screen }) => {
    await t3.project("Review");
    await t3.open();
    const manage = screen.getByRole("link", "Manage prompts");
    await manage.tap();
    await screen.getByRole("button", "New prompt").tap();
    await screen.getByRole("textbox", "Prompt name").fill("Review checklist");
    await screen.getByRole("textbox", "System prompt instructions").fill("Review all changes.");
    await screen.getByRole("button", "Save prompt").tap();
    await expect(screen.getByText("Review checklist", { exact: true })).toBeVisible();
    await t3.open();
    await screen.getByRole("combobox", "System prompt").tap();
    await screen.getByRole("option", "Review checklist").tap();
    await screen.getByRole("button", "View").tap();
    await expect(screen.getByText("Review all changes.", { exact: true })).toBeVisible();
    await t3.open();
    await manage.tap();
    await screen.getByRole("button", { name: "Delete", exact: true }).tap();
    await expect(screen.getByRole("button", { name: "Delete", exact: true })).not.toBeVisible();
  },
);
