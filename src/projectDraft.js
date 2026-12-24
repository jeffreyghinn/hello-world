// Keep editor-only row IDs separate from the project data committed to GitHub.
export const MAX_PROJECTS = 30;

export function createProjectDraft(projects) {
  return projects.map((project) => ({ id: crypto.randomUUID(), project: { ...project } }));
}

export function addDraftProject(draft) {
  if (draft.length >= MAX_PROJECTS) return draft;
  return [...draft, {
    id: crypto.randomUUID(),
    project: { name: "", description: "", storeProductId: "", linkUrl: "", linkText: "" },
  }];
}

export function removeDraftProject(draft, id) {
  return draft.filter((entry) => entry.id !== id);
}

export function updateDraftProject(draft, id, field, value) {
  return draft.map((entry) => entry.id === id
    ? { ...entry, project: { ...entry.project, [field]: value } }
    : entry);
}

export function serializeProjectDraft(draft) {
  return draft.map((entry) => ({ ...entry.project }));
}
