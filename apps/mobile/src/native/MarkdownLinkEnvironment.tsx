import type { EnvironmentId } from "@t3tools/contracts";
import { createContext, use, type ReactNode } from "react";

const MarkdownLinkEnvironmentContext = createContext<EnvironmentId | null>(null);

export function MarkdownLinkEnvironmentProvider({
  environmentId,
  children,
}: {
  readonly environmentId: EnvironmentId;
  readonly children: ReactNode;
}) {
  return (
    <MarkdownLinkEnvironmentContext value={environmentId}>
      {children}
    </MarkdownLinkEnvironmentContext>
  );
}

export function useMarkdownLinkEnvironmentId(): EnvironmentId | null {
  return use(MarkdownLinkEnvironmentContext);
}
