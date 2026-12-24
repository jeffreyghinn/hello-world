# GitHub callback compatibility fix

## Finding

The Worker pins compatibility date `2026-10-28` without `fetch_redirect_error`, but both GitHub network calls used `redirect: "error"`. Cloudflare documents that this mode rejects with TypeError before sending a request unless the flag is enabled or the compatibility date is at least `2026-12-22`. Login initiation does not make a server-side GitHub request, explaining why the authorization screen can appear before callback processing fails.

Source: [Cloudflare redirect compatibility](https://developers.cloudflare.com/workers/configuration/compatibility-flags/#reject-redirects-in-fetch).

## Change

Use `redirect: "manual"` for the token exchange and authenticated GitHub API requests. No redirect destination is followed. Existing non-success handling rejects API redirects; the token endpoint now checks HTTP status before parsing and safely rejects non-JSON replies. This keeps the pinned compatibility date unchanged.

## Verification

Reviewed both server-side fetch call sites and their non-success handling. Added Node tests covering the callback with a runtime-style unsupported-error-mode mock, token endpoint redirects, non-JSON token replies, and GitHub identity redirects. Tests and build were not executed: this fix was authored through GitHub MCP without a shell/runtime. Live OAuth has not been retested; no deployment or secret changes were made.
