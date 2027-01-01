import { classifyHostedWorkItemUrl } from "@t3tools/client-runtime/hosted-work-item-links";
import {
  isMonochromeSourceControlIcon,
  sourceControlClients,
} from "@t3tools/client-runtime/source-control-clients";
import type { ImageSourcePropType } from "react-native";

import { SOURCE_CONTROL_LINK_ICON_SOURCES } from "./markdownLinkIcons.generated";

export interface MarkdownLinkIcon {
  readonly source: ImageSourcePropType;
  /** A mark drawn in the text colour takes the link's colour; a coloured mark keeps its own. */
  readonly tints: boolean;
}

const WORK_ITEM_LINK_ICON_SOURCES = {
  issue: require("../../assets/work-item-icons/issue.png") as ImageSourcePropType,
  "change-request": require("../../assets/work-item-icons/pull-request.png") as ImageSourcePropType,
} as const;

// `vp run sync:link-icons` renders each host's artwork into the bundled image this reads.
export function markdownLinkIcon(
  host: string,
  href?: string,
  resolvedKind?: "issue" | "change-request",
): MarkdownLinkIcon | null {
  const kind = resolvedKind ?? (href === undefined ? null : classifyHostedWorkItemUrl(href));
  if (kind === "issue" || kind === "change-request") {
    return { source: WORK_ITEM_LINK_ICON_SOURCES[kind], tints: true };
  }
  const definition = sourceControlClients.findByPublicDomain(host);
  const source = definition && SOURCE_CONTROL_LINK_ICON_SOURCES[definition.kind];
  return definition?.icon && source
    ? { source, tints: isMonochromeSourceControlIcon(definition.icon) }
    : null;
}
