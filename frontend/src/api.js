const BASE = import.meta.env.VITE_API_URL || "";

async function request(path, options) {
  let res;
  try {
    res = await fetch(BASE + path, options);
  } catch {
    throw new Error("Cannot reach the backend. Is it running on port 8000?");
  }
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body.detail) {
        message = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      /* non-JSON error */
    }
    throw new Error(message);
  }
  return res.json();
}

export const getHealth = () => request("/api/health");

export const listFiles = (sessionId) => request(`/api/sessions/${sessionId}/files`);

export function uploadFiles(sessionId, files) {
  const form = new FormData();
  form.append("session_id", sessionId);
  files.forEach((file) => form.append("files", file));
  return request("/api/upload", { method: "POST", body: form });
}

export const deleteFile = (sessionId, fileId) =>
  request(`/api/sessions/${sessionId}/files/${fileId}`, { method: "DELETE" });

export const clearSession = (sessionId) =>
  request(`/api/sessions/${sessionId}`, { method: "DELETE" });

export const sendChat = (payload) =>
  request("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
