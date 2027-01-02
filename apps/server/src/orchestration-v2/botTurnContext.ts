import {
  importedBotMemories,
  type OrchestrationV2ThreadProjection,
  type RunId,
  type ThreadBotProfile,
} from "@t3tools/contracts";
import { QUIET_BOT_REPLY_TOKEN } from "@t3tools/shared/quietBotResponse";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as GitWorkflow from "../git/GitWorkflowService.ts";
import * as ProjectService from "../project/ProjectService.ts";

class BotInstructionsError extends Schema.TaggedError<
  BotInstructionsError,
  { readonly brand: unique symbol }
>()("BotInstructionsError", {
  id: Schema.String,
  branch: Schema.String,
  detail: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {
  override get message() {
    return `Cannot load bots/${this.id}.md on ${this.branch}. ${this.detail}`;
  }
}

export function shouldHintQuietBotReply(
  message: Pick<
    OrchestrationV2ThreadProjection["messages"][number],
    | "createdBy"
    | "scheduledTaskId"
    | "notification"
    | "delegatedCompletion"
    | "senderThreadId"
    | "linkedSender"
  >,
): boolean {
  return (
    message.scheduledTaskId !== undefined ||
    message.notification !== undefined ||
    message.delegatedCompletion !== undefined ||
    message.senderThreadId !== undefined ||
    message.linkedSender !== undefined ||
    message.createdBy !== "user"
  );
}

export const makeBotTurnContext = Effect.gen(function* () {
  const projects = yield* ProjectService.ProjectService;
  const git = yield* GitWorkflow.GitWorkflowService;
  return Effect.fn("BotTurnContext.load")(function* (
    bot: ThreadBotProfile,
    title: string,
    message: OrchestrationV2ThreadProjection["messages"][number],
    runId: RunId,
  ) {
    let { instructions, memories } = bot;
    let text = message.text;
    const { link } = bot;
    if (link?.instructionsFromGit) {
      const { projectId, branch, origin, id } = link;
      const failure = (detail: string, cause?: unknown) =>
        new BotInstructionsError({ id, branch, detail, cause });
      const project = yield* projects
        .getById(projectId)
        .pipe(Effect.mapError((cause) => failure("Check the linked source project.", cause)));
      if (Option.isNone(project))
        return yield* failure("The linked source project is unavailable.");
      const source = yield* git
        .loadBotInstructions({
          cwd: project.value.workspaceRoot,
          branch,
          origin,
          id,
        })
        .pipe(
          Effect.mapError((error) =>
            failure(
              error._tag === "GitManagerError"
                ? error.detail
                : "Check the source project's access to origin.",
              error,
            ),
          ),
        );
      const task = link.routines.find((routine) => routine.taskId === message.scheduledTaskId);
      if (task) {
        const routine = source.routines.find((candidate) => candidate.id === task.id);
        // Webhook text is already rendered from the verified delivery by ScheduledTaskService.
        const webhook = message.id.startsWith(`scheduled-task-message:${task.taskId}:webhook:`);
        if (!routine || (routine.schedule.type === "webhook") !== webhook)
          return yield* failure(`Reimport the changed routine ${task.id} before running it.`);
        if (!webhook) {
          if (routine.prompt.startsWith("/"))
            return yield* failure("Use a plain text routine prompt.");
          text = routine.prompt;
        }
      }
      yield* Effect.logInfo("Loaded bot instructions", {
        runId,
        botId: id,
        branch,
        commit: source.commit,
        files: source.files.map((file) => file.path),
        routine: task?.id,
      });
      instructions = [
        "Git revision: " + source.commit,
        ...source.files.map((file) => file.path + "\n" + file.text),
      ].join("\n\n");
      memories = importedBotMemories(bot, source.memories);
    }
    const context = [
      "Bot: " + title,
      instructions,
      ...(shouldHintQuietBotReply(message)
        ? [
            `If this run has nothing to report to the user, reply with only ${QUIET_BOT_REPLY_TOKEN} (or leave your reply empty) so the run stays quiet.`,
          ]
        : []),
      ...memories.map((memory) => "Remember: " + memory),
    ]
      .filter(Boolean)
      .join("\n");
    return { context, text };
  });
});
