# GitHub-backed project editing

The public page imports `src/projects.json`. Signed-in editing reads that file from GitHub and saves it through the Worker in `worker/index.js`. Each successful save creates a Git commit using the GitHub App user access token. No database is required. The existing secret-page gate is unrelated and is not used for authorization.

```mermaid
flowchart LR
    A[GitHub sign-in] --> B[Owner-only inline editor]
    B --> C[Worker authorization and validation]
    C --> D[Commit projects.json to configured branch]
    D --> E[Cloudflare build and deployment]
```

## GitHub App setup (owner action required)

1. Create a GitHub App under the owner's GitHub account. Set its homepage to the site origin and callback to `https://hello-world.jeffreyghinn.workers.dev/api/auth/callback`. For testing at a different HTTPS address, configure that exact callback and `SITE_ORIGIN` instead. Use a separate App/Worker for isolated staging. Do not request device flow or extra permissions.
2. Give the App repository **Contents: Read and write** permission (metadata read is implicit). Install it only on `jeffreyghinn/hello-world`. No webhook is needed; disable webhook delivery. Enable expiring user access tokens if available. This implementation uses the web application flow with PKCE and does not need an App private key or installation token.
3. Generate a client secret and set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` through Cloudflare Worker secrets (`npx wrangler secret put NAME`, or the Cloudflare dashboard). Set `SESSION_SECRET` to a cryptographically random value of at least 32 characters through the same secret mechanism. Never commit secrets, expose them using `VITE_` variables, or paste them into issues. Rotating the session secret signs out all sessions.
4. `GITHUB_OWNER_ID` is the verified numeric account ID `262865766` for `jeffreyghinn`; ownership checks use the stable numeric ID, not just the username. Other users can authenticate with GitHub but cannot obtain an editing session.

## Branch and deployment behavior

`CONTENT_BRANCH` is set to `main`: authenticated reads and saves target the production content branch. Saves cannot select a branch, repository, path, or commit message from browser input. For isolated staging, explicitly override `CONTENT_BRANCH` to a test branch on a separate Worker before testing saves; otherwise even a feature-branch deployment will write to `main`.

Merge and deploy this feature before using the editor against `main`, so the project data file exists there. Branch protection must permit these authenticated writes; the application does not bypass branch rules. If production requires pull requests, direct-save commits will be rejected until the workflow is intentionally changed.

The repository previously had a deploy script (`npm run deploy`, which builds and invokes Wrangler) but no checked-in GitHub Actions workflow. Cloudflare dashboard build settings were not inspected. Verify Workers Builds is connected to this repository and the intended branch, or configure equivalent CI, before expecting commits to publish automatically. A commit alone does not deploy the site. No automatic deployment has been configured by this change.

The site keeps showing the imported, deployed project data publicly until a successful deployment. After saving, the signed-in editor shows a local preview of the committed content and a commit link. Clicking Edit reads the latest GitHub file. Concurrent edits are guarded by GitHub's file SHA; a conflict leaves the draft intact. Copy a conflicted draft before canceling/reloading and reconciling changes. Network errors may occur after a commit succeeds; check GitHub before retrying.

## Security and operational notes

- Session and OAuth-state cookies are Secure, HttpOnly, SameSite=Lax, host-only cookies, encrypted with Web Crypto AES-GCM and distinct associated-data purposes. Sessions last at most one hour; sign in again after expiry. Refresh tokens are not retained.
- OAuth state and PKCE bind the callback to the browser's login attempt. The backend checks the current GitHub account on authenticated reads and writes. GitHub credentials are never returned to JavaScript.
- Writes require a matching Origin and custom request header; no cross-origin API access is enabled. The Worker rejects oversized/invalid payloads and unsafe link schemes. Responses are not cached.
- Sign out clears the browser session. It does not revoke the GitHub App authorization; revoke that in GitHub settings if necessary.
- The editor can change project fields, add a new project, and remove a project after confirmation. These actions only change the draft until Save to GitHub; Cancel discards them. An empty list is allowed, and the existing maximum is 30 projects. Reordering is not supported.
- Sign-in fails closed if configuration is missing. Public static pages remain readable.

## Development and verification

Use Node 22 or newer. Run `npm ci`, `node --test worker/index.test.js`, `npm run build`, and `npx wrangler deploy --dry-run`. For a local combined UI/API preview, build first and run `npx wrangler dev --local`; `npm run dev` remains Vite-only and does not provide the Worker API. Real OAuth needs an HTTPS address matching the App callback and `SITE_ORIGIN`; use an isolated staging Worker for end-to-end testing. Local secrets belong in an ignored `.dev.vars` file, never source control.

Before release, verify owner login, non-owner rejection, sign-out, expired/invalid cookies, rejected cross-origin writes, latest-file reads, exactly one commit per successful save, stale-SHA conflicts, non-ASCII descriptions, permission/branch-rule failures, and publication after deployment. See the separate evidence report for what was actually checked.

## Official references

- [GitHub App user authentication](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-with-a-github-app-on-behalf-of-a-user)
- [Generate a GitHub App user access token](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app)
- [Update repository file contents](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents)
- [Workers static asset routing](https://developers.cloudflare.com/workers/static-assets/routing/advanced/)
- [Workers secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
- [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/)
