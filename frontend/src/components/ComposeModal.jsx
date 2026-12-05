import React, { useState } from "react";
import { sendEmail } from "../api.js";

export default function ComposeModal({ isOpen, onClose, defaultSignature = "" }) {
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState(defaultSignature ? `\n\n${defaultSignature}` : "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [sentOk, setSentOk] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSentOk(false);
    setSending(true);
    try {
      await sendEmail({ to, subject, body });
      setSentOk(true);
      setTimeout(() => {
        setTo("");
        setSubject("");
        setBody(defaultSignature ? `\n\n${defaultSignature}` : "");
        setSentOk(false);
        onClose();
      }, 1000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Compose Email</h3>
          <button className="btn-link" onClick={onClose}>
            Close
          </button>
        </div>

        {error && <div className="banner banner-err">{error}</div>}
        {sentOk && <div className="banner banner-ok">Email sent via Gmail!</div>}

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="field-label">
            To
            <input
              type="email"
              className="input"
              placeholder="recipient@example.com"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              required
            />
          </label>
          <label className="field-label">
            Subject
            <input
              type="text"
              className="input"
              placeholder="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required
            />
          </label>
          <label className="field-label">
            Message
            <textarea
              className="textarea"
              rows={7}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your email..."
              required
            />
          </label>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={sending}>
              {sending ? "Sending..." : "Send Email"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
