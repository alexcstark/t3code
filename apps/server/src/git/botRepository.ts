import {
  GitManagerError,
  PROVIDER_SEND_TURN_MAX_INPUT_CHARS,
  type BotRepository,
  type BotDefinition,
  type BotLink,
  type PublishBotInput,
} from "@t3tools/contracts";
import { parseGitRemoteRepository } from "@t3tools/shared/git";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as GitVcsDriver from "../vcs/GitVcsDriver.ts";
import { parseBotMarkdown, renderBotMarkdown } from "./botMarkdown.ts";

export type InstructionSource = BotRepository & Pick<BotLink, "id" | "origin">;
export interface BotInstructions {
  readonly commit: string;
  readonly files: ReadonlyArray<{ path: string; text: string }>;
  readonly memories: ReadonlyArray<string>;
  readonly routines: BotDefinition["routines"];
}

function failure(cwd: string, detail: string) {
  return new GitManagerError({ cwd, operation: "botDefinitions", detail });
}

export const make = Effect.gen(function* () {
  const git = yield* GitVcsDriver.GitVcsDriver;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const run = (
    cwd: string,
    args: string[],
    options: Pick<GitVcsDriver.ExecuteGitInput, "env" | "stdin"> = {},
  ) =>
    git
      .execute({
        cwd,
        args,
        ...options,
        env: { ...options.env, GIT_NO_REPLACE_OBJECTS: "1" },
        operation: "botDefinitions",
        timeoutMs: 30000,
        maxOutputBytes: 512 * 1024,
      })
      .pipe(
        Effect.flatMap((result) =>
          result.stdoutTruncated
            ? Effect.fail(failure(cwd, "Bot file or listing is too large."))
            : Effect.succeed(result.stdout),
        ),
      );

  const readRevision = Effect.fn("BotRepository.readRevision")(function* (
    { cwd, branch }: BotRepository,
    expectedOrigin?: string,
  ) {
    const remote = (yield* run(cwd, ["remote", "get-url", "origin"])).trim();
    const repo = parseGitRemoteRepository(remote);
    const origin = repo ? repo.host + "/" + repo.path : path.isAbsolute(remote) ? remote : "origin";
    if (expectedOrigin !== undefined && (origin === "origin" || origin !== expectedOrigin))
      return yield* failure(cwd, "The bot repository changed. Review the Git link before running.");
    const ref = "refs/heads/" + branch;
    yield* run(cwd, ["check-ref-format", ref]);
    const refs = (yield* run(cwd, ["ls-remote", "--symref", "origin", "HEAD", ref]))
      .trim()
      .split("\n");
    const defaultBranch = refs
      .find((row) => row.startsWith("ref: refs/heads/"))
      ?.split("\t")[0]
      ?.slice("ref: refs/heads/".length);
    const at = (name: string) =>
      refs.find((row) => row.endsWith("\t" + name) && !row.startsWith("ref:"))?.split("\t")[0];
    const tip = at(ref);
    if (expectedOrigin !== undefined && !tip)
      return yield* failure(cwd, "The linked bot branch no longer exists.");
    const base = tip ?? at("HEAD");
    if (!defaultBranch || !base || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(base))
      return yield* failure(cwd, "Use an origin with a default branch.");
    // Check the remote on every run, but only transfer objects the checkout doesn't have.
    const object = yield* run(cwd, ["cat-file", "--batch-check=%(objecttype)"], {
      stdin: base + "\n",
    });
    if (object.trim() !== "commit") {
      yield* run(cwd, [
        "fetch",
        "--no-tags",
        "--no-write-fetch-head",
        "--no-recurse-submodules",
        "--refmap=",
        "origin",
        base,
      ]);
    }
    return { base, origin, defaultBranch, branchExists: tip !== undefined, remote };
  });

  const decodeBot = (cwd: string, source: string, filename: string) =>
    Effect.try({
      try: () => parseBotMarkdown(source, filename),
      catch: () =>
        failure(
          cwd,
          "Invalid bots/" + filename + ". Check the header, instruction files and body.",
        ),
    });

  const loadBotInstructions = Effect.fn("GitWorkflowService.loadBotInstructions")(function* (
    input: InstructionSource,
  ) {
    const { cwd, id } = input;
    const { base } = yield* readRevision(input, input.origin);
    const read = Effect.fn("BotRepository.readInstructionFile")(function* (file: string) {
      const row = yield* run(cwd, ["ls-tree", "-l", "-z", base, "--", file]);
      const match = /^100(?:644|755) blob ([0-9a-f]+)\s+(\d+)\t([^\0]+)\0$/.exec(row);
      if (!match?.[1] || match[3] !== file || Number(match[2]) > 512 * 1024)
        return yield* failure(
          cwd,
          "Expected a regular Markdown file up to 512 KB at " + file + ".",
        );
      const text = (yield* run(cwd, ["cat-file", "blob", match[1]])).trim();
      if (!text || text.includes("\0")) return yield* failure(cwd, "Missing text in " + file + ".");
      return text;
    });
    const botPath = "bots/" + id + ".md";
    const definition = yield* decodeBot(cwd, yield* read(botPath), id + ".md");
    const required = definition.instructionsFromGit;
    if (!required || !definition.instructions.trim() || required.includes(botPath))
      return yield* failure(
        cwd,
        "Check instructionsFromGit and the instructions in " + botPath + ".",
      );
    const files = [{ path: botPath, text: definition.instructions }];
    let length = definition.instructions.length;
    for (const path of required) {
      const text = yield* read(path);
      length += text.length;
      if (length > PROVIDER_SEND_TURN_MAX_INPUT_CHARS)
        return yield* failure(cwd, "The bot instructions are too long. Shorten " + path + ".");
      files.push({ path, text });
    }
    return { commit: base, files, memories: definition.memories, routines: definition.routines };
  });

  const readCatalog = Effect.fn("BotRepository.readCatalog")(function* (input: BotRepository) {
    const { cwd } = input;
    const { base, origin, defaultBranch, branchExists, remote } = yield* readRevision(input);
    const rows = (yield* run(cwd, ["ls-tree", "-l", "-z", base, "--", "bots/"]))
      .split("\0")
      .filter((row) => row.endsWith(".md"));
    if (rows.length > 100)
      return yield* failure(cwd, "A bot library can contain up to 100 Markdown files.");
    const sizes = new Map<string, number>();
    let bytes = 0;
    const entries = yield* Effect.forEach(rows, (row) =>
      Effect.gen(function* () {
        const match =
          /^100(?:644|755) blob ([0-9a-f]+)\s+(\d+)\tbots\/([a-z0-9][a-z0-9_-]{0,79}\.md)$/.exec(
            row,
          );
        if (!match)
          return yield* failure(cwd, "Use regular files named bots/<id>.md with lowercase IDs.");
        const [, blob, size, filename] = match;
        bytes += Number(size);
        if (bytes > 1024 * 1024) return yield* failure(cwd, "Bot library exceeds 1 MB.");
        sizes.set(blob!, Number(size));
        const source = yield* run(cwd, ["cat-file", "blob", blob!]);
        const definition = yield* decodeBot(cwd, source, filename!);
        return { blob: blob!, definition };
      }),
    );
    return {
      catalog: { base, origin, defaultBranch, branchExists, entries },
      sizes,
      bytes,
      remote,
    };
  });

  const listBotDefinitions = Effect.fn("GitWorkflowService.listBotDefinitions")(function* (
    input: BotRepository,
  ) {
    return (yield* readCatalog(input)).catalog;
  });

  const publishBotDefinition = Effect.fn("GitWorkflowService.publishBotDefinition")(function* (
    input: PublishBotInput,
  ) {
    const { cwd, branch, base, definition } = input;
    const { catalog: current, bytes, sizes, remote } = yield* readCatalog(input);
    const previous = current.entries.find((item) => item.definition.id === definition.id);
    if (
      input.origin !== current.origin ||
      current.base !== base ||
      (previous?.blob ?? null) !== input.blob
    )
      return yield* failure(
        cwd,
        "The remote changed. Reload and review the bot before publishing.",
      );
    if (current.defaultBranch === branch)
      return yield* failure(cwd, "Choose a separate branch for bot updates.");
    const target = (yield* run(cwd, ["remote", "get-url", "--push", "--all", "origin"])).trim();
    if (remote !== target || target.includes("\n"))
      return yield* failure(cwd, "Origin must have a single matching fetch and push URL.");
    const file = "bots/" + definition.id + ".md";
    const markdown = renderBotMarkdown(definition);
    const size = new TextEncoder().encode(markdown).length;
    if (size > 512 * 1024 || bytes - (sizes.get(previous?.blob ?? "") ?? 0) + size > 1024 * 1024)
      return yield* failure(cwd, "Bot files must fit in 512 KB each and 1 MB combined.");
    const blob = (yield* run(cwd, ["hash-object", "-w", "--stdin"], { stdin: markdown })).trim();
    const push = (commit: string) =>
      run(cwd, [
        "push",
        "--no-follow-tags",
        "--recurse-submodules=no",
        "origin",
        commit + ":refs/heads/" + branch,
      ]);
    if (blob === previous?.blob) {
      if (!current.branchExists) yield* push(base);
      return { commit: base, blob };
    }
    if (!previous && current.entries.length >= 100)
      return yield* failure(cwd, "A bot library can contain up to 100 Markdown files.");
    const dir = yield* fs
      .makeTempDirectoryScoped({ prefix: "t4-bot-index-" })
      .pipe(Effect.mapError(() => failure(cwd, "Could not create a temporary Git index.")));
    const env = { GIT_INDEX_FILE: path.join(dir, "index") };
    yield* run(cwd, ["read-tree", base], { env });
    yield* run(cwd, ["update-index", "--add", "--cacheinfo", "100644", blob, file], { env });
    const tree = (yield* run(cwd, ["write-tree"], { env })).trim();
    const commit = (yield* run(cwd, [
      "commit-tree",
      tree,
      "-p",
      base,
      "-m",
      "chore: update bot " + definition.id,
    ])).trim();
    yield* push(commit);
    return { commit, blob };
  }, Effect.scoped);
  return { loadBotInstructions, listBotDefinitions, publishBotDefinition };
});
