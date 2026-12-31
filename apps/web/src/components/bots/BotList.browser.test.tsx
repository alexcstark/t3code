import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "../../../test/render";
import { TooltipProvider } from "../ui/tooltip";
import { BotList } from "./BotList";

const ENV_ID = EnvironmentId.make("env:test");
const PROJECT_ID = ProjectId.make("project:test");

function makeBot(
  id: string,
  title: string,
  extra: {
    parentBotThreadId?: ThreadId;
    hasPendingApprovals?: boolean;
  } = {},
): EnvironmentThreadShell {
  return {
    id: ThreadId.make(id),
    environmentId: ENV_ID,
    projectId: PROJECT_ID,
    title,
    archivedAt: null,
    deletedAt: null,
    hasPendingApprovals: extra.hasPendingApprovals ?? false,
    hasPendingUserInput: false,
    hasActionableProposedPlan: false,
    pendingSubagentRequest: null,
    pendingGuestMessageCount: 0,
    pendingBackgroundTasks: [],
    latestRun: null,
    runtime: null,
    lastVisitedAt: "2026-12-31T12:00:00.000Z",
    bot: {
      avatar: 1,
      paused: false,
      ...(extra.parentBotThreadId ? { parentBotThreadId: extra.parentBotThreadId } : {}),
    },
  } as unknown as EnvironmentThreadShell;
}

describe("BotList", () => {
  it("starts collapsed by default, expands sub-bots via sibling disclosure, and opens sub-bots on click", async () => {
    const lead = makeBot("lead", "Portfolio Manager");
    const subA = makeBot("sub-a", "Strategy Validator", {
      parentBotThreadId: lead.id,
      hasPendingApprovals: true,
    });
    const subB = makeBot("sub-b", "Equities Researcher", {
      parentBotThreadId: lead.id,
    });
    const onOpen = vi.fn();
    const envLabels = new Map([[ENV_ID, "Local"]]);

    await using screen = await render(
      <TooltipProvider>
        <BotList
          bots={[lead, subA, subB]}
          activeKey={null}
          revealRef={() => undefined}
          onOpen={onOpen}
          onNew={() => undefined}
          onContextMenu={() => undefined}
          environmentLabels={envLabels}
          canCreate={false}
        />
      </TooltipProvider>,
    );

    const leadButton = screen.container.querySelector<HTMLButtonElement>(
      `button[data-thread-key="${scopedThreadKey(scopeThreadRef(ENV_ID, lead.id))}"]`,
    );
    expect(leadButton).not.toBeNull();
    expect(screen.container.textContent).not.toContain("Strategy Validator");
    expect(screen.container.textContent).not.toContain("Equities Researcher");

    const toggle = screen.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Show sub-bots of Portfolio Manager"]',
    );
    expect(toggle).not.toBeNull();
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    // Disclosure button must be a sibling, never nested inside the lead row button.
    expect(leadButton?.contains(toggle!)).toBe(false);
    expect(toggle?.textContent).toContain("2");

    toggle!.click();
    await vi.waitFor(() => {
      expect(
        screen.container.querySelector('button[aria-label="Hide sub-bots of Portfolio Manager"]'),
      ).not.toBeNull();
    });

    const hideToggle = screen.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Hide sub-bots of Portfolio Manager"]',
    );
    expect(hideToggle?.getAttribute("aria-expanded")).toBe("true");
    const controlledId = hideToggle?.getAttribute("aria-controls");
    expect(controlledId).toBeTruthy();
    expect(screen.container.querySelector(`#${CSS.escape(controlledId!)}`)).not.toBeNull();

    const subAButton = screen.container.querySelector<HTMLButtonElement>(
      `button[data-thread-key="${scopedThreadKey(scopeThreadRef(ENV_ID, subA.id))}"]`,
    );
    expect(subAButton).not.toBeNull();
    subAButton!.click();
    expect(onOpen).toHaveBeenCalledWith(scopeThreadRef(ENV_ID, subA.id));

    hideToggle!.click();
    await vi.waitFor(() => {
      expect(
        screen.container.querySelector('button[aria-label="Show sub-bots of Portfolio Manager"]'),
      ).not.toBeNull();
    });
    expect(screen.container.textContent).not.toContain("Strategy Validator");
  });

  it("reveals an active descendant even while its parent lead bot is collapsed", async () => {
    const lead = makeBot("lead", "Engineering Lead");
    const subA = makeBot("sub-a", "Platform Engineer", { parentBotThreadId: lead.id });
    const subB = makeBot("sub-b", "DevOps", { parentBotThreadId: lead.id });
    const subBKey = scopedThreadKey(scopeThreadRef(ENV_ID, subB.id));

    await using screen = await render(
      <TooltipProvider>
        <BotList
          bots={[lead, subA, subB]}
          activeKey={subBKey}
          expandedById={{}}
          onToggleExpanded={() => undefined}
          revealRef={() => undefined}
          onOpen={() => undefined}
          onNew={() => undefined}
          onContextMenu={() => undefined}
          environmentLabels={new Map([[ENV_ID, "Local"]])}
          canCreate={false}
        />
      </TooltipProvider>,
    );

    const activeSub = screen.container.querySelector<HTMLButtonElement>(
      `button[data-thread-key="${subBKey}"]`,
    );
    expect(activeSub).not.toBeNull();
    expect(activeSub?.getAttribute("aria-current")).toBe("page");
    expect(screen.container.textContent).not.toContain("Platform Engineer");
  });
});
