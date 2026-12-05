const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

export function getLoginUrl() {
  return `${API_BASE}/auth/login`;
}

async function requestJson(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.detail || data.message || `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return data;
}

export function checkHealth() {
  return requestJson("/health");
}

export function getAuthStatus() {
  return requestJson("/auth/status");
}

export function loginWithPassword(email, password) {
  return requestJson("/auth/password-login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function registerWithPassword(email, password) {
  return requestJson("/auth/password-register", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function logoutGmail() {
  return requestJson("/auth/logout", { method: "POST" });
}

export function fetchEmailsPage({
  limit = 25,
  pageToken = null,
  query = "",
  includeSpamTrash = false,
} = {}) {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (pageToken) params.set("page_token", pageToken);
  if (query && query.trim()) params.set("query", query.trim());
  if (includeSpamTrash) params.set("include_spam_trash", "true");
  return requestJson(`/emails?${params.toString()}`);
}

export function analyzeEmail(emailPayload) {
  return requestJson("/emails/analyze", {
    method: "POST",
    body: JSON.stringify({
      id: emailPayload.id || null,
      subject: emailPayload.subject || "",
      sender: emailPayload.sender || "",
      body: emailPayload.body || "",
      snippet: emailPayload.snippet || "",
    }),
  });
}

export function fetchActivityLogs({ limit = 100, eventType = "ALL" } = {}) {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (eventType && eventType !== "ALL") {
    params.set("event_type", eventType);
  }
  return requestJson(`/activity/logs?${params.toString()}`);
}

