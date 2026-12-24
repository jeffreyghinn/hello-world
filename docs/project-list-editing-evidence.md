# Project list editing evidence

## Scope

JFG-390 adds new project entries and removes existing entries within the owner-only inline editor. Both operations modify only the local draft. The existing Save to GitHub request persists the full resulting list; Cancel discards it. No authentication, API permissions, deployment settings, or published project data are changed.

## Implementation checks

- New rows have all five existing editable fields, with name and description still required.
- Stable editor-only IDs prevent a removal from reusing another row's DOM identity. These IDs are stripped before saving and are never written into the repository's project data.
- Removal asks for confirmation. Adding/removing is disabled while a save is pending through the existing disabled fieldset.
- The UI respects the existing server maximum of 30 projects and supports saving an empty list or adding to an empty list.
- Existing SHA conflict handling and server-side owner authorization remain unchanged.

## Added regression coverage

Draft operation tests cover immutability, new row fields/identity, removal with retained edits/order, duplicate names, empty lists, clean serialization, existing server validation, the 30-project limit, and discarding/reopening a draft.

## Execution status

Authored through GitHub MCP without a shell/browser runtime. The tests and Vite build have not been run here. Before release, run `node --test src/projectDraft.test.js worker/index.test.js` and `npm run build`. Browser checks remain: add/edit/remove/save/reopen; cancel additions/removals; reject a blank new entry; cancel a removal confirmation; remove all and add again; check keyboard focus after adding/removing; check that signed-out visitors have no editing controls. No deployment has been performed.
