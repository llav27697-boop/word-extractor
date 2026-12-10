const KEY = "docchat-session-id";

export function getSessionId() {
  let id = null;
  try {
    id = localStorage.getItem(KEY);
  } catch {
    /* storage unavailable */
  }
  if (!id) {
    id =
      (globalThis.crypto?.randomUUID?.() ??
        `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, "");
    try {
      localStorage.setItem(KEY, id);
    } catch {
      /* ignore */
    }
  }
  return id;
}
