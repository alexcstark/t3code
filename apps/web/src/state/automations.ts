/**
 * Automated threads: threads with a scheduled task bound to them, across every
 * connected environment. They live on the Automations page instead of the
 * sidebar thread list, because each run re-sorts them to the top.
 *
 * @module state/automations
 */
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScheduledTask } from "@t3tools/contracts/scheduledTask";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";

import { environmentPresentations } from "./presentation";
import { serverEnvironment } from "./server";

export interface EnvironmentAutomations {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  readonly connected: boolean;
  readonly error: boolean;
  /** Null until the environment's live task list has answered. */
  readonly tasks: readonly ScheduledTask[] | null;
}

const environmentAutomationsAtom = Atom.make((get): readonly EnvironmentAutomations[] => {
  const presentations = get(environmentPresentations.presentationsAtom);
  const environments: EnvironmentAutomations[] = [];
  for (const [environmentId, presentation] of presentations) {
    const connected =
      presentation.connection.phase === "connected" && presentation.serverConfig !== null;
    const label = presentation.entry.target.label;
    if (!connected) {
      environments.push({ environmentId, label, connected, error: false, tasks: null });
      continue;
    }
    const result = get(serverEnvironment.scheduledTasksLive({ environmentId, input: {} }));
    environments.push({
      environmentId,
      label,
      connected,
      error: result._tag === "Failure",
      tasks: Option.getOrNull(AsyncResult.value(result))?.tasks ?? null,
    });
  }
  return environments;
}).pipe(Atom.withLabel("web-automations:environments"));

export function useEnvironmentAutomations() {
  return useAtomValue(environmentAutomationsAtom);
}
