import { useEffect, useRef, useState } from "react";
import Sidebar from "./components/Sidebar";
import Editor from "./components/Editor";
import { getDocuments, uploadDocument, saveDocument, deleteDocument, downloadDocument } from "./api";

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [active, setActive] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("Loading your workspace…");
  const fileInput = useRef(null);
  const [dialog, setDialog] = useState({ open: false, mode: "create", value: "", target: null });

  async function refresh(preferredId = null) {
    const list = await getDocuments();
    setDocuments(list);
    const id = preferredId ?? active?.id ?? list[0]?.id;
    const selected = list.find(item => item.id === id) ?? list[0] ?? null;
    setActive(selected);
    setDraft(selected ? { ...selected, headers: [...selected.headers], rows: selected.rows.map(row => [...row]) } : null);
  }

  useEffect(() => {
    getDocuments()
      .then(list => {
        setDocuments(list);
        const selected = list[0] ?? null;
        setActive(selected);
        setDraft(selected ? { ...selected, headers: [...selected.headers], rows: selected.rows.map(row => [...row]) } : null);
        setMessage(list.length ? "Workspace ready. Select a file to edit." : "Upload a CSV file to get started.");
      })
      .catch(error => setMessage(`${error.message}. Is the Django backend running?`))
      .finally(() => setLoading(false));
  }, []);

  async function handleUpload(file) {
    if (!file) return;
    setLoading(true);
    setMessage(`Uploading ${file.name}…`);
    try {
      const created = await uploadDocument(file);
      await refresh(created.id);
      setMessage(`${created.name} uploaded and saved.`);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function selectDocument(id) {
    const selected = documents.find(item => item.id === id);
    if (!selected) return;
    setActive(selected);
    setDraft({ ...selected, headers: [...selected.headers], rows: selected.rows.map(row => [...row]) });
    setMessage(`Opened ${selected.name}.`);
  }

  async function handleSave() {
    if (!draft) return;
    setSaving(true);
    try {
      const saved = await saveDocument(draft.id, { headers: draft.headers, rows: draft.rows });
      setActive(saved);
      setDraft(saved);
      setDocuments(current => current.map(item => item.id === saved.id ? saved : item));
      setMessage("All changes saved successfully.");
    } catch (error) {
      setMessage(`Save failed: ${error.message}`);
    } finally {
      setSaving(false);
    }
  }

  function openCreateDialog() {
    setDialog({ open: true, mode: "create", value: "Untitled CSV", target: null });
  }

  function closeDialog() {
    setDialog(current => ({ ...current, open: false }));
  }

  async function handleCreateNew() {
    const name = dialog.value.trim().replace(/\.csv$/i, "");
    if (!name) return;
    const csv = new File(["Column 1\n"], `${name}.csv`, { type: "text/csv" });
    setLoading(true);
    closeDialog();
    try {
      const created = await uploadDocument(csv);
      await refresh(created.id);
      setMessage(`${created.name} created successfully.`);
    } catch (error) {
      setMessage(`Could not create CSV: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(doc) {
    setDialog({ open: true, mode: "delete", value: "", target: doc });
  }

  async function confirmDelete() {
    const doc = dialog.target;
    if (!doc) return;
    closeDialog();
    try {
      await deleteDocument(doc.id);
      const remaining = documents.filter(item => item.id !== doc.id);
      setDocuments(remaining);
      const next = remaining[0] ?? null;
      setActive(next);
      setDraft(next);
      setMessage(`Deleted ${doc.name}.`);
    } catch (error) {
      setMessage(`Delete failed: ${error.message}`);
    }
  }

  async function handleDownload() {
    if (!active) return;
    try {
      // Export the current editor draft, after saving it so the download and database match.
      await handleSave();
      await downloadDocument(active.id, `${active.name}.csv`);
      setMessage("CSV download started.");
    } catch (error) {
      setMessage(`Download failed: ${error.message}`);
    }
  }

  return (
    <div className="app-shell">
      <Sidebar documents={documents} activeId={active?.id} onSelect={selectDocument}
        onUpload={() => fileInput.current?.click()} onCreate={openCreateDialog} onDelete={handleDelete} loading={loading} />
      <input ref={fileInput} type="file" accept=".csv,text/csv" hidden
        onChange={event => handleUpload(event.target.files?.[0])} />
      <main className="main">
        <header className="topbar">
          <div><div className="eyebrow">WORKSPACE / EDITOR</div><h1>CSV Editor</h1></div>
          <div className="top-actions">
            <button className="button secondary" onClick={openCreateDialog} disabled={loading}>＋ New CSV</button>
            <button className="button secondary" onClick={() => fileInput.current?.click()} disabled={loading}>↑ Upload CSV</button>
            {active && <button className="button primary" onClick={handleSave} disabled={saving || loading}>{saving ? "Saving…" : "✓ Save changes"}</button>}
          </div>
        </header>

        <section className="welcome">
          <div><div className="welcome-kicker">YOUR DATA WORKSPACE</div><h2>Make your data work for you.</h2>
            <p>Upload, edit, organize and export your CSV files — all in one simple workspace.</p></div>
          <div className="welcome-art"><div className="art-sheet"><span>▦</span><i></i><i></i><i></i><i></i></div><div className="art-spark">✦</div></div>
        </section>

        {active && draft ? <>
          <section className="file-card">
            <div className="file-info"><div className="file-icon">CSV</div><div><strong>{active.name}</strong>
              <span>{active.original_filename} · {draft.headers.length} columns · {draft.rows.length} rows</span></div></div>
            <span className="file-pill"><span className="status-dot"></span> Saved document</span>
          </section>
          <Editor document={draft} onChange={setDraft} onSave={handleSave} onDownload={handleDownload} saving={saving} />
        </> : <section className="empty-state">
          <div className="empty-icon">▦</div><h2>{loading ? "Loading workspace…" : "Your workspace is empty"}</h2>
          <p>{loading ? "Connecting to your CSV Hub backend." : "Upload your first CSV file to start editing your data."}</p>
          {!loading && <div className="empty-actions"><button className="button primary" onClick={openCreateDialog}>＋ Create new CSV</button><button className="button secondary" onClick={() => fileInput.current?.click()}>↑ Upload CSV</button></div>}
        </section>}

        <div className="message" role="status"><span className="status-dot"></span>{message}</div>
        <footer>CSV Hub <span>·</span> A simple workspace for your data.</footer>
        {dialog.open && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) closeDialog(); }}>
          <section className="app-modal" role="dialog" aria-modal="true" aria-labelledby="app-dialog-title">
            <div className="modal-heading"><div><span className="modal-eyebrow">CSV HUB WORKSPACE</span><h3 id="app-dialog-title">{dialog.mode === "create" ? "Create a new CSV" : `Delete ${dialog.target?.name}?`}</h3><p>{dialog.mode === "create" ? "Start with an empty spreadsheet and add your own columns and rows." : "This file will be permanently deleted from your workspace."}</p></div><button className="modal-close" onClick={closeDialog} aria-label="Close">×</button></div>
            {dialog.mode === "create" ? <><label className="modal-field-label" htmlFor="new-csv-name">File name</label><input id="new-csv-name" className="modal-input" autoFocus value={dialog.value} placeholder="e.g. Customers" onChange={e => setDialog(d => ({ ...d, value: e.target.value }))} onKeyDown={e => { if (e.key === "Enter") handleCreateNew(); if (e.key === "Escape") closeDialog(); }} /><div className="modal-actions"><button className="button secondary" onClick={closeDialog}>Cancel</button><button className="button primary" onClick={handleCreateNew} disabled={!dialog.value.trim() || loading}>Create CSV</button></div></> : <div className="modal-actions"><button className="button secondary" onClick={closeDialog}>Cancel</button><button className="button danger-button" onClick={confirmDelete}>Delete CSV</button></div>}
          </section>
        </div>}
      </main>
    </div>
  );
}
