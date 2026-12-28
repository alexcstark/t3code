import { GitManagerError, type BotRepository, type PublishBotInput } from "@t3tools/contracts";
import { parseGitRemoteRepository } from "@t3tools/shared/git";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as GitVcsDriver from "../vcs/GitVcsDriver.ts";
import { parseBotMarkdown, renderBotMarkdown } from "./botMarkdown.ts";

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

  const readCatalog = Effect.fn("BotRepository.readCatalog")(function* ({
    cwd,
    branch,
  }: BotRepository) {
    const remote = (yield* run(cwd, ["remote", "get-url", "origin"])).trim();
    const repo = parseGitRemoteRepository(remote);
    const origin = repo ? repo.host + "/" + repo.path : "origin";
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
    const base = tip ?? at("HEAD");
    if (!defaultBranch || !base || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(base))
      return yield* failure(cwd, "Use an origin with a default branch.");
    // Read remote objects without changing HEAD, FETCH_HEAD, the index, or local branch refs.
    yield* run(cwd, [
      "fetch",
      "--no-tags",
      "--no-write-fetch-head",
      "--no-recurse-submodules",
      "--refmap=",
      "origin",
      tip ? ref : "HEAD",
    ]);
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
        const definition = yield* Effect.try({
          try: () => parseBotMarkdown(source, filename!),
          catch: () =>
            failure(
              cwd,
              "Invalid bots/" +
                filename +
                ". Check version, id, name, avatar and routine schedules.",
            ),
        });
        return { blob: blob!, definition };
      }),
    );
    return {
      catalog: { base, origin, defaultBranch, branchExists: tip !== undefined, entries },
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
  return { listBotDefinitions, publishBotDefinition };
});
