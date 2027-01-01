import { EnvironmentId } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { act, render } from "../../../test/render";
import type { ShellSyncErrorEnvironment } from "../../state/shell";
import { SidebarShellSyncWarning } from "./SidebarShellSyncWarning";

const state = vi.hoisted(() => ({
  failing: [] as ShellSyncErrorEnvironment[],
  retrySync: vi.fn(),
}));
vi.mock("@effect/atom-react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@effect/atom-react")>()),
  useAtomValue: () => state.failing,
}));
vi.mock("../../state/shell", () => ({
  shellSyncErrorEnvironmentsAtom: {},
  environmentShell: { retrySync: state.retrySync },
}));

describe("SidebarShellSyncWarning", () => {
  it("stays hidden while every environment shell is healthy", async () => {
    state.failing = [];
    await using screen = await render(<SidebarShellSyncWarning />);
    expect(screen.container.textContent).toBe("");
  });

  it("shows the failing environment and retries shell sync on click", async () => {
    state.retrySync.mockReset();
    const envId = EnvironmentId.make("env-lax6e");
    state.failing = [
      {
        environmentId: envId,
        label: "lax6e",
        error: "Could not synchronize environment data.",
      },
    ];
    await using screen = await render(<SidebarShellSyncWarning />);
    expect(screen.container.querySelector('[role="alert"]')).not.toBeNull();
    expect(screen.container.textContent).toContain("lax6e out of sync");
    expect(screen.container.textContent).toContain("Thread statuses may be stale.");

    await act(() => screen.container.querySelector<HTMLButtonElement>("button")?.click());
    expect(state.retrySync).toHaveBeenCalledWith(envId);
  });

  it("summarizes multiple out-of-sync environments and retries each", async () => {
    state.retrySync.mockReset();
    const envA = EnvironmentId.make("env-a");
    const envB = EnvironmentId.make("env-b");
    state.failing = [
      { environmentId: envA, label: "lax6e", error: "Could not synchronize environment data." },
      { environmentId: envB, label: "sea6e", error: "Could not synchronize environment data." },
    ];
    await using screen = await render(<SidebarShellSyncWarning />);
    expect(screen.container.textContent).toContain("2 environments out of sync");

    await act(() => screen.container.querySelector<HTMLButtonElement>("button")?.click());
    expect(state.retrySync).toHaveBeenCalledWith(envA);
    expect(state.retrySync).toHaveBeenCalledWith(envB);
  });
});
