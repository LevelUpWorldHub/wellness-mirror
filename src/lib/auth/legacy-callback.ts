/**
 * Legacy OAuth callback path compatibility (dependency-free, unit-tested).
 *
 * Better Auth <= 1.6 mounted generic-OAuth callbacks at
 * `/api/auth/oauth2/callback/<providerId>`; 1.7 moved them to the shared core
 * route `/api/auth/callback/<providerId>`. The Grok auth broker only accepts
 * redirect URIs under the legacy `/oauth2/callback/*` path, so we keep sending
 * that redirect_uri (provider `callbackPath`, see server.ts) and rewrite the
 * incoming callback request onto the core route (see routes/api/auth/$.ts).
 */
const LEGACY_SEGMENT = "/oauth2/callback/";
const API_PREFIX = "/api/auth";

/** Callback path (relative to the Better Auth base path) the broker allows. */
export function legacyCallbackPath(providerId: string): string {
  return `${LEGACY_SEGMENT}${providerId}`;
}

/**
 * Map `/api/auth/oauth2/callback/<id>` onto `/api/auth/callback/<id>`.
 * Any other path is returned untouched (same Request instance).
 */
export function rewriteLegacyCallbackRequest(request: Request): Request {
  const url = new URL(request.url);
  const prefix = `${API_PREFIX}${LEGACY_SEGMENT}`;
  if (!url.pathname.startsWith(prefix)) return request;
  const id = url.pathname.slice(prefix.length);
  if (!id || id.includes("/")) return request;
  url.pathname = `${API_PREFIX}/callback/${id}`;
  return new Request(url, request);
}
