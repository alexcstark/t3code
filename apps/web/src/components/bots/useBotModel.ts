import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/models";
import { useEnvironmentSettings } from "~/hooks/useSettings";
import { providerInstanceEntriesFor } from "~/providerInstances";
import { serverEnvironment, EMPTY_SERVER_PROVIDERS } from "~/state/server";
import { scheduledTaskDefaultModel } from "../settings/scheduledTasksSettings.logic";

export function useBotModel(project: EnvironmentProject) {
  const settings = useEnvironmentSettings(project.environmentId);
  const providers =
    useAtomValue(serverEnvironment.providersValueAtom(project.environmentId)) ??
    EMPTY_SERVER_PROVIDERS;
  return scheduledTaskDefaultModel(
    settings,
    project,
    providerInstanceEntriesFor(providers, settings, project.id),
  );
}
