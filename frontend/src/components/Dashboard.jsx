import React, { useMemo } from "react";

export default function Dashboard({
  emails,
  resultEstimate,
  gmailConnected,
  onNavigate,
  onSelectEmail,
  onOpenTestModal,
}) {
  const analytics = useMemo(() => {
    const total = emails.length;
    const spamList = emails.filter((e) => e.spam_prediction === "SPAM");
    const hamList = emails.filter((e) => e.spam_prediction !== "SPAM");
    const suspiciousList = emails.filter((e) => e.security_check?.is_suspicious);

    const spamCount = spamList.length;
    const hamCount = hamList.length;
    const suspiciousCount = suspiciousList.length;

    const spamPct = total > 0 ? (spamCount / total) * 100 : 0;
    const hamPct = total > 0 ? (hamCount / total) * 100 : 0;
    const avgSpamScore =
      total > 0
        ? emails.reduce((sum, e) => sum + Number(e.spam_percentage ?? 0), 0) / total
        : 0;

    const highRisk = emails.filter((e) => (e.spam_percentage ?? 0) >= 75).length;
    const mediumRisk = emails.filter((e) => {
      const p = e.spam_percentage ?? 0;
      return p >= 50 && p < 75;
    }).length;
    const lowRisk = emails.filter((e) => (e.spam_percentage ?? 0) < 50).length;

    const topSpammersMap = new Map();
    for (const em of spamList) {
      const sender = (em.sender || "Unknown").trim();
      topSpammersMap.set(sender, (topSpammersMap.get(sender) || 0) + 1);
    }
    const topSpammer = Array.from(topSpammersMap.entries()).sort((a, b) => b[1] - a[1])[0] || null;

    const topSafeMap = new Map();
    for (const em of hamList) {
      const sender = (em.sender || "Unknown").trim();
      topSafeMap.set(sender, (topSafeMap.get(sender) || 0) + 1);
    }
    const topSafeSender = Array.from(topSafeMap.entries()).sort((a, b) => b[1] - a[1])[0] || null;

    const recentSpam = [...spamList]
      .sort((a, b) => (b.spam_percentage ?? 0) - (a.spam_percentage ?? 0))
      .slice(0, 5);

    return {
      total,
      spamCount,
      hamCount,
      suspiciousCount,
      spamPct,
      hamPct,
      avgSpamScore,
      highRisk,
      mediumRisk,
      lowRisk,
      topSpammer,
      topSafeSender,
      recentSpam,
    };
  }, [emails]);

  return (
    <div className="dashboard-wrap">
      {/* Top 4-Color Google Stat Cards */}
      <div className="dash-kpi-grid">
        <button className="dash-kpi kpi-blue" onClick={() => onNavigate("ALL")}>
          <span className="dash-kpi-label">Total Emails</span>
          <strong className="dash-kpi-value">
            {analytics.total}
            {resultEstimate > analytics.total ? ` / ~${resultEstimate}` : ""}
          </strong>
          <span className="dash-kpi-sub">Click to view all messages</span>
        </button>

        <button className="dash-kpi kpi-red" onClick={() => onNavigate("SPAM")}>
          <span className="dash-kpi-label">Spam Emails</span>
          <strong className="dash-kpi-value text-danger">{analytics.spamCount}</strong>
          <span className="dash-kpi-sub">{analytics.spamPct.toFixed(1)}% of scanned</span>
        </button>

        <button className="dash-kpi kpi-green" onClick={() => onNavigate("HAM")}>
          <span className="dash-kpi-label">Non-Spam (Safe)</span>
          <strong className="dash-kpi-value text-safe">{analytics.hamCount}</strong>
          <span className="dash-kpi-sub">{analytics.hamPct.toFixed(1)}% of scanned</span>
        </button>

        <button className="dash-kpi kpi-yellow" onClick={() => onNavigate("SUSPICIOUS")}>
          <span className="dash-kpi-label">Suspicious Links</span>
          <strong className="dash-kpi-value text-warn">{analytics.suspiciousCount}</strong>
          <span className="dash-kpi-sub">
            Avg Spam Score: {analytics.avgSpamScore.toFixed(1)}%
          </span>
        </button>
      </div>

      {/* Analytics Row */}
      <div className="dash-analytics-grid">
        {/* Spam vs Non-Spam Ratio & Risk Breakdown */}
        <section className="card">
          <div className="card-header">
            <h3>Spam vs Non-Spam Analytics</h3>
            <span className="badge badge-neutral">{analytics.total} Analyzed</span>
          </div>
          <div className="card-body">
            {analytics.total === 0 ? (
              <p className="muted-copy">
                {gmailConnected
                  ? "Click Latest 25 or Fetch All Emails above to populate your inbox analytics."
                  : "Connect Gmail or click Test Any Email to analyze messages."}
              </p>
            ) : (
              <>
                <div className="ratio-labels">
                  <span className="text-safe">
                    Non-Spam: {analytics.hamCount} ({analytics.hamPct.toFixed(1)}%)
                  </span>
                  <span className="text-danger">
                    Spam: {analytics.spamCount} ({analytics.spamPct.toFixed(1)}%)
                  </span>
                </div>
                <div className="ratio-bar">
                  <div
                    className="ratio-ham"
                    style={{ width: `${analytics.hamPct}%` }}
                  />
                  <div
                    className="ratio-spam"
                    style={{ width: `${analytics.spamPct}%` }}
                  />
                </div>

                <div className="risk-bars">
                  <div className="risk-row">
                    <span>High Risk (75%–100%)</span>
                    <div className="risk-track">
                      <div
                        className="risk-fill fill-red"
                        style={{
                          width: `${(analytics.highRisk / analytics.total) * 100}%`,
                        }}
                      />
                    </div>
                    <strong>{analytics.highRisk}</strong>
                  </div>
                  <div className="risk-row">
                    <span>Medium Risk (50%–74%)</span>
                    <div className="risk-track">
                      <div
                        className="risk-fill fill-yellow"
                        style={{
                          width: `${(analytics.mediumRisk / analytics.total) * 100}%`,
                        }}
                      />
                    </div>
                    <strong>{analytics.mediumRisk}</strong>
                  </div>
                  <div className="risk-row">
                    <span>Low Risk (0%–49%)</span>
                    <div className="risk-track">
                      <div
                        className="risk-fill fill-green"
                        style={{
                          width: `${(analytics.lowRisk / analytics.total) * 100}%`,
                        }}
                      />
                    </div>
                    <strong>{analytics.lowRisk}</strong>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Top Spammer & Non-Spam Highlights + Quick Actions */}
        <section className="card">
          <div className="card-header">
            <h3>Sender &amp; Quick Insights</h3>
            <button className="btn-link" onClick={() => onNavigate("HISTORY")}>
              Full History →
            </button>
          </div>
          <div className="card-body">
            <div className="insight-pair">
              <div className="insight-item insight-red">
                <span className="insight-label">Top Spammer</span>
                <strong className="insight-val">
                  {analytics.topSpammer ? analytics.topSpammer[0] : "None detected"}
                </strong>
                {analytics.topSpammer && (
                  <span className="insight-sub">{analytics.topSpammer[1]} spam emails</span>
                )}
              </div>
              <div className="insight-item insight-green">
                <span className="insight-label">Top Safe Sender</span>
                <strong className="insight-val">
                  {analytics.topSafeSender ? analytics.topSafeSender[0] : "None yet"}
                </strong>
                {analytics.topSafeSender && (
                  <span className="insight-sub">{analytics.topSafeSender[1]} safe emails</span>
                )}
              </div>
            </div>

            <div className="dash-quick-actions">
              <button className="btn btn-secondary" onClick={() => onNavigate("SPAM")}>
                Review Spam ({analytics.spamCount})
              </button>
              <button className="btn btn-secondary" onClick={() => onNavigate("HAM")}>
                Browse Non-Spam ({analytics.hamCount})
              </button>
              <button className="btn btn-primary" onClick={onOpenTestModal}>
                Test Any Email
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Highest-Risk Flagged Emails */}
      <section className="card">
        <div className="card-header">
          <h3>Top Flagged Spam Alerts</h3>
          <button className="btn-link" onClick={() => onNavigate("SPAM")}>
            View All Spam →
          </button>
        </div>
        <div className="table-scroll">
          {analytics.recentSpam.length === 0 ? (
            <div className="card-body">
              <p className="muted-copy">No spam emails detected in your loaded messages.</p>
            </div>
          ) : (
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Sender</th>
                  <th>Subject</th>
                  <th>Spam %</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {analytics.recentSpam.map((email) => (
                  <tr key={email.id}>
                    <td className="table-sender-name">{email.sender || "Unknown"}</td>
                    <td>{email.subject || "(No Subject)"}</td>
                    <td>
                      <span className="badge badge-spam">
                        {(email.spam_percentage ?? 0).toFixed(1)}%
                      </span>
                    </td>
                    <td>
                      <button
                        className="btn btn-chip"
                        onClick={() => {
                          onNavigate("SPAM");
                          onSelectEmail(email);
                        }}
                      >
                        Inspect
                      </button>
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
