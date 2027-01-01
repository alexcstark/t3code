import { parseLinearIssueUrl } from "@t3tools/issue-tracker-linear/shared/issueUrl";

import { sourceControlClients } from "./sourceControlClients.ts";

/**
 * GitHub writes every `#12` through `/issues/12`, including pull requests, so that path stays
 * ambiguous until a read says which one it is. Other hosts keep issues and change requests on
 * separate routes.
 */
export type HostedWorkItemKind = "issue" | "change-request" | "ambiguous";

export function classifyHostedWorkItemUrl(url: string): HostedWorkItemKind | null {
  if (sourceControlClients.parseChangeRequestUrl(url) !== null) return "change-request";
  if (sourceControlClients.parseIssueUrl(url) !== null) {
    return sourceControlClients.changeRequestUrlFromReferenceAutolink(url) !== null
      ? "ambiguous"
      : "issue";
  }
  try {
    return parseLinearIssueUrl(new URL(url)) === null ? null : "issue";
  } catch {
    return null;
  }
}
