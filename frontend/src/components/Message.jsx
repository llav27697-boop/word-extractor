import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CheckIcon, ChevronDownIcon, CopyIcon, FileCitationIcon, SparkleIcon } from "./Icons.jsx";

function Sources({ sources }) {
  return (
    <details className="sources">
      <summary>
        <FileCitationIcon size={14} />
        <span>Sources ({sources.length})</span>
        <span className="chev">
          <ChevronDownIcon size={14} />
        </span>
      </summary>
      <ul>
        {sources.map((s, i) => (
          <li key={`${s.file}-${s.location}-${i}`}>
            <div className="source-head">
              <strong>{s.file}</strong>
              <span className="source-loc">{s.location}</span>
              <span className="source-score">{Math.round(s.score * 100)}% match</span>
            </div>
            <p>{s.snippet}</p>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function Message({ message }) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <div className={`msg ${isUser ? "user" : "assistant"}`}>
      {!isUser && (
        <div className="avatar" aria-hidden="true">
          <SparkleIcon size={16} />
        </div>
      )}
      <div className={`bubble ${message.error ? "error" : ""}`}>
        {isUser ? (
          <p className="plain">{message.content}</p>
        ) : message.error ? (
          <p className="plain">{message.content}</p>
        ) : (
          <div className="markdown">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
          </div>
        )}
        {message.sources?.length > 0 && <Sources sources={message.sources} />}
        {!isUser && !message.error && (
          <div className="msg-actions">
            <button type="button" className="copy-btn" onClick={copy}>
              {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
