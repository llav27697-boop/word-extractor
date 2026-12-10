import { useRef, useState } from "react";
import { ACCEPT, extColor } from "./fileTypes.js";
import { BrandIcon, CheckIcon, CloseIcon, TrashIcon, UploadCloudIcon } from "./Icons.jsx";

export default function Sidebar({
  files,
  selectedIds,
  onToggleFile,
  onToggleAllFiles,
  uploading,
  onUpload,
  onDelete,
  topK,
  setTopK,
  onClearChat,
  hasMessages,
  health,
  open,
  onClose,
  triggerUploadRef,
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  if (triggerUploadRef) {
    triggerUploadRef.current = () => {
      if (!uploading) inputRef.current?.click();
    };
  }

  const pick = (list) => {
    onUpload(Array.from(list));
    if (inputRef.current) inputRef.current.value = "";
  };

  const allSelected = files.length > 0 && selectedIds.length === files.length;
  const totalChunks = files.reduce((sum, f) => sum + (f.chunks || 0), 0);

  let status;
  if (health.loading) status = { cls: "wait", text: "Connecting to backend…" };
  else if (!health.online) status = { cls: "bad", text: "Backend offline" };
  else if (!health.groq_configured) status = { cls: "warn", text: "Groq API key missing" };
  else status = { cls: "ok", text: `Ready · ${health.model}` };

  return (
    <>
      {open && <div className="backdrop" onClick={onClose} />}
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand">
          <span className="logo">
            <BrandIcon size={21} />
          </span>
          <div className="brand-text">
            <div className="brand-row">
              <strong className="brand-name">DocChat</strong>
              <span className="brand-tag">Groq RAG</span>
            </div>
            <small>Ask anything in your files</small>
          </div>
          <button className="icon-btn close-btn" onClick={onClose} aria-label="Close sidebar">
            <CloseIcon />
          </button>
        </div>

        <div
          className={`dropzone ${dragging ? "drag" : ""} ${uploading ? "busy" : ""}`}
          onClick={() => !uploading && inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!uploading) pick(e.dataTransfer.files);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === "Enter" && !uploading && inputRef.current?.click()}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPT}
            hidden
            onChange={(e) => pick(e.target.files)}
          />
          {uploading ? (
            <>
              <div className="spinner" />
              <p>
                <strong>Indexing documents…</strong>
              </p>
              <small>Extracting text &amp; creating vectors</small>
            </>
          ) : (
            <>
              <div className="drop-icon">
                <UploadCloudIcon size={20} />
              </div>
              <p>
                <strong>Click to upload</strong> or drag &amp; drop
              </p>
              <small>Up to {health.max_file_mb || 25} MB per file</small>
              <div className="format-pills" aria-hidden="true">
                <span>PDF</span>
                <span>DOCX</span>
                <span>XLSX</span>
                <span>PPTX</span>
                <span>TXT</span>
              </div>
            </>
          )}
        </div>

        <section className="section">
          <div className="section-head">
            <h4>
              Knowledge base
              {files.length > 0 && <span className="pill">{files.length}</span>}
            </h4>
            {files.length > 1 && (
              <button type="button" className="scope-toggle" onClick={onToggleAllFiles}>
                {allSelected ? "Unselect all" : "Select all"}
              </button>
            )}
          </div>

          {files.length === 0 ? (
            <div className="empty-files">No documents uploaded yet.</div>
          ) : (
            <>
              <ul className="files">
                {files.map((f) => {
                  const active = selectedIds.includes(f.id);
                  return (
                    <li key={f.id} className={`file-card ${active ? "active" : "inactive"}`}>
                      <button
                        type="button"
                        className="file-select-btn"
                        onClick={() => onToggleFile(f.id)}
                        title={active ? "Included in search (click to exclude)" : "Excluded (click to include)"}
                        aria-pressed={active}
                      >
                        <span className="file-check">{active && <CheckIcon size={11} />}</span>
                        <span className="badge" style={{ background: extColor(f.ext) }}>
                          {f.ext}
                        </span>
                        <div className="file-meta">
                          <span className="file-name" title={f.name}>
                            {f.name}
                          </span>
                          <small>{f.chunks} chunks</small>
                        </div>
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() => onDelete(f.id)}
                        aria-label={`Remove ${f.name}`}
                        title="Remove file"
                      >
                        <TrashIcon size={14} />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <small className="muted">
                Searching {selectedIds.length} of {files.length} file{files.length > 1 ? "s" : ""} · {totalChunks} chunks
              </small>
            </>
          )}
        </section>

        <section className="section">
          <div className="section-head">
            <h4>Context passages</h4>
            <span className="pill">{topK} chunks</span>
          </div>
          <input
            className="range-input"
            type="range"
            min="1"
            max="10"
            value={topK}
            onChange={(e) => setTopK(Number(e.target.value))}
          />
          <small className="muted">More passages give broader context per answer.</small>
        </section>

        <div className="sidebar-footer">
          <div className="footer-actions">
            <button type="button" className="btn ghost" onClick={onClearChat} disabled={!hasMessages}>
              <TrashIcon size={14} />
              Clear chat
            </button>
          </div>
          <div className={`status-pill ${status.cls}`} title={status.text}>
            <span className="dot" />
            <span className="status-text">{status.text}</span>
          </div>
        </div>
      </aside>
    </>
  );
}
