import { useAtomValue } from "@effect/atom-react";
import { resolvePullRequestPreviewTarget } from "@t3tools/client-runtime/change-request-links";
import { classifyHostedWorkItemUrl } from "@t3tools/client-runtime/hosted-work-item-links";
import { resolveIssueLinkTarget } from "@t3tools/client-runtime/issue-links";
import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import { EnvironmentId } from "@t3tools/contracts";
import { AsyncResult, Atom } from "effect/reactivity";
import { useMemo } from "react";

import { issueEnvironment } from "../state/issues";
import { composerPullRequests } from "../state/pull-requests";
import { environmentProjects } from "../state/projects";
import { serverEnvironment } from "../state/server";
import { useMarkdownLinkEnvironmentId } from "./MarkdownLinkEnvironment";

const resolvedKindsAtom = Atom.family((key: string) =>
  Atom.make((get) => {
    const { environmentId, urls } = JSON.parse(key) as {
      environmentId: string;
      urls: string[];
    };
    const envId = EnvironmentId.make(environmentId);
    const config = get(serverEnvironment.configValueAtom(envId));
    const projects = get(environmentProjects.projectsAtom).filter(
      (project) => project.environmentId === envId,
    );
    const pullRequestsEnabled = config !== null;
    const issuesEnabled = config?.environment.capabilities.issues === true;
    const kinds: Record<string, "issue" | "change-request"> = {};
    for (const url of urls) {
      const changeRequestUrl = sourceControlClients.changeRequestUrlFromReferenceAutolink(url);
      const previewTarget =
        changeRequestUrl === null
          ? null
          : resolvePullRequestPreviewTarget({
              environmentId: envId,
              projects,
              pullRequestsEnabled,
              url: changeRequestUrl,
            });
      if (previewTarget !== null) {
        const preview = get(
          composerPullRequests.preview({
            environmentId: envId,
            input: previewTarget.input,
          }),
        );
        if (AsyncResult.isSuccess(preview)) {
          kinds[url] = "change-request";
          continue;
        }
        if (preview.waiting) continue;
      }
      if (!issuesEnabled) continue;
      const issueTarget = resolveIssueLinkTarget({ url, projects });
      if (issueTarget === null) continue;
      const detail = get(issueEnvironment.detail({ environmentId: envId, input: issueTarget.ref }));
      if (AsyncResult.isSuccess(detail)) kinds[url] = "issue";
    }
    return kinds;
  }).pipe(Atom.withLabel(`mobile-hosted-work-item-kinds:${key}`), Atom.setIdleTTL(5 * 60_000)),
);

export function useHostedWorkItemLinkKinds(
  urls: ReadonlyArray<string>,
): Readonly<Record<string, "issue" | "change-request">> {
  const environmentId = useMarkdownLinkEnvironmentId();
  useAtomValue(environmentProjects.projectsAtom);
  const ambiguous = urls.filter((url) => classifyHostedWorkItemUrl(url) === "ambiguous").sort();
  const resolved = useAtomValue(
    environmentId === null || ambiguous.length === 0
      ? EMPTY_KINDS_ATOM
      : resolvedKindsAtom(JSON.stringify({ environmentId, urls: ambiguous })),
  );
  return useMemo(() => {
    const kinds: Record<string, "issue" | "change-request"> = { ...resolved };
    for (const url of urls) {
      const classified = classifyHostedWorkItemUrl(url);
      if (classified === "issue" || classified === "change-request") kinds[url] = classified;
    }
    return kinds;
  }, [resolved, urls]);
}

const EMPTY_KINDS_ATOM = Atom.make({} as Record<string, "issue" | "change-request">).pipe(
  Atom.withLabel("mobile-hosted-work-item-kinds:empty"),
);
