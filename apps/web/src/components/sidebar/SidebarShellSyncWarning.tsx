import { useAtomValue } from "@effect/atom-react";
import { T, useGT } from "gt-react";
import { TriangleAlertIcon } from "lucide-react";

import { environmentShell, shellSyncErrorEnvironmentsAtom } from "../../state/shell";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "../ui/alert";
import { Button } from "../ui/button";

export function SidebarShellSyncWarning() {
  const gt = useGT();
  const failing = useAtomValue(shellSyncErrorEnvironmentsAtom);

  if (failing.length === 0) return null;

  const first = failing[0]!;
  const title =
    failing.length === 1
      ? gt("{environment} out of sync", { environment: first.label })
      : gt("{count} environments out of sync", { count: failing.length });
  const handleRetry = () => {
    for (const environment of failing) {
      environmentShell.retrySync(environment.environmentId);
    }
  };

  return (
    <Alert variant="warning" controlAlignment="first-line">
      <TriangleAlertIcon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <T>Thread statuses may be stale. Retry or update the app if this server is newer.</T>
      </AlertDescription>
      <AlertAction>
        <Button size="xs" variant="ghost" onClick={handleRetry}>
          <T>Retry</T>
        </Button>
      </AlertAction>
    </Alert>
  );
}
