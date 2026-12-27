import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { expect, it } from "vite-plus/test";

import { emptyWorkingPlan, workingPlanEditorAtom } from "./workingPlan.ts";

it("keeps a local edit through a conflicting save and retries against the reviewed revision", async () => {
  const registry = AtomRegistry.make();
  try {
    const editor = registry.get(workingPlanEditorAtom("environment:thread"));
    editor.syncSaved({ revision: 1, content: { ...emptyWorkingPlan, goal: "Original" } });
    const result = Promise.withResolvers<"conflict">();
    editor.edit({ goal: "User edit" }, () => result.promise);
    const saving = editor.flush();

    editor.syncSaved({
      revision: 2,
      content: { ...emptyWorkingPlan, goal: "Agent edit", summary: "Agent progress" },
    });
    result.resolve("conflict");
    expect(await saving).toBeNull();
    expect(editor.getSnapshot()).toMatchObject({
      status: "conflict",
      content: { goal: "User edit", summary: "Agent progress" },
      saved: { revision: 2, content: { goal: "Agent edit" } },
    });
    editor.edit({ goal: "Reviewed edit" }, async (content, revision) => {
      expect(revision).toBe(2);
      expect(content).toMatchObject({ goal: "Reviewed edit", summary: "Agent progress" });
      return "saved";
    });
    expect(await editor.retry()).toBe(3);
    expect(editor.getSnapshot().status).toBe("saved");
  } finally {
    registry.dispose();
  }
});
