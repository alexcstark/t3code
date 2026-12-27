import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`
    CREATE TABLE IF NOT EXISTS orchestration_v2_working_plans (
      thread_id TEXT PRIMARY KEY REFERENCES orchestration_v2_projection_threads(thread_id) ON DELETE CASCADE,
      plan_json TEXT NOT NULL,
      delivery_json TEXT,
      baseline_run_id TEXT,
      baseline_json TEXT
    )
  `;
});

export const reconcileWorkingPlans = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const index = yield* Effect.promise(
    () => import("./Migrations/111_SupersededRunAttemptIndex.ts"),
  );
  yield* sql.withTransaction(
    Effect.gen(function* () {
      yield* sql`SELECT thread_id, plan_json, delivery_json, baseline_run_id, baseline_json FROM orchestration_v2_working_plans LIMIT 0`;
      yield* index.default;

      // A T4 group was a name inside a project. Replay must recover the same ids as the live projection.
      yield* sql`CREATE TEMP TABLE t4_groups (
      project_id TEXT NOT NULL, name TEXT NOT NULL, id TEXT NOT NULL DEFAULT (lower(hex(randomblob(16)))),
      PRIMARY KEY (project_id, name)
    )`;
      yield* sql`INSERT OR IGNORE INTO t4_groups (project_id, name)
      SELECT project_id, json_extract(payload_json, '$.group') FROM orchestration_v2_projection_threads
      WHERE json_valid(payload_json) AND json_type(payload_json, '$.group') = 'text'
      UNION
      SELECT json_extract(payload_json, '$.projectId'), json_extract(payload_json, '$.group')
      FROM orchestration_events
      WHERE application_event_version = 2 AND aggregate_kind = 'thread' AND event_type LIKE 'thread.%'
        AND json_valid(payload_json) AND json_type(payload_json, '$.group') = 'text'`;
      yield* sql`UPDATE orchestration_v2_projection_threads AS t
      SET payload_json = json_set(t.payload_json, '$.group', json_object('id', g.id, 'name', g.name))
      FROM t4_groups AS g
      WHERE t.project_id = g.project_id AND json_valid(t.payload_json) AND json_type(t.payload_json, '$.group') = 'text'
        AND json_extract(t.payload_json, '$.group') = g.name`;
      yield* sql`UPDATE orchestration_events AS e
      SET payload_json = json_set(e.payload_json, '$.group', json_object('id', g.id, 'name', g.name))
      FROM t4_groups AS g
      WHERE e.application_event_version = 2 AND e.aggregate_kind = 'thread' AND e.event_type LIKE 'thread.%'
        AND json_valid(e.payload_json) AND json_type(e.payload_json, '$.group') = 'text'
        AND json_extract(e.payload_json, '$.projectId') = g.project_id
        AND json_extract(e.payload_json, '$.group') = g.name`;
      yield* sql`DROP TABLE temp.t4_groups`;
      yield* sql`UPDATE effect_sql_migrations SET name = 'SupersededRunAttemptIndex'
      WHERE migration_id = 111 AND name = 'WorkingPlans'`;
    }),
  );
});
