import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MAX_PROJECTS, createProjectDraft, addDraftProject, removeDraftProject, updateDraftProject, serializeProjectDraft } from "./projectDraft";
import StoreBadge from "./StoreBadge";
import publishedProjects from "./projects.json";
import "./Projects.css";

const fields = [
  ["name", "Name", 120], ["description", "Description", 5000],
  ["storeProductId", "Microsoft Store product ID", 30],
  ["linkUrl", "Link URL (used without a Store ID)", 2048], ["linkText", "Link text", 200],
];
async function api(path, options = {}) {
  const response = await fetch(path, { credentials: "same-origin", ...options, headers: { "Content-Type": "application/json", "X-Project-Editor": "1", ...options.headers } });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "The request failed.");
  return result;
}
export default function Projects({ session, setSession, accountControlsTarget }) {
  const [draft, setDraft] = useState(null);
  const pendingFocus = useRef(null);
  const [sha, setSha] = useState("");
  const [branch, setBranch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(null);
  useEffect(() => {
    let active = true;
    api("/api/auth/session").then((result) => { if (active) setSession(result); }).catch(() => { if (active) setSession({ authenticated: false }); });
    const result = new URLSearchParams(window.location.search).get("editor");
    if (result) {
      setError(result === "forbidden" ? "Only the site owner's GitHub account can edit projects." : "GitHub sign-in failed or expired. Please try again.");
      const url = new URL(window.location.href);
      url.searchParams.delete("editor");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
    return () => { active = false; };
  }, [setSession]);
  useEffect(() => {
    if (!draft) return;
    if (pendingFocus.current) {
      document.getElementById(pendingFocus.current)?.focus();
      pendingFocus.current = null;
    }
    const warn = (event) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft]);
  async function edit() {
    setBusy(true); setError("");
    try {
      const result = await api("/api/projects");
      setDraft(createProjectDraft(result.projects)); setSha(result.sha); setBranch(result.branch);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  function addProject() {
    if (busy || !draft || draft.length >= MAX_PROJECTS) return;
    const next = addDraftProject(draft);
    pendingFocus.current = `project-${next[next.length - 1].id}-name`;
    setDraft(next);
    setError("");
  }
  function removeProject(id, index, name) {
    if (busy || !draft || !window.confirm(`Remove ${name || `project ${index + 1}`} from this draft? This is only committed when you save.`)) return;
    const next = removeDraftProject(draft, id);
    const neighbor = next[Math.min(index, next.length - 1)];
    pendingFocus.current = neighbor ? `project-${neighbor.id}-name` : "add-project";
    setDraft(next);
    setError("");
  }
  async function save(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await api("/api/projects", { method: "POST", body: JSON.stringify({ projects: serializeProjectDraft(draft), sha }) });
      setSha(result.sha); setDraft(null);
      setSaved({ projects: result.projects, commitUrl: result.commitUrl });
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  async function logout() {
    if (draft && !window.confirm("Discard the unsaved project draft and sign out?")) return;
    setBusy(true); setError("");
    try { await api("/api/auth/logout", { method: "POST" }); setSession({ authenticated: false }); setDraft(null); setSaved(null); }
    catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  const projects = session?.authenticated && saved ? saved.projects : publishedProjects;
  return (
    <>
      {session?.authenticated && accountControlsTarget && createPortal(
        <div className="project-editor-actions" role="group" aria-label="GitHub account">
          <span>Signed in as {session.login}</span>
          <button type="button" onClick={logout} disabled={busy}>Sign out</button>
        </div>,
        accountControlsTarget,
      )}
      <section className="projects-section" aria-labelledby="projects-heading">
      <h2 id="projects-heading">A few personal projects</h2>
      {session?.authenticated && !draft && <div className="project-editor-actions">
        <button type="button" onClick={edit} disabled={busy}>Edit projects</button>
      </div>}
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Saved to GitHub. <a href={saved.commitUrl} target="_blank" rel="noopener noreferrer">View commit</a>. Public content updates after a successful deployment of that branch; this signed-in view shows the saved content.</p>}
      {draft ? <form className="project-editor" onSubmit={save}>
        <p>Saving commits project data to <code>{branch}</code>.</p>
        <fieldset disabled={busy}>
          <legend>Edit projects</legend>
          <p aria-live="polite">{draft.length} of {MAX_PROJECTS} projects</p>
          {draft.length === 0 && <p>No projects in this draft. Add a project, or save to publish an empty list.</p>}
          {draft.map(({ id: projectId, project }, index) => <fieldset key={projectId}>
            <legend>Project {index + 1}</legend>
            {fields.map(([key, label, maxLength]) => <label key={key} htmlFor={`project-${projectId}-${key}`}>
              {label}
              {key === "description" ? <textarea id={`project-${projectId}-${key}`} value={project[key] || ""} required maxLength={maxLength} onChange={(event) => setDraft((previous) => updateDraftProject(previous, projectId, key, event.target.value))} /> :
                <input id={`project-${projectId}-${key}`} type={key === "linkUrl" ? "url" : "text"} value={project[key] || ""} required={key === "name"} maxLength={maxLength} onChange={(event) => setDraft((previous) => updateDraftProject(previous, projectId, key, event.target.value))} />}
            </label>)}
            <div className="project-editor-actions">
              <button type="button" aria-label={`Remove ${project.name || `project ${index + 1}`}`} onClick={() => removeProject(projectId, index, project.name)}>Remove project</button>
            </div>
          </fieldset>)}
          <div className="project-editor-actions">
            <button id="add-project" type="button" onClick={addProject} disabled={draft.length >= MAX_PROJECTS}>Add project</button>
            <button type="submit">{busy ? "Saving…" : "Save to GitHub"}</button>
            <button type="button" onClick={() => { if (window.confirm("Discard the unsaved project draft?")) { setDraft(null); setError(""); } }}>Cancel</button>
          </div>
        </fieldset>
      </form> : <ul>
        {projects.map((project, index) => <li key={`${project.name}-${index}`}>
          <h4>{project.name}</h4><p>{project.description}</p>
          {project.storeProductId ? <StoreBadge productId={project.storeProductId} /> : /^https?:\/\//i.test(project.linkUrl || "") && <a href={project.linkUrl} target="_blank" rel="noopener noreferrer">{project.linkText}</a>}
        </li>)}
      </ul>}
      </section>
    </>
  );
}
