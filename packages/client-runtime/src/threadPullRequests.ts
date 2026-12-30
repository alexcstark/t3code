import type { ThreadPullRequestLink, ThreadPullRequestWatch } from "@t3tools/contracts";
import { visibleThreadPullRequests } from "@t3tools/shared/threadPullRequests";
import { makeThreadPullRequests } from "@t3tools/source-control-core/shared/threadPullRequests";

import { sourceControlClients } from "./sourceControlClients.ts";
import type { EnvironmentThreadShell } from "./state/models.ts";

export {
  threadPullRequestSearchTerms,
  visibleThreadPullRequests,
} from "@t3tools/shared/threadPullRequests";
export {
  pullRequestListLines,
  type PullRequestListLine,
  type ThreadCurrentPullRequest,
  type ThreadPullRequestBadge,
  type ThreadPullRequestChain,
} from "@t3tools/source-control-core/shared/threadPullRequests";

export const {
  normalizeThreadPullRequestKey,
  legacyThreadPullRequestKey,
  threadPullRequestKeysEqual,
  threadPullRequestKeyOf,
  resolveThreadCurrentPullRequest,
  resolveThreadCurrentPullRequestLink,
  resolveThreadPullRequestChains,
  resolveThreadPullRequestBadge,
  threadPullRequestsOf,
  applyThreadPullRequestLinkUpdate,
} = makeThreadPullRequests(sourceControlClients);

type BotThread = Pick<EnvironmentThreadShell, "environmentId" | "id" | "title" | "pullRequests">;

interface BotPullRequest {
  readonly key: string;
  readonly thread: BotThread;
  readonly link: ThreadPullRequestLink;
}

function watchBlocksReview(watch: ThreadPullRequestWatch): boolean {
  // Older watches omit checksPending until refreshed. Wait for a confirmed result.
  return (
    watch.checksPending !== false ||
    watch.failedChecks.length > 0 ||
    (watch.awaitingApproval?.length ?? 0) > 0 ||
    watch.conflicting ||
    watch.rebaseRequired === true
  );
}

export function readyBotPullRequests(bots: readonly BotThread[]): BotPullRequest[] {
  const latest = new Map<string, BotPullRequest>();
  const blocked = new Set<string>();
  for (const thread of bots) {
    for (const link of visibleThreadPullRequests(thread.pullRequests)) {
      const key = JSON.stringify([thread.environmentId, threadPullRequestKeyOf(link)]);
      // Watches update independently of snapshots, including on another bot's copy.
      if (link.watch && watchBlocksReview(link.watch)) blocked.add(key);
      if (!link.snapshot) continue;
      const previous = latest.get(key)?.link.snapshot;
      // A newer sync on another bot may have closed the same PR.
      if (!previous || previous.syncedAt < link.snapshot.syncedAt) {
        latest.set(key, { key, thread, link });
      }
    }
  }
  return Array.from(latest.values()).filter(
    ({ key, link: { snapshot } }) =>
      !blocked.has(key) &&
      snapshot?.state === "open" &&
      !snapshot.isDraft &&
      snapshot.checksState === "passing" &&
      snapshot.reviewDecision !== "changes-requested" &&
      snapshot.mergeability !== "conflicting" &&
      !snapshot.rebaseRequired,
  );
}
