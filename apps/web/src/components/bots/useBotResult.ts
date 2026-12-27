import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { useGT, useMessages } from "gt-react";
import { toastManager } from "../ui/toast";

export function useBotResult() {
  const gt = useGT();
  const messages = useMessages();
  return (result: AtomCommandResult<unknown, unknown>) => {
    if (result._tag === "Success") return true;
    if (!isAtomCommandInterrupted(result)) {
      const error = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: gt("Could not save thread: {cause}", {
          cause: thrownErrorMessage(error, messages) ?? String(error),
        }),
      });
    }
    return false;
  };
}
