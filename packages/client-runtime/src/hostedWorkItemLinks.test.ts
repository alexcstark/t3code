import { describe, expect, it } from "vite-plus/test";

import { classifyHostedWorkItemUrl } from "./hostedWorkItemLinks.ts";

describe("classifyHostedWorkItemUrl", () => {
  it.each([
    ["https://github.com/acme/web/pull/12", "change-request"],
    ["https://github.com/acme/web/pull/12/files", "change-request"],
    ["https://gitlab.com/acme/web/-/merge_requests/12", "change-request"],
    ["https://github.com/acme/web/issues/12", "ambiguous"],
    ["https://github.com/acme/web/issues/12#issuecomment-345", "ambiguous"],
    ["https://gitlab.com/acme/web/-/issues/12", "issue"],
    ["https://linear.app/acme/issue/WEB-17/hover-cards", "issue"],
    ["https://github.com/acme/web", null],
    ["https://example.com/acme/web/issues/12", null],
  ] as const)("reads %s as %s", (url, kind) => {
    expect(classifyHostedWorkItemUrl(url)).toBe(kind);
  });
});
