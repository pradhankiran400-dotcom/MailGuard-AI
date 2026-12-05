import React, { useEffect, useState } from "react";
import { sendEmail } from "../api.js";

function formatTimestamp(email) {
  const raw = email?.timestamp || email?.date;
  if (!raw) return "";
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return email?.date || "";
  return dt.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function EmailInspector({
  email,
  analysisResult,
  analyzing,
  analysisError,
  onReanalyze,
  gmailConnected = false,
  replySignature = "",
}) {
  const [replySubject, setReplySubject] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [copied, setCopied] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [sendStatus, setSendStatus] = useState(null);
  const [showRawBody, setShowRawBody] = useState(false);

  const ai = analysisResult?.ai_analysis || null;
  const spamAssessment = analysisResult?.spam_assessment || null;

  useEffect(() => {
    if (ai) {
      setReplySubject(ai.suggested_reply_subject || "");
      const baseBody = ai.suggested_reply_body || "";
      if (baseBody && replySignature && !baseBody.includes(replySignature)) {
        setReplyBody(`${baseBody}\n\n${replySignature}`);
      } else {
        setReplyBody(baseBody);
      }
    } else {
      setReplySubject("");
      setReplyBody("");
    }
    setCopied(false);
    setSendStatus(null);
  }, [email?.id, ai?.suggested_reply_subject, ai?.suggested_reply_body, replySignature]);

  if (!email) {
    return (
      <div className="inspector-empty">
        <h3>Select a Message to View Security Report</h3>
        <p>
          Choose an email from the inbox ledger to inspect its{" "}
          <strong>pre-decision spam percentage</strong>, final{" "}
          <strong>SPAM / HAM classification</strong>,{" "}
          <strong>recommended next steps</strong>, and{" "}
          <strong>suggested reply draft</strong>.
        </p>
      </div>
    );
  }

  const spamPct = spamAssessment?.spam_percentage ?? email.spam_percentage ?? 0;
  const mlPct = spamAssessment?.ml_spam_percentage ?? email.ml_spam_percentage ?? spamPct;
  const hamPct =
    spamAssessment?.ham_percentage ?? email.ham_percentage ?? +(100 - spamPct).toFixed(2);
  const threshold = spamAssessment?.threshold_percentage ?? email.threshold_percentage ?? 50;
  const prediction = spamAssessment?.prediction ?? email.spam_prediction ?? "HAM";
  const riskLevel = spamAssessment?.risk_level ?? email.risk_level ?? "LOW";
  const sec = spamAssessment?.security_check ?? email.security_check ?? {
    total_urls: 0,
    suspicious_urls: [],
    reasons: [],
    is_suspicious: false,
  };

  const isSpam = prediction === "SPAM";

  const handleCopyReply = async () => {
    const text = `Subject: ${replySubject}\n\n${replyBody}`.trim();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const mailtoRecipient = (() => {
    const match = (email.sender || "").match(/<([^>]+)>/);
    return match ? match[1] : email.sender || "";
  })();

  const mailtoHref = `mailto:${encodeURIComponent(mailtoRecipient)}?subject=${encodeURIComponent(
    replySubject
  )}&body=${encodeURIComponent(replyBody)}`;

  const formattedTime = formatTimestamp(email);

  async function handleSendReply() {
    if (!mailtoRecipient || !replyBody.trim()) return;
    setSendingReply(true);
    setSendStatus(null);
    try {
      await sendEmail({
        to: mailtoRecipient,
        subject: replySubject || `Re: ${email.subject || ""}`,
        body: replyBody,
        threadId: email.thread_id || null,
      });
      setSendStatus({ type: "ok", text: `Reply sent to ${mailtoRecipient}` });
    } catch (err) {
      setSendStatus({ type: "err", text: err.message });
    } finally {
      setSendingReply(false);
    }
  }

  return (
    <div className="inspector">
      <div className="inspector-header">
        <div>
          <h2 className="inspector-subject">{email.subject || "(No Subject)"}</h2>
          <div className="inspector-meta">
            <span>
              <strong>Sender:</strong> {email.sender || "Unknown"}
            </span>
            {formattedTime && (
              <span>
                <strong>Time:</strong> {formattedTime}
              </span>
            )}
          </div>
        </div>
        <button
          className="btn btn-secondary"
          onClick={() => onReanalyze(email)}
          disabled={analyzing}
        >
          {analyzing ? "Analyzing..." : "Refresh Analysis"}
        </button>
      </div>

      {/* SECTION 1: PRE-DECISION SPAM PERCENTAGE */}
      <section className="card">
        <div className="card-header">
          <h3>1. Pre-Decision Spam Probability</h3>
          <span className={`badge ${isSpam ? "badge-spam" : "badge-ham"}`}>
            Decision: {prediction} ({riskLevel} RISK)
          </span>
        </div>

        <div className="card-body">
          <div className="gauge-row">
            <div className="gauge-stat">
              <span className="gauge-label">Spam Probability</span>
              <span className={`gauge-value ${isSpam ? "text-danger" : "text-safe"}`}>
                {spamPct.toFixed(1)}%
              </span>
            </div>
            <div className="gauge-stat">
              <span className="gauge-label">Safe (Ham) Confidence</span>
              <span className="gauge-value text-muted">{hamPct.toFixed(1)}%</span>
            </div>
            <div className="gauge-stat">
              <span className="gauge-label">Classification Threshold</span>
              <span className="gauge-value text-muted">{threshold}%</span>
            </div>
          </div>

          <div className="meter-track" title={`Decision threshold at ${threshold}%`}>
            <div
              className={`meter-fill ${isSpam ? "meter-spam" : "meter-ham"}`}
              style={{ width: `${Math.min(100, Math.max(2, spamPct))}%` }}
            />
            <div className="meter-threshold" style={{ left: `${threshold}%` }} />
          </div>

          <div className="signal-grid">
            <div className="signal-box">
              <span className="signal-title">ML Classifier Score</span>
              <strong>{mlPct.toFixed(1)}%</strong>
            </div>
            <div className="signal-box">
              <span className="signal-title">URLs Detected</span>
              <strong>{sec.total_urls}</strong>
            </div>
            <div className="signal-box">
              <span className="signal-title">Flagged URLs</span>
              <strong className={sec.is_suspicious ? "text-danger" : "text-safe"}>
                {sec.suspicious_urls?.length || 0}
              </strong>
            </div>
          </div>

          {sec.is_suspicious && (
            <div className="alert alert-warning">
              <strong>Security Warning — Suspicious URL Patterns Detected:</strong>
              <ul>
                {(sec.reasons || []).map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
              {(sec.suspicious_urls || []).length > 0 && (
                <div className="url-chips">
                  {sec.suspicious_urls.map((u, idx) => (
                    <code key={idx} className="url-chip">
                      {u}
                    </code>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {analyzing && (
        <section className="card loading-card">
          <div className="spinner" />
          <span>Generating next-step advisory and suggested response draft...</span>
        </section>
      )}

      {analysisError && (
        <div className="alert alert-danger">
          <strong>Advisory Error:</strong> {analysisError}
        </div>
      )}

      {ai && !analyzing && (
        <>
          {analysisResult?.ai_source === "fallback" && (
            <div className="alert alert-info">
              <strong>Advisory Note:</strong> External LLM unavailable ({analysisResult.ai_error}).
              Showing rule-based security guidance.
            </div>
          )}

          {/* SECTION 2: RECOMMENDED NEXT STEPS */}
          <section className="card">
            <div className="card-header">
              <h3>2. Recommended Next Steps</h3>
              <span className={`badge ${ai.action_required ? "badge-warn" : "badge-neutral"}`}>
                {ai.action_required ? "Action Required" : "No Urgent Action"}
              </span>
            </div>
            <div className="card-body">
              <p className="risk-note">{ai.risk_assessment}</p>
              <ol className="steps-list">
                {(ai.recommended_next_steps || []).map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>
          </section>

          {/* SECTION 3: SUGGESTED REPLY */}
          <section className="card">
            <div className="card-header">
              <h3>3. Suggested Email Reply</h3>
              <span className={`badge ${ai.should_reply ? "badge-ham" : "badge-spam"}`}>
                {ai.should_reply ? "Reply Recommended" : "Do Not Reply"}
              </span>
            </div>
            <div className="card-body">
              {!ai.should_reply && !replyBody ? (
                <p className="muted-copy">
                  No reply recommended. This message is flagged as spam, phishing, or an automated
                  system notification.
                </p>
              ) : (
                <div className="reply-box">
                  <label className="field-label">
                    Reply Subject
                    <input
                      type="text"
                      className="input"
                      value={replySubject}
                      onChange={(e) => setReplySubject(e.target.value)}
                    />
                  </label>
                  <label className="field-label">
                    Draft Message
                    <textarea
                      className="textarea"
                      rows={6}
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                    />
                  </label>
                  {sendStatus && (
                    <div
                      className={`banner ${
                        sendStatus.type === "ok" ? "banner-ok" : "banner-err"
                      }`}
                    >
                      {sendStatus.text}
                    </div>
                  )}
                  <div className="reply-actions">
                    {gmailConnected && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleSendReply}
                        disabled={sendingReply || !replyBody.trim()}
                      >
                        {sendingReply ? "Sending..." : "Send Reply via Gmail"}
                      </button>
                    )}
                    <button className="btn btn-secondary" onClick={handleCopyReply}>
                      {copied ? "Copied to Clipboard" : "Copy Reply Draft"}
                    </button>
                    <a className="btn btn-secondary" href={mailtoHref}>
                      Open in Mail Client
                    </a>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* SECTION 4: MESSAGE SUMMARY & CONTENT */}
          <section className="card">
            <div className="card-header">
              <h3>4. Message Summary &amp; Details</h3>
              <button
                className="btn-link"
                onClick={() => setShowRawBody((prev) => !prev)}
              >
                {showRawBody ? "View Cleaned Content" : "View Original Text"}
              </button>
            </div>
            <div className="card-body">
              <div className="intel-grid">
                <div>
                  <strong>Purpose / Intent:</strong> {ai.intent}
                </div>
                <div>
                  <strong>Language:</strong> {ai.language}
                </div>
              </div>

              <p className="summary-text">
                <strong>Summary:</strong> {ai.summary}
              </p>

              {(ai.key_information || []).length > 0 && (
                <div className="key-info">
                  <strong>Key Particulars:</strong>
                  <ul>
                    {ai.key_information.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="body-preview">
                <strong>{showRawBody ? "Original Message Body:" : "Cleaned Message Body:"}</strong>
                <pre>{showRawBody ? email.body || email.snippet || "(Empty)" : ai.cleaned_body}</pre>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
