import { expect } from "e2e";
import { test, WEB } from "./t3.ts";

test(
  "An open bot lets you switch projects, create a bot there and clear the filter",
  WEB,
  async ({ t3, app, browser, screen }) => {
    await browser.emulateMedia({ colorScheme: "dark" });
    const portal = await t3.project("Customer Portal");
    const mobile = await t3.project("Mobile App");
    await t3.thread({ project: mobile, title: "Review the app", messages: ["Review"] });
    const original = await t3.thread({
      project: portal,
      title: "Review the portal",
      messages: ["Review"],
    });
    await t3.open(original);

    const button = (name: string) => screen.getByRole("button", name, { exact: true });
    const createBot = async (name: string) => {
      await button("New bot").tap();
      await screen.getByRole("textbox", "Name").fill(name);
      await button("Create bot").tap();
      await expect(button(name + " Idle")).toBeVisible();
    };
    const projects = screen.getByRole("combobox", "Projects", { exact: false });
    const selectProject = async (name: string) => {
      await projects.tap();
      await screen.getByRole("option", name).tap();
    };
    const scout = button("Scout Idle");
    const atlas = button("Atlas Idle");
    await createBot("Scout");
    await selectProject("Mobile App");
    await app.screenshot("mobile-selected");
    await expect(scout).toBeHidden();
    await expect(screen.getByRole("combobox", "Projects: Mobile App")).toBeVisible();

    await createBot("Atlas");
    await expect(scout).toBeHidden();
    await selectProject("Customer Portal");
    await expect(scout).toBeVisible();
    await expect(atlas).toBeHidden();
    await projects.tap();
    await screen.getByRole("combobox", "Search projects").fill("Mobile");
    await browser.keyboard.press("Shift+Enter");
    await browser.keyboard.press("Escape");
    await expect(scout).toBeVisible();
    await expect(atlas).toBeVisible();
    await button("Bots").tap();
    await selectProject("Customer Portal");
    await screen.getByRole("button", "Bots", { exact: false }).tap();
    await expect(scout).toBeVisible();
    await expect(atlas).toBeHidden();
    await selectProject("All projects");
    await expect(scout).toBeVisible();
    await expect(atlas).toBeVisible();
    await app.screenshot("all-projects");
  },
);
