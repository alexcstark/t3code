import { expect } from "e2e";
import { run } from "./shell.ts";
import { runPromise, test, WEB } from "./t3.ts";

test(
  "Import a paused bot and publish only selected memories without touching the working project",
  WEB,
  async ({ t3, app, screen, browser }) => {
    await browser.emulateMedia({ colorScheme: "dark" });
    const cwd = await t3.project("t4-bots", {
      "bots/pr-reviewer.md": `---
version: 1
id: pr-reviewer
name: PR Reviewer
avatar: 2
memories:
  - Check CI status.
routines:
  - id: review
    name: Review queue
    everyMinutes: 60
    prompt: Review open pull requests.
  - id: alerts
    name: Handle alerts
    session: fresh
    webhook:
      signature: { header: x-hub-signature-256, encoding: hex, prefix: sha256= }
      dedupe: { replayKey: "{{body.id}}" }
    prompt: "{{body}}"
---

Look for regressions.
`,
    });
    const git = (...args: string[]) => runPromise(run("git", args, { cwd }));
    await git("config", "user.name", "Scenario");
    await git("config", "user.email", "scenario@example.invalid");
    await git("clone", "--bare", ".", "../remote.git");
    await git("remote", "add", "origin", "../remote.git");
    await t3.project("Second project");
    const project = await t3.project("Test project");
    const original = await t3.thread({
      project,
      title: "Working thread",
      messages: ["Check the tests."],
    });
    await t3.open(original);
    const button = (label: string) => screen.getByRole("button", label, { exact: true });
    await button("New bot").tap();
    await button("Import from Git").tap();
    await button("Load bots").tap();
    await expect(screen.getByText("Look for regressions.")).toBeVisible();
    await expect(button("Import bot")).toBeDisabled();
    const secret = "scenario-signing-secret";
    await screen.getByLabel("Signing secret for Handle alerts").fill(secret);
    await app.screenshot("bot-import");
    await button("Import bot").tap();
    await expect(screen.getByText("Send a message to start the conversation.")).toBeVisible();
    if (await browser.locator('[data-thread-panel-toggle] [aria-pressed="false"]').isVisible()) {
      await button("Toggle thread details panel").tap();
    }
    await expect(button("Resume routines")).toBeVisible();
    await expect(screen.getByRole("switch", "Review queue")).toBeVisible();
    await expect(screen.getByRole("switch", "Handle alerts")).toBeVisible();
    await expect(button("Check CI status.")).toBeVisible();
    const privateMemory = "My private reminder.";
    const sharedMemory = "Use separate worktrees.";
    for (const value of [privateMemory, sharedMemory]) {
      await button("Add memory").tap();
      await screen.getByRole("textbox", "Memory").fill(value);
      await button("Save").tap();
      await expect(button(value)).toBeVisible();
    }
    await button("Manage in Git").tap();
    await button("Load bots").tap();
    await screen.getByRole("checkbox", sharedMemory).tap();
    await app.screenshot("bot-publish");
    await button("Commit & push").tap();
    await expect(screen.getByText("Published to stark/bots")).toBeVisible();
    const remote = await git("--git-dir=../remote.git", "show", "stark/bots:bots/pr-reviewer.md");
    expect(remote.stdout).toContain(sharedMemory);
    expect(remote.stdout).toContain("Check CI status.");
    expect(remote.stdout).not.toContain(privateMemory);
    expect(remote.stdout).toContain("session: fresh");
    expect(remote.stdout).toContain('replayKey: "{{body.id}}"');
    expect(remote.stdout).not.toContain(secret);
    expect(remote.stdout).not.toContain("/api/hooks/");
    expect((await git("status", "--porcelain")).stdout).toBe("");
    await button("New bot").tap();
    await button("Import from Git").tap();
    await button("Load bots").tap();
    await button("Open bot").tap();
    await button("Manage in Git").tap();
    await button("Load bots").tap();
    await button("Import bot").tap();
    await expect(button(privateMemory)).toBeVisible();
    await expect(screen.getByRole("switch", "Review queue")).toBeVisible();
    await expect(screen.getByRole("switch", "Handle alerts")).toHaveCount(1);
    await button("Manage in Git").tap();
    await button("Load bots").tap();
    await screen.getByRole("checkbox", sharedMemory).tap();
    await button("Commit & push").tap();
    await expect(screen.getByRole("dialog", "Manage in Git")).not.toBeVisible();
    const revised = await git("--git-dir=../remote.git", "show", "stark/bots:bots/pr-reviewer.md");
    expect(revised.stdout).not.toContain(sharedMemory);
    expect(revised.stdout).not.toContain(privateMemory);
    expect(revised.stdout).toContain("Check CI status.");
    await screen.getByRole("combobox", "Projects").tap();
    await screen.getByRole("option", "Second project").tap();
    await button("New bot").tap();
    await button("Import from Git").tap();
    await button("Load bots").tap();
    await expect(button("Import bot")).toBeVisible();
    await button("Cancel").tap();
    await button("Manage in Git").tap();
    await button("Disconnect").tap();
    await expect(button(sharedMemory)).toBeVisible();
    await expect(button(privateMemory)).toBeVisible();
  },
);
