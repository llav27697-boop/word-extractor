import { useEffect, useRef, useState } from "react";
import Message from "./Message.jsx";
import { BrandIcon, SendIcon, SparkleIcon, UploadCloudIcon } from "./Icons.jsx";

const SUGGESTIONS = [
  { label: "Overview", prompt: "Summarize the uploaded documents" },
  { label: "Highlights", prompt: "What are the key points?" },
  { label: "Data & Entities", prompt: "List important names, dates and numbers" },
];

export default function Chat({ messages, thinking, onSend, hasFiles, activeFileCount, onPickFiles }) {
  const [text, setText] = useState("");
  const endRef = useRef(null);
  const areaRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, thinking]);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 180) + "px";
  }, [text]);

  const canQuery = hasFiles && activeFileCount > 0;
  const canSend = canQuery && !thinking && text.trim().length > 0;

  const submit = (value) => {
    const q = (value ?? text).trim();
    if (!q || !canQuery || thinking) return;
    onSend(q);
    setText("");
  };

  let placeholder = "Upload a document from the sidebar to begin…";
  if (hasFiles && activeFileCount === 0) placeholder = "Select at least one file in the sidebar…";
  else if (canQuery) placeholder = "Ask a question about your documents…";

  return (
    <section className="chat">
      <div className="messages">
        {messages.length === 0 ? (
          <div className="empty">
            <div className="empty-logo">
              <BrandIcon size={34} />
            </div>
            <h1>Ask anything about your documents</h1>
            <p>
              {canQuery
                ? "Your knowledge base is indexed and ready. Pick a starter prompt or ask your own question below."
                : hasFiles
                  ? "All files are currently deselected. Select one or more documents in the sidebar to start querying."
                  : "Upload PDFs, Word docs, spreadsheets, slides, or text files to get grounded answers with exact citations."}
            </p>

            {canQuery ? (
              <div className="suggestions-grid">
                {SUGGESTIONS.map((s) => (
                  <button key={s.prompt} type="button" className="suggestion-card" onClick={() => submit(s.prompt)}>
                    <span className="suggestion-label">
                      <SparkleIcon size={12} />
                      {s.label}
                    </span>
                    <span>{s.prompt}</span>
                  </button>
                ))}
              </div>
            ) : (
              !hasFiles && (
                <>
                  <button type="button" className="empty-cta" onClick={onPickFiles}>
                    <UploadCloudIcon size={18} />
                    Upload documents
                  </button>
                  <div className="supported-strip">
                    <span>PDF</span>
                    <span>DOCX / DOC</span>
                    <span>XLSX / CSV</span>
                    <span>PPTX</span>
                    <span>TXT / MD</span>
                  </div>
                </>
              )
            )}
          </div>
        ) : (
          messages.map((m) => <Message key={m.id} message={m} />)
        )}

        {thinking && (
          <div className="msg assistant">
            <div className="avatar" aria-hidden="true">
              <SparkleIcon size={16} />
            </div>
            <div className="bubble typing-bubble">
              <div className="typing-dots">
                <span />
                <span />
                <span />
              </div>
              <small>Searching passages &amp; drafting answer…</small>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="composer-wrap">
        <div className={`composer ${!canQuery ? "disabled" : ""}`}>
          <textarea
            ref={areaRef}
            rows={1}
            value={text}
            placeholder={placeholder}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            disabled={!canQuery}
          />
          <button type="button" className="send" onClick={() => submit()} disabled={!canSend} aria-label="Send">
            <SendIcon size={18} />
          </button>
        </div>
        <small className="hint">
          Enter to send · Shift+Enter for new line · Answers are grounded strictly in your selected files
        </small>
      </div>
    </section>
  );
}
