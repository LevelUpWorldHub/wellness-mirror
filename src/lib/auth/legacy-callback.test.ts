import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { legacyCallbackPath, rewriteLegacyCallbackRequest } from "./legacy-callback.ts";

describe("legacy OAuth callback path", () => {
  it("builds the broker-allowed callback path", () => {
    assert.equal(legacyCallbackPath("grok-google"), "/oauth2/callback/grok-google");
  });

  it("rewrites /api/auth/oauth2/callback/<id> to the core callback route, keeping query + method", async () => {
    const req = new Request("https://x.grok-sandbox.com/api/auth/oauth2/callback/grok-x?code=abc&state=s", {
      method: "GET",
      headers: { cookie: "a=b" },
    });
    const out = rewriteLegacyCallbackRequest(req);
    const url = new URL(out.url);
    assert.equal(url.pathname, "/api/auth/callback/grok-x");
    assert.equal(url.search, "?code=abc&state=s");
    assert.equal(out.method, "GET");
    assert.equal(out.headers.get("cookie"), "a=b");
  });

  it("leaves every other path untouched", () => {
    for (const p of [
      "/api/auth/callback/grok-x",
      "/api/auth/sign-in/social",
      "/api/auth/get-session",
      "/api/auth/oauth2/callback/",
      "/api/auth/oauth2/callback/a/b",
    ]) {
      const req = new Request(`https://app.example${p}`);
      assert.equal(rewriteLegacyCallbackRequest(req), req, p);
    }
  });
});
