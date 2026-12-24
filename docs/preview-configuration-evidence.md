# Preview configuration evidence

## Configuration checks

- Read the open PR's head branch and current `wrangler.jsonc` through GitHub.
- Queried Cloudflare's read-only Preview list for `hello-world`, filtered to `jfg-392`. Exactly one result matched the PR branch, with the URL now recorded in `previews.vars.SITE_ORIGIN`.
- Parsed the updated Wrangler file as JSON and checked that production variables were unchanged.
- Updated Preview `CONTENT_BRANCH` to `main` for the requested shared-content workflow; checked that both production and Preview saves target `main` while retaining distinct origins.
- Checked Preview runtime configuration, secret configuration, and build/runtime variable distinctions against Cloudflare's current documentation.

## Not verified

No build, Wrangler dry run, browser OAuth flow, or authenticated save was executed in this environment. Preview secrets and the GitHub App's callback registration were not inspected or changed. No Cloudflare resources or production settings were changed directly.
