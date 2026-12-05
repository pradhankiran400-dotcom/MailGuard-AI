import React, { useState } from "react";

const ACCENT_OPTIONS = [
  { id: "google", label: "4-Color Google (Default)" },
  { id: "red", label: "Google Red" },
  { id: "green", label: "Google Green" },
  { id: "yellow", label: "Google Yellow" },
  { id: "blue", label: "Google Blue" },
];

export default function SettingsPanel({
  userEmail,
  authMethod,
  theme,
  onSetTheme,
  prefs,
  onSavePrefs,
  profile,
  onSaveProfile,
  onResetAll,
}) {
  const [displayName, setDisplayName] = useState(profile.displayName || "");
  const [roleTitle, setRoleTitle] = useState(profile.roleTitle || "");
  const [replySignature, setReplySignature] = useState(profile.replySignature || "");
  const [savedMsg, setSavedMsg] = useState(null);

  function handleProfileSubmit(e) {
    e.preventDefault();
    onSaveProfile({
      displayName: displayName.trim(),
      roleTitle: roleTitle.trim(),
      replySignature: replySignature.trim(),
    });
    setSavedMsg("Profile saved.");
    setTimeout(() => setSavedMsg(null), 2500);
  }

  return (
    <div className="settings-grid">
      {/* Profile Customization */}
      <section className="card">
        <div className="card-header">
          <h3>Profile Settings</h3>
          <span className="badge badge-neutral">
            {authMethod === "gmail" ? "Gmail OAuth" : "Password Account"}
          </span>
        </div>
        <form onSubmit={handleProfileSubmit} className="card-body">
          <label className="field-label">
            Account Email
            <input type="text" className="input" value={userEmail || ""} disabled />
          </label>

          <label className="field-label">
            Display Name
            <input
              type="text"
              className="input"
              placeholder="e.g. Kiran Pradhan"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </label>

          <label className="field-label">
            Role / Bio
            <input
              type="text"
              className="input"
              placeholder="e.g. Product Engineer"
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
            />
          </label>

          <label className="field-label">
            Default Email Signature
            <textarea
              className="textarea"
              rows={3}
              placeholder="Best regards,&#10;Kiran"
              value={replySignature}
              onChange={(e) => setReplySignature(e.target.value)}
            />
          </label>

          {savedMsg && <div className="banner banner-ok">{savedMsg}</div>}

          <div className="reply-actions">
            <button type="submit" className="btn btn-primary">
              Save Profile
            </button>
          </div>
        </form>
      </section>

      {/* Theme & Frontend Customization */}
      <section className="card">
        <div className="card-header">
          <h3>Appearance &amp; Frontend Settings</h3>
        </div>
        <div className="card-body">
          <div className="setting-item">
            <div>
              <strong>Website Theme</strong>
              <p className="muted-copy">Switch between Dark Mode (default) and Light Mode.</p>
            </div>
            <div className="auth-mode-switch" style={{ minWidth: 180 }}>
              <button
                type="button"
                className={`auth-mode-btn ${theme === "dark" ? "auth-mode-active" : ""}`}
                onClick={() => onSetTheme("dark")}
              >
                Dark
              </button>
              <button
                type="button"
                className={`auth-mode-btn ${theme === "light" ? "auth-mode-active" : ""}`}
                onClick={() => onSetTheme("light")}
              >
                Light
              </button>
            </div>
          </div>

          <label className="field-label">
            Accent Color Theme
            <select
              className="input"
              value={prefs.accent || "google"}
              onChange={(e) => onSavePrefs({ ...prefs, accent: e.target.value })}
            >
              {ACCENT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field-label">
            Interface Density
            <select
              className="input"
              value={prefs.density || "comfortable"}
              onChange={(e) => onSavePrefs({ ...prefs, density: e.target.value })}
            >
              <option value="comfortable">Comfortable (Default)</option>
              <option value="compact">Compact</option>
            </select>
          </label>

          <label className="field-label">
            Default Landing Section After Login
            <select
              className="input"
              value={prefs.defaultSection || "DASHBOARD"}
              onChange={(e) => onSavePrefs({ ...prefs, defaultSection: e.target.value })}
            >
              <option value="DASHBOARD">Dashboard (Analytics)</option>
              <option value="ALL">All Emails</option>
              <option value="SPAM">Spam</option>
            </select>
          </label>

          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={prefs.showSnippets !== false}
              onChange={(e) => onSavePrefs({ ...prefs, showSnippets: e.target.checked })}
            />
            Show email preview snippets in mailbox list
          </label>

          <div className="reply-actions">
            <button type="button" className="btn btn-secondary" onClick={onResetAll}>
              Reset Customization to Defaults
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
