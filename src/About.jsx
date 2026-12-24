import { Fragment, useEffect, useState } from "react";
import publishedAbout from "./about.json";
import "./Projects.css";

async function api(options = {}) {
  const response = await fetch("/api/about", { credentials: "same-origin", ...options, headers: { "Content-Type": "application/json", "X-Project-Editor": "1" } });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "The request failed.");
  return result;
}
function paragraph(text) {
  return text.split(/(\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g).map((part, index) => {
    const match = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    if (!match) return part;
    let url;
    try { url = new URL(match[2]); } catch { return part; }
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return part;
    return <a key={index} href={url.href} target="_blank" rel="noopener noreferrer">{match[1]}</a>;
  });
}
export default function About({ session }) {
  const [draft, setDraft] = useState(null);
  const [source, setSource] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!session?.authenticated) { setDraft(null); setSaved(null); setSource(null); setError(""); }
  }, [session?.authenticated]);
  useEffect(() => {
    if (draft === null) return;
    const warn = event => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft]);
  async function edit() {
    setBusy(true); setError("");
    try {
      const result = await api();
      setSource(result); setDraft(result.about.description); setSaved(null);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  async function save(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await api({ method: "POST", body: JSON.stringify({ about: { description: draft }, sha: source.sha }) });
      setSaved(result); setDraft(null);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  const about = session?.authenticated && saved ? saved.about : publishedAbout;
  return <section aria-labelledby="about-heading">
    <h2 id="about-heading">About me</h2>
    {session?.authenticated && draft === null && <div className="project-editor-actions"><button type="button" onClick={edit} disabled={busy}>Edit about me</button></div>}
    {session?.authenticated && error && <p role="alert">{error}</p>}
    {session?.authenticated && saved && <p role="status">Saved to GitHub. <a href={saved.commitUrl} target="_blank" rel="noopener noreferrer">View commit</a>. Public content updates after a successful deployment of that branch; this signed-in view shows the saved content.</p>}
    {session?.authenticated && draft !== null ? <form className="project-editor" onSubmit={save}>
      <p>Saving commits about-me data to <code>{source.branch}</code>.</p>
      <fieldset disabled={busy}>
        <legend>Edit about me</legend>
        <label htmlFor="about-description">Description<textarea autoFocus id="about-description" required maxLength={10000} value={draft} onChange={event => setDraft(event.target.value)} aria-describedby="about-help" /></label>
        <p id="about-help">Separate paragraphs with a blank line. Use [link text](https://example.com) for links. HTML is displayed as text.</p>
        <div className="project-editor-actions">
          <button type="submit" disabled={!draft.trim()}>{busy ? "Saving…" : "Save to GitHub"}</button>
          <button type="button" onClick={() => { if (window.confirm("Discard the unsaved about-me draft?")) { setDraft(null); setError(""); } }}>Cancel</button>
        </div>
      </fieldset>
    </form> : about.description.split(/\n\s*\n/).map((text, index) => <Fragment key={index}><p style={{ whiteSpace: "pre-wrap" }}>{paragraph(text)}</p></Fragment>)}
    <h3 className="sign-off">- Jeffrey Ghinn</h3>
  </section>;
}
