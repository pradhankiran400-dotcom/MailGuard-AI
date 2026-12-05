import React, { useState } from "react";

const PRESETS = [
  {
    label: "Work Meeting",
    sender: "alex.rivera@acme-corp.com",
    subject: "Q4 Roadmap Review — Thursday 10:00 AM",
    body: "Hi Kiran,\n\nCan we meet this Thursday at 10:00 AM to finalize the Q4 product milestones and review the deployment checklist?\nPlease let me know if that time works for you.\n\nThanks,\nAlex",
  },
  {
    label: "Phishing Alert",
    sender: "security-notice@paypa1-verify.com",
    subject: "URGENT: Your account has been suspended",
    body: "Dear Customer,\n\nWe detected unusual activity. Verify your account password immediately at http://192.168.1.45/login?token=abc123 or your account will be locked within 24 hours.",
  },
  {
    label: "Prize Spam",
    sender: "rewards@mega-lottery-winners.biz",
    subject: "CONGRATULATIONS! Claim your $500,000 cash reward NOW",
    body: "You have been selected as our grand winner! Click here to claim your free cash prize immediately and enter your banking details.",
  },
];

export default function TestEmailModal({ isOpen, onClose, onAnalyzeCustom }) {
  const [sender, setSender] = useState(PRESETS[0].sender);
  const [subject, setSubject] = useState(PRESETS[0].subject);
  const [body, setBody] = useState(PRESETS[0].body);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onAnalyzeCustom({
      id: `custom-${Date.now()}`,
      sender,
      subject,
      body,
      date: new Date().toLocaleString(),
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Manual Email Verification</h3>
          <button className="btn-link" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="preset-row">
          <span>Sample Messages:</span>
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="btn btn-chip"
              onClick={() => {
                setSender(preset.sender);
                setSubject(preset.subject);
                setBody(preset.body);
              }}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="field-label">
            Sender
            <input
              type="text"
              className="input"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              placeholder="sender@example.com"
            />
          </label>
          <label className="field-label">
            Subject
            <input
              type="text"
              className="input"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Email subject"
            />
          </label>
          <label className="field-label">
            Email Body
            <textarea
              className="textarea"
              rows={7}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Paste email content here..."
            />
          </label>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Check Spam % &amp; Analyze
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

