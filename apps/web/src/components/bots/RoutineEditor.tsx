import type { EnvironmentId, ScheduledTask } from "@t3tools/contracts";
import type { ThreadStructureThread } from "@t3tools/client-runtime/state/models";
import { ScheduledTaskEditorDialog } from "../settings/ScheduledTasksSettings";
import { SettingsScopeProvider } from "../settings/SettingsScopeContext";

export default function RoutineEditor({
  environmentId,
  thread,
  task,
  onClose,
}: {
  environmentId: EnvironmentId;
  thread: ThreadStructureThread;
  task: ScheduledTask | null;
  onClose: () => void;
}) {
  return (
    <SettingsScopeProvider search={{ machine: environmentId }} onChange={() => {}}>
      <ScheduledTaskEditorDialog
        initialEnvironmentId={environmentId}
        botThread={thread}
        task={task}
        onClose={onClose}
      />
    </SettingsScopeProvider>
  );
}
