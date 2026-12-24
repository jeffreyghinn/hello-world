import { useEffect, useState } from "react";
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
export default function Projects() {
  const [session, setSession] = useState(null);
  const [draft, setDraft] = useState(null);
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
  }, []);
  useEffect(() => {
    if (!draft) return;
    const warn = (event) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft]);
  async function edit() {
    setBusy(true); setError("");
    try {
      const result = await api("/api/projects");
      setDraft(result.projects); setSha(result.sha); setBranch(result.branch);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  async function save(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await api("/api/projects", { method: "POST", body: JSON.stringify({ projects: draft, sha }) });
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
    <section className="projects-section" aria-labelledby="projects-heading">
      <h2 id="projects-heading">A few personal projects</h2>
      <div className="project-editor-actions">
        {session?.authenticated ? <>
          <span>Signed in as {session.login}</span>
          {!draft && <button type="button" onClick={edit} disabled={busy}>Edit projects</button>}
          <button type="button" onClick={logout} disabled={busy}>Sign out</button>
        </> : session && <a href="/api/auth/login">Sign in with GitHub to edit</a>}
      </div>
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Saved to GitHub. <a href={saved.commitUrl} target="_blank" rel="noopener noreferrer">View commit</a>. Public content updates after a successful deployment of that branch; this signed-in view shows the saved content.</p>}
      {draft ? <form className="project-editor" onSubmit={save}>
        <p>Saving commits project data to <code>{branch}</code>.</p>
        <fieldset disabled={busy}>
          <legend>Edit projects</legend>
          {draft.map((project, index) => <fieldset key={index}>
            <legend>Project {index + 1}</legend>
            {fields.map(([key, label, maxLength]) => <label key={key} htmlFor={`project-${index}-${key}`}>
              {label}
              {key === "description" ? <textarea id={`project-${index}-${key}`} value={project[key] || ""} required maxLength={maxLength} onChange={(event) => setDraft((previous) => previous.map((item, i) => i === index ? { ...item, [key]: event.target.value } : item))} /> :
                <input id={`project-${index}-${key}`} type={key === "linkUrl" ? "url" : "text"} value={project[key] || ""} required={key === "name"} maxLength={maxLength} onChange={(event) => setDraft((previous) => previous.map((item, i) => i === index ? { ...item, [key]: event.target.value } : item))} />}
            </label>)}
          </fieldset>)}
          <div className="project-editor-actions">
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
  );
}
