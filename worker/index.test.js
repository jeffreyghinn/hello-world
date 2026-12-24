import test from "node:test";
import assert from "node:assert/strict";
import worker, { validateProjects, validateAbout } from "./index.js";

const env = {
  SITE_ORIGIN: "https://example.com", GITHUB_OWNER_ID: "262865766",
  CONTENT_BRANCH: "test", GITHUB_CLIENT_ID: "test", GITHUB_CLIENT_SECRET: "test",
  SESSION_SECRET: "unit-test-only-secret-not-for-production-123456789",
};
const valid = { name: "Notes", description: "Résumé 📝", storeProductId: "9ABC" };
test("validates Unicode content and normalizes missing optional fields", () => {
  assert.deepEqual(validateProjects([valid]), [{ ...valid, linkUrl: "", linkText: "" }]);
});
test("rejects unsafe links, credentials, malformed projects, and oversized fields", () => {
  for (const projects of [null, [null], [{ ...valid, linkUrl: "javascript:alert(1)" }], [{ ...valid, linkUrl: "https://user:pass@example.com", linkText: "x" }], [{ ...valid, name: " " }], [{ ...valid, description: "x".repeat(5001) }], [{ ...valid, storeProductId: "bad/id" }], Array(31).fill(valid)]) {
    assert.throws(() => validateProjects(projects));
  }
});
test("accepts web links with required link text", () => {
  assert.equal(validateProjects([{ ...valid, linkUrl: "https://example.com", linkText: "Visit" }])[0].linkText, "Visit");
  assert.throws(() => validateProjects([{ ...valid, linkUrl: "https://example.com" }]));
});
test("static routes remain available without auth configuration", async () => {
  const result = await worker.fetch(new Request("https://example.com/homepage"), { ASSETS: { fetch: () => new Response("public site") } });
  assert.equal(await result.text(), "public site");
});
test("API fails closed without secrets", async () => {
  assert.equal((await worker.fetch(new Request("https://example.com/api/auth/session"), {})).status, 503);
});
test("unauthenticated reads and writes cannot edit content", async () => {
  assert.equal((await worker.fetch(new Request("https://example.com/api/projects"), env)).status, 401);
  assert.equal((await worker.fetch(new Request("https://example.com/api/projects", { method: "POST", headers: { Origin: env.SITE_ORIGIN, "X-Project-Editor": "1" } }), env)).status, 401);
});
test("rejects cross-origin writes and unexpected hostnames", async () => {
  assert.equal((await worker.fetch(new Request("https://example.com/api/projects", { method: "POST", headers: { Origin: "https://evil.example", "X-Project-Editor": "1" } }), env)).status, 403);
  assert.equal((await worker.fetch(new Request("https://other.example/api/auth/login"), env)).status, 403);
});
test("invalid OAuth callback clears the pending login", async () => {
  const result = await worker.fetch(new Request("https://example.com/api/auth/callback?code=bad&state=bad"), env);
  assert.equal(result.status, 303);
  assert.equal(result.headers.get("Location"), "/homepage?editor=auth-failed");
  assert.match(result.headers.get("Set-Cookie"), /Max-Age=0/);
});
test("invalid session cookies are not authenticated", async () => {
  const result = await worker.fetch(new Request("https://example.com/api/auth/session", { headers: { Cookie: "__Host-project-session=invalid" } }), env);
  assert.deepEqual(await result.json(), { authenticated: false });
});

async function sessionCookie(userId = 262865766, expires = Date.now() + 60000) {
  const encode = (value) => Buffer.from(value).toString("base64url");
  const key = await crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new TextEncoder().encode(env.SESSION_SECRET)), "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const value = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode("__Host-project-session") }, key, new TextEncoder().encode(JSON.stringify({ token: "test-token", userId, expires })));
  return `__Host-project-session=${encode(iv)}.${encode(value)}`;
}
test("owner save forwards the expected SHA, fixed branch, and UTF-8 JSON to GitHub", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    if (url === "https://api.github.com/user") return Response.json({ id: 262865766, login: "jeffreyghinn" });
    return Response.json({ content: { sha: "b".repeat(40) }, commit: { html_url: "https://github.com/jeffreyghinn/hello-world/commit/test" } });
  });
  const result = await worker.fetch(new Request("https://example.com/api/projects", {
    method: "POST", headers: { Cookie: await sessionCookie(), Origin: env.SITE_ORIGIN, "X-Project-Editor": "1", "Content-Type": "application/json" },
    body: JSON.stringify({ projects: [valid], sha: "a".repeat(40), branch: "main" }),
  }), env);
  assert.equal(result.status, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, "https://api.github.com/repos/jeffreyghinn/hello-world/contents/src/projects.json");
  const body = JSON.parse(calls[1].options.body);
  assert.equal(body.sha, "a".repeat(40));
  assert.equal(body.branch, "test");
  assert.equal(JSON.parse(Buffer.from(body.content, "base64").toString("utf8"))[0].description, valid.description);
  const output = await result.json();
  assert.equal(output.sha, "b".repeat(40));
  assert.equal("token" in output, false);
});
test("stale file SHA returns a conflict without retrying writes", async (t) => {
  let writes = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("/user")) return Response.json({ id: 262865766, login: "jeffreyghinn" });
    writes++;
    return Response.json({ message: "Conflict" }, { status: 409 });
  });
  const result = await worker.fetch(new Request("https://example.com/api/projects", { method: "POST", headers: { Cookie: await sessionCookie(), Origin: env.SITE_ORIGIN, "X-Project-Editor": "1", "Content-Type": "application/json" }, body: JSON.stringify({ projects: [valid], sha: "a".repeat(40) }) }), env);
  assert.equal(result.status, 409);
  assert.equal(writes, 1);
});
test("expired sessions and non-owner sessions cannot read project source", async (t) => {
  t.mock.method(globalThis, "fetch", () => { throw new Error("GitHub must not be called"); });
  for (const cookie of [await sessionCookie(262865766, Date.now() - 1000), await sessionCookie(1234)]) {
    assert.equal((await worker.fetch(new Request("https://example.com/api/projects", { headers: { Cookie: cookie } }), env)).status, 401);
  }
});
test("current GitHub identity is checked even with a valid session", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ id: 1234, login: "other" }));
  assert.equal((await worker.fetch(new Request("https://example.com/api/projects", { headers: { Cookie: await sessionCookie() } }), env)).status, 401);
});

async function beginLogin() {
  const response = await worker.fetch(new Request(`${env.SITE_ORIGIN}/api/auth/login`), env);
  assert.equal(response.status, 303);
  const destination = new URL(response.headers.get("Location"));
  const state = destination.searchParams.get("state");
  assert.ok(state);
  assert.equal(destination.searchParams.get("code_challenge_method"), "S256");
  const cookie = response.headers.get("Set-Cookie").split(";")[0];
  return new Request(`${env.SITE_ORIGIN}/api/auth/callback?code=test-code&state=${encodeURIComponent(state)}`, { headers: { Cookie: cookie } });
}
test("OAuth callback works with redirect modes supported by the pinned Workers runtime", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    // Simulate Workers before fetch_redirect_error: error mode rejects before I/O.
    if (options.redirect === "error") throw new TypeError("Unsupported redirect mode");
    assert.equal(options.redirect, "manual");
    if (url === "https://github.com/login/oauth/access_token") {
      const body = JSON.parse(options.body);
      assert.equal(body.code, "test-code");
      assert.ok(body.code_verifier);
      return Response.json({ access_token: "test-token", expires_in: 28800 });
    }
    assert.equal(url, "https://api.github.com/user");
    return Response.json({ id: 262865766, login: "jeffreyghinn" });
  });
  const response = await worker.fetch(await beginLogin(), env);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("Location"), "/homepage");
  const cookies = response.headers.getSetCookie();
  assert.ok(cookies.some(cookie => cookie.startsWith("__Host-project-session=") && cookie.includes("HttpOnly") && cookie.includes("Secure")));
  assert.equal(cookies.some(cookie => cookie.includes("test-token")), false);
  assert.equal(calls.length, 2);
});
test("OAuth token endpoint redirects fail closed without forwarding the code or client secret", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push(url);
    assert.equal(url, "https://github.com/login/oauth/access_token");
    assert.equal(options.redirect, "manual");
    return new Response("Redirecting", { status: 302, headers: { Location: "https://untrusted.example/token" } });
  });
  const response = await worker.fetch(await beginLogin(), env);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("Location"), "/homepage?editor=auth-failed");
  assert.equal(calls.length, 1);
  assert.equal(response.headers.getSetCookie().some(cookie => cookie.startsWith("__Host-project-session=")), false);
});
test("non-JSON token errors return to the site without leaking the upstream response", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("Not JSON", { status: 200 }));
  const response = await worker.fetch(await beginLogin(), env);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("Location"), "/homepage?editor=auth-failed");
});
test("GitHub identity redirects cannot establish a session or forward the access token", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push(url);
    assert.equal(options.redirect, "manual");
    if (url === "https://github.com/login/oauth/access_token") return Response.json({ access_token: "test-token" });
    assert.equal(url, "https://api.github.com/user");
    return new Response(null, { status: 302, headers: { Location: "https://untrusted.example/user" } });
  });
  const response = await worker.fetch(await beginLogin(), env);
  assert.equal(response.headers.get("Location"), "/homepage?editor=forbidden");
  assert.equal(calls.length, 2);
  assert.ok(response.headers.getSetCookie().filter(cookie => cookie.startsWith("__Host-project-session=")).every(cookie => cookie.includes("Max-Age=0")));
});

test("about-me validation preserves Unicode and rejects invalid content", () => {
  assert.deepEqual(validateAbout({ description: "  Hello 📝  " }), { description: "Hello 📝" });
  for (const value of [null, [], {}, { description: " " }, { description: 1 }, { description: "x".repeat(10001) }, { description: "Hi", extra: true }]) assert.throws(() => validateAbout(value));
});
test("about-me routes require authentication and reject cross-origin writes", async () => {
  assert.equal((await worker.fetch(new Request("https://example.com/api/about"), env)).status, 401);
  assert.equal((await worker.fetch(new Request("https://example.com/api/about", { method: "POST", headers: { Origin: "https://evil.example", "X-Project-Editor": "1" } }), env)).status, 403);
});
test("about-me save uses its fixed data path, SHA and configured branch", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/user")) return Response.json({ id: 262865766 });
    return Response.json({ content: { sha: "b".repeat(40) }, commit: { html_url: "https://github.com/commit/test" } });
  });
  const response = await worker.fetch(new Request("https://example.com/api/about", { method: "POST", headers: { Cookie: await sessionCookie(), Origin: env.SITE_ORIGIN, "X-Project-Editor": "1", "Content-Type": "application/json" }, body: JSON.stringify({ about: { description: "Hello 📝" }, sha: "a".repeat(40), branch: "main" }) }), env);
  assert.equal(response.status, 200);
  assert.equal(calls[1].url, "https://api.github.com/repos/jeffreyghinn/hello-world/contents/src/about.json");
  const body = JSON.parse(calls[1].options.body);
  assert.equal(body.branch, "test");
  assert.equal(body.sha, "a".repeat(40));
  assert.deepEqual(JSON.parse(Buffer.from(body.content, "base64").toString("utf8")), { description: "Hello 📝" });
});
