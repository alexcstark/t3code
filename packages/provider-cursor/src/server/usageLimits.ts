import type { ServerProviderUsageWindow } from "@t3tools/contracts";
import type { CursorSettings } from "../settings.ts";
import { CURSOR_USAGE_WINDOWS } from "@t3tools/shared/usageLimits";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import {
  clampPercent,
  makeUnavailableUsageLimits,
  makeUsageLimits,
} from "@t3tools/provider-core/server/usageLimits";
import { DEFAULT_CURSOR_API_ENDPOINT, exchangeCursorApiKey } from "./apiKey.ts";

/** Expired JWTs cannot read usage; leave opaque tokens for the API to accept or reject. */
function cursorAuthTokenExpired(token: string, nowMs: number): boolean {
  const payload = token.split(".")[1];
  if (!payload) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      exp?: unknown;
    };
    return typeof decoded.exp === "number" && decoded.exp * 1000 <= nowMs;
  } catch {
    return false;
  }
}

const CursorUsageResponse = Schema.Struct({
  billingCycleStart: Schema.optional(Schema.Union([Schema.String, Schema.Number])),
  billingCycleEnd: Schema.optional(Schema.Union([Schema.String, Schema.Number])),
  planUsage: Schema.optional(
    Schema.Struct({
      totalPercentUsed: Schema.optional(Schema.Number),
      autoPercentUsed: Schema.optional(Schema.Number),
      apiPercentUsed: Schema.optional(Schema.Number),
    }),
  ),
});

/** Cursor's dashboard percentages include bonus usage; spend / limit does not. */
export function cursorUsageResponseToLimits(
  response: typeof CursorUsageResponse.Type,
  checkedAt: string,
) {
  const reset = DateTime.make(Number(response.billingCycleEnd));
  const resetsAt =
    Number(response.billingCycleEnd) > 0 && Option.isSome(reset)
      ? DateTime.formatIso(reset.value)
      : undefined;
  const cycleStart = Number(response.billingCycleStart);
  const windowDurationMins =
    resetsAt && cycleStart > 0
      ? Math.round((Number(response.billingCycleEnd) - cycleStart) / 60_000)
      : 0;
  const windows: ServerProviderUsageWindow[] = [];
  if (response.planUsage) {
    for (const { id, label } of CURSOR_USAGE_WINDOWS) {
      const usedPercent = response.planUsage[id];
      if (usedPercent === undefined || !Number.isFinite(usedPercent)) continue;
      windows.push({
        id,
        kind: "monthly",
        label,
        usedPercent: clampPercent(usedPercent),
        ...(resetsAt ? { resetsAt } : {}),
        ...(windowDurationMins > 0 ? { windowDurationMins } : {}),
      });
    }
  }
  return windows.length > 0
    ? makeUsageLimits({ checkedAt, windows })
    : makeUnavailableUsageLimits({ checkedAt, reason: "unsupported" });
}

export const readCursorUsageLimits = Effect.fn("readCursorUsageLimits")(function* (
  settings: Pick<CursorSettings, "apiEndpoint">,
  environment: NodeJS.ProcessEnv = process.env,
) {
  const checkedAt = DateTime.formatIso(yield* DateTime.now);
  return yield* Effect.gen(function* () {
    const endpoint = (
      settings.apiEndpoint?.trim() ||
      environment.CURSOR_API_ENDPOINT?.trim() ||
      DEFAULT_CURSOR_API_ENDPOINT
    ).replace(/\/$/, "");
    const nowMs = DateTime.toEpochMillis(yield* DateTime.now);
    const configuredAuthToken = environment.CURSOR_AUTH_TOKEN?.trim();
    const authToken =
      configuredAuthToken && !cursorAuthTokenExpired(configuredAuthToken, nowMs)
        ? configuredAuthToken
        : undefined;
    const usageAuthFile = environment.CURSOR_USAGE_AUTH_FILE?.trim();
    const apiKey = environment.CURSOR_API_KEY?.trim();
    const readUsage = Effect.fn("readCursorUsageLimits.readUsage")(function* (token: string) {
      const client = yield* HttpClient.HttpClient;
      const response = yield* client.execute(
        HttpClientRequest.post(
          `${endpoint}/aiserver.v1.DashboardService/GetCurrentPeriodUsage`,
        ).pipe(
          HttpClientRequest.bearerToken(token),
          HttpClientRequest.setHeaders({
            "connect-protocol-version": "1",
            "x-cursor-client-type": "cli",
          }),
          HttpClientRequest.bodyJsonUnsafe({}),
        ),
      );
      const body = yield* HttpClientResponse.schemaBodyJson(CursorUsageResponse)(
        yield* HttpClientResponse.filterStatusOk(response),
      );
      return cursorUsageResponseToLimits(body, checkedAt);
    });
    const readFileToken = Effect.gen(function* () {
      if (!usageAuthFile) return undefined;
      const fs = yield* FileSystem.FileSystem;
      const credentials = yield* fs
        .readFileString(usageAuthFile)
        .pipe(
          Effect.flatMap(
            Schema.decodeUnknownEffect(
              Schema.fromJsonString(Schema.Struct({ accessToken: Schema.optional(Schema.String) })),
            ),
          ),
        );
      return credentials.accessToken?.trim() || undefined;
    });

    let attempted = false;
    // A leftover dashboard token must not hide the signed-in account's limits.
    if (authToken) {
      attempted = true;
      const primary = yield* readUsage(authToken).pipe(Effect.option);
      if (Option.isSome(primary)) return primary.value;
    }

    if (usageAuthFile) {
      // A configured file is the account login when no live dashboard token is available.
      if (!attempted) {
        const fileToken = yield* readFileToken;
        if (!fileToken) return makeUnavailableUsageLimits({ checkedAt, reason: "unsupported" });
        return yield* readUsage(fileToken);
      }
      const fileToken = yield* readFileToken.pipe(Effect.option);
      if (Option.isSome(fileToken) && fileToken.value) {
        const fallback = yield* readUsage(fileToken.value).pipe(Effect.option);
        if (Option.isSome(fallback)) return fallback.value;
      }
    }

    if (apiKey) {
      if (endpoint !== DEFAULT_CURSOR_API_ENDPOINT) {
        if (!attempted) {
          return makeUnavailableUsageLimits({
            checkedAt,
            reason: "unsupported",
            message: "Cursor usage for an API key requires the default Cursor endpoint.",
          });
        }
      } else {
        attempted = true;
        const exchanged = yield* exchangeCursorApiKey(apiKey);
        return yield* readUsage(exchanged);
      }
    }

    return makeUnavailableUsageLimits({
      checkedAt,
      reason: attempted || configuredAuthToken ? "probeFailed" : "unsupported",
      ...(attempted || configuredAuthToken
        ? { message: "Cursor could not read usage limits." }
        : {}),
    });
  }).pipe(
    Effect.timeout("10 seconds"),
    Effect.orElseSucceed(() =>
      makeUnavailableUsageLimits({
        checkedAt,
        reason: "probeFailed",
        message: "Cursor could not read usage limits.",
      }),
    ),
  );
});
