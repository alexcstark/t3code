import { resolvePullRequestPreviewTarget } from "@t3tools/client-runtime/change-request-links";
import {
  classifyHostedWorkItemUrl,
  type HostedWorkItemKind,
} from "@t3tools/client-runtime/hosted-work-item-links";
import { resolveIssueLinkTarget } from "@t3tools/client-runtime/issue-links";
import { sourceControlClients } from "@t3tools/client-runtime/source-control-clients";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId, IssueTrackerConnectionList } from "@t3tools/contracts";
import { useGT, useMessages } from "gt-react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { issueEnvironment } from "~/state/issues";
import { pullRequestEnvironment, useSharedPullRequestSummary } from "~/state/pullRequests";
import { useEnvironmentQuery } from "~/state/query";

import { IssueGlyph, issueStatePresentation } from "../issue/issuePresentation";
import { PullRequestGlyph, type PullRequestGlyphIcon } from "../pullRequest/pullRequestIcons";
import { resolvePullRequestState } from "../pullRequest/pullRequestPresentation";
import { MARKDOWN_LINK_ICON_CLASS_NAME, MarkdownExternalLinkContent } from "./MarkdownExternalLink";

export function MarkdownHostedWorkItemLinkContent({
  href,
  host,
  plainText,
  children,
  environmentId,
  projects,
  issueProjects,
  issueTrackers,
  pullRequestsEnabled,
  issuesEnabled,
}: {
  href: string;
  host: string;
  plainText: string | null;
  children: ReactNode;
  environmentId: EnvironmentId | null;
  projects: ReadonlyArray<EnvironmentProject>;
  issueProjects: ReadonlyArray<EnvironmentProject>;
  issueTrackers: IssueTrackerConnectionList | undefined;
  pullRequestsEnabled: boolean;
  issuesEnabled: boolean;
}) {
  const gt = useGT();
  const messages = useMessages();
  const classified = classifyHostedWorkItemUrl(href);
  const changeRequestUrl =
    classified === "change-request"
      ? href
      : classified === "ambiguous"
        ? sourceControlClients.changeRequestUrlFromReferenceAutolink(href)
        : null;
  const previewTarget =
    changeRequestUrl === null
      ? null
      : resolvePullRequestPreviewTarget({
          environmentId,
          projects,
          pullRequestsEnabled,
          url: changeRequestUrl,
        });
  const issueTarget =
    issuesEnabled && environmentId !== null && classified !== "change-request"
      ? resolveIssueLinkTarget({
          url: href,
          projects: issueProjects,
          trackers: issueTrackers,
        })
      : null;
  const previewQuery = useEnvironmentQuery(
    classified === "ambiguous" && previewTarget !== null
      ? pullRequestEnvironment.preview({
          environmentId: previewTarget.environmentId,
          input: previewTarget.input,
        })
      : null,
  );
  const cachedSummary = useSharedPullRequestSummary(
    classified === "change-request" ? (previewTarget?.environmentId ?? null) : null,
    classified === "change-request" ? (previewTarget?.input ?? null) : null,
  );
  const preview = previewQuery.data ?? cachedSummary;
  const previewFailed =
    classified === "ambiguous" &&
    previewTarget !== null &&
    previewQuery.data === null &&
    previewQuery.error !== null;
  const issueQuery = useEnvironmentQuery(
    classified === "ambiguous" &&
      preview === null &&
      (previewTarget === null || previewFailed) &&
      issueTarget !== null &&
      environmentId !== null
      ? issueEnvironment.detail({ environmentId, input: issueTarget.ref })
      : null,
  );

  const resolved = resolveHostedWorkItemKind({
    classified,
    preview,
    previewPending: previewQuery.isPending,
    issue: issueQuery.data,
    issuePending: issueQuery.isPending,
    canResolve: classified !== "ambiguous" || previewTarget !== null || issueTarget !== null,
    messages,
  });
  const changeRequestTerm =
    sourceControlClients.parseChangeRequestUrl(changeRequestUrl ?? href)?.definition.changeRequest
      .singular ?? "pull request";
  const srLabel =
    resolved.kind === "issue"
      ? gt("Issue", { $context: "hosted work item kind" })
      : resolved.kind === "change-request"
        ? changeRequestTerm === "merge request"
          ? gt("Merge request", { $context: "hosted work item kind" })
          : changeRequestTerm === "change request"
            ? gt("Change request", { $context: "hosted work item kind" })
            : gt("Pull request", { $context: "hosted work item kind" })
        : undefined;
  const Icon = resolved.Icon;
  const icon =
    Icon === null ? (
      resolved.keepHostIcon ? undefined : (
        <span
          className="ms-[0.25em] me-[0.2em] inline-block size-[14px] [vertical-align:-0.125em]"
          aria-hidden
        />
      )
    ) : (
      <span
        className="ms-[0.25em] me-[0.2em]"
        aria-hidden
        data-hosted-work-item={resolved.kind ?? undefined}
      >
        <Icon className={cn(MARKDOWN_LINK_ICON_CLASS_NAME, resolved.toneClassName)} />
      </span>
    );

  return (
    <MarkdownExternalLinkContent
      host={host}
      plainText={plainText}
      {...(icon === undefined ? {} : { icon })}
      {...(srLabel === undefined ? {} : { srLabel })}
    >
      {children}
    </MarkdownExternalLinkContent>
  );
}

function resolveHostedWorkItemKind({
  classified,
  preview,
  previewPending,
  issue,
  issuePending,
  canResolve,
  messages,
}: {
  classified: HostedWorkItemKind | null;
  preview: { state: "open" | "closed" | "merged"; isDraft?: boolean | undefined } | null;
  previewPending: boolean;
  issue: { state: Parameters<typeof issueStatePresentation>[0] } | null;
  issuePending: boolean;
  canResolve: boolean;
  messages: ReturnType<typeof useMessages>;
}): {
  kind: "issue" | "change-request" | null;
  Icon:
    | PullRequestGlyphIcon
    | typeof IssueGlyph.issue
    | ReturnType<typeof issueStatePresentation>["Icon"]
    | null;
  toneClassName: string | undefined;
  keepHostIcon: boolean;
} {
  if (classified === "change-request" || preview !== null) {
    if (preview === null) {
      return {
        kind: "change-request",
        Icon: PullRequestGlyph.pullRequest,
        toneClassName: undefined,
        keepHostIcon: false,
      };
    }
    const state = resolvePullRequestState(
      {
        state: preview.state,
        isDraft: preview.isDraft ?? false,
      },
      messages,
    );
    return {
      kind: "change-request",
      Icon: state.Icon,
      toneClassName: state.toneClassName,
      keepHostIcon: false,
    };
  }
  if (classified === "issue" || issue !== null) {
    if (issue === null) {
      return {
        kind: "issue",
        Icon: IssueGlyph.issue,
        toneClassName: undefined,
        keepHostIcon: false,
      };
    }
    const state = issueStatePresentation(issue.state);
    return {
      kind: "issue",
      Icon: state.Icon,
      toneClassName: state.toneClassName,
      keepHostIcon: false,
    };
  }
  if (classified === "ambiguous" && canResolve && (previewPending || issuePending)) {
    return { kind: null, Icon: null, toneClassName: undefined, keepHostIcon: false };
  }
  return { kind: null, Icon: null, toneClassName: undefined, keepHostIcon: true };
}
