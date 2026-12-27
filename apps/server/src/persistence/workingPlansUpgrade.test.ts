import { assert, it } from "@effect/vitest";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as Migrator from "effect/sql/Migrator";
import * as SqlClient from "effect/sql/SqlClient";
import ensureWorkingPlans from "./ensureWorkingPlans.ts";
import { checkMigrationHistory, migrationManifest, runMigrations } from "./Migrations.ts";

it.effect("preserves T4 working plans while upgrading past migration 111", () =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* runMigrations({ toMigrationInclusive: 110 });
    yield* Migrator.make({})({
      loader: Migrator.fromRecord({ "111_WorkingPlans": ensureWorkingPlans }),
    });
    yield* sql`
      INSERT INTO orchestration_v2_projection_threads
      (thread_id, project_id, title, default_provider, runtime_mode, interaction_mode, created_at, updated_at, payload_json)
      VALUES ('thread', 'project', 'Plan test', 'codex', 'full-access', 'default', '2026-12-27', '2026-12-27', '{"projectId":"project","group":"Review","bot":{"name":"Keeper"}}')
    `;
    yield* sql`INSERT INTO orchestration_v2_working_plans (thread_id, plan_json)
      VALUES ('thread', '{"title":"keep me"}')`;
    yield* sql`INSERT INTO orchestration_events
      (event_id, aggregate_kind, stream_id, stream_version, event_type, occurred_at, actor_kind, payload_json, metadata_json, application_event_version)
      VALUES ('e', 'thread', 'thread', 0, 'thread.created', '2026-12-27', 'user', '{"projectId":"project","group":"Review"}', '{}', 2)`;
    yield* runMigrations();
    const [row] = yield* sql<{ group_id: string; replay_id: string; bot: string }>`SELECT
      json_extract(t.payload_json, '$.group.id') group_id,
      json_extract(e.payload_json, '$.group.id') replay_id,
      json_extract(t.payload_json, '$.bot.name') bot
      FROM orchestration_v2_projection_threads t JOIN orchestration_events e ON t.thread_id = e.stream_id WHERE e.event_id = 'e'`;
    assert.match(row!.group_id, /^[a-f0-9]{32}$/);
    assert.strictEqual(row!.group_id, row!.replay_id);
    assert.strictEqual(row!.bot, "Keeper");
    assert.deepStrictEqual(yield* runMigrations(), []);
    assert.deepStrictEqual(yield* sql`SELECT plan_json FROM orchestration_v2_working_plans`, [
      { plan_json: '{"title":"keep me"}' },
    ]);
    assert.deepStrictEqual(
      yield* sql`SELECT name FROM effect_sql_migrations WHERE migration_id = 111`,
      [{ name: "SupersededRunAttemptIndex" }],
    );
    assert.strictEqual(
      (yield* sql`SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'orchestration_v2_projection_run_attempts_superseded_idx'`)
        .length,
      1,
    );
  }).pipe(Effect.provide(NodeSqliteClient.layer({ filename: ":memory:" }))),
);

it("rejects unknown variants of the working plans history", () => {
  const history = migrationManifest.filter(([id]) => id < 111).map(([id, name]) => ({ id, name }));
  const plans = { id: 111, name: "WorkingPlans" };
  assert.isUndefined(checkMigrationHistory([...history, plans]).reason);
  assert.isDefined(checkMigrationHistory([...history, { id: 111, name: "Unknown" }]).reason);
  assert.isDefined(checkMigrationHistory([...history.slice(0, -1), plans]).reason);
  assert.isDefined(checkMigrationHistory([...history, plans, { id: 112, name: "Unknown" }]).reason);
});
