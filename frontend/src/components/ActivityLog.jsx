import React, { useEffect, useState } from "react";
import { fetchActivityLogs } from "../api.js";

const EVENT_TYPES = [
  "ALL",
  "LOGIN",
  "LOGIN_FAILED",
  "LOGOUT",
  "FETCH_EMAILS",
  "ANALYZE_EMAIL",
  "RATE_LIMIT",
  "ERROR",
];

export default function ActivityLog() {
  const [data, setData] = useState(null);
  const [eventType, setEventType] = useState("ALL");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function loadLogs(selectedType = eventType) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchActivityLogs({ limit: 150, eventType: selectedType });
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLogs(eventType);
  }, [eventType]);

  const users = data?.users || [];
  const logs = data?.logs || [];

  return (
    <div className="history-wrapper">
      {/* Database & Summary Strip */}
      <div className="history-highlights">
        <div className="highlight-box highlight-neutral">
          <span className="highlight-label">Application Database</span>
          <strong className="highlight-name">
            {data?.database_engine || "SQLite (backend/app/mailguard.db)"}
          </strong>
          <span className="highlight-sub">
            Stores user logins, scan totals, and backend audit events.
          </span>
        </div>

        <div className="highlight-box highlight-safe">
          <span className="highlight-label">Signed-In Users Recorded</span>
          <strong className="highlight-name">{data?.total_users ?? 0} Users</strong>
          <span className="highlight-sub">
            Total Email Scan Requests: {data?.fetch_events ?? 0}
          </span>
        </div>

        <div className="highlight-box highlight-spam">
          <span className="highlight-label">Backend Audit Events</span>
          <strong className="highlight-name">{data?.total_events ?? 0} Events</strong>
          <span className="highlight-sub">
            Warnings / Errors Logged: {data?.error_events ?? 0}
          </span>
        </div>
      </div>

      {error && (
        <div className="banner banner-err">
          <span>Error loading activity logs: {error}</span>
        </div>
      )}

      {/* Table 1: Users Ledger */}
      <section className="card">
        <div className="card-header">
          <h3>Registered &amp; Signed-In Users Ledger</h3>
          <button
            className="btn btn-secondary"
            onClick={() => loadLogs(eventType)}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh Logs"}
          </button>
        </div>
        <div className="table-scroll">
          {users.length === 0 ? (
            <div className="card-body">
              <p className="muted-copy">No user login records yet.</p>
            </div>
          ) : (
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>User Email</th>
                  <th>Status</th>
                  <th>First Login</th>
                  <th>Last Login</th>
                  <th>Logins</th>
                  <th>Emails Scanned</th>
                  <th>Spam / Non-Spam</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="table-sender-name">{u.email}</td>
                    <td>
                      <span
                        className={`badge ${
                          u.last_status === "ACTIVE" ? "badge-ham" : "badge-neutral"
                        }`}
                      >
                        {u.last_status}
                      </span>
                    </td>
                    <td>{u.first_login_at}</td>
                    <td>{u.last_login_at}</td>
                    <td>{u.total_logins}</td>
                    <td>{u.total_emails_fetched}</td>
                    <td>
                      <span className="text-danger">{u.total_spam_detected} Spam</span> /{" "}
                      <span className="text-safe">{u.total_ham_detected} Safe</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Table 2: Backend Activity Audit Log */}
      <section className="card">
        <div className="card-header">
          <h3>Backend Activity Audit Log</h3>
          <div className="activity-controls">
            <select
              className="input"
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
            >
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  Event: {t}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="table-scroll">
          {logs.length === 0 ? (
            <div className="card-body">
              <p className="muted-copy">No backend activity events recorded for this filter.</p>
            </div>
          ) : (
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Timestamp (UTC)</th>
                  <th>Event</th>
                  <th>Status</th>
                  <th>User</th>
                  <th>Summary &amp; Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{log.timestamp}</td>
                    <td>
                      <span className="badge badge-neutral">{log.event_type}</span>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          log.status === "SUCCESS"
                            ? "badge-ham"
                            : log.status === "WARNING"
                            ? "badge-warn"
                            : "badge-spam"
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="table-sender-email">{log.user_email || "—"}</td>
                    <td>
                      <div className="table-sender-name">{log.summary}</div>
                      {log.details && <div className="log-details">{log.details}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
