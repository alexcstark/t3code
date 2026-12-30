import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  pickableProjectGroups,
  selectProjectGroupingSettings,
} from "@t3tools/client-runtime/state/project-grouping";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { createContext, useContext, type ReactNode } from "react";

import { useClientSettings } from "~/hooks/useSettings";
import { useSidebarProjectGroups } from "~/hooks/useSidebarProjectGroups";
import { resolveSidebarProjectScopeKeys } from "~/sidebarProjectGrouping";
import { useAllEnvironmentProjectSnapshotsReady } from "~/state/entities";
import { environmentProjects } from "~/state/projects";
import { useUiStateStore } from "~/uiStateStore";

export function isListedBot(thread: EnvironmentThreadShell, now: string) {
  return (
    thread.bot != null && thread.settledOverride !== "settled" && !effectiveSnoozed(thread, { now })
  );
}

function useProjectScope() {
  const projectGroups = useSidebarProjectGroups();
  const projectGroupingSettings = useClientSettings(selectProjectGroupingSettings);
  const persistedProjectScopeKeys = useUiStateStore((store) => store.sidebarProjectScopeKeys);
  const allProjectSnapshotsReady = useAllEnvironmentProjectSnapshotsReady();
  const allProjectConfigsReady = useAtomValue(environmentProjects.projectConfigsReadyAtom);
  const projectKeyByProjectRef = new Map(
    projectGroups.flatMap((group) =>
      group.memberProjects.map(
        (project) => [`${project.environmentId}:${project.id}`, group.projectKey] as const,
      ),
    ),
  );
  // A scope whose project is gone reads as all projects once every snapshot has
  // loaded. The stored keys are left alone, so the scope returns with its project.
  // An archived project's scope reads as all projects, matching the menu.
  const scopeGroups = pickableProjectGroups(projectGroups);
  const archivedProjectKeys = new Set(
    projectGroups.filter((project) => project.archived).map((project) => project.projectKey),
  );
  const chosenProjectScopeKeys = resolveSidebarProjectScopeKeys({
    groups: projectGroups,
    keys: persistedProjectScopeKeys,
    settings: projectGroupingSettings,
    canClearMissingScope: allProjectSnapshotsReady && allProjectConfigsReady,
  }).filter((key) => !archivedProjectKeys.has(key));
  const chosenProjectGroups = scopeGroups.filter((project) =>
    chosenProjectScopeKeys.includes(project.projectKey),
  );
  const chosenScopeProjectKeys =
    chosenProjectGroups.length === 0
      ? null
      : new Set(
          chosenProjectGroups.flatMap((project) =>
            project.memberProjectRefs.map(
              (projectRef) => `${projectRef.environmentId}:${projectRef.projectId}`,
            ),
          ),
        );
  return {
    projectGroups,
    projectKeyByProjectRef,
    scopeGroups,
    chosenProjectScopeKeys,
    chosenProjectGroups,
    chosenScopeProjectKeys,
  };
}

// Both sides of the workspace follow the same project selection, even with the sidebar closed.
const ProjectScope = createContext<ReturnType<typeof useProjectScope> | null>(null);

export function SidebarProjectScopeProvider({ children }: { children: ReactNode }) {
  const scope = useProjectScope();
  return <ProjectScope.Provider value={scope}>{children}</ProjectScope.Provider>;
}

export function useSidebarProjectScope() {
  const scope = useContext(ProjectScope);
  if (scope === null) throw new Error("Missing sidebar project scope");
  return scope;
}
