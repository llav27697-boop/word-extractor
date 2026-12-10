import { useCallback, useEffect, useRef, useState } from "react";
import Sidebar from "./components/Sidebar.jsx";
import Chat from "./components/Chat.jsx";
import { CloseIcon, MenuIcon, MoonIcon, SparkleIcon, SunIcon } from "./components/Icons.jsx";
import { getSessionId } from "./session.js";
import * as api from "./api.js";

let counter = 0;
const nextId = () => `m${Date.now()}-${counter++}`;

function getInitialTheme() {
  const saved = localStorage.getItem("docchat-theme");
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function App() {
  const [sessionId] = useState(getSessionId);
  const [files, setFiles] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [messages, setMessages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [topK, setTopK] = useState(5);
  const [notice, setNotice] = useState(null);
  const [health, setHealth] = useState({ loading: true });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState(getInitialTheme);
  const triggerUploadRef = useRef(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("docchat-theme", theme);
  }, [theme]);

  useEffect(() => {
    api
      .getHealth()
      .then((h) => setHealth({ ...h, online: true }))
      .catch(() => setHealth({ online: false }));
    api
      .listFiles(sessionId)
      .then((r) => {
        setFiles(r.files);
        setSelectedIds(r.files.map((f) => f.id));
      })
      .catch(() => {});
  }, [sessionId]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6500);
    return () => clearTimeout(timer);
  }, [notice]);

  const handleUpload = useCallback(
    async (fileList) => {
      if (!fileList.length) return;
      setUploading(true);
      try {
        const previousIds = new Set(files.map((f) => f.id));
        const res = await api.uploadFiles(sessionId, fileList);
        setFiles(res.files);
        setSelectedIds((prev) => {
          const next = new Set(prev.filter((id) => res.files.some((f) => f.id === id)));
          res.files.forEach((f) => {
            if (!previousIds.has(f.id)) next.add(f.id);
          });
          return Array.from(next);
        });

        if (res.errors.length) {
          setNotice({
            type: "error",
            text: res.errors.map((e) => `${e.name}: ${e.error}`).join("  •  "),
          });
        } else {
          setNotice({ type: "success", text: "Documents indexed and ready to chat!" });
        }
      } catch (err) {
        setNotice({ type: "error", text: err.message });
      } finally {
        setUploading(false);
      }
    },
    [files, sessionId]
  );

  const handleDelete = useCallback(
    async (fileId) => {
      try {
        const res = await api.deleteFile(sessionId, fileId);
        setFiles(res.files);
        setSelectedIds((prev) => prev.filter((id) => id !== fileId));
      } catch (err) {
        setNotice({ type: "error", text: err.message });
      }
    },
    [sessionId]
  );

  const toggleFile = useCallback((fileId) => {
    setSelectedIds((prev) => (prev.includes(fileId) ? prev.filter((id) => id !== fileId) : [...prev, fileId]));
  }, []);

  const toggleAllFiles = useCallback(() => {
    setSelectedIds((prev) => (prev.length === files.length ? [] : files.map((f) => f.id)));
  }, [files]);

  const handleSend = useCallback(
    async (question) => {
      if (selectedIds.length === 0) {
        setNotice({ type: "error", text: "Select at least one document in the sidebar." });
        return;
      }
      const history = messages
        .filter((m) => !m.error)
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));
      setMessages((prev) => [...prev, { id: nextId(), role: "user", content: question }]);
      setThinking(true);
      try {
        const res = await api.sendChat({
          session_id: sessionId,
          question,
          top_k: topK,
          history,
          file_ids: selectedIds.length < files.length ? selectedIds : null,
        });
        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: "assistant", content: res.answer, sources: res.sources },
        ]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          { id: nextId(), role: "assistant", content: err.message, error: true },
        ]);
      } finally {
        setThinking(false);
      }
    },
    [files.length, messages, selectedIds, sessionId, topK]
  );

  let subtitle = "Upload documents to start a grounded conversation";
  if (files.length > 0) {
    subtitle =
      selectedIds.length === files.length
        ? `${files.length} document${files.length > 1 ? "s" : ""} active`
        : `${selectedIds.length} of ${files.length} documents active`;
  }

  return (
    <div className="app">
      <Sidebar
        files={files}
        selectedIds={selectedIds}
        onToggleFile={toggleFile}
        onToggleAllFiles={toggleAllFiles}
        uploading={uploading}
        onUpload={handleUpload}
        onDelete={handleDelete}
        topK={topK}
        setTopK={setTopK}
        onClearChat={() => setMessages([])}
        hasMessages={messages.length > 0}
        health={health}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        triggerUploadRef={triggerUploadRef}
      />
      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
            >
              <MenuIcon />
            </button>
            <div className="topbar-title">
              <strong>Ask your documents</strong>
              <span>{subtitle}</span>
            </div>
          </div>

          <div className="topbar-right">
            {health.online && health.model && (
              <div className="model-chip" title={`Active Groq model: ${health.model}`}>
                <SparkleIcon size={13} />
                <span>{health.model}</span>
              </div>
            )}
            <button
              type="button"
              className="theme-btn"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>
        </header>

        {notice && (
          <div className={`notice ${notice.type}`} role="status">
            <span>{notice.text}</span>
            <button type="button" className="icon-btn" onClick={() => setNotice(null)} aria-label="Dismiss">
              <CloseIcon size={14} />
            </button>
          </div>
        )}

        <Chat
          messages={messages}
          thinking={thinking}
          onSend={handleSend}
          hasFiles={files.length > 0}
          activeFileCount={selectedIds.length}
          onPickFiles={() => triggerUploadRef.current?.()}
        />
      </main>
    </div>
  );
}
