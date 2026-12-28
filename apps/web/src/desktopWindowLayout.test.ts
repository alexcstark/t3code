import { describe, expect, it } from "vite-plus/test";

import { createWindowThreadFilter, type DesktopWindowLayoutView } from "./desktopWindowLayout";

const projectKeyByProjectRef = new Map([
  ["env:alpha", "alpha"],
  ["env:beta", "beta"],
]);

function visibleIn(
  view: DesktopWindowLayoutView,
  threads: ReadonlyArray<readonly [threadKey: string, projectRef: string, isBot?: boolean]>,
  scopedProjectKeys: ReadonlySet<string> | null = null,
) {
  const filter = createWindowThreadFilter({ view, projectKeyByProjectRef, scopedProjectKeys });
  return filter === null
    ? null
    : threads.filter(([key, ref, isBot = false]) => filter(key, ref, isBot)).map(([key]) => key);
}

const threads = [
  ["env:a1", "env:alpha"],
  ["env:a2", "env:alpha"],
  ["env:b1", "env:beta"],
] as const;

describe("createWindowThreadFilter", () => {
  it("leaves a lone window showing everything", () => {
    expect(
      visibleIn(
        {
          windowId: "home",
          layout: { windows: [{ id: "home", projectScopeKeys: [] }], assignments: {} },
        },
        threads,
      ),
    ).toBeNull();
  });

  it("opens a second window on the same project empty, then shows what moves in", () => {
    const windows = [
      { id: "home", projectScopeKeys: ["alpha"] },
      { id: "second", projectScopeKeys: ["alpha"] },
    ];
    const alphaRefs = new Set(["env:alpha"]);
    expect(
      visibleIn({ windowId: "second", layout: { windows, assignments: {} } }, threads, alphaRefs),
    ).toEqual([]);

    const layout = { windows, assignments: { "env:a2": "second" } };
    expect(visibleIn({ windowId: "second", layout }, threads, alphaRefs)).toEqual(["env:a2"]);
    expect(visibleIn({ windowId: "home", layout }, threads, alphaRefs)).toEqual(["env:a1"]);
  });

  it.each([
    { projectScopeKeys: ["beta"], homeThreads: ["env:a1", "env:a2"], scopedThreads: ["env:b1"] },
    {
      projectScopeKeys: ["alpha", "beta"],
      homeThreads: [],
      scopedThreads: ["env:a1", "env:a2", "env:b1"],
    },
  ])(
    "gives a window its selected projects: $projectScopeKeys",
    ({ projectScopeKeys, homeThreads, scopedThreads }) => {
      const layout = {
        windows: [
          { id: "home", projectScopeKeys: [] },
          { id: "second", projectScopeKeys },
        ],
        assignments: {},
      };
      expect(visibleIn({ windowId: "home", layout }, threads)).toEqual(homeThreads);
      expect(
        visibleIn(
          { windowId: "second", layout },
          threads,
          new Set(projectScopeKeys.map((key) => `env:${key}`)),
        ),
      ).toEqual(scopedThreads);
    },
  );

  it("lets moved threads bypass the project filter but keeps bots in their project", () => {
    const layout = {
      windows: [
        { id: "home", projectScopeKeys: [] },
        { id: "second", projectScopeKeys: ["alpha"] },
      ],
      assignments: { "env:b1": "second", "env:bot": "second" },
    };
    const rows = [...threads, ["env:bot", "env:beta", true]] as const;
    const view = { windowId: "second", layout };
    expect(visibleIn(view, rows, new Set(["env:alpha"]))).toEqual(["env:a1", "env:a2", "env:b1"]);
    expect(visibleIn(view, rows, null)).toContain("env:bot");
  });

  it("falls back to every thread when the layout does not know this window", () => {
    const layout = {
      windows: [
        { id: "home", projectScopeKeys: [] },
        { id: "second", projectScopeKeys: [] },
      ],
      assignments: {},
    };
    expect(visibleIn({ windowId: "stale", layout }, threads)).toBeNull();
  });
});
