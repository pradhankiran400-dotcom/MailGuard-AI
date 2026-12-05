import React, { useMemo } from "react";

function parseSenderInfo(rawSender) {
  const value = (rawSender || "Unknown Sender").trim();
  const angleMatch = value.match(/^(.*?)<([^>]+)>$/);
  if (angleMatch) {
    const name = angleMatch[1].replace(/^["']|["']$/g, "").trim();
    const email = angleMatch[2].trim().toLowerCase();
    return {
      displayName: name || email,
      email,
    };
  }
  return {
    displayName: value,
    email: value.toLowerCase(),
  };
}

export default function SenderHistory({ emails, onFilterBySender }) {
  const { topSpammers, topNonSpammers, totalUniqueSenders } = useMemo(() => {
    const map = new Map();

    for (const email of emails) {
      const { displayName, email: addr } = parseSenderInfo(email.sender);
      const key = addr || displayName.toLowerCase();

      if (!map.has(key)) {
        map.set(key, {
          key,
          displayName,
          email: addr,
          totalCount: 0,
          spamCount: 0,
          nonSpamCount: 0,
          suspiciousUrlEmails: 0,
          spamPctSum: 0,
          maxSpamPct: 0,
          latestSubject: email.subject || "(No Subject)",
          latestDate: email.date || "",
        });
      }

      const entry = map.get(key);
      const pct = Number(email.spam_percentage ?? 0);
      const isSpam = email.spam_prediction === "SPAM";

      entry.totalCount += 1;
      entry.spamPctSum += pct;
      if (pct > entry.maxSpamPct) entry.maxSpamPct = pct;

      if (isSpam) {
        entry.spamCount += 1;
      } else {
        entry.nonSpamCount += 1;
      }

      if (email.security_check?.is_suspicious) {
        entry.suspiciousUrlEmails += 1;
      }
    }

    const all = Array.from(map.values()).map((item) => ({
      ...item,
      avgSpamPct: item.totalCount > 0 ? item.spamPctSum / item.totalCount : 0,
    }));

    const spammers = all
      .filter((s) => s.spamCount > 0)
      .sort((a, b) => b.spamCount - a.spamCount || b.avgSpamPct - a.avgSpamPct);

    const nonSpammers = all
      .filter((s) => s.nonSpamCount > 0)
      .sort((a, b) => b.nonSpamCount - a.nonSpamCount || a.avgSpamPct - b.avgSpamPct);

    return {
      topSpammers: spammers,
      topNonSpammers: nonSpammers,
      totalUniqueSenders: all.length,
    };
  }, [emails]);

  if (emails.length === 0) {
    return (
      <section className="card">
        <div className="card-header">
          <h3>Sender History — Spammers &amp; Non-Spam Senders</h3>
        </div>
        <div className="card-body">
          <p className="muted-copy">
            No emails are loaded yet. Click <strong>Fetch Latest</strong> or{" "}
            <strong>Fetch All Emails</strong> to build your sender history report.
          </p>
        </div>
      </section>
    );
  }

  return (
    <div className="history-wrapper">
      {/* Top Highlights Strip */}
      <div className="history-highlights">
        <div className="highlight-box highlight-spam">
          <span className="highlight-label">Most Frequent Spammer in History</span>
          {topSpammers.length > 0 ? (
            <>
              <strong className="highlight-name">{topSpammers[0].displayName}</strong>
              <span className="highlight-sub">
                {topSpammers[0].email} ·{" "}
                <strong>{topSpammers[0].spamCount}</strong> spam emails (avg{" "}
                {topSpammers[0].avgSpamPct.toFixed(1)}% spam)
              </span>
            </>
          ) : (
            <span className="highlight-sub">No spam senders detected in loaded emails.</span>
          )}
        </div>

        <div className="highlight-box highlight-safe">
          <span className="highlight-label">Top Non-Spam (Safe) Sender in History</span>
          {topNonSpammers.length > 0 ? (
            <>
              <strong className="highlight-name">{topNonSpammers[0].displayName}</strong>
              <span className="highlight-sub">
                {topNonSpammers[0].email} ·{" "}
                <strong>{topNonSpammers[0].nonSpamCount}</strong> non-spam emails (avg{" "}
                {topNonSpammers[0].avgSpamPct.toFixed(1)}% spam)
              </span>
            </>
          ) : (
            <span className="highlight-sub">No non-spam senders found in loaded emails.</span>
          )}
        </div>

        <div className="highlight-box highlight-neutral">
          <span className="highlight-label">Unique Senders Analyzed</span>
          <strong className="highlight-name">{totalUniqueSenders} Senders</strong>
          <span className="highlight-sub">
            Across {emails.length} scanned messages ({topSpammers.length} with spam,{" "}
            {topNonSpammers.length} with non-spam)
          </span>
        </div>
      </div>

      {/* Two-Column Bank Statement Tables */}
      <div className="history-tables-grid">
        {/* Table 1: Most Spammer in History */}
        <section className="card">
          <div className="card-header">
            <h3>Most Spammer Senders in History</h3>
            <span className="badge badge-spam">{topSpammers.length} Senders</span>
          </div>
          <div className="table-scroll">
            {topSpammers.length === 0 ? (
              <div className="card-body">
                <p className="muted-copy">No spam senders detected in the currently loaded emails.</p>
              </div>
            ) : (
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Sender</th>
                    <th>Spam</th>
                    <th>Avg %</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {topSpammers.slice(0, 25).map((sender, index) => (
                    <tr key={sender.key}>
                      <td>{index + 1}</td>
                      <td>
                        <div className="table-sender-name">{sender.displayName}</div>
                        <div className="table-sender-email">{sender.email}</div>
                      </td>
                      <td>
                        <span className="badge badge-spam">
                          {sender.spamCount} / {sender.totalCount}
                        </span>
                      </td>
                      <td className="text-danger">{sender.avgSpamPct.toFixed(1)}%</td>
                      <td>
                        <button
                          className="btn btn-chip"
                          onClick={() => onFilterBySender(sender.email, "SPAM")}
                        >
                          View Mails
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Table 2: Top Non-Spam Senders in History */}
        <section className="card">
          <div className="card-header">
            <h3>Most Non-Spam (Safe) Senders in History</h3>
            <span className="badge badge-ham">{topNonSpammers.length} Senders</span>
          </div>
          <div className="table-scroll">
            {topNonSpammers.length === 0 ? (
              <div className="card-body">
                <p className="muted-copy">
                  No non-spam senders found in the currently loaded emails.
                </p>
              </div>
            ) : (
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Sender</th>
                    <th>Non-Spam</th>
                    <th>Avg Spam %</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {topNonSpammers.slice(0, 25).map((sender, index) => (
                    <tr key={sender.key}>
                      <td>{index + 1}</td>
                      <td>
                        <div className="table-sender-name">{sender.displayName}</div>
                        <div className="table-sender-email">{sender.email}</div>
                      </td>
                      <td>
                        <span className="badge badge-ham">
                          {sender.nonSpamCount} / {sender.totalCount}
                        </span>
                      </td>
                      <td className="text-safe">{sender.avgSpamPct.toFixed(1)}%</td>
                      <td>
                        <button
                          className="btn btn-chip"
                          onClick={() => onFilterBySender(sender.email, "HAM")}
                        >
                          View Mails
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
    </div>
  );
}
