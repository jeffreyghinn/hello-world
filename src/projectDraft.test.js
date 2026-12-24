import test from "node:test";
import assert from "node:assert/strict";
import { MAX_PROJECTS, createProjectDraft, addDraftProject, removeDraftProject, updateDraftProject, serializeProjectDraft } from "./projectDraft.js";
import { validateProjects } from "../worker/index.js";

const original = [
  { name: "One", description: "First project", storeProductId: "9ABC" },
  { name: "Two", description: "Second project", linkUrl: "https://example.com", linkText: "Visit" },
];

test("opening and changing a draft never mutates saved project data", () => {
  const snapshot = structuredClone(original);
  const draft = createProjectDraft(original);
  const changed = updateDraftProject(draft, draft[0].id, "name", "Changed");
  assert.equal(changed[0].project.name, "Changed");
  assert.equal(draft[0].project.name, "One");
  assert.deepEqual(original, snapshot);
  assert.notEqual(draft[0].project, original[0]);
});

test("adds a blank project with every editable field and a stable unique row ID", () => {
  const draft = createProjectDraft(original);
  const next = addDraftProject(draft);
  assert.equal(draft.length, 2);
  assert.equal(next.length, 3);
  assert.deepEqual(next[2].project, { name: "", description: "", storeProductId: "", linkUrl: "", linkText: "" });
  assert.ok(next[2].id);
  assert.notEqual(next[2].id, next[1].id);
  assert.equal(next[0].id, draft[0].id);
});

test("removes only the selected row and preserves edits, identity, and order of remaining rows", () => {
  let draft = createProjectDraft(original);
  const secondId = draft[1].id;
  draft = updateDraftProject(draft, secondId, "description", "Edited second project");
  const next = removeDraftProject(draft, draft[0].id);
  assert.equal(next.length, 1);
  assert.equal(next[0].id, secondId);
  assert.equal(next[0].project.name, "Two");
  assert.equal(next[0].project.description, "Edited second project");
  assert.equal(draft.length, 2);
});

test("duplicate names can be removed independently", () => {
  const draft = createProjectDraft([original[0], original[0]]);
  assert.notEqual(draft[0].id, draft[1].id);
  const next = removeDraftProject(draft, draft[0].id);
  assert.equal(next.length, 1);
  assert.equal(next[0].id, draft[1].id);
});

test("adding from an empty list and removing every entry are supported", () => {
  const draft = addDraftProject([]);
  assert.equal(draft.length, 1);
  assert.deepEqual(serializeProjectDraft(removeDraftProject(draft, draft[0].id)), []);
  assert.deepEqual(validateProjects([]), []);
});

test("draft IDs are not included in saved project data and new entries pass existing validation", () => {
  let draft = addDraftProject(createProjectDraft(original));
  const id = draft[2].id;
  assert.throws(() => validateProjects(serializeProjectDraft(draft)));
  draft = updateDraftProject(draft, id, "name", "New project");
  draft = updateDraftProject(draft, id, "description", "New description");
  const projects = serializeProjectDraft(draft);
  assert.equal(projects.length, 3);
  assert.equal(Object.hasOwn(projects[2], "id"), false);
  assert.equal(Object.hasOwn(projects[2], "project"), false);
  assert.equal(validateProjects(projects)[2].name, "New project");
  projects[0].name = "Serialized copy";
  assert.equal(draft[0].project.name, "One");
});

test("the add limit matches the server's existing maximum and removal makes room again", () => {
  const draft = createProjectDraft(Array.from({ length: MAX_PROJECTS }, () => original[0]));
  assert.equal(addDraftProject(draft), draft);
  assert.doesNotThrow(() => validateProjects(serializeProjectDraft(draft)));
  assert.throws(() => validateProjects([...serializeProjectDraft(draft), original[0]]));
  assert.equal(addDraftProject(removeDraftProject(draft, draft[0].id)).length, MAX_PROJECTS);
});

test("discarding additions and removals allows the saved list to be reopened unchanged", () => {
  const saved = structuredClone(original);
  let draft = addDraftProject(createProjectDraft(saved));
  draft = removeDraftProject(draft, draft[0].id);
  assert.equal(draft[0].project.name, "Two");
  assert.deepEqual(serializeProjectDraft(createProjectDraft(saved)), original);
});
