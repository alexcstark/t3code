import { expect } from "e2e";
import { T3_HOME } from "../e2e.config.ts";
import { makeState, runPromise, test, WEB } from "./t3.ts";

test(
  "Shift+Tab switches the draft between Build and Plan and sends in the selected mode",
  WEB,
  async ({ t3, app, screen }) => {
    const project = await t3.project("demo");
    const thread = await t3.thread({ project, title: "Planning", messages: ["Start"] });
    await t3.open(thread);
    const composer = screen.getByTestId("composer-editor");
    await composer.tap();
    await composer.pressSequentially("Review the approach");
    await app.screenshot("before-toggle");
    await composer.press("Shift+Tab");
    const build = screen.getByRole("button", { name: "Plan mode", pressed: false });
    const plan = screen.getByRole("button", { name: "Plan mode", pressed: true });
    await expect(plan).toBeVisible();
    await expect(composer).toHaveText("Review the approach");
    await app.screenshot("planning");
    await composer.press("Shift+Tab");
    await expect(build).toBeVisible();
    await composer.press("Shift+Tab");
    await expect(plan).toBeVisible();
    await composer.press("Enter");
    await expect(screen.getByText("second fixture turn complete")).toBeVisible();
    const result = await runPromise(
      makeState(T3_HOME).cli(["thread", "show", thread.threadId, "--json"]),
    );
    expect(JSON.parse(result.stdout)).toMatchObject({ thread: { interactionMode: "plan" } });

    await composer.pressSequentially("/default");
    await composer.press("Enter");
    await expect(build).toBeVisible();
    await composer.pressSequentially("/plan ");
    await composer.press("Enter");
    await expect(plan).toBeVisible();
    await expect(composer).toHaveText("");

    await composer.pressSequentially("- First");
    await composer.press("Tab");
    await composer.press("Shift+Tab");
    await expect(plan).toBeVisible();
    await plan.tap();
    await expect(build).toBeVisible();
  },
);

test("switching to Plan queues a new turn while Build is running", WEB, async ({ t3, screen }) => {
  const project = await t3.project("busy");
  const thread = await t3.thread({
    project,
    title: "Busy",
    messages: ["Start"],
    model: "showcase",
  });
  await t3.open(thread);
  const composer = screen.getByTestId("composer-editor");
  await composer.tap();
  await composer.pressSequentially("Build it");
  await composer.press("Enter");
  await expect(screen.getByRole("button", "Stop generation")).toBeVisible();
  await composer.press("Shift+Tab");
  await composer.pressSequentially("Plan next");
  await composer.press("Enter");
  await expect(screen.getByRole("button", "Edit queued message")).toBeVisible();
});

test("a side chat starts in the selected mode", WEB, async ({ t3, screen }) => {
  const project = await t3.project("side");
  const thread = await t3.thread({ project, title: "Side test", messages: ["Start"] });
  await t3.open(thread);
  const composer = screen.getByTestId("composer-editor");
  await composer.tap();
  await composer.press("Shift+Tab");
  await composer.pressSequentially("/side Plan the migration");
  await composer.press("Enter");
  await expect(screen.getByRole("button", { name: "Plan mode", pressed: true })).toHaveCount(2);
});
