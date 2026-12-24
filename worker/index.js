const OWNER = "jeffreyghinn";
const REPO = "hello-world";
const DATA_PATH = "src/projects.json";
const SESSION = "__Host-project-session";
const OAUTH = "__Host-project-oauth";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function base64(bytes) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}
function bytes(value) { return Uint8Array.from(atob(value), (c) => c.charCodeAt(0)); }
function url64(value) { return base64(value).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", ""); }
function random() { return url64(crypto.getRandomValues(new Uint8Array(32))); }
function cookie(name, value, age) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
}
function readCookie(request, name) {
  return request.headers.get("Cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
}
async function sessionKey(env) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(env.SESSION_SECRET));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function seal(value, env, purpose) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(purpose) }, await sessionKey(env), encoder.encode(JSON.stringify(value)));
  return `${url64(iv)}.${url64(new Uint8Array(encrypted))}`;
}
async function unseal(value, env, purpose) {
  try {
    const decode = (part) => bytes(part.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - part.length % 4) % 4));
    const [iv, ciphertext] = value.split(".");
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(iv), additionalData: encoder.encode(purpose) }, await sessionKey(env), decode(ciphertext));
    const result = JSON.parse(decoder.decode(plain));
    return result.expires > Date.now() ? result : null;
  } catch { return null; }
}
function json(data, status = 200, extra = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra } });
}
function redirect(location, cookies = []) {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  for (const value of cookies) headers.append("Set-Cookie", value);
  return new Response(null, { status: 303, headers });
}
function configured(env) {
  return Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && env.SESSION_SECRET?.length >= 32 && /^\d+$/.test(env.GITHUB_OWNER_ID || "") && env.SITE_ORIGIN?.startsWith("https://") && env.CONTENT_BRANCH);
}
async function github(path, token, options = {}) {
  return fetch(`https://api.github.com${path}`, {
    // Manual mode is supported by the pinned Workers compatibility date.
    ...options, redirect: "manual",
    headers: { Accept: "application/vnd.github+json", "User-Agent": "hello-world-project-editor", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28", ...(options.body ? { "Content-Type": "application/json" } : {}) },
  });
}
async function authorize(request, env) {
  const session = await unseal(readCookie(request, SESSION), env, SESSION);
  if (!session?.token || String(session.userId) !== env.GITHUB_OWNER_ID) return null;
  const response = await github("/user", session.token);
  if (!response.ok) return null;
  const user = await response.json();
  return String(user.id) === env.GITHUB_OWNER_ID ? { ...session, login: user.login } : null;
}
export function validateProjects(value) {
  if (!Array.isArray(value) || value.length > 30) throw new Error("Provide at most 30 projects.");
  return value.map((project) => {
    if (!project || typeof project !== "object" || Array.isArray(project)) throw new Error("Invalid project.");
    const limits = { name: 120, description: 5000, storeProductId: 30, linkUrl: 2048, linkText: 200 };
    if (Object.keys(project).some((key) => !(key in limits))) throw new Error("Unknown project field.");
    const result = {};
    for (const [key, limit] of Object.entries(limits)) {
      const value = project[key] ?? "";
      if (typeof value !== "string" || value.length > limit) throw new Error(`Invalid ${key}.`);
      result[key] = value.trim();
    }
    if (!result.name || !result.description) throw new Error("Name and description are required.");
    if (result.storeProductId && !/^[a-zA-Z0-9]+$/.test(result.storeProductId)) throw new Error("Invalid Store product ID.");
    if (result.linkUrl) {
      let url;
      try { url = new URL(result.linkUrl); } catch { throw new Error("Provide a valid link URL."); }
      if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error("Links must use HTTP or HTTPS without credentials.");
      if (!result.linkText) throw new Error("Link text is required when a link is provided.");
    }
    return result;
  });
}
export function validateAbout(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some(key => key !== "description") || typeof value.description !== "string" || !value.description.trim() || value.description.length > 10000) throw new Error("Provide an about-me description of 1–10,000 characters.");
  return { description: value.description.trim() };
}
async function readBody(request) {
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) throw new Error("Expected JSON.");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing body.");
  let size = 0;
  const chunks = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 64000) { await reader.cancel(); throw new Error("Save is too large."); }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(decoder.decode(all));
}
async function handle(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
  if (!configured(env)) return json({ error: "GitHub editing is not configured yet." }, 503);
  if (url.origin !== env.SITE_ORIGIN) return json({ error: "Use the configured site address." }, 403);
  const path = url.pathname;
  if (path === "/api/auth/login" && request.method === "GET") {
    const state = random();
    const verifier = random();
    const challenge = url64(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(verifier))));
    const destination = new URL("https://github.com/login/oauth/authorize");
    destination.search = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, redirect_uri: `${env.SITE_ORIGIN}/api/auth/callback`, state, code_challenge: challenge, code_challenge_method: "S256" }).toString();
    return redirect(destination.toString(), [cookie(OAUTH, await seal({ state, verifier, expires: Date.now() + 600000 }, env, OAUTH), 600)]);
  }
  if (path === "/api/auth/callback" && request.method === "GET") {
    const pending = await unseal(readCookie(request, OAUTH), env, OAUTH);
    const cleared = cookie(OAUTH, "", 0);
    if (!pending || !url.searchParams.get("code") || pending.state !== url.searchParams.get("state")) return redirect("/homepage?editor=auth-failed", [cleared]);
    const response = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST", redirect: "manual", headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code: url.searchParams.get("code"), code_verifier: pending.verifier, redirect_uri: `${env.SITE_ORIGIN}/api/auth/callback` }),
    });
    if (!response.ok) return redirect("/homepage?editor=auth-failed", [cleared]);
    const token = await response.json().catch(() => null);
    if (!token?.access_token) return redirect("/homepage?editor=auth-failed", [cleared]);
    const identity = await github("/user", token.access_token);
    const user = identity.ok ? await identity.json() : null;
    if (String(user?.id) !== env.GITHUB_OWNER_ID) return redirect("/homepage?editor=forbidden", [cleared, cookie(SESSION, "", 0)]);
    const age = Math.min(3600, Number(token.expires_in) || 3600);
    const sealed = await seal({ token: token.access_token, userId: user.id, expires: Date.now() + age * 1000 }, env, SESSION);
    if (sealed.length > 3800) return redirect("/homepage?editor=auth-failed", [cleared]);
    return redirect("/homepage", [cleared, cookie(SESSION, sealed, age)]);
  }
  if (!["GET", "POST"].includes(request.method)) return json({ error: "Method not allowed." }, 405);
  if (request.method === "POST" && (request.headers.get("Origin") !== env.SITE_ORIGIN || request.headers.get("X-Project-Editor") !== "1")) return json({ error: "Invalid request origin." }, 403);
  if (path === "/api/auth/logout" && request.method === "POST") return json({ ok: true }, 200, { "Set-Cookie": cookie(SESSION, "", 0) });
  const session = await authorize(request, env);
  if (path === "/api/auth/session" && request.method === "GET") return json({ authenticated: Boolean(session), login: session?.login });
  if (!session) return json({ error: "Sign in with the authorized GitHub account." }, 401);
  const contentPath = `/repos/${OWNER}/${REPO}/contents/${path === "/api/about" ? "src/about.json" : DATA_PATH}`;
  if (path === "/api/about" && request.method === "GET") {
    const response = await github(`${contentPath}?ref=${encodeURIComponent(env.CONTENT_BRANCH)}`, session.token);
    if (!response.ok) return json({ error: "Cannot read about-me data. Check repository permissions." }, 502);
    const file = await response.json();
    return json({ about: validateAbout(JSON.parse(decoder.decode(bytes(file.content.replace(/\s/g, ""))))), sha: file.sha, branch: env.CONTENT_BRANCH });
  }
  if (path === "/api/about" && request.method === "POST") {
    let body, about;
    try {
      body = await readBody(request);
      about = validateAbout(body.about);
      if (typeof body.sha !== "string" || !/^[a-f0-9]{40}$/.test(body.sha)) throw new Error("Reload the editor before saving.");
    } catch (error) { return json({ error: error.message || "Invalid about-me data." }, 400); }
    const response = await github(contentPath, session.token, { method: "PUT", body: JSON.stringify({ message: "Update personal site about-me description", content: base64(encoder.encode(`${JSON.stringify(about, null, 2)}\n`)), sha: body.sha, branch: env.CONTENT_BRANCH }) });
    if ([409, 422].includes(response.status)) return json({ error: "The repository may have changed or rejected the update. Your draft is still here; copy it before reloading the editor." }, 409);
    if (!response.ok) return json({ error: "GitHub could not save the changes. Check repository permissions and branch rules." }, 502);
    const result = await response.json();
    return json({ about, sha: result.content.sha, commitUrl: result.commit.html_url });
  }
  if (path === "/api/projects" && request.method === "GET") {
    const response = await github(`${contentPath}?ref=${encodeURIComponent(env.CONTENT_BRANCH)}`, session.token);
    if (!response.ok) return json({ error: "Cannot read project data. Check the GitHub App installation and repository permissions." }, 502);
    const file = await response.json();
    return json({ projects: JSON.parse(decoder.decode(bytes(file.content.replace(/\s/g, "")))), sha: file.sha, branch: env.CONTENT_BRANCH });
  }
  if (path === "/api/projects" && request.method === "POST") {
    let body, projects;
    try {
      body = await readBody(request);
      projects = validateProjects(body.projects);
      if (typeof body.sha !== "string" || !/^[a-f0-9]{40}$/.test(body.sha)) throw new Error("Reload the editor before saving.");
    } catch (error) { return json({ error: error.message || "Invalid project data." }, 400); }
    const response = await github(contentPath, session.token, { method: "PUT", body: JSON.stringify({ message: "Update personal site projects", content: base64(encoder.encode(`${JSON.stringify(projects, null, 2)}\n`)), sha: body.sha, branch: env.CONTENT_BRANCH }) });
    if ([409, 422].includes(response.status)) return json({ error: "The repository may have changed or rejected the update. Your draft is still here; copy it before reloading the editor." }, 409);
    if (!response.ok) return json({ error: "GitHub could not save the changes. Check repository permissions and branch rules." }, 502);
    const result = await response.json();
    return json({ projects, sha: result.content.sha, commitUrl: result.commit.html_url });
  }
  return json({ error: "Not found." }, 404);
}
export default {
  async fetch(request, env) {
    try { return await handle(request, env); }
    catch { return json({ error: "The request failed. If saving, check GitHub before trying again in case the commit succeeded." }, 502); }
  },
};
