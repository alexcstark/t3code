import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`
    CREATE TABLE orchestration_v2_working_plans (
      thread_id TEXT PRIMARY KEY REFERENCES orchestration_v2_projection_threads(thread_id) ON DELETE CASCADE,
      plan_json TEXT NOT NULL,
      delivery_json TEXT,
      baseline_run_id TEXT,
      baseline_json TEXT
    )
  `;
});
